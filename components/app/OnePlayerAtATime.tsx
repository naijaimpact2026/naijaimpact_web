'use client'

import { useEffect } from 'react'

/*
 * One video at a time, like TikTok and Instagram: when any video starts
 * playing (feed posts, Livestream / Mux players, the floating mini-player),
 * every other video that is playing on the page is paused.
 *
 * Mounted once in the app shell. It listens in the capture phase because
 * media "play" events don't bubble; <mux-player> re-dispatches "play" on its
 * own element, so it is caught too.
 *
 * Left alone on purpose:
 *  - muted videos (decorative loops, silent previews) — they neither pause
 *    others when they start nor get paused
 *  - live camera previews (a <video> showing a MediaStream, e.g. the
 *    creator's own camera in the studio)
 *  - anything marked data-keep-playing
 * Cross-origin iframes (Cloudflare Stream embeds) can't be controlled.
 */

type Playable = HTMLMediaElement | (HTMLElement & { pause?: () => void; paused?: boolean; muted?: boolean })

const SELECTOR = 'video, mux-player'

function isExempt(el: Playable): boolean
{
    if (el.hasAttribute('data-keep-playing')) return true
    if (el instanceof HTMLMediaElement && el.srcObject) return true
    return Boolean(el.muted)
}

export default function OnePlayerAtATime()
{
    useEffect(() =>
    {
        function onPlay(e: Event)
        {
            const target = e.target as Playable | null
            if (!target || !(target instanceof HTMLElement) || !target.matches(SELECTOR) || isExempt(target)) return
            for (const el of document.querySelectorAll<Playable>(SELECTOR))
            {
                // Skip the one that just started, and the <video> inside / host around it.
                if (el === target || el.contains(target) || target.contains(el)) continue
                if (isExempt(el) || el.paused !== false || typeof el.pause !== 'function') continue
                try { el.pause() } catch { /* element not ready */ }
            }
        }
        document.addEventListener('play', onPlay, true)
        return () => document.removeEventListener('play', onPlay, true)
    }, [])

    return null
}
