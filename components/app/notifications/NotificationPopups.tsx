'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowRight, Bell, X } from 'lucide-react'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useUnreadCount } from '@/components/app/UnreadCountContext'
import { markNotificationRead } from '@/lib/actions/notifications'

import {
    actorDisplayName,
    notificationConfig,
    notificationDestination,
    notificationText,
} from './notification-display'
import {
    clearPopups,
    dismissMore,
    dismissPopup,
    getServerSnapshot,
    getSnapshot,
    subscribe,
    type PopupItem,
} from './popup-store'

/*
 * The stack of pop-ups under the top bar (top-right on larger screens, full
 * width on phones). NotificationListener decides what pops up; this only
 * shows it. A pop-up stays SHOW_MS of time actually on screen: hovering,
 * focusing it or switching to another tab stops the clock, so nothing
 * disappears unseen.
 */

const SHOW_MS = 6_000
const MORE_MS = 8_000

function subscribeVisibility(onChange: () => void): () => void
{
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
}

function useDocumentHidden(): boolean
{
    return useSyncExternalStore(subscribeVisibility, () => document.visibilityState === 'hidden', () => false)
}

/** Calls onDone after `ms` of un-paused time. A new restartKey starts the clock again. */
function useDismissTimer(ms: number, paused: boolean, onDone: () => void, restartKey?: unknown): void
{
    const remaining = useRef(ms)
    const done = useRef(onDone)

    useEffect(() =>
    {
        done.current = onDone
    })

    // Declared before the timer effect: on a restart, the old timer's cleanup
    // runs first, then this resets the clock, then the new timer starts.
    useEffect(() =>
    {
        remaining.current = ms
    }, [ms, restartKey])

    useEffect(() =>
    {
        if (paused) return
        const startedAt = Date.now()
        const timer = setTimeout(() => done.current(), Math.max(remaining.current, 0))
        return () =>
        {
            clearTimeout(timer)
            remaining.current -= Date.now() - startedAt
        }
    }, [paused, restartKey])
}

/** True one frame after mount, so the enter transition has a start state to animate from. */
function useEntered(): boolean
{
    const [entered, setEntered] = useState(false)
    useEffect(() =>
    {
        const frame = requestAnimationFrame(() => setEntered(true))
        return () => cancelAnimationFrame(frame)
    }, [])
    return entered
}

function initials(name: string | null): string
{
    if (!name) return '?'
    return name.split(/\s+/).map((part) => part[0]).join('').toUpperCase().slice(0, 2)
}

const cardShell =
    'pointer-events-auto relative rounded-xl border border-border bg-card text-card-foreground shadow-lg ' +
    'transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none'

const closeButton =
    'absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground ' +
    'transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'

function PopupCard({ item }: { item: PopupItem })
{
    const router = useRouter()
    const { setNotificationCount } = useUnreadCount()
    const hidden = useDocumentHidden()
    const entered = useEntered()
    const [hovered, setHovered] = useState(false)
    const [focused, setFocused] = useState(false)

    const notification = item.notification
    const id = notification.id

    useDismissTimer(SHOW_MS, hovered || focused || hidden || item.leaving, () => dismissPopup(id))

    const { Icon, colour, iconBackground } = notificationConfig(notification.type)
    const { headline, message } = notificationText(notification)
    const destination = notificationDestination(notification)
    const href = destination.href ?? '/app/notifications'
    const actionLabel = destination.href ? destination.label : 'View notifications'
    const name = actorDisplayName(notification)
    const avatarUrl = notification.actor?.avatar_url

    function open()
    {
        dismissPopup(id)
        if (!notification.read)
        {
            setNotificationCount((count) => Math.max(0, count - 1))
            markNotificationRead(id).catch(() => { /* stays unread in the list; harmless */ })
        }
        router.push(href)
    }

    const shown = entered && !item.leaving

    return (
        <div
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(event) =>
            {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
            }}
            onKeyDown={(event) =>
            {
                if (event.key === 'Escape') dismissPopup(id)
            }}
            className={`${cardShell} ${shown ? 'translate-x-0 translate-y-0 opacity-100' : item.leaving ? 'translate-x-4 opacity-0' : '-translate-y-2 opacity-0'}`}
        >
            <button
                type="button"
                onClick={open}
                className="flex w-full items-start gap-3 rounded-xl p-3.5 pr-11 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
                <span className="relative mt-0.5 shrink-0">
                    {avatarUrl ? (
                        <>
                            <Avatar className="h-10 w-10">
                                <AvatarImage src={avatarUrl} alt="" />
                                <AvatarFallback className="bg-primary/15 text-xs font-bold text-primary">
                                    {initials(name)}
                                </AvatarFallback>
                            </Avatar>
                            <span
                                className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-card ${iconBackground} ${colour}`}
                            >
                                <Icon className="h-3 w-3" aria-hidden="true" />
                            </span>
                        </>
                    ) : (
                        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconBackground} ${colour}`}>
                            <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                    )}
                </span>

                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">{headline}</span>
                    <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted-foreground">{message}</span>
                    <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                        {actionLabel}
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                </span>
            </button>

            <button type="button" onClick={() => dismissPopup(id)} aria-label="Dismiss notification" className={closeButton}>
                <X className="h-3.5 w-3.5" />
            </button>
        </div>
    )
}

function MoreCard({ count }: { count: number })
{
    const router = useRouter()
    const hidden = useDocumentHidden()
    const entered = useEntered()
    const [hovered, setHovered] = useState(false)

    // Each new arrival restarts the clock.
    useDismissTimer(MORE_MS, hovered || hidden, dismissMore, count)

    return (
        <div
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`${cardShell} ${entered ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'}`}
        >
            <button
                type="button"
                onClick={() =>
                {
                    dismissMore()
                    router.push('/app/notifications')
                }}
                className="flex w-full items-center gap-3 rounded-xl p-3 pr-11 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Bell className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium text-foreground">
                    {count} more new notification{count === 1 ? '' : 's'}
                </span>
                <span className="shrink-0 text-xs font-semibold text-primary">View all</span>
            </button>

            <button type="button" onClick={dismissMore} aria-label="Dismiss" className={closeButton}>
                <X className="h-3.5 w-3.5" />
            </button>
        </div>
    )
}

export default function NotificationPopups()
{
    const { items, more } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
    const pathname = usePathname()

    // The full list shows everything, so opening it clears the stack.
    useEffect(() =>
    {
        if (pathname === '/app/notifications') clearPopups()
    }, [pathname])

    return (
        <div
            aria-live="polite"
            aria-label="New notifications"
            className="pointer-events-none fixed inset-x-3 top-[4.75rem] z-[60] flex flex-col gap-2 sm:inset-x-auto sm:right-6 sm:w-[380px]"
        >
            {items.map((item) => (
                <PopupCard key={item.notification.id} item={item} />
            ))}
            {more > 0 && <MoreCard count={more} />}
        </div>
    )
}
