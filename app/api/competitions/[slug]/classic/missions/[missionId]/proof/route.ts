import { jsonError, readJson, str, toResponse, withProfile } from '@/lib/world/api'
import { missionBelongs, submitProof } from '@/lib/competitions/service'

export const dynamic = 'force-dynamic'

/** POST /api/competitions/:slug/classic/missions/:missionId/proof  body { key?, link?, note? } — send proof for admin review. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string; missionId: string }> })
{
    const { slug, missionId } = await params
    return withProfile(request, async ({ profile }) =>
    {
        if (!(await missionBelongs(slug, missionId))) return jsonError('That mission is no longer available.', 404)
        const b = (await readJson(request)) ?? {}
        return toResponse(await submitProof(profile, { missionId, key: str(b.key) ?? null, link: str(b.link) ?? null, note: str(b.note) ?? null }))
    })
}
