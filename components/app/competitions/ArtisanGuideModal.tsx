'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { BookOpen, Camera, CheckCircle2, Clock, Hand, Loader2, ShieldCheck, Sparkles, Star, Tag } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/toast'
import { checkInMission } from '@/lib/actions/competitions'

const SECTIONS = [
    {
        icon: Tag, tone: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', title: '1. Price and quote clearly',
        points: [
            'Visit or ask for photos before you quote big jobs, so the price is fair for both of you.',
            'Break the quote down: labour, materials and transport. Say how long the job will take.',
            'Put the full price in your Hubnovo quote. Surprise charges on the day break trust.',
        ],
    },
    {
        icon: ShieldCheck, tone: 'bg-purple-500/15 text-purple-600 dark:text-purple-400', title: '2. Get paid safely with escrow',
        points: [
            'When the customer accepts your quote, they pay into Hubnovo escrow before you start.',
            'You are paid when the job is marked complete. If there is a problem, either side can open a dispute and an admin decides fairly.',
            'Cash outside Hubnovo has no protection, and it does not count for the competition.',
        ],
    },
    {
        icon: ShieldCheck, tone: 'bg-sky-500/15 text-sky-600 dark:text-sky-400', title: '3. Stay safe on every job',
        points: [
            'Tell someone where you are going and when you expect to finish.',
            'Keep chats and payments on Hubnovo. Never share your bank PIN or OTP.',
            'If anything feels wrong, leave and report it.',
        ],
    },
    {
        icon: Clock, tone: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', title: '4. Be the artisan people recommend',
        points: [
            'Arrive on time, or message early if you will be late.',
            'Explain what you are doing, clean up after the job and test that everything works.',
        ],
    },
    {
        icon: Camera, tone: 'bg-blue-500/15 text-blue-600 dark:text-blue-400', title: '5. Show your work',
        points: [
            'Take before-and-after photos in good light (ask the customer first, and keep faces and addresses out).',
            'Add your best photos to your services. Customers hire what they can see.',
        ],
    },
    {
        icon: Star, tone: 'bg-rose-500/15 text-rose-600 dark:text-rose-400', title: '6. Ask for a review',
        points: [
            'When the job is complete, politely ask the customer to leave a review on your service.',
            'Great reviews from different customers move you up the leaderboard.',
        ],
    },
]

/** The Artisan Academy guide: read it, then claim the check-in mission. */
export default function ArtisanGuideModal({ open, onOpenChange, missionId, isCompleted = false, themeColor = '#EA580C', xp = 20 }: {
    open: boolean; onOpenChange: (open: boolean) => void; missionId?: string; isCompleted?: boolean; themeColor?: string; xp?: number
})
{
    const router = useRouter()
    const [pending, start] = useTransition()

    function claim()
    {
        if (!missionId) return
        start(async () =>
        {
            const res = await checkInMission(missionId)
            if (!res.ok) { toast.error(res.error); return }
            toast.success(res.xp > 0 ? `+${res.xp} XP earned!` : 'Already completed.')
            onOpenChange(false)
            router.refresh()
        })
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col overflow-hidden rounded-3xl p-0">
                <DialogHeader className="shrink-0 border-b border-border bg-card/60 p-5 pb-4 sm:p-6">
                    <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm" style={{ backgroundColor: themeColor }}>
                            <BookOpen className="h-6 w-6" />
                        </span>
                        <div>
                            <DialogTitle className="text-lg font-black text-foreground sm:text-xl">Hubnovo Artisan Guide</DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground">Pricing, getting paid safely and winning customers who come back.</DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
                    {SECTIONS.map((s) => (
                        <div key={s.title} className="space-y-2.5 rounded-2xl border border-border/80 bg-card p-4">
                            <div className="flex items-center gap-2.5">
                                <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${s.tone}`}><s.icon className="h-4 w-4" /></span>
                                <h3 className="text-sm font-bold text-foreground">{s.title}</h3>
                            </div>
                            <ul className="space-y-1.5 pl-2 text-xs leading-relaxed text-muted-foreground">
                                {s.points.map((p) => <li key={p}>• {p}</li>)}
                            </ul>
                        </div>
                    ))}
                </div>

                <div className="flex shrink-0 flex-col items-center justify-between gap-3 border-t border-border bg-card/60 p-4 sm:flex-row sm:p-5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                        <Sparkles className="h-4 w-4 text-amber-500" />
                        <span>Reading it earns <strong className="text-amber-500">+{xp} XP</strong></span>
                    </div>
                    {isCompleted ? (
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" /> Guide completed
                        </div>
                    ) : (
                        <button type="button" onClick={claim} disabled={pending || !missionId}
                            className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-2.5 text-xs font-bold text-white shadow-md transition-all hover:opacity-95 active:scale-95 disabled:opacity-50 sm:text-sm"
                            style={{ backgroundColor: themeColor }}>
                            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hand className="h-4 w-4" />}
                            I’ve read this guide · Claim +{xp} XP
                        </button>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    )
}
