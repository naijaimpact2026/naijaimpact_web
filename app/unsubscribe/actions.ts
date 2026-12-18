'use server'

import { redirect } from 'next/navigation'
import { setNotificationEmails, verifyUnsubscribeToken } from '@/lib/email/unsubscribe'

// The buttons on /unsubscribe. No session needed: the signed link in the
// form is the authorisation, and it only ever covers its own user.

async function apply(formData: FormData, enabled: boolean): Promise<never>
{
    const userId = formData.get('u')
    const token = formData.get('t')
    if (!verifyUnsubscribeToken(userId, token)) redirect('/unsubscribe')

    const ok = await setNotificationEmails(userId, enabled)
    const status = ok ? (enabled ? 'on' : 'off') : 'error'
    redirect(`/unsubscribe?${new URLSearchParams({ u: userId, t: token as string, status })}`)
}

export async function unsubscribeFromEmails(formData: FormData): Promise<void>
{
    await apply(formData, false)
}

export async function resubscribeToEmails(formData: FormData): Promise<void>
{
    await apply(formData, true)
}
