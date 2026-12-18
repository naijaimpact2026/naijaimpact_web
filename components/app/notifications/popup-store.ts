import type { NotificationWithActor } from '@/lib/types'

/*
 * Pop-ups for notifications that arrive while the app is open.
 *
 * A module-level store (like components/toast) so NotificationListener can
 * add to it from its realtime callback, and NotificationPopups renders it
 * with useSyncExternalStore. Every change replaces `state`, so the snapshot
 * is a new object exactly when something changed.
 *
 * At most MAX_VISIBLE pop-ups show at once. What arrives while they are full
 * is only counted, and one card ("4 more new notifications") links to the
 * list: a burst of 50 reactions is one card, not 50.
 */

export const MAX_VISIBLE = 3
/** How long a dismissed pop-up keeps rendering so it can animate out. */
export const EXIT_MS = 200

export interface PopupItem
{
    notification: NotificationWithActor
    leaving: boolean
}

export interface PopupState
{
    items: PopupItem[]
    /** Arrivals that didn't fit, shown as one summary card. */
    more: number
}

const EMPTY: PopupState = { items: [], more: 0 }

let state: PopupState = EMPTY
const listeners = new Set<() => void>()

function update(next: PopupState)
{
    state = next
    listeners.forEach((listener) => listener())
}

/** True when another arrival would only be counted, so the caller needn't fetch it. */
export function popupsFull(): boolean
{
    return state.items.filter((item) => !item.leaving).length >= MAX_VISIBLE
}

export function countMore(): void
{
    update({ ...state, more: state.more + 1 })
}

/** Newest first. Ignores a notification that is already showing. */
export function showPopup(notification: NotificationWithActor): void
{
    if (state.items.some((item) => item.notification.id === notification.id)) return
    if (popupsFull())
    {
        countMore()
        return
    }
    update({ ...state, items: [{ notification, leaving: false }, ...state.items] })
}

export function dismissPopup(id: string): void
{
    if (!state.items.some((item) => item.notification.id === id && !item.leaving)) return

    update({
        ...state,
        items: state.items.map((item) => (item.notification.id === id ? { ...item, leaving: true } : item)),
    })
    setTimeout(() =>
    {
        update({ ...state, items: state.items.filter((item) => item.notification.id !== id) })
    }, EXIT_MS)
}

export function dismissMore(): void
{
    if (state.more > 0) update({ ...state, more: 0 })
}

export function clearPopups(): void
{
    if (state !== EMPTY) update(EMPTY)
}

export function subscribe(listener: () => void): () => void
{
    listeners.add(listener)
    return () => listeners.delete(listener)
}

export function getSnapshot(): PopupState
{
    return state
}

export function getServerSnapshot(): PopupState
{
    return EMPTY
}
