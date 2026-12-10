'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
    ArrowRight,
    BookOpen,
    Briefcase,
    CheckCircle2,
    Clock,
    ExternalLink,
    Hand,
    Loader2,
    PlusCircle,
    Radio,
    ShieldCheck,
    Star,
    Store,
    Truck,
    Upload,
    XCircle,
    Zap,
} from 'lucide-react'
import { toast } from '@/components/toast'
import { checkInMission, claimMission } from '@/lib/actions/competitions'
import type { MissionView } from '@/lib/competitions/config'
import ProofDialog from './ProofDialog'
import SellerGuideModal from './SellerGuideModal'
import ArtisanGuideModal from './ArtisanGuideModal'

interface Props
{
    mission: MissionView
    joined: boolean
    seasonOpen: boolean
    themeColor: string
}

const VERIFY_LABEL = {
    auto: { icon: ShieldCheck, text: 'Auto-verified' },
    proof: { icon: Upload, text: 'Proof needed' },
    checkin: { icon: Hand, text: 'Self check-in' },
} as const

interface MissionActionConfig
{
    label: string
    href?: string
    /** Opens a guide modal (the check-in is claimed from inside it). */
    isGuide?: boolean
    guide?: 'seller' | 'artisan'
    icon: React.ComponentType<{ className?: string }>
}

const MISSION_ACTIONS: Record<string, MissionActionConfig> = {
    setup_store: { label: 'Storefront Settings', href: '/app/market/stores', icon: Store },
    first_listing: { label: 'Create Listing', href: '/app/market/create', icon: PlusCircle },
    ten_listings: { label: 'Add Product', href: '/app/market/create', icon: PlusCircle },
    seller_guide: { label: 'Read Seller Guide', isGuide: true, icon: BookOpen },
    first_delivery: { label: 'View Orders', href: '/app/market/orders', icon: Truck },
    ten_deliveries: { label: 'Manage Orders', href: '/app/market/orders', icon: Truck },
    five_star: { label: 'My Reviews', href: '/app/market/stores', icon: Star },
    go_live: { label: 'Open Studio', href: '/app/modushive/studio', icon: Radio },
    // Artisan Competition
    artisan_profile: { label: 'Create a service', href: '/app/market/create?type=service', icon: PlusCircle },
    work_photos: { label: 'My services', href: '/app/market/stores', icon: Store },
    three_services: { label: 'Add a service', href: '/app/market/create?type=service', icon: PlusCircle },
    artisan_guide: { label: 'Read Artisan Guide', isGuide: true, guide: 'artisan', icon: BookOpen },
    first_quote: { label: 'Job requests', href: '/app/artisans/jobs', icon: Briefcase },
    first_job: { label: 'My jobs', href: '/app/artisans/jobs', icon: Briefcase },
    five_customers: { label: 'My jobs', href: '/app/artisans/jobs', icon: Briefcase },
    fifteen_customers: { label: 'My jobs', href: '/app/artisans/jobs', icon: Briefcase },
    three_reviews: { label: 'My services', href: '/app/market/stores', icon: Star },
    ten_reviews: { label: 'My services', href: '/app/market/stores', icon: Star },
    show_craft_live: { label: 'Open Studio', href: '/app/modushive/studio', icon: Radio },
}

export default function MissionCard({ mission, joined, seasonOpen, themeColor }: Props)
{
    const router = useRouter()
    const [pending, startTransition] = useTransition()
    const [proofOpen, setProofOpen] = useState(false)
    const [guideOpen, setGuideOpen] = useState(false)

    const ready = mission.verification === 'auto' && (mission.progress ?? 0) >= mission.target
    const sub = mission.submission
    const pct = mission.verification === 'auto' && mission.progress !== null ? Math.round((mission.progress / mission.target) * 100) : null
    const Verify = VERIFY_LABEL[mission.verification]
    const actionConfig = MISSION_ACTIONS[mission.key]

    function run(action: () => Promise<{ ok: true; xp: number } | { ok: false; error: string }>)
    {
        startTransition(async () =>
        {
            const res = await action()
            if (!res.ok) { toast.error(res.error); return }
            toast.success(res.xp > 0 ? `+${res.xp} XP earned!` : 'Already completed.')
            router.refresh()
        })
    }

    let cta: React.ReactNode = null
    if (mission.completed)
    {
        cta = <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" /> Done</span>
    } else if (!joined || !seasonOpen)
    {
        cta = null
    } else if (mission.verification === 'auto')
    {
        cta = (
            <button
                type="button"
                disabled={!ready || pending}
                onClick={() => run(() => claimMission(mission.id))}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-all ${ready
                    ? 'text-white shadow-md hover:opacity-90 animate-in zoom-in-95'
                    : 'bg-muted text-muted-foreground'}`}
                style={ready ? { backgroundColor: themeColor } : undefined}
            >
                {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                {ready ? `Claim +${mission.xp} XP` : `${mission.progress ?? 0}/${mission.target}`}
            </button>
        )
    } else if (mission.verification === 'checkin')
    {
        cta = actionConfig?.isGuide ? (
            <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white shadow-md hover:opacity-90 transition-opacity"
                style={{ backgroundColor: themeColor }}
            >
                <BookOpen className="h-3.5 w-3.5" /> Read Guide
            </button>
        ) : (
            <button
                type="button"
                disabled={pending}
                onClick={() => run(() => checkInMission(mission.id))}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-xs font-bold text-foreground hover:bg-muted"
            >
                {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Hand className="h-3.5 w-3.5" />} I’ve done this
            </button>
        )
    } else if (sub?.status === 'pending')
    {
        cta = <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400"><Clock className="h-4 w-4" /> In review</span>
    } else
    {
        cta = (
            <button
                type="button"
                onClick={() => setProofOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white shadow-md hover:opacity-90"
                style={{ backgroundColor: themeColor }}
            >
                <Upload className="h-3.5 w-3.5" /> {sub?.status === 'rejected' ? 'Resubmit' : 'Submit proof'}
            </button>
        )
    }

    return (
        <div className={`rounded-2xl border p-3.5 transition-colors ${mission.completed ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border bg-card'}`}>
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                    <p className={`text-sm font-bold ${mission.completed ? 'text-muted-foreground line-through decoration-1' : 'text-foreground'}`}>{mission.title}</p>
                    {mission.description && <p className="text-xs text-muted-foreground">{mission.description}</p>}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-600 dark:text-amber-400">
                            <Zap className="h-3 w-3" /> {mission.xp} XP
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                            <Verify.icon className="h-3 w-3" /> {Verify.text}
                        </span>

                        {/* Direct action shortcut if mission is not yet completed */}
                        {!mission.completed && actionConfig && (
                            actionConfig.isGuide ? (
                                <button
                                    type="button"
                                    onClick={() => setGuideOpen(true)}
                                    className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20 transition-colors"
                                >
                                    <actionConfig.icon className="h-3 w-3" />
                                    <span>{actionConfig.label}</span>
                                    <ArrowRight className="h-2.5 w-2.5" />
                                </button>
                            ) : actionConfig.href ? (
                                <Link
                                    href={actionConfig.href}
                                    className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20 transition-colors"
                                >
                                    <actionConfig.icon className="h-3 w-3" />
                                    <span>{actionConfig.label}</span>
                                    <ArrowRight className="h-2.5 w-2.5" />
                                </Link>
                            ) : null
                        )}
                    </div>
                    {sub?.status === 'rejected' && !mission.completed && (
                        <p className="flex items-start gap-1 pt-1 text-[11px] text-destructive">
                            <XCircle className="mt-0.5 h-3 w-3 shrink-0" /> Not approved{sub.review_note ? `: ${sub.review_note}` : '.'}
                        </p>
                    )}
                </div>
                <div className="shrink-0 pt-0.5">{cta}</div>
            </div>
            {pct !== null && !mission.completed && (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: themeColor }} />
                </div>
            )}
            {mission.verification === 'proof' && <ProofDialog mission={mission} open={proofOpen} onOpenChange={setProofOpen} />}
            {actionConfig?.isGuide && actionConfig.guide === 'artisan' && (
                <ArtisanGuideModal
                    open={guideOpen}
                    onOpenChange={setGuideOpen}
                    missionId={mission.id}
                    isCompleted={mission.completed}
                    themeColor={themeColor}
                    xp={mission.xp}
                />
            )}
            {actionConfig?.isGuide && actionConfig.guide !== 'artisan' && (
                <SellerGuideModal
                    open={guideOpen}
                    onOpenChange={setGuideOpen}
                    missionId={mission.id}
                    isCompleted={mission.completed}
                    themeColor={themeColor}
                />
            )}
        </div>
    )
}
