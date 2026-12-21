'use client'

import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, X } from 'lucide-react'

// Brand clips in public/videos/web (H.264 MP4 + JPG poster, transcoded from
// the original HEVC .mov masters which most browsers cannot play).
export const PROMO_VIDEOS = {
  brandStory: 'brand-story',
  jobsGigs: 'jobs-gigs',
  jobsCareer: 'jobs-career',
  businessLaunchpad: 'business-launchpad',
  chat: 'chat',
  chatMessaging: 'chat-messaging',
  novolive: 'novolive',
  learn: 'learn',
} as const

export type PromoVideoName = (typeof PROMO_VIDEOS)[keyof typeof PROMO_VIDEOS]

interface PromoVideoProps {
  name: PromoVideoName
  label: string
  className?: string
  /** Show the mute/unmute toggle (clips have narration/music). */
  soundToggle?: boolean
}

/**
 * Muted, looping clip that only loads and plays while on screen, and stays
 * still for users who prefer reduced motion (they can tap to play).
 */
export default function PromoVideo({ name, label, className = '', soundToggle = true }: PromoVideoProps) {
  const ref = useRef<HTMLVideoElement>(null)
  const [muted, setMuted] = useState(true)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (video.preload !== 'auto') video.preload = 'auto'
          if (!reduceMotion) video.play().catch(() => {})
        } else {
          video.pause()
        }
      },
      { threshold: 0.35 },
    )
    io.observe(video)
    return () => io.disconnect()
  }, [])

  const toggleSound = () => {
    const video = ref.current
    if (!video) return
    video.muted = !video.muted
    setMuted(video.muted)
    if (video.paused) video.play().catch(() => {})
  }

  return (
    <div className={`relative overflow-hidden bg-black ${className}`}>
      <video
        ref={ref}
        className="h-full w-full object-cover"
        src={`/videos/web/${name}.mp4`}
        poster={`/videos/web/${name}.jpg`}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        onClick={toggleSound}
      />
      {soundToggle && (
        <button
          type="button"
          onClick={toggleSound}
          aria-label={muted ? `Unmute ${label}` : `Mute ${label}`}
          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-black/80"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          {muted ? 'Sound on' : 'Mute'}
        </button>
      )}
    </div>
  )
}

interface PromoVideoBannerProps {
  name: PromoVideoName
  /** localStorage key; once dismissed the banner stays hidden. */
  storageKey: string
  eyebrow: string
  title: string
  body: string
  className?: string
}

/** In-app dismissible "watch how it works" card: video left, copy right. */
export function PromoVideoBanner({ name, storageKey, eyebrow, title, body, className = '' }: PromoVideoBannerProps) {
  const key = `hubnovo:promo-dismissed:${storageKey}`
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    setHidden(window.localStorage.getItem(key) === '1')
  }, [key])

  if (hidden) return null

  const dismiss = () => {
    window.localStorage.setItem(key, '1')
    setHidden(true)
  }

  return (
    <section
      className={`relative grid overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] ${className}`}
    >
      <PromoVideo name={name} label={title} className="aspect-video sm:aspect-auto sm:min-h-[200px]" />
      <div className="flex flex-col justify-center gap-2 p-5 pr-12 sm:p-6 sm:pr-12">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">{eyebrow}</p>
        <h2 className="text-lg font-extrabold leading-tight text-foreground sm:text-xl">{title}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss video"
        className="absolute right-3 top-3 rounded-full bg-muted/80 p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </section>
  )
}
