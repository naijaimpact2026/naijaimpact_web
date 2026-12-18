import { NextRequest, NextResponse } from 'next/server'
import { setNotificationEmails, verifyUnsubscribeToken } from '@/lib/email/unsubscribe'

// One-click unsubscribe (RFC 8058) for the List-Unsubscribe header on
// notification emails. Mail apps POST here when the recipient presses
// "Unsubscribe" next to the sender; there is no session, the signed link is
// the authorisation (lib/email/unsubscribe.ts).

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest): Promise<NextResponse>
{
    const userId = request.nextUrl.searchParams.get('u')
    const token = request.nextUrl.searchParams.get('t')
    if (!verifyUnsubscribeToken(userId, token))
    {
        return NextResponse.json({ error: 'Invalid unsubscribe link' }, { status: 400 })
    }

    const ok = await setNotificationEmails(userId, false)
    return ok
        ? NextResponse.json({ unsubscribed: true })
        : NextResponse.json({ error: 'Could not update your settings' }, { status: 500 })
}

// Someone opened the header link in a browser: send them to the page that
// asks first. A GET never changes anything, since mail scanners fetch links.
export function GET(request: NextRequest): NextResponse
{
    const page = request.nextUrl.clone()
    page.pathname = '/unsubscribe'
    return NextResponse.redirect(page, 303)
}
