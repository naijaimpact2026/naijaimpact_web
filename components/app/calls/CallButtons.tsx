'use client'

import { useEffect, useState } from 'react'
import { Phone, Video } from 'lucide-react'
import { useCallActions } from './CallProvider'

/** Voice + video call buttons for the chat header. Hidden when calls aren't available or the chat is blocked. */
export function ChatCallButtons({ channelId, disabled }: { channelId: string; disabled?: boolean })
{
    const { available, inCall, startCall } = useCallActions()
    const [starting, setStarting] = useState(false)
    if (!available || disabled) return null

    const start = async (kind: 'audio' | 'video') =>
    {
        if (starting) return
        setStarting(true)
        try { await startCall(channelId, kind) } finally { setStarting(false) }
    }

    const cls = 'p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 outline-hidden disabled:opacity-40'
    return (
        <>
            <button type="button" onClick={() => void start('audio')} disabled={starting || inCall} className={cls} aria-label="Voice call" title="Voice call">
                <Phone className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => void start('video')} disabled={starting || inCall} className={cls} aria-label="Video call" title="Video call">
                <Video className="w-5 h-5" />
            </button>
        </>
    )
}

interface ActiveCall
{
    callId: string
    callType: string
    kind: 'audio' | 'video'
    participantCount: number
    createdBy: { id: string; name: string | null }
}

/**
 * Group chats: shows "Join call" while a call is going on in this chat, for
 * anyone who missed the ring. Polls every 15s while the chat is open.
 */
export function JoinCallBanner({ channelId }: { channelId: string })
{
    const { available, inCall, joinCall } = useCallActions()
    const [active, setActive] = useState<ActiveCall | null>(null)

    useEffect(() =>
    {
        if (!available) return
        let stopped = false
        const load = async () =>
        {
            try
            {
                const res = await fetch(`/api/calls/active?channelId=${encodeURIComponent(channelId)}`, { cache: 'no-store' })
                const body = res.ok ? await res.json() : null
                if (!stopped) setActive(body?.call ?? null)
            } catch { /* keep last state */ }
        }
        void load()
        const id = window.setInterval(load, 15_000)
        return () => { stopped = true; window.clearInterval(id) }
    }, [available, channelId, inCall])

    if (!available || inCall || !active || active.participantCount === 0) return null

    return (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-emerald-500/10 border-b border-emerald-500/20 z-10 shrink-0">
            <div className="flex items-center gap-2 min-w-0 text-sm">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                </span>
                <span className="truncate text-foreground">
                    {active.kind === 'video' ? 'Video' : 'Voice'} call in progress · {active.participantCount} in call
                </span>
            </div>
            <button
                type="button"
                onClick={() => void joinCall(active.callId, active.callType)}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 transition-colors"
            >
                {active.kind === 'video' ? <Video className="h-3.5 w-3.5" /> : <Phone className="h-3.5 w-3.5" />}
                Join
            </button>
        </div>
    )
}
