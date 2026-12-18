'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { triggerHaptic } from '@/lib/haptics'
import { preferenceFor, type TopicPreferences } from '@/lib/notifications/preferences'
import type { NotificationWithActor } from '@/lib/types'
import { useUnreadCount } from './UnreadCountContext'
import { popupsEnabled } from './notifications/popup-preference'
import { clearPopups, countMore, popupsFull, showPopup } from './notifications/popup-store'

interface NotificationListenerProps
{
    userId: string
    initialUnreadCount: number
    /** The user's topic switches: a topic they turned off doesn't pop up. */
    topics: TopicPreferences
}

// The realtime payload has no actor, so a pop-up fetches the row with it.
const POPUP_COLUMNS = `
    id, user_id, actor_id, type, reference_id, read, created_at, title, body, data,
    actor:users!notifications_actor_id_fkey ( username, display_name, avatar_url )
`

export default function NotificationListener({
    userId,
    initialUnreadCount,
    topics,
}: NotificationListenerProps)
{
    const { setNotificationCount } = useUnreadCount()
    const pathname = usePathname()

    // Read inside the realtime callback, which is set up once per user.
    const pathnameRef = useRef(pathname)
    const topicsRef = useRef(topics)
    useEffect(() =>
    {
        pathnameRef.current = pathname
        topicsRef.current = topics
    })

    // Sync the initial server-fetched unread count into context on mount
    useEffect(() =>
    {
        setNotificationCount(initialUnreadCount)
    }, [initialUnreadCount, setNotificationCount])

    // Subscribe to realtime inserts filtered by user_id
    useEffect(() =>
    {
        if (!userId) return

        const supabase = createClient()
        let active = true

        const channel = supabase
            .channel(`notifications-listener-${userId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'notifications',
                    filter: `user_id=eq.${userId}`,
                },
                (payload) =>
                {
                    setNotificationCount((prev) => prev + 1)

                    const row = payload.new as { id?: string; type?: string; read?: boolean }
                    if (!row.id || row.read) return
                    if (!popupsEnabled()) return
                    // The notifications page lists new rows as they arrive.
                    if (pathnameRef.current === '/app/notifications') return
                    const topic = preferenceFor(row.type ?? '')
                    if (topic && topicsRef.current[topic] === false) return

                    if (popupsFull())
                    {
                        countMore()
                        return
                    }

                    supabase
                        .from('notifications')
                        .select(POPUP_COLUMNS)
                        .eq('id', row.id)
                        .maybeSingle()
                        .then(({ data, error }) =>
                        {
                            if (!active) return
                            if (error || !data)
                            {
                                if (error) console.error('[NotificationListener] pop-up fetch failed:', error.message)
                                return
                            }
                            showPopup(data as unknown as NotificationWithActor)
                            triggerHaptic('light')
                        })
                },
            )
            .subscribe()

        return () =>
        {
            active = false
            supabase.removeChannel(channel)
            // Signed out or switched account: don't leave the last user's pop-ups up.
            clearPopups()
        }
    }, [userId, setNotificationCount])

    return null
}
