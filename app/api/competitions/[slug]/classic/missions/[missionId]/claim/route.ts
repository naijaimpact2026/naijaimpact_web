import { jsonError, toResponse, withProfile } from '@/lib/world/api'
import { claimMission, missionBelongs } from '@/lib/competitions/service'

export const dynamic = 'force-dynamic'

/** POST /api/competitions/:slug/classic/missions/:missionId/claim — claim an auto mission once its target is met (re-checks live data). */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string; missionId: string }> })
{
    const { slug, missionId } = await params
    return withProfile(request, async ({ profile }) =>
    {
        if (!(await missionBelongs(slug, missionId))) return jsonError('That mission is no longer available.', 404)
        return toResponse(await claimMission(profile, missionId))
    })
}
