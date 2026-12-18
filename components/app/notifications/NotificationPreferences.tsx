'use client'

import { useEffect, useState } from 'react'
import { Settings, X } from 'lucide-react'

import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/toast'
import { updateNotifications } from '@/lib/actions/profile'
import type { TopicPreference, TopicPreferences } from '@/lib/notifications/preferences'

import NotificationChannelSettings from './NotificationChannelSettings'

interface NotificationPreferencesProps {
    preferences: TopicPreferences
    /** users.notifications_email; missing means on. */
    emailEnabled: boolean
    email: string | null
    /** Open on load, e.g. from a link with ?preferences=open. */
    initiallyOpen?: boolean
}

const topics: { key: TopicPreference; label: string; description: string }[] = [
    {
        key: 'notifications_follows',
        label: 'New followers',
        description: 'When someone follows you',
    },
    {
        key: 'notifications_reactions',
        label: 'Post reactions',
        description: 'When someone reacts to your posts',
    },
    {
        key: 'notifications_comments',
        label: 'Comments',
        description: 'When someone comments on your posts',
    },
    {
        key: 'notifications_mentions',
        label: 'Mentions',
        description: 'When someone mentions you',
    },
]

export default function NotificationPreferences({
    preferences,
    emailEnabled,
    email,
    initiallyOpen = false,
}: NotificationPreferencesProps) {
    const [open, setOpen] = useState(initiallyOpen)
    const [prefs, setPrefs] = useState(preferences)
    const [saving, setSaving] = useState<TopicPreference | null>(null)

    useEffect(() => {
        const openPanel = () => setOpen(true)

        window.addEventListener(
            'open-notification-preferences',
            openPanel,
        )

        return () =>
            window.removeEventListener(
                'open-notification-preferences',
                openPanel,
            )
    }, [])

    const updatePreference = async (
        key: TopicPreference,
        checked: boolean,
    ) => {
        setPrefs((current) => ({ ...current, [key]: checked }))
        setSaving(key)

        try {
            const result = await updateNotifications({ [key]: checked })

            if (!result.success) {
                setPrefs((current) => ({ ...current, [key]: !checked }))
                toast.error(result.error)
            }
        } catch (error) {
            console.error(
                '[NotificationPreferences] update error:',
                error,
            )
            setPrefs((current) => ({ ...current, [key]: !checked }))
            toast.error('Could not save your preference. Please try again.')
        } finally {
            setSaving(null)
        }
    }

    if (!open) return null

    return (
        <>
            <div
                className="fixed inset-0 z-40 bg-black/20 lg:hidden"
                onClick={() => setOpen(false)}
            />

            <section className="fixed right-4 top-20 z-50 max-h-[calc(100dvh-6rem)] w-[min(380px,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-border bg-background shadow-xl lg:static lg:max-h-none lg:w-full lg:shadow-sm">
                <div className="flex items-start gap-3 border-b border-border p-4">
                    <Settings className="mt-0.5 h-5 w-5 shrink-0 text-foreground" />

                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-semibold text-foreground">
                            Notification Preferences
                        </h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Choose how and what you hear about.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setOpen(false)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label="Close"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="space-y-4 p-4">
                    <div className="space-y-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            How we reach you
                        </h3>
                        <NotificationChannelSettings
                            emailEnabled={emailEnabled}
                            email={email}
                        />
                    </div>

                    <div className="space-y-3 border-t border-border pt-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            What you hear about
                        </h3>

                        {topics.map((item) => (
                            <div
                                key={item.key}
                                className="flex items-center justify-between gap-4"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-foreground">
                                        {item.label}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {item.description}
                                    </p>
                                </div>

                                <Switch
                                    checked={prefs[item.key]}
                                    disabled={saving === item.key}
                                    onCheckedChange={(checked) =>
                                        updatePreference(item.key, checked)
                                    }
                                    aria-label={item.label}
                                />
                            </div>
                        ))}

                        <p className="text-xs text-muted-foreground">
                            Updates about payments, jobs and your account
                            always reach you in the app.
                        </p>
                    </div>
                </div>
            </section>
        </>
    )
}
