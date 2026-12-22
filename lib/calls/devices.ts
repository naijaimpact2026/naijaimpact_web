'use client'

import { useSyncExternalStore } from 'react'
import { getAudioBrowserPermission, getVideoBrowserPermission } from '@stream-io/video-react-sdk'

export type MediaDevice = 'microphone' | 'camera'
export type MediaFailure = 'blocked' | 'system' | 'notfound' | 'busy' | 'unsupported' | 'other'
export type MediaResult = { ok: true } | { ok: false, reason: MediaFailure, device: MediaDevice }

type PermissionLike = { setState?: (state: string, deniedByBrowser?: boolean) => void }
export type MediaProblem = Extract<MediaResult, { ok: false }>

// The latest device problem, shown on the call screen itself (toasts sit
// underneath the full-screen call UI). Kept at module level so a problem hit
// while starting a call is still there when the call screen mounts.
let problem: MediaProblem | null = null
const listeners = new Set<() => void>()
function setProblem(next: MediaProblem | null)
{
    problem = next
    listeners.forEach((l) => l())
}
export function clearMediaProblem() { setProblem(null) }
export function useMediaProblem(): MediaProblem | null
{
    return useSyncExternalStore(
        (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } },
        () => problem,
        () => null,
    )
}

/**
 * Ask the browser for mic/camera access ourselves, like a native app would.
 *
 * Calling getUserMedia directly from a tap shows Chrome/Safari's permission
 * prompt whenever the site isn't hard-blocked. The Stream SDK caches the
 * permission state it read when the page loaded, and if that said "denied"
 * it refuses to ask again even after the user changes their mind. So once
 * we have access, we tell the SDK it's granted.
 */
export async function requestMedia(devices: MediaDevice[]): Promise<MediaResult>
{
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia)
        return { ok: false, reason: 'unsupported', device: devices[0] ?? 'microphone' }

    const wantMic = devices.includes('microphone')
    const wantCam = devices.includes('camera')
    try
    {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: wantMic, video: wantCam })
        stream.getTracks().forEach((t) => t.stop())
        if (wantMic) markGranted(getAudioBrowserPermission())
        if (wantCam) markGranted(getVideoBrowserPermission())
        if (problem && devices.includes(problem.device)) setProblem(null)
        return { ok: true }
    } catch (e)
    {
        // Asked for both and one failed: retry each alone so one bad device
        // doesn't cost the user the other.
        if (wantMic && wantCam)
        {
            const mic = await requestMedia(['microphone'])
            const cam = await requestMedia(['camera'])
            return mic.ok ? cam : mic
        }
        console.warn('[calls] getUserMedia failed', e)
        const device: MediaDevice = wantCam ? 'camera' : 'microphone'
        let reason = classify(e)
        // Chrome says the site is allowed, yet access was refused: only the
        // operating system can do that (macOS/Windows privacy settings).
        if (reason === 'blocked' && (await sitePermission(device)) === 'granted') reason = 'system'
        const failed: MediaProblem = { ok: false, reason, device }
        setProblem(failed)
        return failed
    }
}

async function sitePermission(device: MediaDevice): Promise<PermissionState | null>
{
    try
    {
        const status = await navigator.permissions.query({ name: device as PermissionName })
        return status.state
    } catch { return null }
}

function markGranted(permission: unknown)
{
    try { (permission as PermissionLike).setState?.('granted', false) } catch { /* SDK internals moved; enable() will still try */ }
}

function classify(e: unknown): MediaFailure
{
    const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : ''
    const message = e instanceof Error ? e.message : ''
    if (name === 'NotAllowedError' || name === 'SecurityError')
        return /system/i.test(message) ? 'system' : 'blocked'
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'notfound'
    if (name === 'NotReadableError' || name === 'AbortError') return 'busy'
    return 'other'
}

/** One clear sentence for each way getting a device can fail. */
export function mediaHelp(r: MediaProblem): string
{
    const d = r.device
    switch (r.reason)
    {
        case 'system':
            return `Your computer is blocking the ${d} for this browser. On a Mac: System Settings > Privacy & Security > ${d === 'camera' ? 'Camera' : 'Microphone'}, turn on your browser, then quit and reopen it. On Windows: Settings > Privacy > ${d === 'camera' ? 'Camera' : 'Microphone'}.`
        case 'blocked':
            return `Your browser is blocking the ${d} for this site and won't ask again. Click the icon just left of the web address, set ${d === 'camera' ? 'Camera' : 'Microphone'} to Allow (or Reset permission), then tap Try again.`
        case 'notfound':
            return `No ${d} found on this device.`
        case 'busy':
            return `Your ${d} is being used by another app. Close it and tap again.`
        case 'unsupported':
            return `This browser can't use the ${d}. Try Chrome or Safari.`
        default:
            return `Could not turn on the ${d}. Please try again.`
    }
}

type DeviceManagerLike = { enable: () => Promise<void>, state: { status?: string } }

/**
 * After joining, make sure the call starts the way the user expects: mic on,
 * and camera on for video calls. The SDK tries this itself from the call
 * type defaults, but it can lose that race with the permission prompt.
 */
export async function switchOnAfterJoin(call: { microphone: DeviceManagerLike, camera: DeviceManagerLike }, video: boolean)
{
    if (call.microphone.state.status !== 'enabled')
        await call.microphone.enable().catch((e) => console.warn('[calls] mic auto-on failed', e))
    if (video && call.camera.state.status !== 'enabled')
        await call.camera.enable().catch((e) => console.warn('[calls] camera auto-on failed', e))
}
