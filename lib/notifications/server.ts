import { createServiceClient } from '@/lib/supabase/service'

/*
 * Write in-app notifications from the server (bell, push trigger, email
 * trigger). Users can't insert notifications themselves, so this uses the
 * service client.
 *
 * public.notifications needs a valid `type` (enum notification_type), a
 * `category` (enum notification_category) and a `title`; a row missing any of
 * them is refused, and the whole insert with it. The types below mirror those
 * enums so a wrong value fails to compile instead of failing silently.
 *
 * Best-effort: never throws, so a failed notification never undoes the action
 * that caused it. Returns how many rows were written.
 */

export const NOTIFICATION_TYPES = [
  'post_reaction', 'post_comment', 'comment_reaction', 'new_follower', 'mention', 'post_share',
  'funding_contribution', 'funding_milestone', 'funding_ended',
  'course_published', 'course_enrollment', 'course_completed',
  'service_request', 'service_completed', 'service_review',
  'wallet_deposit', 'wallet_withdrawal', 'chat_message', 'system', 'welcome',
  'follow', 'reaction', 'comment',
  'ajo_contribution', 'ajo_payout', 'loan_approved', 'loan_overdue', 'goal_achieved', 'dispute_raised',
  'transaction_received', 'transaction_sent', 'transaction_payment_success', 'transaction_payment_failed', 'transaction_pending',
  'opportunity_funding', 'opportunity_job', 'opportunity_scholarship', 'opportunity_grant', 'opportunity_business', 'opportunity_deadline',
  'update_platform', 'update_feature', 'update_maintenance', 'update_policy', 'update_announcement',
  'artisan_job', 'competition',
] as const

export type ServerNotificationType = (typeof NOTIFICATION_TYPES)[number]

export type NotificationCategory = 'socials' | 'funds' | 'learn' | 'services' | 'system' | 'competition'

/** Enum reference_type; anything else goes in data. */
export type NotificationReferenceType = 'post' | 'comment' | 'user' | 'funding' | 'course' | 'service' | 'wallet' | 'chat'

export interface Notice {
  userId: string
  type: ServerNotificationType
  category: NotificationCategory
  title: string
  body?: string | null
  actorId?: string | null
  referenceId?: string | null
  referenceType?: NotificationReferenceType | null
  /** In-app path the notification opens (used for 'system' and other types without a fixed destination). */
  url?: string | null
  data?: Record<string, unknown> | null
}

const BATCH = 500
const TITLE_MAX = 120
const BODY_MAX = 300

export function toNotificationRow(n: Notice) {
  const title = n.title.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX)
  const body = n.body?.replace(/\s+/g, ' ').trim().slice(0, BODY_MAX) || null
  const data = n.url || n.data ? { ...(n.data ?? {}), ...(n.url ? { url: n.url } : {}) } : null
  return {
    user_id: n.userId,
    actor_id: n.actorId ?? null,
    type: n.type,
    category: n.category,
    title,
    body,
    reference_id: n.referenceId ?? null,
    reference_type: n.referenceType ?? null,
    data,
    read: false,
  }
}

export async function notify(notices: Notice | Notice[]): Promise<number> {
  const list = (Array.isArray(notices) ? notices : [notices]).filter((n) => !!n.userId && n.title.trim().length > 0)
  if (list.length === 0) return 0

  let written = 0
  try {
    const db = createServiceClient()
    for (let i = 0; i < list.length; i += BATCH) {
      const rows = list.slice(i, i + BATCH).map(toNotificationRow)
      const { error } = await db.from('notifications').insert(rows)
      if (error) console.error('[notify] insert failed:', error.message, { type: rows[0]?.type, count: rows.length })
      else written += rows.length
    }
  } catch (err) {
    console.error('[notify] failed:', err instanceof Error ? err.message : err)
  }
  return written
}
