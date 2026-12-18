import { createHmac, timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { absoluteUrl } from './layout'

/*
 * Unsubscribe links for notification emails.
 *
 * Each link carries the recipient's user id and an HMAC of it, so it turns
 * email off for that one user and can't be forged or edited to target
 * someone else. Links don't expire: an unsubscribe link in an old email
 * should still work.
 *
 *   List-Unsubscribe header  → POST /api/notifications/unsubscribe (RFC 8058
 *                              one-click: Gmail, Apple Mail and Outlook show
 *                              an "Unsubscribe" button next to the sender)
 *   "Unsubscribe" in footer  → /unsubscribe, which asks before changing
 *                              anything (mail scanners open links)
 *
 * The key is derived from NOTIFICATION_EMAIL_SECRET, which sending already
 * needs. Changing that secret breaks the links in emails already sent;
 * recipients can still turn email off in Settings.
 */

function signingKey(): Buffer | null
{
    const secret = process.env.NOTIFICATION_EMAIL_SECRET
    if (!secret || secret.length < 32) return null
    return createHmac('sha256', secret).update('hubnovo/unsubscribe/v1').digest()
}

function tokenFor(userId: string): string | null
{
    const key = signingKey()
    return key ? createHmac('sha256', key).update(userId).digest('base64url') : null
}

/** True if `token` was issued for `userId`. */
export function verifyUnsubscribeToken(userId: unknown, token: unknown): userId is string
{
    if (typeof userId !== 'string' || typeof token !== 'string') return false
    if (userId.length === 0 || userId.length > 64 || token.length > 64) return false
    const expected = tokenFor(userId)
    if (!expected) return false
    const given = Buffer.from(token)
    const wanted = Buffer.from(expected)
    return given.length === wanted.length && timingSafeEqual(given, wanted)
}

function linkQuery(userId: string): string | null
{
    const token = tokenFor(userId)
    return token ? new URLSearchParams({ u: userId, t: token }).toString() : null
}

/** The page that asks before turning email off; null if the secret isn't set. */
export function unsubscribePageUrl(userId: string): string | null
{
    const query = linkQuery(userId)
    return query ? absoluteUrl(`/unsubscribe?${query}`) : null
}

/** The RFC 8058 one-click endpoint for the List-Unsubscribe header; null if the secret isn't set. */
export function oneClickUnsubscribeUrl(userId: string): string | null
{
    const query = linkQuery(userId)
    return query ? absoluteUrl(`/api/notifications/unsubscribe?${query}`) : null
}

/** Turns notification emails on or off for a user. Returns false if the update failed. */
export async function setNotificationEmails(userId: string, enabled: boolean): Promise<boolean>
{
    const { error } = await createServiceClient()
        .from('users')
        .update({ notifications_email: enabled, updated_at: new Date().toISOString() })
        .eq('id', userId)
    if (error) console.error('[unsubscribe] could not update notifications_email:', error.message)
    return !error
}
