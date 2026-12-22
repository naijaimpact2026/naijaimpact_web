import { NextResponse } from 'next/server'
import { getRequestUser } from '@/lib/supabase/request-auth'
import { getCallChannel, getVideoServer, isCallsConfigured } from '@/lib/calls/server'

export const dynamic = 'force-dynamic'

/**
 * GET /api/calls/active?channelId=… — the call currently going on in a chat, if any,
 * so people who missed the ring (or joined the group later) can join.
 * Returns { call: { callId, callType, kind, participantCount, createdBy } | null }.
 */
export async function GET(request: Request)
{
    try
    {
        const { authUser, profile } = await getRequestUser(request)
        if (!authUser || !profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!isCallsConfigured()) return NextResponse.json({ call: null })

        const channelId = new URL(request.url).searchParams.get('channelId')?.trim()
        if (!channelId) return NextResponse.json({ error: 'channelId is required.' }, { status: 400 })

        const channel = await getCallChannel(channelId, profile.id)
        if (!channel) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 })

        const { calls } = await getVideoServer().video.queryCalls({
            filter_conditions: { 'custom.channelId': channelId, ongoing: true },
            sort: [{ field: 'created_at', direction: -1 }],
            limit: 1,
        })
        const live = calls[0]
        if (!live) return NextResponse.json({ call: null })

        return NextResponse.json({
            call: {
                callId: live.call.id,
                callType: live.call.type,
                kind: live.call.custom?.kind === 'video' ? 'video' : 'audio',
                participantCount: live.call.session?.participants?.length ?? 0,
                createdBy: { id: live.call.created_by.id, name: live.call.created_by.name ?? null },
            },
        })
    } catch (err)
    {
        console.error('[calls/active]', err)
        return NextResponse.json({ call: null })
    }
}
