import 'server-only'
import { StreamClient } from '@stream-io/node-sdk'
import { StreamChat } from 'stream-chat'

/**
 * Audio/video calls run on Stream Video, on the "naija impact app" Stream app
 * (permission system v2). Chat stays on its own app/keys, so the two are
 * configured separately:
 *
 *   STREAM_VIDEO_API_KEY / STREAM_VIDEO_API_SECRET   server
 *   NEXT_PUBLIC_STREAM_VIDEO_API_KEY                 browser
 *
 * User ids are the same profile ids chat uses, so a chat member maps 1:1 to a
 * call member. Users are upserted into the video app on demand.
 */

export const CALL_TYPE = 'default'
export const MAX_CALL_PARTICIPANTS = 8
/** How long an outgoing call rings before it counts as missed. */
export const RING_TIMEOUT_MS = 30_000

export type CallKind = 'audio' | 'video'

export interface CallUser
{
    id: string
    name?: string | null
    image?: string | null
}

export function isCallsConfigured(): boolean
{
    return Boolean(process.env.STREAM_VIDEO_API_KEY && process.env.STREAM_VIDEO_API_SECRET)
}

let videoClient: StreamClient | null = null

export function getVideoServer(): StreamClient
{
    if (!isCallsConfigured()) throw new Error('Calls are not configured')
    if (!videoClient)
    {
        videoClient = new StreamClient(process.env.STREAM_VIDEO_API_KEY!, process.env.STREAM_VIDEO_API_SECRET!)
    }
    return videoClient
}

export function getVideoApiKey(): string
{
    return process.env.STREAM_VIDEO_API_KEY!
}

/** Make sure these people exist in the video app with current names/photos. */
export async function upsertCallUsers(users: CallUser[]): Promise<void>
{
    if (users.length === 0) return
    await getVideoServer().upsertUsers(
        users.map((u) => ({
            id: u.id,
            name: u.name || undefined,
            image: u.image || undefined,
        })),
    )
}

/** Token for the browser/mobile video client; valid 24h (the client refreshes it). */
export function createCallToken(userId: string): string
{
    return getVideoServer().generateUserToken({ user_id: userId, validity_in_seconds: 24 * 60 * 60 })
}

/** Chat runs on the chat app's keys (see lib/actions/chat.ts). */
export function getChatServer(): StreamChat
{
    const apiKey = process.env.STREAM_API_KEY || process.env.NEXT_PUBLIC_STREAM_KEY
    const apiSecret = process.env.STREAM_SECRET_KEY || process.env.STREAM_API_SECRET
    if (!apiKey || !apiSecret) throw new Error('Stream Chat configuration missing on server')
    return StreamChat.getInstance(apiKey, apiSecret)
}

export interface CallChannel
{
    channelId: string
    name: string | null
    isGroup: boolean
    blocked: boolean
    members: CallUser[]
}

/**
 * Loads a chat channel as the chat app sees it and confirms `userId` is a member.
 * Returns null when the channel doesn't exist or the user isn't in it.
 */
export async function getCallChannel(channelId: string, userId: string): Promise<CallChannel | null>
{
    const chat = getChatServer()
    const [channel] = await chat.queryChannels(
        { type: 'messaging', id: { $eq: channelId } },
        {},
        { limit: 1, state: true, watch: false, presence: false, members: { limit: 100 } } as Record<string, unknown>,
    )
    if (!channel) return null

    const members: CallUser[] = Object.values(channel.state.members ?? {})
        .map((m) => m.user)
        .filter((u): u is NonNullable<typeof u> => Boolean(u?.id))
        .map((u) => ({ id: u.id, name: (u.name as string | undefined) ?? null, image: (u.image as string | undefined) ?? null }))

    if (!members.some((m) => m.id === userId)) return null

    const data = (channel.data ?? {}) as Record<string, unknown>
    const custom = (data.custom ?? {}) as Record<string, unknown>
    const blocked = Object.keys(data).some((k) => k.startsWith('blocked_by_') && data[k])
    const isGroup = channelId.startsWith('group_') || Boolean(custom.isGroup ?? data.isGroup) || members.length > 2

    return {
        channelId,
        name: (data.name as string | undefined) ?? null,
        isGroup,
        blocked,
        members,
    }
}
