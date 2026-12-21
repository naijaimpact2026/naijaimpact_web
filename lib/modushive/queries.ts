import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { getThumbnailUrl, isMuxConfigured } from './mux'
import { syncLiveStream, syncVideo } from './sync'
import { cleanVideoTitle } from './titles'
import type { LiveStream, LiveStreamWithHost, Video, VideoOwner, VideoWithOwner } from '@/lib/types'

/**
 * Read-side ModusHive queries for Server Components. These go through the
 * RLS client (ready videos + your own uploads are readable) and degrade to
 * empty results if the migration hasn't been applied yet. Rows still in
 * progress are checked against Mux (throttled) in case a webhook didn't
 * reach us — see lib/modushive/sync.ts. API routes pass `db` (the
 * bearer-token client) so RLS applies to the mobile caller.
 */

const OWNER_COLUMNS = 'id, username, display_name, avatar_url, verified'

type VideoRow = Video & { owner: VideoOwner | null }
type LiveStreamRow = LiveStream & { host: VideoOwner | null }

async function withThumbnails(rows: VideoRow[]): Promise<VideoWithOwner[]>
{
    const canSign = isMuxConfigured()
    return Promise.all(rows.map(async (v) => ({
        ...v,
        // File-name titles ("copy_E57B…", "IMG_1626") are shown as a readable title instead.
        title: cleanVideoTitle(v.title, v.description, v.owner?.display_name ?? v.owner?.username),
        thumbnail_url: canSign && v.status === 'ready'
            ? await getThumbnailUrl(v.playback_id, v.playback_policy, { time: 1 })
            : null,
    })))
}

export async function listReadyVideos(limit = 24, db?: SupabaseClient): Promise<VideoWithOwner[]>
{
    const supabase = db ?? await createClient()
    const { data, error } = await supabase
        .from('videos')
        .select(`*, owner:users!videos_owner_id_fkey(${OWNER_COLUMNS})`)
        .eq('status', 'ready')
        .order('created_at', { ascending: false })
        .limit(limit)

    if (error || !data) return []
    return withThumbnails(data as VideoRow[])
}

/** The viewer's own uploads that aren't watchable yet (or failed). */
export async function listMyPendingVideos(ownerId: string, db?: SupabaseClient): Promise<Video[]>
{
    if (!ownerId) return []
    const supabase = db ?? await createClient()
    const { data, error } = await supabase
        .from('videos')
        .select('*')
        .eq('owner_id', ownerId)
        .neq('status', 'ready')
        .order('created_at', { ascending: false })
        .limit(10)

    if (error || !data) return []
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const active = (data as Video[]).filter((v) => !(v.status === 'uploading' && v.created_at < oneDayAgo))
    const synced = await Promise.all(active.map(syncVideo))
    return synced
        .filter((v) => v.status !== 'ready')
        .map((v) => ({ ...v, title: cleanVideoTitle(v.title, v.description) }))
}

export async function getVideo(id: string, db?: SupabaseClient): Promise<VideoWithOwner | null>
{
    const supabase = db ?? await createClient()
    const { data, error } = await supabase
        .from('videos')
        .select(`*, owner:users!videos_owner_id_fkey(${OWNER_COLUMNS})`)
        .eq('id', id)
        .maybeSingle()

    if (error || !data) return null
    const [video] = await withThumbnails([await syncVideo(data as VideoRow)])
    return video
}

async function withStreamThumbnails(rows: LiveStreamRow[]): Promise<LiveStreamWithHost[]>
{
    const canSign = isMuxConfigured()
    return Promise.all(rows.map(async (s) => {
        // 1. If explicit saved snapshot exists on the row, prioritize it
        if ((s as any).thumbnail_url) {
            return { ...s, thumbnail_url: (s as any).thumbnail_url }
        }

        // 2. If stream is ended and has a replay video asset, construct replay thumbnail
        if (s.replay_video_id && s.playback_id && s.provider === 'cloudflare') {
            return {
                ...s,
                thumbnail_url: `https://videodelivery.net/${s.playback_id}/thumbnails/thumbnail.jpg`,
            }
        }

        // 3. For Mux streams with signed playback policy, generate Mux thumbnail
        if (s.provider === 'mux' && s.playback_id && canSign) {
            const muxUrl = await getThumbnailUrl(s.playback_id, s.playback_policy, { time: 1 }).catch(() => null)
            return { ...s, thumbnail_url: muxUrl }
        }

        // 4. For raw live inputs without a confirmed video asset, return null so
        // StreamThumbnail renders the stylish branded fallback card instead of 204 error
        return {
            ...s,
            thumbnail_url: null,
        }
    }))
}

export async function listLiveNow(db?: SupabaseClient): Promise<LiveStreamWithHost[]>
{
    const supabase = db ?? await createClient()
    const { data, error } = await supabase
        .from('live_streams')
        .select(`*, host:users!live_streams_host_id_fkey(${OWNER_COLUMNS})`)
        .eq('status', 'live')
        .order('started_at', { ascending: false })

    if (error || !data) return []
    const streams = await withStreamThumbnails(data as LiveStreamRow[])
    return streams.filter((s) => s.status === 'live')
}

/** Lists completed live stream recordings / replays for discovery and replay */
export async function listArchivedReplays(limit = 12, db?: SupabaseClient): Promise<VideoWithOwner[]>
{
    const supabase = db ?? await createClient()
    const { data, error } = await supabase
        .from('videos')
        .select(`*, owner:users!videos_owner_id_fkey(${OWNER_COLUMNS})`)
        .eq('kind', 'live_replay')
        .eq('status', 'ready')
        .order('created_at', { ascending: false })
        .limit(limit)

    if (!error && data && data.length > 0)
    {
        return withThumbnails(data as VideoRow[])
    }

    // Fallback: if no dedicated 'live_replay' videos exist yet, return recent ready videos
    // so user can discover and replay community videos immediately
    return listReadyVideos(limit, db)
}

export async function getLiveStream(id: string, db?: SupabaseClient): Promise<LiveStreamWithHost | null>
{
    const supabase = db ?? await createClient()
    const { data, error } = await supabase
        .from('live_streams')
        .select(`*, host:users!live_streams_host_id_fkey(${OWNER_COLUMNS})`)
        .eq('id', id)
        .maybeSingle()

    if (error || !data) return null
    const synced = await syncLiveStream(data as LiveStreamRow)
    const [stream] = await withStreamThumbnails([synced])
    return stream
}

/**
 * Studio list — every stream that isn't finished, plus the 10 most recent
 * ended ones. Pass `hostId` to limit it to one person's streams (non-admins).
 */
export async function listStudioStreams(hostId?: string, db?: SupabaseClient): Promise<LiveStreamWithHost[]>
{
    const supabase = db ?? await createClient()
    let query = supabase
        .from('live_streams')
        .select(`*, host:users!live_streams_host_id_fkey(${OWNER_COLUMNS})`)
        .order('created_at', { ascending: false })
        .limit(50)
    if (hostId) query = query.eq('host_id', hostId)

    const { data, error } = await query

    if (error || !data) return []
    const rows = data as LiveStreamRow[]
    const active = rows.filter((s) => s.status !== 'ended')
    const ended = rows.filter((s) => s.status === 'ended')
    return withStreamThumbnails([...active, ...ended])
}
