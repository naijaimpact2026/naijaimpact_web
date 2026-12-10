'use server'

import { StreamClient } from '@stream-io/node-sdk'
import { StreamChat } from 'stream-chat'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * Tell people they were added to a group chat (bell + push via the
 * notifications trigger). Best-effort: never throws, never blocks the action.
 * The Stream channel id isn't a UUID, so it lives in data, not reference_id.
 */
async function notifyAddedToGroup(
  recipientIds: string[],
  actorId: string,
  actorName: string,
  channelId: string,
  groupName: string | null
) {
  const recipients = recipientIds.filter((id) => id && id !== actorId)
  if (recipients.length === 0) return
  const group = groupName?.trim() || 'a group chat'
  const url = `/app/chat/${channelId}`
  try {
    const { error } = await createServiceClient().from('notifications').insert(
      recipients.map((userId) => ({
        user_id: userId,
        actor_id: actorId,
        type: 'chat_message',
        category: 'socials',
        title: `Added to ${group}`.slice(0, 120),
        body: `${actorName} added you to ${group}.`.slice(0, 300),
        data: { url, kind: 'group_invite', channel_id: channelId },
        reference_type: 'chat',
        read: false,
      }))
    )
    if (error) console.error('group chat notification failed:', error.message)
  } catch (err) {
    console.error('group chat notification failed:', err)
  }
}

function getStreamServerClient(): StreamChat {
  const apiKey = process.env.STREAM_API_KEY || process.env.NEXT_PUBLIC_STREAM_KEY!
  const apiSecret = process.env.STREAM_SECRET_KEY || process.env.STREAM_API_SECRET!

  if (!apiKey || !apiSecret) {
    throw new Error('Stream Chat configuration missing on server')
  }

  return StreamChat.getInstance(apiKey, apiSecret)
}

/**
 * Start or resume a 1-on-1 DM channel between the current user and targetUserId.
 * Uses a deterministic channel ID so the same pair always lands in the same channel.
 */
export async function startDmChat(targetUserId: string): Promise<{ channelId: string }> {
  const supabase = await createClient()
  const { authUser, profile } = await getCurrentUser()

  if (!authUser) throw new Error('Unauthorized')

  const currentUserId = profile?.id || authUser.id
  const currentDisplayName =
    profile?.display_name ||
    authUser.user_metadata?.full_name ||
    authUser.user_metadata?.name ||
    authUser.email?.split('@')[0] ||
    'User'
  const currentAvatarUrl =
    profile?.avatar_url ||
    authUser.user_metadata?.avatar_url ||
    null

  if (currentUserId === targetUserId) throw new Error('Cannot DM yourself')

  let targetProfile: { id: string; display_name: string; avatar_url: string | null } | null = null

  // 1. Try finding target by users.id
  const { data: byId } = await supabase
    .from('users')
    .select('id, display_name, avatar_url')
    .eq('id', targetUserId)
    .maybeSingle()

  if (byId) {
    targetProfile = byId
  } else {
    // 2. Try finding target by users.auth_id
    const { data: byAuth } = await supabase
      .from('users')
      .select('id, display_name, avatar_url')
      .eq('auth_id', targetUserId)
      .maybeSingle()

    if (byAuth) {
      targetProfile = byAuth
    } else {
      // 3. Try finding target by seller_profile (e.g. demo vendors or business profiles)
      const { data: seller } = await supabase
        .from('nm_seller_profiles')
        .select('id, business_name, logo_url, user_id')
        .or(`id.eq.${targetUserId},user_id.eq.${targetUserId}`)
        .maybeSingle()

      if (seller) {
        targetProfile = {
          id: seller.user_id || seller.id,
          display_name: seller.business_name || 'Artisan Seller',
          avatar_url: seller.logo_url ?? null,
        }
      }
    }
  }

  if (!targetProfile) throw new Error('Artisan or user profile not found')

  const apiKey = process.env.STREAM_API_KEY || process.env.NEXT_PUBLIC_STREAM_KEY!
  const apiSecret = process.env.STREAM_SECRET_KEY || process.env.STREAM_API_SECRET!

  if (!apiKey || !apiSecret) {
    throw new Error('Stream Chat configuration missing on server')
  }

  const streamServerClient = new StreamClient(apiKey, apiSecret)

  // Ensure both users exist in Stream Chat before creating/getting channel
  await streamServerClient.upsertUsers([
    {
      id: currentUserId,
      name: currentDisplayName,
      image: currentAvatarUrl ?? undefined,
    },
    {
      id: targetProfile.id,
      name: targetProfile.display_name || 'User',
      image: targetProfile.avatar_url ?? undefined,
    },
  ])

  // Deterministic channel id — always same pair, same channel
  const sortedIds = [currentUserId, targetProfile.id].sort()
  const channelId = `dm_${sortedIds[0].slice(0, 8)}_${sortedIds[1].slice(0, 8)}`

  const channel = streamServerClient.chat.channel('messaging', channelId)
  await channel.getOrCreate({
    data: {
      created_by_id: currentUserId,
      members: [{ user_id: currentUserId }, { user_id: targetProfile.id }],
    },
  })

  return { channelId }
}

/**
 * Fetch users the current user follows (for "People you follow" in chat).
 */
export async function fetchFollowingForChat(): Promise<
  Array<{ id: string; username: string; display_name: string; avatar_url: string | null }>
> {
  const supabase = await createClient()
  const { authUser, profile } = await getCurrentUser()
  if (!authUser || !profile) return []

  const { data } = await supabase
    .from('user_follows')
    .select('following:users!user_follows_following_id_fkey(id, username, display_name, avatar_url)')
    .eq('follower_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(30)

  return ((data ?? []) as any[])
    .map((r) => r.following)
    .filter(Boolean)
}

/**
 * Fetch suggested users to follow (active posters not already followed).
 */
export async function fetchSuggestedUsers(): Promise<
  Array<{ id: string; username: string; display_name: string; avatar_url: string | null; isFollowing: boolean }>
> {
  const supabase = await createClient()
  const { authUser, profile } = await getCurrentUser()
  if (!authUser || !profile) return []

  // People already followed + recent active posters — independent queries, run concurrently
  const [{ data: follows }, { data: posts }] = await Promise.all([
    supabase
      .from('user_follows')
      .select('following_id')
      .eq('follower_id', profile.id),
    supabase
      .from('posts')
      .select('author_id, author:users!posts_author_id_fkey(id, username, display_name, avatar_url)')
      .neq('author_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const followedIds = new Set((follows ?? []).map((f: any) => f.following_id))

  const seen = new Set<string>()
  const suggestions: Array<{ id: string; username: string; display_name: string; avatar_url: string | null; isFollowing: boolean }> = []

  for (const row of (posts ?? []) as any[]) {
    const u = row.author
    if (!u || seen.has(u.id)) continue
    seen.add(u.id)
    suggestions.push({
      id: u.id,
      username: u.username ?? '',
      display_name: u.display_name ?? '',
      avatar_url: u.avatar_url ?? null,
      isFollowing: followedIds.has(u.id),
    })
    if (suggestions.length >= 10) break
  }

  return suggestions
}

/**
 * Creates a Stream Chat group channel.
 * Validates session server-side; uses the Stream server SDK to create the channel.
 */
export async function createGroupChat(name: string, memberIds: string[]) {
  const supabase = await createClient()
  const { authUser, profile } = await getCurrentUser()

  if (!authUser) {
    throw new Error('Unauthorized')
  }

  const currentUserId = profile?.id || authUser.id

  if (!name.trim()) {
    throw new Error('Group name is required')
  }

  if (memberIds.length < 2) {
    throw new Error('A group chat requires at least 2 other members')
  }

  const apiKey = process.env.STREAM_API_KEY || process.env.NEXT_PUBLIC_STREAM_KEY!
  const apiSecret = process.env.STREAM_SECRET_KEY || process.env.STREAM_API_SECRET!

  if (!apiKey || !apiSecret) {
    throw new Error('Stream Chat configuration missing on server')
  }

  const streamServerClient = new StreamClient(apiKey, apiSecret)

  // Include the creator in the members list
  const allMemberIds = Array.from(new Set([currentUserId, ...memberIds]))

  // Fetch all member details from Supabase so we can upsert them in Stream
  const { data: memberProfiles } = await supabase
    .from('users')
    .select('id, display_name, avatar_url')
    .in('id', allMemberIds)

  if (memberProfiles && memberProfiles.length > 0) {
    await streamServerClient.upsertUsers(
      memberProfiles.map((m) => ({
        id: m.id,
        name: m.display_name || 'User',
        image: m.avatar_url ?? undefined,
      }))
    )
  }

  // Build channel id — deterministic based on timestamp + creator
  const channelId = `group_${Date.now()}_${currentUserId.slice(0, 8)}`

  // Use the chat sub-client to create the channel
  const channel = streamServerClient.chat.channel('messaging', channelId)
  await channel.getOrCreate({
    data: {
      created_by_id: currentUserId,
      members: allMemberIds.map((id) => ({ user_id: id })),
      custom: { name: name.trim() },
    },
  })

  const creatorName =
    memberProfiles?.find((m) => m.id === currentUserId)?.display_name ||
    profile?.display_name ||
    'Someone'
  await notifyAddedToGroup(memberIds, currentUserId, creatorName, channelId, name)

  return { channelId }
}

/**
 * Fetch a single user's public profile by their UUID.
 */
export async function getUserProfileById(userId: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('users')
    .select('id, username, display_name, avatar_url, bio, verified, location, created_at')
    .eq('id', userId)
    .single()
  return data
}

/**
 * Fetch multiple users' profiles by their UUIDs (for group member list).
 */
export async function getChannelMembersProfiles(userIds: string[]) {
  if (!userIds || userIds.length === 0) return []
  const supabase = await createClient()
  const { data } = await supabase
    .from('users')
    .select('id, username, display_name, avatar_url, bio, verified, location, created_at')
    .in('id', userIds)
  return data ?? []
}

/**
 * Add members to an existing group chat.
 */
export async function addMembersToGroupChat(channelId: string, memberIds: string[]) {
  const supabase = await createClient()
  const { authUser, profile } = await getCurrentUser()
  if (!authUser) throw new Error('Unauthorized')

  const currentUserId = profile?.id || authUser.id
  const currentDisplayName = profile?.display_name || 'A member'

  if (!memberIds || memberIds.length === 0) {
    throw new Error('No members selected')
  }

  // Fetch member profiles from Supabase to ensure they exist and have display names
  const { data: memberProfiles } = await supabase
    .from('users')
    .select('id, display_name, avatar_url')
    .in('id', memberIds)

  const serverClient = getStreamServerClient()

  // Ensure added users exist in Stream
  if (memberProfiles && memberProfiles.length > 0) {
    await serverClient.upsertUsers(
      memberProfiles.map((m) => ({
        id: m.id,
        name: m.display_name || 'User',
        image: m.avatar_url ?? undefined,
      }))
    )
  }

  const channel = serverClient.channel('messaging', channelId)
  const names = memberProfiles?.map((m) => m.display_name).filter(Boolean).join(', ') || 'new members'
  
  await channel.addMembers(memberIds, {
    text: `${currentDisplayName} added ${names} to the group`,
    user_id: currentUserId,
  })

  let groupName: string | null = null
  try {
    const state = await channel.query()
    groupName = ((state.channel as any)?.name as string | undefined) ?? null
  } catch {
    // name is cosmetic; notify anyway
  }
  await notifyAddedToGroup(memberIds, currentUserId, currentDisplayName, channelId, groupName)

  return { success: true }
}

/**
 * Remove a member from a group chat (admin or member themselves).
 */
export async function removeMemberFromGroupChat(channelId: string, targetUserId: string) {
  const supabase = await createClient()
  const { authUser, profile } = await getCurrentUser()
  if (!authUser) throw new Error('Unauthorized')

  const currentUserId = profile?.id || authUser.id
  const currentDisplayName = profile?.display_name || 'Admin'

  const serverClient = getStreamServerClient()
  const channel = serverClient.channel('messaging', channelId)

  // Query channel to check if caller is the creator or the member themselves
  const channelState = await channel.query()
  const createdById =
    (channelState.channel.created_by as any)?.id ||
    (channelState.channel as any).created_by_id

  const isCreator = createdById === currentUserId
  const isSelf = targetUserId === currentUserId

  if (!isCreator && !isSelf) {
    throw new Error('Only the group admin can remove members')
  }

  const { data: targetProfile } = await supabase
    .from('users')
    .select('display_name')
    .eq('id', targetUserId)
    .single()

  const targetName = targetProfile?.display_name || 'A member'

  await channel.removeMembers([targetUserId], {
    text: isSelf
      ? `${currentDisplayName} left the group`
      : `${currentDisplayName} removed ${targetName} from the group`,
    user_id: currentUserId,
  })

  return { success: true }
}

/**
 * Current user leaves a group chat.
 */
export async function leaveGroupChat(channelId: string) {
  const supabase = await createClient()
  const { authUser, profile } = await getCurrentUser()
  if (!authUser) throw new Error('Unauthorized')

  const currentUserId = profile?.id || authUser.id
  const currentDisplayName = profile?.display_name || 'A member'

  const serverClient = getStreamServerClient()
  const channel = serverClient.channel('messaging', channelId)

  await channel.removeMembers([currentUserId], {
    text: `${currentDisplayName} left the group`,
    user_id: currentUserId,
  })

  return { success: true }
}

/**
 * Delete or hide conversation and clear history for the calling user.
 */
export async function deleteOrHideConversation(channelId: string) {
  const supabase = await createClient()
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !authUser) throw new Error('Unauthorized')

  const { data: profile } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', authUser.id)
    .single()
  if (!profile) throw new Error('User profile not found')

  const serverClient = getStreamServerClient()
  const channel = serverClient.channel('messaging', channelId)

  // Hide the channel for this user and clear history
  await channel.hide(profile.id, true)

  return { success: true }
}

/**
 * Block a user in Stream Chat while preserving message history.
 */
export async function blockUserChat(targetUserId: string, channelId?: string) {
  const supabase = await createClient()
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !authUser) throw new Error('Unauthorized')

  const { data: profile } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', authUser.id)
    .single()
  if (!profile) throw new Error('User profile not found')

  const serverClient = getStreamServerClient()
  await serverClient.blockUser(targetUserId, profile.id)

  if (channelId) {
    try {
      const channel = serverClient.channel('messaging', channelId)
      // Do NOT call channel.hide(..., true) which deletes history!
      // We preserve prior messages intact while tagging channel metadata.
      await channel.updatePartial({
        set: {
          [`blocked_by_${profile.id}`]: true,
        },
      })
    } catch {
      // Ignore channel update failure
    }
  }

  return { success: true }
}

/**
 * Unblock a user in Stream Chat and restore interaction state.
 */
export async function unblockUserChat(targetUserId: string, channelId?: string) {
  const supabase = await createClient()
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !authUser) throw new Error('Unauthorized')

  const { data: profile } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', authUser.id)
    .single()
  if (!profile) throw new Error('User profile not found')

  const serverClient = getStreamServerClient()
  await serverClient.unBlockUser(targetUserId, profile.id)

  if (channelId) {
    try {
      const channel = serverClient.channel('messaging', channelId)
      await channel.updatePartial({
        unset: [`blocked_by_${profile.id}` as any],
      })
    } catch {
      // Ignore channel update failure
    }
  }

  return { success: true }
}

export interface BlockedUserItem {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  blocked_at?: string
}

/**
 * Fetch users blocked by the current authenticated user.
 */
export async function fetchBlockedUsers(): Promise<BlockedUserItem[]> {
  const supabase = await createClient()
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !authUser) return []

  const { data: profile } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', authUser.id)
    .single()
  if (!profile) return []

  const serverClient = getStreamServerClient()
  try {
    const res = await serverClient.getBlockedUsers(profile.id)
    const blocks = res.blocks || []
    if (blocks.length === 0) return []

    const blockedUserIds = blocks
      .map((b) => b.blocked_user_id || (b.blocked_user as any)?.id)
      .filter(Boolean)

    // Enrich with Supabase profile data to guarantee fresh display names and avatars
    const { data: userProfiles } = await supabase
      .from('users')
      .select('id, username, display_name, avatar_url')
      .in('id', blockedUserIds)

    const profileMap = new Map((userProfiles || []).map((u) => [u.id, u]))

    return blocks.map((b) => {
      const bId = b.blocked_user_id || (b.blocked_user as any)?.id
      const p = profileMap.get(bId)
      return {
        id: bId,
        username: p?.username || (b.blocked_user as any)?.username || (b.blocked_user as any)?.name || 'User',
        display_name: p?.display_name || (b.blocked_user as any)?.name || 'User',
        avatar_url: p?.avatar_url || (b.blocked_user as any)?.image || null,
        blocked_at: b.created_at || (b as any).blocked_at || undefined,
      }
    })
  } catch (err) {
    console.error('Failed to fetch blocked users from Stream:', err)
    return []
  }
}

/**
 * Fetch candidate users to add to a group chat (excluding existing members).
 */
export async function fetchAvailableUsersToAdd(channelId: string, existingMemberIds: string[]) {
  const supabase = await createClient()
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser()
  if (!authUser) return []

  const { data: profile } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', authUser.id)
    .single()
  if (!profile) return []

  const excludeSet = new Set([...existingMemberIds, profile.id])

  // 1. People current user follows
  const { data: follows } = await supabase
    .from('user_follows')
    .select('following:users!user_follows_following_id_fkey(id, username, display_name, avatar_url, verified)')
    .eq('follower_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(50)

  const candidates: Array<{
    id: string
    username: string
    display_name: string
    avatar_url: string | null
    verified?: boolean
  }> = []
  const seen = new Set<string>()

  for (const row of (follows ?? []) as any[]) {
    const u = row.following
    if (!u || excludeSet.has(u.id) || seen.has(u.id)) continue
    seen.add(u.id)
    candidates.push({
      id: u.id,
      username: u.username ?? '',
      display_name: u.display_name ?? '',
      avatar_url: u.avatar_url ?? null,
      verified: Boolean(u.verified),
    })
  }

  // 2. Also fetch active users to supplement if list is short
  if (candidates.length < 20) {
    const { data: activeUsers } = await supabase
      .from('users')
      .select('id, username, display_name, avatar_url, verified')
      .order('created_at', { ascending: false })
      .limit(40)

    for (const u of activeUsers ?? []) {
      if (!u || excludeSet.has(u.id) || seen.has(u.id)) continue
      seen.add(u.id)
      candidates.push({
        id: u.id,
        username: u.username ?? '',
        display_name: u.display_name ?? '',
        avatar_url: u.avatar_url ?? null,
        verified: Boolean(u.verified),
      })
      if (candidates.length >= 30) break
    }
  }

  return candidates
}
