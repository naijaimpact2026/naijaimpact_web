import { jsonError, readJson, str, toResponse, withProfile } from '@/lib/world/api'
import { classicCompetition, updateParticipant } from '@/lib/competitions/service'

export const dynamic = 'force-dynamic'

/** PATCH /api/competitions/:slug/classic/me  body { state?, category?, avatar? } — change state, trade or look. */
export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> })
{
    const { slug } = await params
    return withProfile(request, async ({ profile }) =>
    {
        const c = await classicCompetition(slug)
        if (!c) return jsonError('Competition not found.', 404)
        const b = (await readJson(request)) ?? {}
        return toResponse(await updateParticipant(profile, { competitionId: c.id, state: str(b.state) ?? null, category: b.category === undefined ? undefined : str(b.category) ?? null, avatar: (b.avatar && typeof b.avatar === 'object' ? b.avatar : undefined) as { character?: number } | undefined }))
    })
}
