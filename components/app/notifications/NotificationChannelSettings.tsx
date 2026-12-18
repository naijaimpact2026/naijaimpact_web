'use client'

import { useState } from 'react'
import { BellRing, Mail } from 'lucide-react'

import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/toast'
import { updateNotifications } from '@/lib/actions/profile'

import { setPopupsEnabled, usePopupsEnabled } from './popup-preference'

/*
 * The two ways notifications reach someone besides the list: pop-ups while
 * the app is open (this device only) and email (their account). Used on
 * Settings → Alerts and in the preferences panel on /app/notifications.
 */

interface NotificationChannelSettingsProps
{
    /** users.notifications_email; missing means on. */
    emailEnabled: boolean
    /** Where the emails go, shown so people know which inbox. */
    email: string | null
}

function ChannelRow({
    icon: Icon,
    label,
    description,
    checked,
    disabled,
    onCheckedChange,
}: {
    icon: React.ElementType
    label: string
    description: string
    checked: boolean
    disabled?: boolean
    onCheckedChange: (checked: boolean) => void
})
{
    return (
        <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-foreground">{label}</p>
                    <p className="break-words text-xs text-muted-foreground">{description}</p>
                </div>
            </div>
            <Switch
                checked={checked}
                disabled={disabled}
                onCheckedChange={onCheckedChange}
                aria-label={`${label} notifications`}
                className="mt-0.5"
            />
        </div>
    )
}

export default function NotificationChannelSettings({ emailEnabled, email }: NotificationChannelSettingsProps)
{
    const popupsOn = usePopupsEnabled()
    const [emailOn, setEmailOn] = useState(emailEnabled)
    const [savingEmail, setSavingEmail] = useState(false)

    async function handleEmail(checked: boolean)
    {
        setEmailOn(checked)
        setSavingEmail(true)
        try
        {
            const result = await updateNotifications({ notifications_email: checked })
            if (result.success)
            {
                toast.success(checked ? 'Notification emails turned on.' : 'Notification emails turned off.')
            }
            else
            {
                setEmailOn(!checked)
                toast.error(result.error)
            }
        }
        catch
        {
            setEmailOn(!checked)
            toast.error('Could not save your email setting. Please try again.')
        }
        finally
        {
            setSavingEmail(false)
        }
    }

    return (
        <div className="space-y-4">
            <ChannelRow
                icon={BellRing}
                label="Pop-ups"
                description="Show new notifications as they arrive while you use Hubnovo on this device."
                checked={popupsOn}
                onCheckedChange={setPopupsEnabled}
            />
            <ChannelRow
                icon={Mail}
                label="Email"
                description={email ? `Also send notifications to ${email}.` : 'Also send notifications to your email address.'}
                checked={emailOn}
                disabled={savingEmail}
                onCheckedChange={handleEmail}
            />
        </div>
    )
}
