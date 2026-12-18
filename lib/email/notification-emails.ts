import { createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { preferenceFor } from '@/lib/notifications/preferences'
import { absoluteUrl, renderEmailHtml, renderEmailText, type EmailLayout } from './layout'
import { notificationEmailContent } from './notification-content'
import { emailConfigured, isDeliverableAddress, sendEmail, sendEmailBatch, type EmailMessage } from './resend'
import { oneClickUnsubscribeUrl, unsubscribePageUrl } from './unsubscribe'

/*
 * Every row inserted into public.notifications is also sent by email.
 *
 *   1. A trigger on public.notifications (migration 20261215100000) posts the
 *      new ids to /api/notifications/email, once per INSERT statement.
 *   2. deliverNotificationEmails() claims the rows (pending → sending), skips
 *      the ones the user turned off (all email, or that topic) or that have
 *      no email address, sends the
 *      rest through Resend in batches of 100, and records the result:
 *        sent      delivered to Resend
 *        skipped   not sent on purpose (email_error says why)
 *        pending   temporary failure (rate limit, Resend down); retried
 *        failed    Resend refused it, or it kept failing for 3 days
 *   3. The daily cron /api/cron/notification-emails retries what is still
 *      pending and rescues rows stuck in 'sending'.
 *
 * Claiming only moves rows that are 'pending', so a row is sent at most once
 * however many calls race for it.
 */

type Db = ReturnType<typeof createServiceClient>

const BATCH_SIZE = 100
const MAX_IDS = 1000
const GIVE_UP_MS = 3 * 24 * 60 * 60 * 1000
const STUCK_MS = 15 * 60 * 1000
const MAX_WAIT_MS = 5_000

interface NotificationRow {
  id: string
  user_id: string
  actor_id: string | null
  type: string
  title: string | null
  body: string | null
  data: Record<string, unknown> | null
  reference_id: string | null
  created_at: string
}

interface UserRow {
  id: string
  email: string | null
  display_name: string | null
  username: string | null
  fullname: string | null
  notifications_follows: boolean | null
  notifications_reactions: boolean | null
  notifications_comments: boolean | null
  notifications_mentions: boolean | null
  notifications_email: boolean | null
}

export interface DeliverySummary {
  claimed: number
  sent: number
  skipped: number
  retry: number
  failed: number
  note?: string
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function nameOf(user: Pick<UserRow, 'display_name' | 'username' | 'fullname'> | undefined): string | null {
  return user?.display_name?.trim() || user?.fullname?.trim() || user?.username?.trim() || null
}

function firstName(user: UserRow): string | null {
  const name = user.display_name?.trim() || user.fullname?.trim()
  return name ? name.split(/\s+/)[0] : null
}

async function mark(db: Db, ids: string[], status: 'sent' | 'skipped' | 'pending' | 'failed', error: string | null) {
  for (let i = 0; i < ids.length; i += 200) {
    const { error: dbError } = await db
      .from('notifications')
      .update({ email_status: status, email_at: new Date().toISOString(), email_error: error?.slice(0, 500) ?? null })
      .in('id', ids.slice(i, i + 200))
      .eq('email_status', 'sending')
    if (dbError) console.error('[notification-email] could not record status:', dbError.message)
  }
}

// In chunks of 200 like mark() and loadUsers(): the ids go in the request URL,
// and 500–1000 UUIDs make it too long for the API gateway.
async function claim(db: Db, ids: string[]): Promise<NotificationRow[]> {
  const claimed: NotificationRow[] = []
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from('notifications')
      .update({ email_status: 'sending', email_at: new Date().toISOString() })
      .in('id', ids.slice(i, i + 200))
      .eq('email_status', 'pending')
      .select('id, user_id, actor_id, type, title, body, data, reference_id, created_at')
    if (error) console.error('[notification-email] claim failed:', error.message)
    else claimed.push(...((data ?? []) as NotificationRow[]))
  }
  return claimed
}

async function loadUsers(db: Db, ids: string[], columns: string): Promise<Map<string, UserRow>> {
  const map = new Map<string, UserRow>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from('users').select(columns).in('id', ids.slice(i, i + 200))
    if (error) throw new Error(`users lookup failed: ${error.message}`)
    for (const row of (data ?? []) as unknown as UserRow[]) map.set(row.id, row)
  }
  return map
}

function buildMessage(n: NotificationRow, user: UserRow, actor: UserRow | undefined): EmailMessage {
  const content = notificationEmailContent({
    type: n.type,
    title: n.title,
    body: n.body,
    data: n.data,
    reference_id: n.reference_id,
    actorName: nameOf(actor),
    actorUsername: actor?.username ?? null,
  })
  const first = firstName(user)
  const unsubscribe = unsubscribePageUrl(user.id)
  const oneClick = oneClickUnsubscribeUrl(user.id)
  const layout: EmailLayout = {
    preheader: content.message,
    greeting: first ? `Hi ${first},` : 'Hi there,',
    heading: content.heading,
    message: content.message,
    button: { label: content.buttonLabel, url: absoluteUrl(content.path) },
    footer: 'You received this email because of activity on your Hubnovo account.',
    footerLinks: [
      { label: 'Notification settings', url: absoluteUrl('/app/settings?tab=notifications') },
      ...(unsubscribe ? [{ label: 'Unsubscribe', url: unsubscribe }] : []),
    ],
  }
  return {
    to: user.email!.trim(),
    subject: content.subject.slice(0, 150),
    html: renderEmailHtml(layout),
    text: renderEmailText(layout),
    // One-click unsubscribe (RFC 8058): mail apps show an "Unsubscribe" button
    // next to the sender, which is better for us than a spam report.
    headers: oneClick
      ? { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
      : undefined,
    tags: [{ name: 'category', value: 'notification' }, { name: 'type', value: n.type.replace(/[^A-Za-z0-9_-]/g, '_') }],
  }
}

/** Sends one chunk; returns which ids were sent, need a retry, or failed for good. */
async function sendChunk(
  chunk: { id: string; message: EmailMessage }[],
  deadline: number,
): Promise<{ sent: string[]; retry: string[]; failed: { id: string; error: string }[]; retryError: string | null }> {
  const key = `notif-${createHash('sha256').update(chunk.map((c) => c.id).join(',')).digest('hex').slice(0, 40)}`

  let result = await sendEmailBatch(chunk.map((c) => c.message), key)
  if (!result.ok && result.status === 429 && Date.now() + MAX_WAIT_MS < deadline) {
    await sleep(Math.min(result.retryAfterMs ?? 1000, MAX_WAIT_MS))
    result = await sendEmailBatch(chunk.map((c) => c.message), key)
  }
  if (result.ok) return { sent: chunk.map((c) => c.id), retry: [], failed: [], retryError: null }

  const temporary = result.status === 0 || result.status === 429 || result.status >= 500
  if (temporary) return { sent: [], retry: chunk.map((c) => c.id), failed: [], retryError: result.error }

  // Resend refused the batch (one bad address fails all of it): send one by one
  // to find which ones it accepts.
  const out = { sent: [] as string[], retry: [] as string[], failed: [] as { id: string; error: string }[], retryError: result.error }
  for (const c of chunk) {
    if (Date.now() + 2_000 > deadline) {
      out.retry.push(c.id)
      continue
    }
    const one = await sendEmail(c.message, `notif-${c.id}`)
    if (one.ok) out.sent.push(c.id)
    else if (one.status === 0 || one.status === 429 || one.status >= 500) {
      out.retry.push(c.id)
      out.retryError = one.error
    } else out.failed.push({ id: c.id, error: one.error })
    await sleep(550) // Resend's default limit is 2 requests a second
  }
  return out
}

/**
 * Email the given notifications. Ids that are not pending (already sent,
 * skipped, or claimed by another call) are ignored.
 * @param deadline epoch ms to stop by; unsent rows go back to pending.
 */
export async function deliverNotificationEmails(ids: string[], deadline = Date.now() + 50_000): Promise<DeliverySummary> {
  const summary: DeliverySummary = { claimed: 0, sent: 0, skipped: 0, retry: 0, failed: 0 }
  const unique = [...new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))].slice(0, MAX_IDS)
  if (unique.length === 0) return summary
  if (!emailConfigured()) return { ...summary, note: 'RESEND_API_KEY is not set; rows left pending' }

  const db = createServiceClient()
  const rows = await claim(db, unique)
  summary.claimed = rows.length
  if (rows.length === 0) return summary

  try {
    const recipients = await loadUsers(
      db,
      [...new Set(rows.map((r) => r.user_id))],
      'id, email, display_name, username, fullname, notifications_email, notifications_follows, notifications_reactions, notifications_comments, notifications_mentions',
    )
    const actorIds = [...new Set(rows.map((r) => r.actor_id).filter((id): id is string => !!id))]
    const actors = actorIds.length ? await loadUsers(db, actorIds, 'id, display_name, username, fullname') : new Map()

    const skipped = new Map<string, string[]>()
    const skip = (id: string, reason: string) => skipped.set(reason, [...(skipped.get(reason) ?? []), id])
    const outgoing: { id: string; message: EmailMessage }[] = []

    for (const n of rows) {
      const user = recipients.get(n.user_id)
      if (!user) { skip(n.id, 'recipient not found'); continue }
      if (user.notifications_email === false) { skip(n.id, 'email turned off (notifications_email)'); continue }
      if (!isDeliverableAddress(user.email)) { skip(n.id, 'no valid email address'); continue }
      const pref = preferenceFor(n.type)
      if (pref && user[pref] === false) { skip(n.id, `turned off (${pref})`); continue }
      try {
        outgoing.push({ id: n.id, message: buildMessage(n, user, n.actor_id ? actors.get(n.actor_id) : undefined) })
      } catch (err) {
        skip(n.id, `could not build email: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    for (const [reason, list] of skipped) {
      await mark(db, list, 'skipped', reason)
      summary.skipped += list.length
    }

    const tooOld = new Set(rows.filter((r) => Date.now() - new Date(r.created_at).getTime() > GIVE_UP_MS).map((r) => r.id))

    for (let i = 0; i < outgoing.length; i += BATCH_SIZE) {
      const chunk = outgoing.slice(i, i + BATCH_SIZE)
      if (Date.now() + 3_000 > deadline) {
        await mark(db, chunk.map((c) => c.id), 'pending', 'out of time; will retry')
        summary.retry += chunk.length
        continue
      }
      const res = await sendChunk(chunk, deadline)
      await mark(db, res.sent, 'sent', null)
      summary.sent += res.sent.length
      for (const f of res.failed) await mark(db, [f.id], 'failed', f.error)
      summary.failed += res.failed.length

      const giveUp = res.retry.filter((id) => tooOld.has(id))
      const again = res.retry.filter((id) => !tooOld.has(id))
      await mark(db, giveUp, 'failed', res.retryError)
      await mark(db, again, 'pending', res.retryError)
      summary.failed += giveUp.length
      summary.retry += again.length
      if (res.retryError) console.error('[notification-email] send problem:', res.retryError)
    }
  } catch (err) {
    // Release everything still claimed so the cron can retry it.
    console.error('[notification-email] delivery failed:', err)
    const stillClaimed = rows.map((r) => r.id)
    await mark(db, stillClaimed, 'pending', err instanceof Error ? err.message : String(err))
    summary.note = 'delivery failed; rows released for retry'
  }

  return summary
}

/** Cron: retry pending emails from the last 3 days and rescue rows stuck in 'sending'. */
export async function retryPendingNotificationEmails(deadline = Date.now() + 50_000): Promise<DeliverySummary & { rescued: number; expired: number }> {
  const db = createServiceClient()
  const now = Date.now()

  const { data: rescued } = await db
    .from('notifications')
    .update({ email_status: 'pending', email_error: 'stuck while sending; retried' })
    .eq('email_status', 'sending')
    .lt('email_at', new Date(now - STUCK_MS).toISOString())
    .select('id')

  const { data: expired } = await db
    .from('notifications')
    .update({ email_status: 'failed', email_at: new Date(now).toISOString(), email_error: 'not delivered within 3 days' })
    .eq('email_status', 'pending')
    .lt('created_at', new Date(now - GIVE_UP_MS).toISOString())
    .select('id')

  const { data: pending, error } = await db
    .from('notifications')
    .select('id')
    .eq('email_status', 'pending')
    .order('created_at', { ascending: true })
    .limit(MAX_IDS)
  if (error) throw new Error(`pending lookup failed: ${error.message}`)

  const summary = await deliverNotificationEmails((pending ?? []).map((r) => r.id as string), deadline)
  return { ...summary, rescued: rescued?.length ?? 0, expired: expired?.length ?? 0 }
}
