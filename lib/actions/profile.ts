'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/supabase/auth'
import { setWalletPin } from '@/lib/wallet-pin'
import { rateLimit, RATE_LIMITED } from '@/lib/rate-limit'

// ─── Validation schemas ───────────────────────────────────────────────────────

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be 30 characters or fewer')
  .regex(
    /^[a-zA-Z0-9_]+$/,
    'Username may only contain letters, numbers, and underscores',
  )
  .refine((v) => !v.toLowerCase().startsWith('user_'), {
    message: 'Username cannot start with "user_". Please choose a personalized username.',
  })
  .transform((v) => v.toLowerCase())

/** Days between username changes. Enforced by the users_enforce_username_change trigger. */
const USERNAME_COOLDOWN_DAYS = 30

const onboardingSchema = z.object({
  display_name: z
    .string()
    .min(1, 'Display name is required')
    .max(50, 'Display name must be 50 characters or fewer'),
  username: usernameSchema,
  bio: z
    .string()
    .max(160, 'Bio must be 160 characters or fewer')
    .optional()
    .or(z.literal('')),
  profession: z.string().max(100).optional().or(z.literal('')),
  avatar_url: z.string().url().optional().or(z.literal('')),
  location: z.string().max(100).optional().or(z.literal('')),
})

const updateProfileSchema = z.object({
  display_name: z
    .string()
    .min(1, 'Display name is required')
    .max(50, 'Display name must be 50 characters or fewer'),
  bio: z
    .string()
    .max(160, 'Bio must be 160 characters or fewer')
    .optional()
    .or(z.literal('')),
  profession: z.string().max(100).optional().or(z.literal('')),
  avatar_url: z.string().url().optional().or(z.literal('')),
})

const updatePrivacySchema = z.object({
  is_private: z.boolean(),
})

// Any subset of the switches; only the ones given are changed.
const updateNotificationsSchema = z
  .object({
    notifications_follows: z.boolean(),
    notifications_reactions: z.boolean(),
    notifications_comments: z.boolean(),
    notifications_mentions: z.boolean(),
    notifications_email: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0)

export type NotificationSettingsUpdate = z.infer<typeof updateNotificationsSchema>

// ─── Types ────────────────────────────────────────────────────────────────────

export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: string }

// ─── Server Actions ───────────────────────────────────────────────────────────

/**
 * Completes the onboarding flow for a newly registered user.
 * Updates the users row and sets onboarded=true, then redirects to /app/feed.
 * Requirements: 3.1, 3.2, 3.3, 3.4
 */
 export async function completeOnboarding(formData: {
  display_name: string
  username: string
  bio?: string
  profession?: string
  avatar_url?: string
  location?: string
}): Promise<ActionResult> {
  const supabase = await createClient()

  // 1. Verify session
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return {
      success: false,
      error: 'You must be signed in to complete onboarding.',
    }
  }

  // 2. Validate input
  const parsed = onboardingSchema.safeParse(formData)

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.errors[0]?.message ?? 'Invalid input.',
    }
  }

  const {
    display_name,
    username,
    bio,
    profession,
    avatar_url,
    location,
  } = parsed.data

  // Use service client to query and write to users table to avoid RLS permission blocks on un-onboarded accounts
  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? createServiceClient() : supabase

  // 3. Check whether this user already has a profile (by auth_id, id, or email)
  const cleanEmail = (user.email || '').trim().toLowerCase()

  let existingProfile: { id: string; auth_id: string | null; username: string | null; email: string | null } | null = null

  // Check by auth_id or id first
  const { data: profileLookupData } = await db
    .from('users')
    .select('id, auth_id, username, email')
    .or(`auth_id.eq.${user.id},id.eq.${user.id}`)
    .maybeSingle()

  if (profileLookupData) {
    existingProfile = profileLookupData
  } else if (cleanEmail) {
    // If not found, check by email
    const { data: emailMatch } = await db
      .from('users')
      .select('id, auth_id, username, email')
      .eq('email', cleanEmail)
      .maybeSingle()

    if (emailMatch) {
      existingProfile = emailMatch
    }
  }

  // 4. Check username uniqueness (case-insensitive)
  const { data: existingUsername, error: usernameError } = await db
    .from('users')
    .select('id, auth_id, username')
    .ilike('username', username)
    .maybeSingle()

  if (usernameError) {
    console.error('Username check error:', usernameError)

    return {
      success: false,
      error: 'Unable to check username availability.',
    }
  }

  if (
    existingUsername &&
    existingUsername.auth_id !== user.id &&
    existingUsername.id !== user.id &&
    (!existingProfile || existingUsername.id !== existingProfile.id)
  ) {
    return {
      success: false,
      error: 'That username is already taken. Please choose another.',
    }
  }

  // 5. Data to save
  const profileData = {
    display_name,
    fullname: display_name,
    username,
    bio: bio || null,
    profession: profession || null,
    avatar_url: avatar_url || null,
    location: location || null,
    onboarded: true,
    auth_id: user.id,
    updated_at: new Date().toISOString(),
  }

  // 6. Update existing profile or create new one
  if (existingProfile) {
    const { error: updateError } = await db
      .from('users')
      .update(profileData)
      .eq('id', existingProfile.id)

    if (updateError) {
      console.error('completeOnboarding update error:', updateError)

      return {
        success: false,
        error: `Profile update failed: ${updateError.message}`,
      }
    }
  } else {
    const { error: insertError } = await db
      .from('users')
      .upsert({
        id: user.id,
        email: cleanEmail,
        ...profileData,
      }, { onConflict: 'id' })

    if (insertError) {
      console.error('completeOnboarding insert error:', insertError)

      if (insertError.code === '23505') {
        return {
          success: false,
          error: 'That username or account already exists. Please try signing in.',
        }
      }

      return {
        success: false,
        error: 'Failed to create your profile. Please try again.',
      }
    }
  }

  // 8. Revalidate pages that display the profile
  revalidatePath('/app')
  revalidatePath('/app/feed')
  revalidatePath('/app/profile')
  revalidatePath('/app/settings')

  // Cache the "onboarded" flag in a cookie so middleware can skip the
  // users.onboarded DB query on future navigations — this flag only ever
  // flips false -> true, never back, so it's safe to cache indefinitely.
  const cookieStore = await cookies()
  cookieStore.set('onboarded', '1', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })

  return { success: true }
}
/**
 * Updates display_name, bio, profession, and avatar_url for the current user.
 * Requirements: 3.2, 3.5, 3.6
 */
export async function updateProfile(formData: {
  display_name: string
  bio?: string
  profession?: string
  avatar_url?: string
}): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'You must be signed in to update your profile.' }
  }

  const parsed = updateProfileSchema.safeParse(formData)
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0]?.message ?? 'Invalid input.' }
  }

  const { display_name, bio, profession, avatar_url } = parsed.data

  const { error: updateError } = await supabase
    .from('users')
    .update({
      display_name,
      bio: bio || null,
      profession: profession || null,
      avatar_url: avatar_url || null,
      updated_at: new Date().toISOString(),
    })
    .eq('auth_id', user.id)

  if (updateError) {
    console.error('updateProfile error:', updateError.message)
    return { success: false, error: 'Failed to update profile. Please try again.' }
  }

  revalidatePath('/app/settings')

  return { success: true }
}

/**
 * Changes the current user's username: once every USERNAME_COOLDOWN_DAYS.
 * The database trigger enforces the cooldown and records the old username
 * (so /app/profile/<old> redirects); this checks first for friendly errors.
 */
export async function changeUsername(formData: {
  username: string
}): Promise<ActionResult<{ username: string }>> {
  const { authUser, profile } = await getCurrentUser()
  if (!authUser || !profile) {
    return { success: false, error: 'You must be signed in to change your username.' }
  }

  if (!(await rateLimit(`username-change:${profile.id}`, 10, 3600))) return { success: false, error: RATE_LIMITED }

  const parsed = usernameSchema.safeParse(formData.username)
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0]?.message ?? 'Invalid username.' }
  }
  const username = parsed.data

  if (username === profile.username?.toLowerCase()) {
    return { success: false, error: 'That’s already your username.' }
  }

  const nextAllowed = nextUsernameChangeAt(profile.username_changed_at)
  if (nextAllowed) {
    return { success: false, error: `You can change your username again on ${formatChangeDate(nextAllowed)}.` }
  }

  const db = createServiceClient()
  const { data: taken, error: lookupError } = await db
    .from('users')
    .select('id')
    // Case-insensitive exact match: escape "_", which ilike treats as a wildcard.
    .ilike('username', username.replace(/_/g, '\\_'))
    .neq('id', profile.id)
    .maybeSingle()

  if (lookupError) {
    console.error('changeUsername lookup error:', lookupError)
    return { success: false, error: 'Unable to check username availability.' }
  }
  if (taken) {
    return { success: false, error: 'That username is already taken. Please choose another.' }
  }

  const { error: updateError } = await db
    .from('users')
    .update({ username, updated_at: new Date().toISOString() })
    .eq('id', profile.id)

  if (updateError) {
    if (updateError.code === '23505') {
      return { success: false, error: 'That username is already taken. Please choose another.' }
    }
    if (updateError.message.includes('username_cooldown')) {
      return { success: false, error: `You can only change your username once every ${USERNAME_COOLDOWN_DAYS} days.` }
    }
    console.error('changeUsername update error:', updateError)
    return { success: false, error: 'Failed to change your username. Please try again.' }
  }

  revalidatePath('/app', 'layout')

  return { success: true, data: { username } }
}

/** When the user may next change their username, or null if they can now. */
function nextUsernameChangeAt(changedAt: string | null | undefined): Date | null {
  if (!changedAt) return null
  const next = new Date(new Date(changedAt).getTime() + USERNAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1000)
  return next.getTime() > Date.now() ? next : null
}

function formatChangeDate(d: Date) {
  return d.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' })
}

/**
 * Sets or changes the wallet PIN (4–6 digits, shared with the mobile app).
 * If the user already has a PIN, current_pin must be provided and correct.
 */
export async function setPin(formData: {
  pin: string
  current_pin?: string
}): Promise<ActionResult> {
  const { profile } = await getCurrentUser()
  if (!profile) {
    return { success: false, error: 'You must be signed in to set a PIN.' }
  }

  if (!(await rateLimit(`pin-set:${profile.id}`, 5, 900))) return { success: false, error: RATE_LIMITED }

  const result = await setWalletPin(profile.id, formData.pin, formData.current_pin || undefined)
  if (!result.ok) return { success: false, error: result.error }

  revalidatePath('/app/settings')
  revalidatePath('/app/wallet')

  return { success: true }
}

/**
 * Updates the is_private flag for the current user.
 */
export async function updatePrivacy(formData: {
  is_private: boolean
}): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'You must be signed in.' }
  }

  const parsed = updatePrivacySchema.safeParse(formData)
  if (!parsed.success) {
    return { success: false, error: 'Invalid input.' }
  }

  const { error: updateError } = await supabase
    .from('users')
    .update({ is_private: parsed.data.is_private, updated_at: new Date().toISOString() })
    .eq('auth_id', user.id)

  if (updateError) {
    return { success: false, error: 'Failed to update privacy setting.' }
  }

  revalidatePath('/app/settings')

  return { success: true }
}

/**
 * Updates notification switches for the current user: the four topics and
 * notification emails (notifications_email). Pass only the ones to change.
 */
export async function updateNotifications(formData: NotificationSettingsUpdate): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'You must be signed in.' }
  }

  const parsed = updateNotificationsSchema.safeParse(formData)
  if (!parsed.success) {
    return { success: false, error: 'Invalid input.' }
  }

  const { error: updateError } = await supabase
    .from('users')
    .update({
      ...parsed.data,
      updated_at: new Date().toISOString(),
    })
    .eq('auth_id', user.id)

  if (updateError) {
    return { success: false, error: 'Failed to update notification settings.' }
  }

  // The app layout passes the topic switches to the pop-ups; settings and
  // the notifications page show them.
  revalidatePath('/app', 'layout')

  return { success: true }
}

/**
 * Follow a user by targetId.
 * Inserts a user_follows row and a notification for the target user.
 * Requirements: 6.7, 6.8
 */
export async function followUser(targetId: string): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'You must be signed in to follow users.' }
  }

  // Get current user's platform profile id
  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', user.id)
    .single()

  if (profileError || !profile) {
    return { success: false, error: 'User profile not found.' }
  }

  if (profile.id === targetId) {
    return { success: false, error: 'You cannot follow yourself.' }
  }

  // Insert follow row (ignore if already following)
  const { error: followError } = await supabase
    .from('user_follows')
    .insert({ follower_id: profile.id, following_id: targetId })

  if (followError) {
    if (followError.code === '23505') {
      // Already following — treat as success
      return { success: true }
    }
    console.error('followUser error:', followError.message)
    return { success: false, error: 'Failed to follow user. Please try again.' }
  }

  // The follow notification is created by the on_new_follower_notification trigger.

  revalidatePath('/app/profile')

  return { success: true }
}

/**
 * Unfollow a user by targetId.
 * Deletes the user_follows row.
 * Requirements: 6.9
 */
export async function unfollowUser(targetId: string): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'You must be signed in to unfollow users.' }
  }

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', user.id)
    .single()

  if (profileError || !profile) {
    return { success: false, error: 'User profile not found.' }
  }

  const { error: unfollowError } = await supabase
    .from('user_follows')
    .delete()
    .eq('follower_id', profile.id)
    .eq('following_id', targetId)

  if (unfollowError) {
    console.error('unfollowUser error:', unfollowError.message)
    return { success: false, error: 'Failed to unfollow user. Please try again.' }
  }

  revalidatePath('/app/profile')

  return { success: true }
}

/**
 * Fetch paginated followers or following list for a user.
 */
export async function fetchFollowList(
  userId: string,
  type: 'followers' | 'following',
  cursor: string | null,
  limit: number = 20
): Promise<{
  users: Array<{ id: string; username: string; display_name: string; avatar_url: string | null }>
  nextCursor: string | null
}> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) return { users: [], nextCursor: null }

  if (type === 'followers') {
    // people who follow userId
    let query = supabase
      .from('user_follows')
      .select('follower:users!user_follows_follower_id_fkey(id, username, display_name, avatar_url), created_at')
      .eq('following_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit + 1)

    if (cursor) query = query.lt('created_at', cursor)

    const { data, error } = await query
    if (error || !data) return { users: [], nextCursor: null }

    const hasMore = data.length > limit
    const page = hasMore ? data.slice(0, limit) : data

    return {
      users: page.map((r: any) => r.follower).filter(Boolean),
      nextCursor: hasMore ? page[page.length - 1].created_at : null,
    }
  } else {
    // people userId follows
    let query = supabase
      .from('user_follows')
      .select('following:users!user_follows_following_id_fkey(id, username, display_name, avatar_url), created_at')
      .eq('follower_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit + 1)

    if (cursor) query = query.lt('created_at', cursor)

    const { data, error } = await query
    if (error || !data) return { users: [], nextCursor: null }

    const hasMore = data.length > limit
    const page = hasMore ? data.slice(0, limit) : data

    return {
      users: page.map((r: any) => r.following).filter(Boolean),
      nextCursor: hasMore ? page[page.length - 1].created_at : null,
    }
  }
}


/**
 * Permanently deletes the authenticated user's account.
 * Removes the users row and revokes the Supabase auth session.
 * Financial/legal records are retained by DB-level policies.
 */
export async function deleteAccount(): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !authUser) {
    return { success: false, error: 'Not authenticated.' }
  }

  // Resolve the platform users.id
  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', authUser.id)
    .single()

  if (profileError || !profile) {
    return { success: false, error: 'User profile not found.' }
  }

  // Delete the users row — cascades are handled by DB foreign keys
  const { error: deleteError } = await supabase
    .from('users')
    .delete()
    .eq('id', profile.id)

  if (deleteError) {
    console.error('deleteAccount error:', deleteError)
    return { success: false, error: 'Failed to delete account. Please try again or contact support.' }
  }

  // Purge the auth user row from Supabase auth.users to eliminate orphaned credentials (CWE-284)
  try {
    const admin = createServiceClient()
    await admin.auth.admin.deleteUser(authUser.id)
  } catch (adminErr) {
    console.warn('deleteAccount auth.admin.deleteUser warning:', adminErr)
  }

  // Sign out the auth session
  await supabase.auth.signOut()

  redirect('/')
}

/**
 * Block a user by targetId. Also removes any existing follow relationship
 * in either direction so a blocked user can't keep showing up as a follower.
 */
export async function blockUser(targetId: string): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'You must be signed in to block users.' }
  }

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', user.id)
    .single()

  if (profileError || !profile) {
    return { success: false, error: 'User profile not found.' }
  }

  if (profile.id === targetId) {
    return { success: false, error: 'You cannot block yourself.' }
  }

  // block_user also removes follows in both directions (the other person's
  // follow row isn't deletable by this user directly).
  const { error: blockError } = await supabase.rpc('block_user', { p_target: targetId })

  if (blockError) {
    console.error('blockUser error:', blockError.message)
    return { success: false, error: 'Failed to block user. Please try again.' }
  }

  revalidatePath('/app/feed')

  return { success: true }
}

/**
 * Unblock a previously-blocked user.
 */
export async function unblockUser(targetId: string): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'You must be signed in to unblock users.' }
  }

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', user.id)
    .single()

  if (profileError || !profile) {
    return { success: false, error: 'User profile not found.' }
  }

  const { error: unblockError } = await supabase.rpc('unblock_user', { p_target: targetId })

  if (unblockError) {
    console.error('unblockUser error:', unblockError.message)
    return { success: false, error: 'Failed to unblock user. Please try again.' }
  }

  revalidatePath('/app/feed')

  return { success: true }
}

/**
 * IDs of users the current user has blocked — used to filter them out of
 * feeds, search, and suggestions.
 */
export async function fetchBlockedUserIds(): Promise<string[]> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return []

  const { data: profile } = await supabase
    .from('users')
    .select('id')
    .eq('auth_id', user.id)
    .single()

  if (!profile) return []

  const { data } = await supabase
    .from('blocked_users')
    .select('blocked_id')
    .eq('blocker_id', profile.id)
    .limit(500)

  return (data ?? []).map((row) => row.blocked_id)
}
