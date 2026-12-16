import { NextResponse } from 'next/server'
import { withProfile } from '@/lib/modushive/api'
import { ALLOWED_VIDEO_TYPES, getUploadLimits, normalizeRole } from '@/lib/modushive/config'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

/**
 * GET /api/modushive/uploads/limits — the caller's video upload limits, so
 * apps don't hard-code them: max size, max length, allowed types and how
 * many uploads are left today (the day resets at 00:00 UTC, like the
 * server check in createVideoUpload).
 */
export async function GET(request: Request)
{
    return withProfile(request, async ({ profile }) =>
    {
        const limits = getUploadLimits(profile.role)
        const startOfToday = new Date()
        startOfToday.setUTCHours(0, 0, 0, 0)
        const { count } = await createServiceClient()
            .from('videos')
            .select('id', { count: 'exact', head: true })
            .eq('owner_id', profile.id)
            .gte('created_at', startOfToday.toISOString())
            .neq('status', 'errored')
        const usedToday = count ?? 0
        return NextResponse.json({
            ok: true,
            role: normalizeRole(profile.role),
            maxBytes: limits.maxBytes,
            maxDurationS: limits.maxDurationS,
            maxDailyUploads: limits.maxDailyUploads,
            usedToday,
            remainingToday: Math.max(0, limits.maxDailyUploads - usedToday),
            allowedTypes: ALLOWED_VIDEO_TYPES,
        })
    })
}
