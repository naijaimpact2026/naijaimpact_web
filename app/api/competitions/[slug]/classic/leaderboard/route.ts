import { NextResponse } from 'next/server'
import { jsonError, withProfile } from '@/lib/world/api'
import { getLeaderboard } from '@/lib/competitions/queries'
import { classicCompetition } from '@/lib/competitions/service'

export const dynamic = 'force-dynamic'

/** GET /api/competitions/:slug/classic/leaderboard?group=overall|state|category&value=&limit= */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> })
{
    const { slug } = await params
    return withProfile(request, async () =>
    {
        const c = await classicCompetition(slug)
        if (!c) return jsonError('Competition not found.', 404)
        const url = new URL(request.url)
        const group = url.searchParams.get('group') ?? 'overall'
        const value = url.searchParams.get('value')?.slice(0, 80) ?? null
        if (!['overall', 'state', 'category'].includes(group)) return jsonError('group must be overall, state or category.', 400)
        if (group !== 'overall' && !value) return jsonError('Send a value for that group.', 400)
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50))
        const entries = await getLeaderboard(c.id, group === 'overall' ? {} : { group: group as 'state' | 'category', value: value! }, limit)
        return NextResponse.json({ ok: true, group, value, entries })
    })
}
