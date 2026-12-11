import type { SupabaseClient } from '@supabase/supabase-js'

/*
 * Auto-verified mission metrics. Each one counts real activity from existing
 * app tables, so it can't be self-reported. Server-only (service client).
 *
 * Rules that keep them honest:
 *  - Only activity inside the season window counts (from season start), so
 *    existing sellers don't max out every mission on day one.
 *  - Orders/reviews where the buyer is the seller don't count (no self-buys).
 *  - nm_* tables key users by auth id (users.auth_id), not users.id;
 *    artisan_jobs keys users by users.id.
 *  - Artisan jobs only count when paid through escrow, completed, worth
 *    ₦2,000+, and each customer counts once (no farming with a second account).
 */

/** Smallest completed job that counts towards Artisan missions (kobo). */
export const ARTISAN_MIN_JOB_KOBO = 200_000

export interface MetricSubject
{
    /** users.id */
    userId: string
    /** users.auth_id (falls back to users.id) — what nm_* tables reference */
    authId: string
    /** ISO timestamp; activity before this is ignored */
    since: string
}

type MetricFn = (db: SupabaseClient, s: MetricSubject) => Promise<number>

async function sellerProfileIds(db: SupabaseClient, authId: string): Promise<string[]>
{
    const { data } = await db.from('nm_seller_profiles').select('id').eq('user_id', authId)
    return (data ?? []).map((r: { id: string }) => r.id)
}

export const METRICS: Record<string, MetricFn> = {
    /** 1 when the seller profile has a business name, logo and state. */
    async seller_profile_complete(db, s)
    {
        const { data } = await db
            .from('nm_seller_profiles')
            .select('business_name, logo_url, state')
            .eq('user_id', s.authId)
            .limit(1)
            .maybeSingle()
        return data && data.business_name?.trim() && data.logo_url && data.state ? 1 : 0
    },

    /** Active listings created this season. */
    async listings_active(db, s)
    {
        const { count } = await db
            .from('nm_listings')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', s.authId)
            .eq('is_active', true)
            .gte('created_at', s.since)
        return count ?? 0
    },

    /** Delivered orders this season, excluding self-purchases. */
    async orders_delivered(db, s)
    {
        const ids = await sellerProfileIds(db, s.authId)
        if (ids.length === 0) return 0
        const { count } = await db
            .from('nm_orders')
            .select('id', { count: 'exact', head: true })
            .in('seller_id', ids)
            .eq('status', 'delivered')
            .neq('buyer_id', s.authId)
            .gte('created_at', s.since)
        return count ?? 0
    },

    /** Reviews of 4★+ on the user's listings this season, excluding their own. */
    async good_reviews(db, s)
    {
        const { data: listings } = await db.from('nm_listings').select('id').eq('user_id', s.authId).limit(1000)
        const ids = (listings ?? []).map((r: { id: string }) => r.id)
        if (ids.length === 0) return 0
        const { count } = await db
            .from('nm_reviews')
            .select('id', { count: 'exact', head: true })
            .in('listing_id', ids)
            .gte('rating', 4)
            .neq('reviewer_id', s.authId)
            .gte('created_at', s.since)
        return count ?? 0
    },

    /** Livestreams the user actually went live on this season. */
    async live_sessions(db, s)
    {
        const { count } = await db
            .from('live_streams')
            .select('id', { count: 'exact', head: true })
            .eq('host_id', s.userId)
            .not('started_at', 'is', null)
            .gte('started_at', s.since)
        return count ?? 0
    },
}

async function serviceListingIds(db: SupabaseClient, authId: string, activeOnly = true): Promise<string[]>
{
    let q = db.from('nm_listings').select('id').eq('user_id', authId).eq('listing_type', 'service')
    if (activeOnly) q = q.eq('is_active', true)
    const { data } = await q.limit(500)
    return (data ?? []).map((r: { id: string }) => r.id)
}

// ─── Artisan Competition ─────────────────────────────────────────────────────

Object.assign(METRICS, {
    /** 1 when the user has an active service with a photo, a clear description (50+ characters) and a state. */
    async artisan_profile_complete(db: SupabaseClient, s: MetricSubject)
    {
        const { data } = await db.from('nm_listings').select('id, description, state')
            .eq('user_id', s.authId).eq('listing_type', 'service').eq('is_active', true).limit(50)
        const ready = ((data ?? []) as { id: string; description: string | null; state: string | null }[])
            .filter((l) => (l.description ?? '').trim().length >= 50 && l.state)
        if (ready.length === 0) return 0
        const { count } = await db.from('nm_listing_images').select('id', { count: 'exact', head: true }).in('listing_id', ready.map((l) => l.id))
        return (count ?? 0) > 0 ? 1 : 0
    },

    /** Active services (service listings) the user offers. */
    async service_listings_active(db: SupabaseClient, s: MetricSubject)
    {
        return (await serviceListingIds(db, s.authId)).length
    },

    /** Photos across the user's active services. */
    async service_photos(db: SupabaseClient, s: MetricSubject)
    {
        const ids = await serviceListingIds(db, s.authId)
        if (ids.length === 0) return 0
        const { count } = await db.from('nm_listing_images').select('id', { count: 'exact', head: true }).in('listing_id', ids)
        return count ?? 0
    },

    /** Job requests the artisan quoted this season. */
    async artisan_quotes_sent(db: SupabaseClient, s: MetricSubject)
    {
        const { count } = await db.from('artisan_jobs').select('id', { count: 'exact', head: true })
            .eq('artisan_id', s.userId).not('quoted_at', 'is', null).gte('quoted_at', s.since)
        return count ?? 0
    },

    /** Different customers with a completed, escrow-paid job of ₦2,000+ this season. */
    async artisan_jobs_completed(db: SupabaseClient, s: MetricSubject)
    {
        const { data } = await db.from('artisan_jobs').select('customer_id')
            .eq('artisan_id', s.userId).eq('status', 'completed')
            .gte('quote_kobo', ARTISAN_MIN_JOB_KOBO).gte('completed_at', s.since).limit(5000)
        return countDistinctCustomers((data ?? []) as { customer_id: string }[], s.userId)
    },

    /** 4★+ reviews on the user's services this season, one per reviewer, excluding their own. */
    async good_service_reviews(db: SupabaseClient, s: MetricSubject)
    {
        const ids = await serviceListingIds(db, s.authId, false)
        if (ids.length === 0) return 0
        const { data } = await db.from('nm_reviews').select('reviewer_id')
            .in('listing_id', ids).gte('rating', 4).neq('reviewer_id', s.authId).gte('created_at', s.since).limit(5000)
        return new Set(((data ?? []) as { reviewer_id: string }[]).map((r) => r.reviewer_id)).size
    },
} satisfies Record<string, MetricFn>)

/** Distinct customers, never counting the artisan themself. */
export function countDistinctCustomers(rows: { customer_id: string }[], artisanId: string): number
{
    return new Set(rows.map((r) => r.customer_id).filter((c) => c && c !== artisanId)).size
}

/** Runs each distinct metric once. Unknown/failed metrics read as 0. */
export async function measureMetrics(db: SupabaseClient, subject: MetricSubject, metrics: string[]): Promise<Record<string, number>>
{
    const unique = [...new Set(metrics)]
    const values = await Promise.all(unique.map(async (m) =>
    {
        const fn = METRICS[m]
        if (!fn) return 0
        try { return await fn(db, subject) } catch { return 0 }
    }))
    return Object.fromEntries(unique.map((m, i) => [m, values[i]]))
}
