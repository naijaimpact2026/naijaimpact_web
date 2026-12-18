import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { retryPendingNotificationEmails } from '@/lib/email/notification-emails'

// Daily safety net for notification emails: sends what the trigger could not
// (Resend rate limit or outage, app unreachable, Vault secrets not set yet)
// and gives up on anything older than 3 days.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function authorized(request: NextRequest): boolean {
  // Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; refuse if it's unset.
  const cronSecret = process.env.CRON_SECRET
  const expected = Buffer.from(`Bearer ${cronSecret ?? ''}`)
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  return !!cronSecret && given.length === expected.length && timingSafeEqual(given, expected)
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const result = await retryPendingNotificationEmails(Date.now() + 50_000)
    return NextResponse.json({ ...result, timestamp: new Date().toISOString() })
  } catch (err) {
    console.error('[cron notification-emails]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'failed' }, { status: 500 })
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return GET(request)
}
