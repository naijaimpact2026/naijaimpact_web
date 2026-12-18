import { jsonError, num, readJson, str, toResponse, withProfile } from '@/lib/world/api'
import { createProofUpload, missionBelongs } from '@/lib/competitions/service'

export const dynamic = 'force-dynamic'

/**
 * POST /api/competitions/:slug/classic/missions/:missionId/upload-url  body { contentType, sizeBytes }
 * → { uploadUrl, key }. PUT the file to uploadUrl with that Content-Type, then send key to /proof.
 */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string; missionId: string }> })
{
    const { slug, missionId } = await params
    return withProfile(request, async ({ profile }) =>
    {
        if (!(await missionBelongs(slug, missionId))) return jsonError('That mission is no longer available.', 404)
        const b = (await readJson(request)) ?? {}
        const contentType = str(b.contentType), sizeBytes = num(b.sizeBytes)
        if (!contentType || sizeBytes === undefined) return jsonError('Send contentType and sizeBytes.', 400)
        return toResponse(await createProofUpload(profile, { missionId, contentType, sizeBytes }))
    })
}
