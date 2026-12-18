import { NextRequest, NextResponse, after } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { deliverNotificationEmails } from '@/lib/email/notification-emails'

// Called by the database trigger on public.notifications (see
// lib/email/notification-emails.ts) with the ids of newly inserted rows.
// Answers at once and sends in the background, so the database's HTTP call
// never waits on Resend.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function authorized(request: NextRequest): boolean {
  const secret = process.env.NOTIFICATION_EMAIL_SECRET
  const expected = Buffer.from(`Bearer ${secret ?? ''}`)
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  return !!secret && secret.length >= 32 && given.length === expected.length && timingSafeEqual(given, expected)
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  // { notification_ids: [...] } from our trigger; { record: { id } } from a Supabase Database Webhook.
  const ids: unknown[] = Array.isArray(body?.notification_ids)
    ? body.notification_ids
    : body?.record?.id
      ? [body.record.id]
      : []
  const clean = ids.filter((id): id is string | number => typeof id === 'string' || typeof id === 'number').map(String)

  if (clean.length === 0) return NextResponse.json({ error: 'No notification ids' }, { status: 400 })

  const deadline = Date.now() + 50_000
  after(async () => {
    const summary = await deliverNotificationEmails(clean, deadline)
    if (summary.failed || summary.retry || summary.note) console.warn('[notification-email]', summary)
  })

  return NextResponse.json({ accepted: clean.length }, { status: 202 })
}
