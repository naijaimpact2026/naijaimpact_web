'use client'

import { useEffect, useRef, useState } from 'react'
import {
    CallingState,
    PaginatedGridLayout,
    ParticipantView,
    ParticipantsAudio,
    SpeakerLayout,
    StreamCall,
    StreamTheme,
    hasAudio,
    useCall,
    useCallStateHooks,
    useCalls as useSdkCalls,
    type StreamVideoParticipant,
} from '@stream-io/video-react-sdk'
import { Mic, MicOff, Phone, PhoneOff, SwitchCamera, Video, VideoOff, Volume2, VolumeX } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { playHangup, playRingback, playRingtone } from '@/lib/calls/tones'
import { toast } from '@/components/toast'
import { mediaHelp, requestMedia, switchOnAfterJoin, useMediaProblem, type MediaDevice } from '@/lib/calls/devices'

/**
 * Full-screen call UI. One <StreamCall> per call the client knows about; each
 * decides for itself whether it's ringing in, ringing out, or connected.
 */
export default function CallOverlay()
{
    const calls = useSdkCalls()
    return (
        <>
            {calls.map((call) => (
                <StreamCall call={call} key={call.cid}>
                    <CallSwitch />
                </StreamCall>
            ))}
        </>
    )
}

const CONNECTED = new Set<CallingState>([
    CallingState.JOINING,
    CallingState.JOINED,
    CallingState.RECONNECTING,
    CallingState.MIGRATING,
    CallingState.OFFLINE,
])

function CallSwitch()
{
    const call = useCall()
    const { useCallCallingState, useRemoteParticipants } = useCallStateHooks()
    const state = useCallCallingState()
    const remote = useRemoteParticipants()
    const answered = useRef(false)
    if (remote.length > 0) answered.current = true

    if (!call) return null
    if (state === CallingState.RINGING && !call.isCreatedByMe) return <IncomingCallScreen />
    if (!CONNECTED.has(state)) return null
    if (call.isCreatedByMe && !answered.current) return <OutgoingCallScreen />
    return <ActiveCallScreen />
}

// ─── Shared bits ─────────────────────────────────────────────────────────────

function useCallInfo()
{
    const call = useCall()
    const { useCallCustomData, useCallCreatedBy, useCallMembers } = useCallStateHooks()
    const custom = useCallCustomData() as { kind?: string; isGroup?: boolean; channelName?: string | null; channelId?: string }
    const createdBy = useCallCreatedBy()
    const members = useCallMembers()
    const me = call?.currentUserId
    const others = members.filter((m) => m.user_id !== me).map((m) => m.user)
    const isVideo = custom?.kind === 'video'
    const isGroup = Boolean(custom?.isGroup) || members.length > 2
    const title = isGroup
        ? custom?.channelName || 'Group call'
        : (call?.isCreatedByMe ? others[0]?.name : createdBy?.name) || 'Hubnovo member'
    const image = isGroup ? null : (call?.isCreatedByMe ? others[0]?.image : createdBy?.image) || null
    return { call, isVideo, isGroup, title, image, createdBy, others }
}

function initials(name: string)
{
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'
}

function BigAvatar({ name, image, pulse }: { name: string; image?: string | null; pulse?: boolean })
{
    return (
        <div className="relative">
            {pulse && <span className="absolute inset-0 rounded-full bg-emerald-400/30 animate-ping" />}
            <Avatar className="relative h-28 w-28 sm:h-32 sm:w-32 ring-4 ring-white/15">
                {image ? <AvatarImage src={image} alt={name} /> : null}
                <AvatarFallback className="bg-white/10 text-white text-3xl font-bold">{initials(name)}</AvatarFallback>
            </Avatar>
        </div>
    )
}

function Shell({ children }: { children: React.ReactNode })
{
    return (
        <div className="fixed inset-0 z-[200] flex flex-col bg-gradient-to-b from-[#0b1a2e] via-[#0a1424] to-[#050b14] text-white">
            {children}
        </div>
    )
}

function RoundButton({
    onClick,
    label,
    color = 'neutral',
    active,
    children,
}: {
    onClick: () => void
    label: string
    color?: 'neutral' | 'red' | 'green'
    active?: boolean
    children: React.ReactNode
})
{
    const palette = color === 'red'
        ? 'bg-rose-600 hover:bg-rose-500 text-white'
        : color === 'green'
            ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
            : active
                ? 'bg-white text-slate-900 hover:bg-white/90'
                : 'bg-white/15 text-white hover:bg-white/25'
    return (
        <div className="flex flex-col items-center gap-1.5">
            <button
                type="button"
                onClick={onClick}
                aria-label={label}
                title={label}
                className={`h-14 w-14 sm:h-16 sm:w-16 rounded-full flex items-center justify-center shadow-lg transition-colors ${palette}`}
            >
                {children}
            </button>
            <span className="text-[11px] text-white/70">{label}</span>
        </div>
    )
}

// ─── Incoming ────────────────────────────────────────────────────────────────

function IncomingCallScreen()
{
    const { call, isVideo, isGroup, title, image, createdBy } = useCallInfo()
    const [busy, setBusy] = useState(false)

    useEffect(() => playRingtone(), [])

    if (!call) return null
    const accept = async () =>
    {
        setBusy(true)
        try
        {
            const media = await requestMedia(isVideo ? ['microphone', 'camera'] : ['microphone'])
            if (!isVideo) await call.camera.disable().catch(() => {})
            await call.join()
            if (!isVideo) await call.camera.disable().catch(() => {})
            if (media.ok) void switchOnAfterJoin(call, isVideo)
        } catch (e)
        {
            console.error('[calls] accept failed', e)
            setBusy(false)
        }
    }
    const decline = () => { setBusy(true); void call.leave({ reject: true, reason: 'decline' }) }

    return (
        <Shell>
            <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center">
                <p className="text-sm font-medium text-white/70">
                    Incoming {isVideo ? 'video' : 'voice'} call
                </p>
                <BigAvatar name={isGroup ? title : createdBy?.name || title} image={isGroup ? createdBy?.image : image} pulse />
                <div>
                    <h2 className="text-2xl font-bold">{isGroup ? title : createdBy?.name || title}</h2>
                    {isGroup && <p className="mt-1 text-sm text-white/70">{createdBy?.name} is calling the group</p>}
                </div>
            </div>
            <div className="pb-14 flex items-center justify-center gap-16">
                <RoundButton onClick={decline} label="Decline" color="red">
                    <PhoneOff className="h-6 w-6" />
                </RoundButton>
                <RoundButton onClick={() => { if (!busy) void accept() }} label="Accept" color="green">
                    {isVideo ? <Video className="h-6 w-6" /> : <Phone className="h-6 w-6" />}
                </RoundButton>
            </div>
        </Shell>
    )
}

// ─── Outgoing ────────────────────────────────────────────────────────────────

function OutgoingCallScreen()
{
    const { call, isVideo, title, image } = useCallInfo()
    const { useLocalParticipant } = useCallStateHooks()
    const local = useLocalParticipant()

    useEffect(() => playRingback(), [])

    if (!call) return null
    const cancel = () =>
    {
        playHangup()
        void call.endCall().catch(() => call.leave().catch(() => {}))
    }

    return (
        <Shell>
            {isVideo && local && (
                <StreamTheme className="absolute inset-0 opacity-40 [&_video]:object-cover">
                    <ParticipantView participant={local} trackType="videoTrack" muteAudio ParticipantViewUI={null} />
                </StreamTheme>
            )}
            <div className="pt-4"><DeviceBlockedBanner isVideo={isVideo} /></div>
            <div className="relative flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center">
                <BigAvatar name={title} image={image} />
                <div>
                    <h2 className="text-2xl font-bold">{title}</h2>
                    <p className="mt-1 text-sm text-white/70 animate-pulse">Ringing…</p>
                </div>
            </div>
            <div className="relative pb-14 flex items-center justify-center gap-10">
                <MicButton />
                <RoundButton onClick={cancel} label="Cancel" color="red">
                    <PhoneOff className="h-6 w-6" />
                </RoundButton>
                {isVideo ? <CameraButton /> : <SpeakerButton />}
            </div>
        </Shell>
    )
}

// ─── Connected ───────────────────────────────────────────────────────────────

function useElapsed(): string
{
    const { useCallSession } = useCallStateHooks()
    const session = useCallSession()
    const [now, setNow] = useState(() => Date.now())
    const startedRef = useRef<number>(Date.now())
    const started = session?.started_at ? new Date(session.started_at).getTime() : startedRef.current
    useEffect(() =>
    {
        const id = window.setInterval(() => setNow(Date.now()), 1000)
        return () => window.clearInterval(id)
    }, [])
    const s = Math.max(0, Math.floor((now - started) / 1000))
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const sec = String(s % 60).padStart(2, '0')
    return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

function ActiveCallScreen()
{
    const { call, isVideo, isGroup, title } = useCallInfo()
    const { useCallCallingState, useRemoteParticipants, useParticipants } = useCallStateHooks()
    const state = useCallCallingState()
    const remote = useRemoteParticipants()
    const participants = useParticipants()
    const elapsed = useElapsed()
    const hadRemote = useRef(false)

    // 1:1: when the other person hangs up, the call is over for you too.
    useEffect(() =>
    {
        if (remote.length > 0) hadRemote.current = true
        else if (hadRemote.current && !isGroup && call)
        {
            playHangup()
            void call.leave().catch(() => {})
        }
    }, [remote.length, isGroup, call])

    if (!call) return null
    const hangUp = () =>
    {
        playHangup()
        void call.leave().catch(() => {})
    }

    const status = state === CallingState.RECONNECTING || state === CallingState.OFFLINE
        ? 'Reconnecting…'
        : state === CallingState.JOINING
            ? 'Connecting…'
            : elapsed

    return (
        <Shell>
            <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-5">
                <div className="min-w-0">
                    <p className="truncate text-base font-semibold">{title}</p>
                    <p className="text-xs text-white/70 tabular-nums">
                        {status}
                        {isGroup && ` · ${participants.length} in call`}
                    </p>
                </div>
            </div>

            <DeviceBlockedBanner isVideo={isVideo} />

            <div className="relative flex-1 min-h-0 px-2 py-3">
                {isVideo ? (
                    <StreamTheme className="h-full w-full str-video__hubnovo">
                        {isGroup || participants.length > 2
                            ? <PaginatedGridLayout groupSize={8} />
                            : <SpeakerLayout participantsBarPosition="bottom" />}
                    </StreamTheme>
                ) : (
                    <AudioTiles participants={participants} />
                )}
            </div>

            <div className="relative z-10 pb-10 pt-2 flex items-center justify-center gap-6 sm:gap-8">
                <MicButton />
                {isVideo ? <CameraButton /> : <SpeakerButton />}
                {isVideo && <FlipButton />}
                <RoundButton onClick={hangUp} label="End" color="red">
                    <PhoneOff className="h-6 w-6" />
                </RoundButton>
            </div>
        </Shell>
    )
}

function AudioTiles({ participants }: { participants: StreamVideoParticipant[] })
{
    const single = participants.length <= 2
    return (
        <div className={`h-full w-full flex items-center justify-center ${single ? '' : 'overflow-y-auto'}`}>
            <div className={single ? 'flex items-center justify-center gap-10' : 'grid grid-cols-2 sm:grid-cols-3 gap-6 p-4'}>
                {participants.map((p) =>
                {
                    const name = p.name || p.userId
                    const muted = !hasAudio(p)
                    return (
                        <div key={p.sessionId} className="flex flex-col items-center gap-2">
                            <div className={`rounded-full p-1 transition-shadow ${p.isSpeaking && !muted ? 'ring-4 ring-emerald-400/80 shadow-[0_0_24px_rgba(52,211,153,0.5)]' : 'ring-2 ring-white/10'}`}>
                                <Avatar className={single ? 'h-24 w-24' : 'h-16 w-16'}>
                                    {p.image ? <AvatarImage src={p.image} alt={name} /> : null}
                                    <AvatarFallback className="bg-white/10 text-white text-xl font-bold">{initials(name)}</AvatarFallback>
                                </Avatar>
                            </div>
                            <p className="flex items-center gap-1 text-sm font-medium max-w-[9rem] truncate">
                                {muted && <MicOff className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
                                {p.isLocalParticipant ? 'You' : name}
                            </p>
                        </div>
                    )
                })}
            </div>
            {/* Remote audio still needs an element to play through. */}
            <ParticipantsAudio participants={participants.filter((p) => !p.isLocalParticipant)} />
        </div>
    )
}

function MicButton()
{
    const call = useCall()
    const { useMicrophoneState } = useCallStateHooks()
    const { isMute } = useMicrophoneState()
    const [busy, setBusy] = useState(false)
    const toggle = async () =>
    {
        if (!call || busy) return
        setBusy(true)
        try
        {
            if (isMute) await turnOn(call.microphone, 'microphone')
            else await call.microphone.disable()
        } finally { setBusy(false) }
    }
    return (
        <RoundButton onClick={() => void toggle()} label={isMute ? 'Unmute' : 'Mute'} active={isMute}>
            {isMute ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
        </RoundButton>
    )
}

function CameraButton()
{
    const call = useCall()
    const { useCameraState } = useCallStateHooks()
    const { isMute } = useCameraState()
    const [busy, setBusy] = useState(false)
    const toggle = async () =>
    {
        if (!call || busy) return
        setBusy(true)
        try
        {
            if (isMute) await turnOn(call.camera, 'camera')
            else await call.camera.disable()
        } finally { setBusy(false) }
    }
    return (
        <RoundButton onClick={() => void toggle()} label={isMute ? 'Camera on' : 'Camera off'} active={isMute}>
            {isMute ? <VideoOff className="h-6 w-6" /> : <Video className="h-6 w-6" />}
        </RoundButton>
    )
}

/**
 * Tap to turn a device on: the browser asks for permission right there (like a
 * native app), and once allowed the device switches on. One retry covers the
 * moment the SDK is still catching up with the new permission.
 */
async function turnOn(manager: { enable: () => Promise<void> }, device: MediaDevice)
{
    const media = await requestMedia([device])
    if (!media.ok) return
    try { await manager.enable() }
    catch
    {
        await new Promise((r) => setTimeout(r, 400))
        try { await manager.enable() }
        catch (e)
        {
            console.error(`[calls] ${device} enable failed`, e)
            toast.error(`Could not turn on the ${device}. Please try again.`)
        }
    }
}

function FlipButton()
{
    const call = useCall()
    return (
        <RoundButton onClick={() => void call?.camera.flip().catch(() => {})} label="Flip">
            <SwitchCamera className="h-6 w-6" />
        </RoundButton>
    )
}

/**
 * Shown on the call screen when the mic/camera isn't working: either a request
 * just failed (with the exact fix and a Try again button), or the browser
 * reports the device as blocked before we've asked.
 */
function DeviceBlockedBanner({ isVideo }: { isVideo: boolean })
{
    const call = useCall()
    const problem = useMediaProblem()
    const { useMicrophoneState, useCameraState } = useCallStateHooks()
    const mic = useMicrophoneState()
    const cam = useCameraState()
    const [busy, setBusy] = useState(false)

    const relevant = problem && (problem.device === 'microphone' || isVideo) ? problem : null
    const micBlocked = mic.isBrowserPermissionBlocked
    const camBlocked = isVideo && cam.isBrowserPermissionBlocked
    if (!relevant && !micBlocked && !camBlocked) return null

    const retry = async () =>
    {
        if (!call || busy) return
        setBusy(true)
        try
        {
            const device: MediaDevice = relevant?.device ?? (micBlocked ? 'microphone' : 'camera')
            await turnOn(device === 'microphone' ? call.microphone : call.camera, device)
        } finally { setBusy(false) }
    }

    const what = relevant ? relevant.device
        : micBlocked && camBlocked ? 'microphone and camera' : micBlocked ? 'microphone' : 'camera'
    return (
        <div role="alert" className="relative z-10 mx-4 mt-3 rounded-xl bg-amber-500/15 border border-amber-400/30 px-4 py-3 text-sm text-amber-100">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                        {relevant ? `Can't use your ${what}` : `Your ${what} ${micBlocked && camBlocked ? 'are' : 'is'} off`}
                    </p>
                    <p className="text-amber-100/80 mt-0.5">
                        {relevant
                            ? mediaHelp(relevant)
                            : <>The other person can&apos;t {micBlocked ? 'hear' : 'see'} you. Tap {micBlocked ? 'Unmute' : 'Camera on'} and choose Allow when your browser asks.</>}
                    </p>
                </div>
                {relevant && (
                    <button
                        type="button"
                        onClick={() => void retry()}
                        disabled={busy}
                        className="shrink-0 rounded-full bg-amber-300 px-3.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-200 disabled:opacity-60"
                    >
                        {busy ? 'Checking…' : 'Try again'}
                    </button>
                )}
            </div>
        </div>
    )
}

/**
 * Speaker on/off for the call's incoming audio. Browsers don't expose a phone's
 * earpiece vs loudspeaker, so on the web this switches the other people's
 * audio on and off, like muting the call on your side.
 */
function SpeakerButton()
{
    const call = useCall()
    const { useSpeakerState } = useCallStateHooks()
    const { volume } = useSpeakerState()
    const off = volume === 0
    const toggle = () => call?.speaker.setVolume(off ? 1 : 0)
    return (
        <RoundButton onClick={toggle} label={off ? 'Speaker off' : 'Speaker'} active={off}>
            {off ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
        </RoundButton>
    )
}
