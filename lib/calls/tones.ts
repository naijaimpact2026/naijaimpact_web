'use client'

/**
 * Call tones generated with WebAudio (no audio files to ship):
 *   ringtone  — incoming call, two-tone ring every 2s
 *   ringback  — outgoing call, the "tuut… tuut…" the caller hears
 * Both return a stop() function. Browsers only allow audio after a user
 * gesture; if that hasn't happened yet the tone silently doesn't play.
 */

type Stop = () => void

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null
{
    if (typeof window === 'undefined') return null
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    if (!ctx) ctx = new AC()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx
}

function beep(ac: AudioContext, freqs: number[], start: number, duration: number, volume: number)
{
    const gain = ac.createGain()
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(volume, start + 0.02)
    gain.gain.setValueAtTime(volume, start + duration - 0.05)
    gain.gain.linearRampToValueAtTime(0, start + duration)
    gain.connect(ac.destination)
    for (const f of freqs)
    {
        const osc = ac.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(f, start)
        osc.connect(gain)
        osc.start(start)
        osc.stop(start + duration)
    }
}

function loop(pattern: (ac: AudioContext, t: number) => void, everyMs: number): Stop
{
    const ac = getCtx()
    if (!ac) return () => {}
    pattern(ac, ac.currentTime + 0.05)
    const id = window.setInterval(() => pattern(ac, ac.currentTime + 0.05), everyMs)
    return () => window.clearInterval(id)
}

/** Incoming call. */
export function playRingtone(): Stop
{
    return loop((ac, t) =>
    {
        beep(ac, [880, 1320], t, 0.35, 0.12)
        beep(ac, [880, 1320], t + 0.5, 0.35, 0.12)
    }, 2000)
}

/** Outgoing call, while it rings on the other side. */
export function playRingback(): Stop
{
    return loop((ac, t) => beep(ac, [425], t, 1, 0.08), 3000)
}

/** Short tone when a call ends. */
export function playHangup(): void
{
    const ac = getCtx()
    if (!ac) return
    const t = ac.currentTime + 0.02
    beep(ac, [480], t, 0.18, 0.1)
    beep(ac, [360], t + 0.22, 0.25, 0.1)
}
