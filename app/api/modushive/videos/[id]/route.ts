import { NextResponse } from 'next/server'
import { deleteVideo, updateVideoDetails } from '@/lib/actions/modushive'
import { fromAction, jsonError, readJson, videoPlayback, withProfile } from '@/lib/modushive/api'
import { normalizeRole } from '@/lib/modushive/config'
import { getVideo } from '@/lib/modushive/queries'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/** GET /api/modushive/videos/:id — the video plus a ready-to-play HLS URL once processed. */
export async function GET(request: Request, { params }: Params)
{
    const { id } = await params
    return withProfile(request, async ({ supabase, profile }) =>
    {
        const video = await getVideo(id, supabase)
        if (!video) return jsonError('Video not found.', 404)

        return NextResponse.json({
            video,
            playback: await videoPlayback(video),
            canDelete: video.owner_id === profile.id || normalizeRole(profile.role) === 'admin',
            canEdit: video.owner_id === profile.id || normalizeRole(profile.role) === 'admin',
        })
    })
}

/** DELETE /api/modushive/videos/:id — owner or admin. */
export async function DELETE(request: Request, { params }: Params)
{
    const { id } = await params
    return withProfile(request, async () => fromAction(await deleteVideo(id)))
}

/**
 * PATCH /api/modushive/videos/:id — owner or admin edits the details.
 * Body: { title: string, category?: string | null, description?: string | null }
 * Omitted category/description keep their current values. File-name titles
 * ("IMG_1626", "copy_<uuid>") are rejected with 400.
 */
export async function PATCH(request: Request, { params }: Params)
{
    const { id } = await params
    return withProfile(request, async () =>
    {
        const body = await readJson(request)
        if (!body) return jsonError('Send a JSON body.', 400)
        if (typeof body.title !== 'string') return jsonError('title is required.', 400)
        if (body.category !== undefined && body.category !== null && typeof body.category !== 'string') return jsonError('category must be a string.', 400)
        if (body.description !== undefined && body.description !== null && typeof body.description !== 'string') return jsonError('description must be a string.', 400)

        return fromAction(await updateVideoDetails(id, {
            title: body.title,
            category: body.category as string | null | undefined,
            description: body.description as string | null | undefined,
        }))
    })
}
