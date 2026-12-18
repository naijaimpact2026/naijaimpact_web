import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/lib/supabase/auth'

import {
    fetchNotificationsPage,
    getNotificationStats,
} from '@/lib/actions/notifications'

import NotificationsClient from '@/components/app/notifications/NotificationsClient'
import NotificationPreferences from '@/components/app/notifications/NotificationPreferences'
import NotificationSummary from '@/components/app/notifications/NotificationSummary'

export const dynamic = 'force-dynamic'

export default async function NotificationsPage({
    searchParams,
}: {
    searchParams: Promise<{ preferences?: string }>
}) {
    const [{ authUser, profile }, { preferences: preferencesParam }] =
        await Promise.all([getCurrentUser(), searchParams])

    if (!authUser) {
        redirect('/auth/login')
    }

    const [
        { notifications, nextCursor },
        stats,
    ] = await Promise.all([
        fetchNotificationsPage(),
        getNotificationStats(),
    ])

    const preferences = {
        notifications_follows:
            profile?.notifications_follows ?? true,

        notifications_reactions:
            profile?.notifications_reactions ?? true,

        notifications_comments:
            profile?.notifications_comments ?? true,

        notifications_mentions:
            profile?.notifications_mentions ?? true,
    }

    return (
        <div className="min-h-screen bg-background">
            {/* ── Page Header ── */}
            <div className="sticky top-0 z-20 border-b border-border bg-background/90 px-4 py-4 backdrop-blur-sm sm:px-6">
                <div className="mx-auto max-w-6xl">
                    <h1 className="text-xl font-bold text-foreground">
                        Notifications
                    </h1>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Stay updated with what&apos;s happening across your
                        account.
                    </p>
                </div>
            </div>

            {/* ── Main Content ── */}
            <div className="mx-auto max-w-6xl px-0 py-6 sm:px-6">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">

                    {/* ── Notifications ── */}
                    <main className="min-w-0 overflow-hidden rounded-xl border border-border bg-background shadow-sm">
                        <NotificationsClient
                            initialNotifications={notifications}
                            initialCursor={nextCursor}
                            initialUnreadCount={stats.unread}
                            notificationPreferences={preferences}
                        />
                    </main>

                    {/* ── Sidebar ── */}
                    {/* Shown on phones too: the preferences panel opens there as an
                        overlay (it renders nothing until opened). The cards below
                        are desktop-only. */}
                    <aside className="space-y-4">

                        {/* Notification Preferences */}
                        <div id="notification-preferences-card">
                            <NotificationPreferences
                                preferences={preferences}
                                emailEnabled={
                                    profile?.notifications_email ?? true
                                }
                                email={profile?.email ?? null}
                                initiallyOpen={
                                    preferencesParam === 'open'
                                }
                            />
                        </div>

                        {/* Unread Summary */}
                        <div className="hidden lg:block">
                            <NotificationSummary
                                total={stats.total}
                                unread={stats.unread}
                            />
                        </div>

                        {/* Info */}
                        <div className="hidden rounded-xl border border-border bg-background p-5 shadow-sm lg:block">
                            <h2 className="text-sm font-semibold text-foreground">
                                Stay informed
                            </h2>

                            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                                Your notifications keep you updated about
                                follows, reactions, comments, mentions, Ajo
                                activity, loans and more. New ones pop up
                                while you use Hubnovo, and we email them to
                                you too unless you turn email off.
                            </p>
                        </div>
                    </aside>
                </div>
            </div>
        </div>
    )
}
