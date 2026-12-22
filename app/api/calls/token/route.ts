import { NextResponse } from 'next/server'
import { getRequestUser } from '@/lib/supabase/request-auth'
import { createCallToken, getVideoApiKey, isCallsConfigured, upsertCallUsers } from '@/lib/calls/server'

export const dynamic = 'force-dynamic'

/**
 * GET /api/calls/token — credentials for the Stream Video client (web + mobile).
 * Auth: Supabase session cookie (web) or `Authorization: Bearer <access token>` (mobile).
 * Returns { apiKey, token, userId, user: { id, name, image } }.
 */
export async function GET(request: Request)
{
    try
    {
        const { authUser, profile } = await getRequestUser(request)
        if (!authUser || !profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!isCallsConfigured()) return NextResponse.json({ error: 'Calls are not available yet.' }, { status: 503 })

        const user = {
            id: profile.id,
            name: profile.display_name || profile.username || 'Hubnovo member',
            image: profile.avatar_url || null,
        }
        await upsertCallUsers([user])

        return NextResponse.json({ apiKey: getVideoApiKey(), token: createCallToken(profile.id), userId: profile.id, user })
    } catch (err)
    {
        console.error('[calls/token]', err)
        return NextResponse.json({ error: 'Could not start calls. Please try again.' }, { status: 500 })
    }
}
