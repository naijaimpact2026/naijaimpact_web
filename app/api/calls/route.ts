import { NextResponse } from 'next/server'
import { getRequestUser } from '@/lib/supabase/request-auth'
import {
    CALL_TYPE,
    MAX_CALL_PARTICIPANTS,
    RING_TIMEOUT_MS,
    getCallChannel,
    getVideoServer,
    isCallsConfigured,
    upsertCallUsers,
    type CallKind,
} from '@/lib/calls/server'

export const dynamic = 'force-dynamic'

/** Groups bigger than this can't ring everyone at once. */
const MAX_RING_MEMBERS = 50

/**
 * POST /api/calls — start a voice or video call from a chat (DM or group).
 * Body: { channelId: string, kind: 'audio' | 'video' }
 * Rings every other member of the chat. Returns { callId, callType, kind }.
 * The caller then joins with the Stream Video SDK: client.call(callType, callId).join()
 */
export async function POST(request: Request)
{
    try
    {
        const { authUser, profile } = await getRequestUser(request)
        if (!authUser || !profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!isCallsConfigured()) return NextResponse.json({ error: 'Calls are not available yet.' }, { status: 503 })

        const body = await request.json().catch(() => null) as { channelId?: unknown; kind?: unknown } | null
        const channelId = typeof body?.channelId === 'string' ? body.channelId.trim() : ''
        const kind = body?.kind === 'video' ? 'video' : body?.kind === 'audio' ? 'audio' : null
        if (!channelId || !kind) return NextResponse.json({ error: 'channelId and kind (audio or video) are required.' }, { status: 400 })

        const channel = await getCallChannel(channelId, profile.id)
        if (!channel) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 })
        if (channel.blocked) return NextResponse.json({ error: 'You can’t call in a blocked chat.' }, { status: 403 })
        if (channel.members.length < 2) return NextResponse.json({ error: 'There is no one else in this chat to call.' }, { status: 400 })
        if (channel.members.length > MAX_RING_MEMBERS) return NextResponse.json({ error: `Calls work in groups of up to ${MAX_RING_MEMBERS} people.` }, { status: 400 })

        // Caller's own name/photo come from their profile; others from chat.
        const members = channel.members.map((m) => m.id === profile.id
            ? { id: profile.id, name: profile.display_name || profile.username, image: profile.avatar_url }
            : m)
        await upsertCallUsers(members)

        const callId = crypto.randomUUID()
        const call = getVideoServer().video.call(CALL_TYPE, callId)
        await call.getOrCreate({
            ring: true,
            video: kind === 'video',
            data: {
                created_by_id: profile.id,
                members: members.map((m) => ({ user_id: m.id })),
                custom: {
                    channelId,
                    kind,
                    isGroup: channel.isGroup,
                    channelName: channel.name,
                },
                // Only override what we need: partial audio/video overrides get validated as
                // whole sections by Stream (e.g. target_resolution) and fail. Voice calls
                // turn the camera off on the client when joining.
                settings_override: {
                    recording: { mode: 'disabled' },
                    limits: { max_participants: MAX_CALL_PARTICIPANTS },
                    ring: {
                        incoming_call_timeout_ms: RING_TIMEOUT_MS,
                        auto_cancel_timeout_ms: RING_TIMEOUT_MS,
                        missed_call_timeout_ms: RING_TIMEOUT_MS,
                    },
                },
            },
        })

        return NextResponse.json({ callId, callType: CALL_TYPE, kind: kind satisfies CallKind })
    } catch (err)
    {
        console.error('[calls] start failed', err)
        return NextResponse.json({ error: 'Could not start the call. Please try again.' }, { status: 500 })
    }
}
