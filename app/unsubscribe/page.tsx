import Image from 'next/image'
import Link from 'next/link'
import { BellOff, BellRing, MailX } from 'lucide-react'

import { AuthAlert, authLink, authPrimaryButton } from '@/components/auth/AuthShell'
import { verifyUnsubscribeToken } from '@/lib/email/unsubscribe'
import { resubscribeToEmails, unsubscribeFromEmails } from './actions'

// Where the "Unsubscribe" link in a notification email lands. Asks before
// changing anything (mail scanners open links); no sign-in needed.

export const metadata = {
    title: 'Email notifications — Hubnovo',
    robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

type Search = { u?: string; t?: string; status?: string }

const secondaryButton =
    'flex h-12 w-full items-center justify-center rounded-lg border border-slate-300 bg-white text-[15px] font-semibold text-ink transition-colors hover:bg-slate-50'

function Shell({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode })
{
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
            <div className="w-full max-w-md">
                <Link href="/" className="mb-6 inline-block">
                    <Image src="/logo-wordmark.png" alt="Hubnovo" width={120} height={40} className="h-8 w-auto" unoptimized />
                </Link>
                <section className="rounded-2xl border border-line bg-white p-7 shadow-sm">
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-brand/10 text-brand">
                        {icon}
                    </div>
                    <h1 className="text-xl font-bold text-ink">{title}</h1>
                    <div className="mt-2 space-y-5 text-[15px] leading-relaxed text-ink-soft">{children}</div>
                </section>
            </div>
        </main>
    )
}

function HiddenLink({ u, t }: { u: string; t: string })
{
    return (
        <>
            <input type="hidden" name="u" value={u} />
            <input type="hidden" name="t" value={t} />
        </>
    )
}

const settingsLink = (
    <Link href="/app/settings?tab=notifications" className={authLink}>
        Settings → Alerts
    </Link>
)

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<Search> })
{
    const { u, t, status } = await searchParams

    if (!verifyUnsubscribeToken(u, t))
    {
        return (
            <Shell icon={<MailX className="h-5 w-5" />} title="This link doesn’t work">
                <p>
                    The unsubscribe link may be incomplete. Sign in and turn notification emails off in{' '}
                    {settingsLink}.
                </p>
            </Shell>
        )
    }

    const token = t as string

    if (status === 'off')
    {
        return (
            <Shell icon={<BellOff className="h-5 w-5" />} title="You’re unsubscribed">
                <p>
                    We won’t email you about activity on your Hubnovo account any more. You’ll still see
                    notifications in the app.
                </p>
                <form action={resubscribeToEmails}>
                    <HiddenLink u={u} t={token} />
                    <button type="submit" className={secondaryButton}>
                        Turn emails back on
                    </button>
                </form>
            </Shell>
        )
    }

    if (status === 'on')
    {
        return (
            <Shell icon={<BellRing className="h-5 w-5" />} title="Emails are back on">
                <p>
                    We’ll email you about activity on your Hubnovo account again. Choose which topics in{' '}
                    {settingsLink}.
                </p>
            </Shell>
        )
    }

    return (
        <Shell icon={<BellOff className="h-5 w-5" />} title="Stop notification emails?">
            <p>
                We’ll stop emailing you about activity on your Hubnovo account. You’ll still see
                notifications in the app.
            </p>
            {status === 'error' && (
                <AuthAlert>Something went wrong and nothing was changed. Please try again.</AuthAlert>
            )}
            <form action={unsubscribeFromEmails}>
                <HiddenLink u={u} t={token} />
                <button type="submit" className={authPrimaryButton}>
                    Unsubscribe
                </button>
            </form>
            <p className="text-sm">Want fewer emails instead? Choose topics in {settingsLink}.</p>
        </Shell>
    )
}
