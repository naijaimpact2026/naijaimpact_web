'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CallingState, StreamVideo, StreamVideoClient, type Call } from '@stream-io/video-react-sdk'
import '@stream-io/video-react-sdk/dist/css/styles.css'
import { useChatClient } from '@/components/app/ChatProvider'
import { toast } from '@/components/toast'
import { requestMedia, switchOnAfterJoin } from '@/lib/calls/devices'
import CallOverlay from './CallOverlay'

/**
 * Audio/video calls on Stream Video. One StreamVideoClient for the signed-in
 * user, created from /api/calls/token. Incoming calls ring anywhere in the app
 * (CallOverlay); calls are started from a chat via startCall().
 *
 * The caller's browser also writes the call log into the chat afterwards
 * ("Voice call · 2:34" / "Missed video call").
 */

export type CallKind = 'audio' | 'video'

interface CallContextValue
{
    /** True once calls are configured and the video client is connected. */
    available: boolean
    /** The call you're in or ringing out on, if any. */
    inCall: boolean
    startCall: (channelId: string, kind: CallKind) => Promise<void>
    joinCall: (callId: string, callType?: string) => Promise<void>
}

const CallContext = createContext<CallContextValue>({
    available: false,
    inCall: false,
    startCall: async () => {},
    joinCall: async () => {},
})

export function useCallActions()
{
    return useContext(CallContext)
}

const RING_TIMEOUT_MS = 30_000
const BUSY_STATES = new Set<CallingState>([
    CallingState.JOINING,
    CallingState.JOINED,
    CallingState.RECONNECTING,
    CallingState.MIGRATING,
    CallingState.OFFLINE,
])

async function fetchCallToken(): Promise<{ apiKey: string; token: string; user: { id: string; name?: string; image?: string | null } } | null>
{
    try
    {
        const res = await fetch('/api/calls/token', { cache: 'no-store' })
        if (!res.ok) return null
        return await res.json()
    } catch
    {
        return null
    }
}

function formatDuration(ms: number): string
{
    const s = Math.max(1, Math.round(ms / 1000))
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const sec = String(s % 60).padStart(2, '0')
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

export default function CallProvider({ children }: { children: ReactNode })
{
    const { client: chatClient } = useChatClient()
    const chatRef = useRef(chatClient)
    chatRef.current = chatClient

    const [client, setClient] = useState<StreamVideoClient | null>(null)
    const [activeCall, setActiveCall] = useState<Call | null>(null)

    // Connect the video client for the signed-in user.
    useEffect(() =>
    {
        let cancelled = false
        let created: StreamVideoClient | null = null

        void (async () =>
        {
            const creds = await fetchCallToken()
            if (!creds || cancelled) return
            created = new StreamVideoClient({
                apiKey: creds.apiKey,
                user: { id: creds.user.id, name: creds.user.name, image: creds.user.image ?? undefined },
                tokenProvider: async () =>
                {
                    const fresh = await fetchCallToken()
                    if (!fresh) throw new Error('Could not refresh call token')
                    return fresh.token
                },
            })
            if (cancelled)
            {
                void created.disconnectUser().catch(() => {})
                return
            }
            setClient(created)
        })()

        return () =>
        {
            cancelled = true
            if (created) void created.disconnectUser().catch(() => {})
            setClient(null)
        }
    }, [])

    // Track whether we're in a call (for "already in a call" and the header buttons).
    useEffect(() =>
    {
        if (!client) return
        const sub = client.state.calls$.subscribe((calls) =>
        {
            const busy = calls.find((c) => BUSY_STATES.has(c.state.callingState)) ?? null
            setActiveCall(busy)
        })
        return () => sub.unsubscribe()
    }, [client])

    /** Caller side: missed-call timeout, declines, and the chat call log. */
    const watchOutgoing = useCallback((call: Call, channelId: string, kind: CallKind, memberCount: number) =>
    {
        let answeredAt: number | null = null
        let logged = false
        const declined = new Set<string>()
        const others = Math.max(memberCount - 1, 1)
        const label = kind === 'video' ? 'video call' : 'voice call'

        const postLog = (text: string, status: 'answered' | 'missed' | 'declined', durationMs?: number) =>
        {
            if (logged) return
            logged = true
            const chat = chatRef.current
            if (!chat) return
            void chat
                .channel('messaging', channelId)
                .sendMessage({
                    text,
                    call_log: { kind, status, duration_s: durationMs ? Math.round(durationMs / 1000) : 0, call_id: call.id },
                } as Parameters<ReturnType<typeof chat.channel>['sendMessage']>[0])
                .catch((e) => console.error('[calls] could not post call log', e))
        }

        const finish = () =>
        {
            if (answeredAt) postLog(`${kind === 'video' ? 'Video' : 'Voice'} call · ${formatDuration(Date.now() - answeredAt)}`, 'answered', Date.now() - answeredAt)
            else if (declined.size >= others) postLog(`Declined ${label}`, 'declined')
            else postLog(`Missed ${label}`, 'missed')
        }

        const missedTimer = window.setTimeout(() =>
        {
            if (!answeredAt)
            {
                toast.info('No answer')
                void call.endCall().catch(() => call.leave().catch(() => {}))
            }
        }, RING_TIMEOUT_MS)

        const subParticipants = call.state.remoteParticipants$.subscribe((ps) =>
        {
            if (!answeredAt && ps.length > 0)
            {
                answeredAt = Date.now()
                window.clearTimeout(missedTimer)
            }
        })

        const offRejected = call.on('call.rejected', (e) =>
        {
            if (answeredAt || e.user.id === call.currentUserId) return
            declined.add(e.user.id)
            if (declined.size >= others)
            {
                toast.info(others === 1 ? 'Call declined' : 'Everyone declined the call')
                void call.endCall().catch(() => call.leave().catch(() => {}))
            }
        })

        const subState = call.state.callingState$.subscribe((s) =>
        {
            if (s === CallingState.LEFT || s === CallingState.RECONNECTING_FAILED)
            {
                window.clearTimeout(missedTimer)
                subParticipants.unsubscribe()
                offRejected()
                finish()
                queueMicrotask(() => subState.unsubscribe())
            }
        })
    }, [])

    const startCall = useCallback(async (channelId: string, kind: CallKind) =>
    {
        if (!client) { toast.error('Calls are not available right now.'); return }
        if (activeCall) { toast.warning('You are already in a call.'); return }

        // Ask for mic/camera straight from the tap, before anything rings.
        const media = await requestMedia(kind === 'video' ? ['microphone', 'camera'] : ['microphone'])
        
        const res = await fetch('/api/calls', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channelId, kind }),
        }).catch(() => null)
        const body = await res?.json().catch(() => null)
        if (!res?.ok || !body?.callId)
        {
            toast.error(body?.error ?? 'Could not start the call. Please try again.')
            return
        }

        const call = client.call(body.callType, body.callId)
        try
        {
            await call.get()
            watchOutgoing(call, channelId, kind, call.state.members.length)
            if (kind === 'audio') await call.camera.disable().catch(() => {})
            await call.join()
            // The call type defaults the camera on; keep voice calls camera-free.
            if (kind === 'audio') await call.camera.disable().catch(() => {})
            if (media.ok) void switchOnAfterJoin(call, kind === 'video')
        } catch (err)
        {
            console.error('[calls] start failed', err)
            toast.error('Could not connect the call. Check your microphone/camera permissions.')
            void call.endCall().catch(() => call.leave().catch(() => {}))
        }
    }, [client, activeCall, watchOutgoing])

    const joinCall = useCallback(async (callId: string, callType = 'default') =>
    {
        if (!client) { toast.error('Calls are not available right now.'); return }
        if (activeCall) { toast.warning('You are already in a call.'); return }
        const call = client.call(callType, callId)
        try
        {
            await call.get()
            const voice = call.state.custom?.kind !== 'video'
            const media = await requestMedia(voice ? ['microphone'] : ['microphone', 'camera'])
            if (voice) await call.camera.disable().catch(() => {})
            await call.join()
            if (voice) await call.camera.disable().catch(() => {})
            if (media.ok) void switchOnAfterJoin(call, !voice)
        } catch (err)
        {
            console.error('[calls] join failed', err)
            toast.error('Could not join the call.')
        }
    }, [client, activeCall])

    const value = useMemo<CallContextValue>(() => ({
        available: Boolean(client),
        inCall: Boolean(activeCall),
        startCall,
        joinCall,
    }), [client, activeCall, startCall, joinCall])

    return (
        <CallContext.Provider value={value}>
            {children}
            {client && (
                <StreamVideo client={client}>
                    <CallOverlay />
                </StreamVideo>
            )}
        </CallContext.Provider>
    )
}
