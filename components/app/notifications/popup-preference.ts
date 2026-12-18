import { useSyncExternalStore } from 'react'

/*
 * Whether new notifications pop up while the app is open. Kept per device in
 * localStorage, like the browser's own notification permission: pop-ups suit
 * a laptop at work and may not suit a shared phone. On unless turned off.
 * Other tabs pick a change up through the `storage` event.
 */

const KEY = 'hubnovo:notification-popups'
const CHANGE_EVENT = 'hubnovo:notification-popups-change'

export function popupsEnabled(): boolean
{
    try
    {
        return localStorage.getItem(KEY) !== 'off'
    }
    catch
    {
        return true // storage blocked (private mode, policy): keep the default
    }
}

export function setPopupsEnabled(enabled: boolean): void
{
    try
    {
        if (enabled) localStorage.removeItem(KEY)
        else localStorage.setItem(KEY, 'off')
    }
    catch { /* storage blocked: the switch can't stick on this device */ }
    window.dispatchEvent(new Event(CHANGE_EVENT))
}

function subscribe(onChange: () => void): () => void
{
    const onStorage = (event: StorageEvent) =>
    {
        if (event.key === KEY || event.key === null) onChange()
    }
    window.addEventListener(CHANGE_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () =>
    {
        window.removeEventListener(CHANGE_EVENT, onChange)
        window.removeEventListener('storage', onStorage)
    }
}

export function usePopupsEnabled(): boolean
{
    return useSyncExternalStore(subscribe, popupsEnabled, () => true)
}
