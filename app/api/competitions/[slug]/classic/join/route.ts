import { jsonError, readJson, str, toResponse, withProfile } from '@/lib/world/api'
import { classicCompetition, joinCompetition } from '@/lib/competitions/service'

export const dynamic = 'force-dynamic'

/** POST /api/competitions/:slug/classic/join  body { state?, category?, avatar?: { character } } */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> })
{
    const { slug } = await params
    return withProfile(request, async ({ profile }) =>
    {
        const c = await classicCompetition(slug)
        if (!c) return jsonError('Competition not found.', 404)
        const b = (await readJson(request)) ?? {}
        return toResponse(await joinCompetition(profile, { competitionId: c.id, state: str(b.state) ?? null, category: str(b.category) ?? null, avatar: (b.avatar && typeof b.avatar === 'object' ? b.avatar : undefined) as { character?: number } | undefined }))
    })
}
