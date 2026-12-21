'use client'

import { useState } from 'react'
import PromoVideo, { type PromoVideoName } from '@/components/promo/PromoVideo'

const tabs: { id: string; label: string; video: PromoVideoName; title: string; body: string }[] = [
  {
    id: 'jobs',
    label: 'Jobs & Gigs',
    video: 'jobs-gigs',
    title: 'Jobs, gigs and freelance work.',
    body: 'Browse vacancies, pick up gigs and build a career, all from one profile.',
  },
  {
    id: 'learn',
    label: 'Learn',
    video: 'learn',
    title: 'Begin something new.',
    body: 'Short, practical courses you can take on your phone at your own pace.',
  },
  {
    id: 'chat',
    label: 'Chat',
    video: 'chat',
    title: 'The right conversation, at the right time.',
    body: 'Message people and groups directly, share media and stay connected.',
  },
  {
    id: 'launchpad',
    label: 'Business Launchpad',
    video: 'business-launchpad',
    title: 'Turn your idea into a business.',
    body: 'Raise funds, find backers and get the tools to launch.',
  },
  {
    id: 'live',
    label: 'NovoLive',
    video: 'novolive',
    title: 'Your world. Live.',
    body: 'Go live as a musician, educator or entertainer: free public streams or paid workshops.',
  },
]

export default function VideoTour() {
  const [active, setActive] = useState(tabs[0].id)
  const tab = tabs.find((t) => t.id === active) ?? tabs[0]

  return (
    <section id="tour" className="scroll-mt-20 bg-mist py-24 lg:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand">See it in action</p>
        <h2 className="mt-4 max-w-2xl text-balance font-display text-4xl font-bold leading-[1.08] tracking-[-0.025em] text-ink sm:text-5xl">
          Take a quick tour.
        </h2>

        <div role="tablist" aria-label="Product tour" className="mt-10 flex gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={t.id === active}
              onClick={() => setActive(t.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                t.id === active ? 'bg-brand text-white' : 'bg-white text-ink-soft ring-1 ring-ink/10 hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-6 grid items-center gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
          {/* key forces a fresh element so the new clip loads and plays */}
          <PromoVideo key={tab.video} name={tab.video} label={tab.title} className="aspect-video rounded-3xl ring-1 ring-ink/5" />
          <div role="tabpanel">
            <h3 className="text-balance font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-ink sm:text-3xl">
              {tab.title}
            </h3>
            <p className="mt-3 text-lg leading-relaxed text-ink-soft">{tab.body}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
