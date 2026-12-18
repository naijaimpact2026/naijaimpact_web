import { NextResponse } from 'next/server'
import { jsonError, withProfile } from '@/lib/world/api'
import { getCompetitionDetail } from '@/lib/competitions/queries'
import { classicCompetition } from '@/lib/competitions/service'
import { COMPETITION_CATEGORIES, NIGERIAN_STATES, getLevel, isSeasonOpen } from '@/lib/competitions/config'

export const dynamic = 'force-dynamic'

/**
 * GET /api/competitions/:slug/classic — a simple competition (Marketplace, Artisan, …):
 * zones, missions with my progress, my XP / level / rank, the top of the leaderboard and the join options.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> })
{
    const { slug } = await params
    return withProfile(request, async ({ profile }) =>
    {
        if (!(await classicCompetition(slug))) return jsonError('Competition not found.', 404)
        const d = await getCompetitionDetail(slug, profile)
        if (!d) return jsonError('Competition not found.', 404)
        const level = getLevel(d.myXp)
        return NextResponse.json({
            ok: true,
            competition: d.competition,
            seasonOpen: isSeasonOpen(d.competition),
            zones: d.zones,
            missions: d.missions,
            participant: d.participant,
            me: d.participant ? { xp: d.myXp, rank: d.myRank, level: { level: level.level, name: level.name, xpToNext: level.xpToNext, progress: level.progress } } : null,
            participantCount: d.participantCount,
            leaderboard: d.leaderboard,
            filters: { states: d.states, categories: d.categories },
            joinOptions: { states: NIGERIAN_STATES, categories: COMPETITION_CATEGORIES[slug] ?? null },
        })
    })
}
