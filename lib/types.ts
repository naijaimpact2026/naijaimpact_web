// ============================================================
// lib/types.ts
// HubNovo – TypeScript types matching the Supabase DB schema
// Column names are snake_case to match the SQL definitions exactly.
// ============================================================

// ─────────────────────────────────────────────
// Core Social Tables
// ─────────────────────────────────────────────

export type User = {
  id: string
  auth_id: string
  email: string
  fullname: string
  username: string
  display_name: string
  bio: string | null
  avatar_url: string | null
  profession: string | null
  verified: boolean
  onboarded: boolean
  notifications_follows: boolean
  notifications_reactions: boolean
  notifications_comments: boolean
  notifications_mentions: boolean
  /** All notification emails on/off (2026-12-18 migration); missing means on. */
  notifications_email?: boolean
  is_private: boolean
  // ── Hubnovo redesign — profile fields (2026-09-12 migration) ──
  cover_url: string | null
  location: string | null
  website_url: string | null
  quote: string | null
  skills: string[]
  impact_points: number
  people_reached: number
  people_trained: number
  jobs_created: number
  communities_impacted: number
  // ModusHive (2026-10-09 migration) — optional until it's applied everywhere
  role?: 'user' | 'creator' | 'admin'
  /** Last username change (2026-12-16 migration). Server-only: not granted to the authenticated role. */
  username_changed_at?: string | null
  created_at: string
  updated_at: string
}

export type UserBadge = {
  id: string
  user_id: string
  badge_key: string
  label: string
  icon: string | null
  awarded_at: string
}

export type Post = {
  id: string
  author_id: string
  type: 'text' | 'image' | 'video'
  caption: string | null
  hashtags: string[]
  created_at: string
  updated_at: string
  allow_comments?: boolean
  allow_sharing?: boolean
  is_featured?: boolean
  audience?: 'public' | 'connections' | 'group' | 'only-me'
  scheduled_at?: string | null
}

export type PostMedia = {
  id: string
  post_id: string
  url: string
  media_type: 'image' | 'video'
  width: number | null
  height: number | null
  duration_s: number | null
  position: number
  created_at: string
}

export type PostComment = {
  id: string
  post_id: string
  author_id: string
  body: string
  created_at: string
}

export type PostReaction = {
  id: string
  post_id: string
  user_id: string
  emoji: string
  created_at: string
}

export type UserFollow = {
  id: string
  follower_id: string
  following_id: string
  created_at: string
}

// ─────────────────────────────────────────────
// Funding / Payments Tables
// ─────────────────────────────────────────────

export type FundingType = 'campaign' | 'project'

export type FundingCategory = {
  id: string
  name: string
  description: string | null
  created_at: string
}

export type FundingTransaction = {
  id: string
  funding_id: string
  user_id: string
  amount: number
  reference: string
  created_at: string
}

export type Campaign = {
  id: string
  user_id: string
  title: string
  funding_type: FundingType
  category_id: string | null
  cover_image_url: string | null
  goal_amount: number
  impact: string | null
  description: string | null
  created_at: string
  updated_at: string
  status?: 'active' | 'closed' | 'completed'
  // Backward compatibility / convenience aliases
  creator_id?: string
  type?: FundingType
  cover_url?: string | null
}

export type FundingPayoutDestination = 'wallet' | 'bank'
export type FundingPayoutStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'

export type FundingPayout = {
  id: string
  funding_id: string
  user_id: string
  amount: number
  destination: FundingPayoutDestination
  status: FundingPayoutStatus
  reference: string
  bank_name?: string | null
  account_number?: string | null
  account_name?: string | null
  bank_code?: string | null
  paystack_transfer_code?: string | null
  notes?: string | null
  created_at: string
  updated_at: string
}

export type CampaignWithdrawalSummary = {
  campaignId: string
  amountRaised: number
  totalWithdrawn: number
  availableBalance: number
  hasPin: boolean
  pastPayouts: FundingPayout[]
}


export type Wallet = {
  id: string
  user_id: string
  balance: number
  created_at: string
  updated_at: string
}

export type TransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'transfer_debit'
  | 'transfer_credit'
  | 'loan_disbursement'
  | 'loan_repayment'
  | 'insurance_premium'
  | 'ajo_contribution'
  | 'ajo_payout'
  | 'savings_topup'
  | 'savings_withdrawal'
  | 'course_purchase'
  | 'campaign_donation'
  | 'marketplace_purchase'
  | 'cac_registration'

export type Transaction = {
  id: string
  user_id: string
  type: TransactionType
  amount: number
  status: 'pending' | 'success' | 'failed'
  ref?: string | null
  reference_id?: string | null
  paystack_ref?: string | null
  description?: string | null
  created_at: string
}

// ─────────────────────────────────────────────
// Learning Tables
// ─────────────────────────────────────────────

export type Course = {
  id: string
  creator_id: string
  title: string
  description: string | null
  category: string
  thumbnail_url: string | null
  price: number
  published: boolean
  created_at: string
  updated_at: string
}

export type CourseSection = {
  id: string
  course_id: string
  title: string
  position: number
  created_at: string
}

export type CourseLesson = {
  id: string
  section_id: string
  title: string
  video_url: string | null
  duration_s: number | null
  position: number
  created_at: string
}

export type CourseEnrollment = {
  id: string
  user_id: string
  course_id: string
  status: 'enrolled' | 'completed' | 'dropped'
  progress: number          // 0–100
  last_lesson_id: string | null
  created_at: string
  updated_at: string
}

export type PricingTier = {
  label: string
  price: number
  description: string
}

export type Service = {
  id: string
  provider_id: string
  title: string
  description: string | null
  category: string
  cover_url: string | null
  pricing_tiers: PricingTier[]
  active: boolean
  created_at: string
  updated_at: string
}

export type NotificationType =
  // Social — current database values
  | 'post_reaction'
  | 'post_comment'
  | 'comment_reaction'
  | 'new_follower'
  | 'mention'
  | 'post_share'

  // Social — legacy application values kept for compatibility
  | 'follow'
  | 'reaction'
  | 'comment'

  // Funding
  | 'funding_contribution'
  | 'funding_milestone'
  | 'funding_ended'

  // Learning
  | 'course_published'
  | 'course_enrollment'
  | 'course_completed'

  // Services
  | 'service_request'
  | 'artisan_job'
  | 'service_completed'
  | 'service_review'

  // Ajo / cooperative
  | 'ajo_contribution'
  | 'ajo_payout'

  // Loans
  | 'loan_approved'
  | 'loan_overdue'

  // Savings
  | 'goal_achieved'

  // Disputes
  | 'dispute_raised'

  // Wallet / Transactions
  | 'wallet_deposit'
  | 'wallet_withdrawal'
  | 'transaction_received'
  | 'transaction_sent'
  | 'transaction_payment_success'
  | 'transaction_payment_failed'
  | 'transaction_pending'

  // Opportunities
  | 'opportunity_funding'
  | 'opportunity_job'
  | 'opportunity_scholarship'
  | 'opportunity_grant'
  | 'opportunity_business'
  | 'opportunity_deadline'

  // Platform updates
  | 'update_platform'
  | 'update_feature'
  | 'update_maintenance'
  | 'update_policy'
  | 'update_announcement'

  // Hubnovo World (Campus Competition) — message in title/body, link in data.url
  | 'competition'

  // System
  | 'chat_message'
  | 'system'
  | 'welcome'

export type Notification = {
  id: string
  user_id: string
  actor_id: string | null
  type: NotificationType
  reference_id: string | null
  read: boolean
  created_at: string
  /** Server-written message (used by 'competition' notifications). */
  title?: string | null
  body?: string | null
  data?: { url?: string | null; [key: string]: unknown } | null
}

// ─────────────────────────────────────────────
// Fintech — shared (columns as in the database)
// ─────────────────────────────────────────────

/** enum fintech_record_status */
export type FintechRecordStatus = 'active' | 'inactive' | 'suspended' | 'closed'

/** enum fintech_payment_status */
export type FintechPaymentStatus = 'pending' | 'paid' | 'failed' | 'overdue' | 'waived'

// ─────────────────────────────────────────────
// Fintech — NaijaAjo (Digital Cooperative Savings)
// ─────────────────────────────────────────────
// Create/join run in ajo_create_group / ajo_join_group. When the last seat is
// taken the database generates every contribution and the payout rotation;
// members pay with pay_ajo_contribution; staff release payouts.

export type AjoFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly'

export type AjoGroup = {
  id: string
  name: string
  description: string | null
  creator_id: string
  contribution_amount: number
  payout_frequency: AjoFrequency
  grace_period_hours: number
  max_members: number
  /** Short code members join with. */
  invite_token: string
  rotation_is_transparent: boolean
  status: FintechRecordStatus
  created_at: string
  updated_at: string
}

export type AjoMember = {
  id: string
  group_id: string
  user_id: string
  payout_position: number | null
  is_active: boolean
  accepted_terms: boolean
  kyc_verified: boolean
  first_contribution_paid: boolean
  joined_at: string
}

export type AjoContribution = {
  id: string
  group_id: string
  member_id: string
  amount: number
  due_at: string
  paid_at: string | null
  status: FintechPaymentStatus
  grace_expires_at: string | null
  created_at: string
}

export type AjoPayoutSchedule = {
  id: string
  group_id: string
  member_id: string
  payout_order: number
  due_at: string
  paid_at: string | null
  status: FintechPaymentStatus
  created_at: string
}

export type AjoDisputeStatus = 'open' | 'under_review' | 'resolved' | 'rejected'

export type AjoDispute = {
  id: string
  group_id: string
  complainant_id: string
  against_user_id: string | null
  title: string
  description: string
  status: AjoDisputeStatus
  resolution_notes: string | null
  tracking_code: string
  created_at: string
}

// ─────────────────────────────────────────────
// Fintech — NaijaSafe (Personal Savings)
// ─────────────────────────────────────────────
// Users write only names, targets and dates; every deposit and withdrawal
// runs in an atomic function (deposit_to_flexible_savings, …).

export type SafeFlexibleAccount = {
  id: string
  user_id: string
  title: string
  balance: number
  total_deposited: number
  total_withdrawn: number
  status: FintechRecordStatus
  created_at: string
  updated_at: string
}

export type SafeLockedSavings = {
  id: string
  user_id: string
  title: string
  target_amount: number
  current_amount: number
  interest_rate: number
  /** Fraction taken from an early withdrawal (0.05 = 5%). */
  early_withdrawal_penalty: number
  lock_start_at: string
  matures_at: string
  matured_at: string | null
  status: FintechRecordStatus
  created_at: string
  updated_at: string
}

export type SafeGoalStatus = 'in_progress' | 'achieved' | 'cancelled'

export type SafeGoalSavings = {
  id: string
  user_id: string
  title: string
  target_amount: number
  current_amount: number
  target_date: string | null  // ISO date string
  status: SafeGoalStatus
  created_at: string
  updated_at: string
}

// Union type for any safe account variant
export type SafeAccount =
  | (SafeFlexibleAccount & { account_variant: 'flexible' })
  | (SafeLockedSavings & { account_variant: 'locked' })
  | (SafeGoalSavings & { account_variant: 'goal' })

// ─────────────────────────────────────────────
// Fintech — TradeCred (Alternative Credit Score)
// ─────────────────────────────────────────────

export type TradeCredTier = 'starter' | 'bronze' | 'silver' | 'gold' | 'platinum'

export type TradeCredScore = {
  id: string
  user_id: string
  score: number             // 0–1000
  tier: TradeCredTier
  updated_at: string
}

export type TradeCredActivityLog = {
  id: string
  user_id: string
  event_type: string
  point_impact: number      // positive or negative
  description: string
  created_at: string
}

// ─────────────────────────────────────────────
// Fintech — NaijaCredit (Micro-lending)
// ─────────────────────────────────────────────
// Users apply (insert with the permitted columns); staff approve in the admin
// console (admin_approve_loan disburses to the wallet with one repayment due
// after the product's tenor); users repay with repay_loan.

export type LoanProduct = {
  id: string
  name: string
  min_amount: number
  max_amount: number
  /** Flat percentage charged once for the tenor (not per year). */
  interest_rate: number
  tenor_days: number
  is_active: boolean
  created_at: string
}

/** enum fintech_loan_status */
export type LoanStatus = 'pending' | 'approved' | 'rejected' | 'disbursed' | 'completed' | 'defaulted'

export type LoanApplicationStatus = LoanStatus

export type LoanApplication = {
  id: string
  user_id: string
  loan_product_id: string | null
  requested_amount: number
  eligible_amount: number | null
  status: LoanApplicationStatus
  eligibility_reason: string | null
  approved_at: string | null
  rejected_at: string | null
  created_at: string
}

export type Loan = {
  id: string
  application_id: string
  user_id: string
  principal_amount: number
  interest_amount: number
  total_repayable: number
  outstanding_balance: number
  disbursed_at: string | null
  due_at: string | null
  status: LoanStatus
  created_at: string
}

export type RepaymentStatus = FintechPaymentStatus

export type LoanRepayment = {
  id: string
  loan_id: string
  user_id: string
  amount: number
  due_at: string
  paid_at: string | null
  status: RepaymentStatus
  penalty_amount: number
  created_at: string
}

// ─────────────────────────────────────────────
// Fintech — NaijaInsure (Micro-insurance)
// ─────────────────────────────────────────────

export type InsureCategory = 'health' | 'device' | 'travel' | 'life'

export type InsureProduct = {
  id: string
  name: string
  description: string | null
  category: InsureCategory
  coverage_amount: number
  /** Monthly premium — maps to `monthly_premium` column in DB */
  premium_monthly: number
  /** Policy duration in months — maps to `duration_months` column in DB */
  coverage_months: number
  /** Alias for coverage_months (DB column name) */
  duration_months?: number
  /** Alias for premium_monthly (DB column name) */
  monthly_premium?: number
  active: boolean
  created_at: string
}

export type PolicyStatus = 'active' | 'expired' | 'cancelled'

export type Policy = {
  id: string
  user_id: string
  product_id: string
  status: PolicyStatus
  start_date: string        // ISO date string
  end_date: string          // ISO date string
  created_at: string
  updated_at: string
}

export type ClaimStatus = 'pending' | 'submitted' | 'under_review' | 'approved' | 'rejected'

export type Claim = {
  id: string
  policy_id: string
  user_id: string
  description: string
  document_urls: string[]
  status: ClaimStatus
  created_at: string
  updated_at: string
}

// ─────────────────────────────────────────────
// NaijaMarket — Marketplace
// ─────────────────────────────────────────────

export type ProductCondition = 'new' | 'used_good' | 'used_fair' | 'refurbished'

export type ProductStatus = 'active' | 'sold' | 'paused' | 'removed'

export type MarketplaceProduct = {
  id: string
  seller_id: string
  storefront_id: string | null
  title: string
  description: string | null
  category: string
  subcategory: string | null
  images: string[]               // array of Cloudinary URLs
  price: number
  negotiable: boolean
  condition: ProductCondition
  brand: string | null
  stock_quantity: number
  location: string | null
  state: string | null           // Nigerian state
  delivery_options: string[]     // e.g. ['pickup', 'delivery']
  warranty: string | null
  return_policy: string | null
  specifications: Record<string, string>   // JSON key-value specs
  status: ProductStatus
  views: number
  ai_description: string | null  // AI-generated description
  ai_title: string | null        // AI-generated title
  created_at: string
  updated_at: string
}

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'confirmed'
  | 'disputed'
  | 'refunded'
  | 'cancelled'

export type MarketplaceOrder = {
  id: string
  buyer_id: string
  seller_id: string
  product_id: string
  quantity: number
  unit_price: number
  total_amount: number
  delivery_address: string | null
  delivery_method: string
  status: OrderStatus
  paystack_ref: string | null
  escrow_held: boolean
  confirmed_at: string | null
  shipped_at: string | null
  delivered_at: string | null
  dispute_reason: string | null
  created_at: string
  updated_at: string
}

export type ReviewStatus = 'active' | 'removed'

export type MarketplaceReview = {
  id: string
  order_id: string
  reviewer_id: string
  seller_id: string
  product_id: string
  rating: number               // 1–5
  title: string | null
  body: string | null
  images: string[]
  status: ReviewStatus
  created_at: string
}

export type ArtisanCategory =
  | 'fashion'
  | 'carpentry'
  | 'electrical'
  | 'plumbing'
  | 'mechanics'
  | 'painting'
  | 'catering'
  | 'events'
  | 'photography'
  | 'design'
  | 'beauty'
  | 'cleaning'
  | 'solar'
  | 'construction'
  | 'technology'
  | 'other'

export type ArtisanProfile = {
  id: string
  user_id: string
  category: ArtisanCategory
  profession_title: string
  bio: string | null
  portfolio_images: string[]
  portfolio_videos: string[]
  certifications: string[]
  service_areas: string[]        // Nigerian states/cities
  pricing_from: number | null
  pricing_currency: string
  available: boolean
  response_time: string | null   // e.g. "Within 2 hours"
  years_experience: number | null
  languages: string[]
  verified: boolean
  created_at: string
  updated_at: string
}

export type StorefrontStatus = 'active' | 'paused' | 'suspended'

export type Storefront = {
  id: string
  owner_id: string
  slug: string                   // unique URL slug
  business_name: string
  tagline: string | null
  description: string | null
  logo_url: string | null
  cover_url: string | null
  category: string
  opening_hours: string | null
  phone: string | null
  email: string | null
  website: string | null
  social_links: Record<string, string>  // { instagram: '...', twitter: '...' }
  return_policy: string | null
  shipping_policy: string | null
  status: StorefrontStatus
  followers: number
  total_sales: number
  rating_average: number
  rating_count: number
  created_at: string
  updated_at: string
}

export type SellerTrustScore = {
  id: string
  user_id: string
  score: number                  // 0–100
  transaction_count: number
  delivery_success_rate: number
  response_time_hours: number | null
  cancellation_rate: number
  return_rate: number
  complaint_rate: number
  years_on_platform: number
  repeat_customer_rate: number
  updated_at: string
}

export type DisputeStatus = 'open' | 'under_review' | 'resolved' | 'closed'

export type MarketplaceDispute = {
  id: string
  order_id: string
  raised_by: string
  reason: string
  description: string
  evidence_urls: string[]
  status: DisputeStatus
  resolution: string | null
  admin_notes: string | null
  created_at: string
  updated_at: string
}

// ─────────────────────────────────────────────
// Paystack metadata (shared across payment flows)
// ─────────────────────────────────────────────

export interface PaystackMetadata {
  type: 'deposit' | 'campaign_donation' | 'course_purchase' | 'insurance_premium' | 'marketplace_purchase'
  userId: string
  referenceId?: string      // campaign id, course id, policy id, order id
}

// ─────────────────────────────────────────────
// Composite / Join types used in UI components
// ─────────────────────────────────────────────

export type PostWithAuthor = Post & {
  author: Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url' | 'verified'>
  medias: PostMedia[]
  reaction_count: number
  comment_count: number
  user_reacted: boolean
  user_saved: boolean
  is_following_author?: boolean
}

export type CampaignWithCreator = Campaign & {
  creator: Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url' | 'verified' | 'bio' | 'profession'>
  category?: Pick<FundingCategory, 'id' | 'name'> | null
  amount_raised: number
  donor_count: number
  recent_donations?: {
    id: string
    amount: number
    created_at: string
    donor?: Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url'> | null
  }[]
}


export type CourseWithInstructor = Course & {
  instructor: Pick<User, 'display_name' | 'avatar_url'>
}

export type ServiceWithProvider = Service & {
  provider: Pick<User, 'display_name' | 'avatar_url' | 'username'>
}

export type NotificationWithActor = Notification & {
  actor: Pick<User, 'username' | 'display_name' | 'avatar_url'> | null
}

export type ProductWithSeller = MarketplaceProduct & {
  seller: Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url' | 'verified'>
  storefront: Pick<Storefront, 'id' | 'business_name' | 'logo_url' | 'slug'> | null
  review_count: number
  rating_average: number
}

export type OrderWithDetails = MarketplaceOrder & {
  product: Pick<MarketplaceProduct, 'id' | 'title' | 'images' | 'category'>
  buyer: Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url'>
  seller: Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url'>
}

export type ArtisanWithProfile = ArtisanProfile & {
  user: Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url' | 'verified'>
  review_count: number
  rating_average: number
}

export type StorefrontWithOwner = Storefront & {
  owner: Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url' | 'verified'>
  product_count: number
}

// ─────────────────────────────────────────────
// NaijaMarket — REAL nm_* schema types
// These match the actual Supabase tables used by the mobile app.
// ─────────────────────────────────────────────

// Enum values matching the Supabase enum types
export type NmListingType = 'product' | 'service' | 'rental' | 'auction'
export type NmListingCondition = 'new' | 'fairly_used' | 'used'
export type NmOrderStatus = 'pending' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled' | 'returned' | 'refunded'
export type NmEscrowStatus = 'funded' | 'held' | 'released' | 'disputed' | 'refunded' | 'cancelled'
export type NmBookingStatus = 'pending' | 'accepted' | 'declined' | 'in_progress' | 'completed' | 'cancelled'
export type NmSellerTier = 'free' | 'premium' | 'verified_business' | 'enterprise'
export type NmDeliveryOption = 'pickup' | 'local_delivery' | 'nationwide' | 'none'

// nm_seller_profiles table
export type NmSellerProfile = {
  id: string
  user_id: string                    // references auth.users(id)
  business_name: string | null
  bio: string | null
  logo_url: string | null
  state: string | null
  lga: string | null
  city: string | null
  phone: string | null
  tier: NmSellerTier
  is_verified: boolean
  tradecred_score: number
  revenue_share: number
  total_sales: number
  rating: number
  created_at: string
  updated_at: string
}

// nm_listings table (base)
export type NmListing = {
  id: string
  seller_id: string                  // references nm_seller_profiles(id)
  user_id: string                    // references auth.users(id)
  title: string
  description: string
  listing_type: NmListingType
  condition: NmListingCondition | null
  category_id: string | null         // references services_categories(id)
  price: number
  negotiable: boolean
  stock: number
  state: string | null
  lga: string | null
  city: string | null
  delivery_option: NmDeliveryOption
  delivery_fee: number
  escrow_enabled: boolean
  financing_available: boolean
  installment_available: boolean
  is_active: boolean
  is_featured: boolean
  views_count: number
  orders_count: number
  rating: number
  review_count: number
  tags: string[]
  brand: string | null
  warranty_days: number
  created_at: string
  updated_at: string
}

// nm_listing_detail_view — the pre-built Supabase view (use this for fetching)
export type NmListingDetail = NmListing & {
  category_name: string | null
  category_type: string | null
  // Seller profile fields (from nm_seller_profiles join)
  seller_business_name: string | null
  seller_tier: NmSellerTier
  seller_is_verified: boolean
  seller_tradecred_score: number
  seller_rating: number
  // Seller user fields (from users join)
  seller_fullname: string | null
  seller_profile_image_url: string | null
  seller_username: string | null
  // Image fields (derived from nm_listing_images)
  cover_image_url: string | null
  image_urls: string[]
  // Auth-user specific
  is_saved: boolean
}

// nm_listing_images table
export type NmListingImage = {
  id: string
  listing_id: string
  image_url: string
  sort_order: number
  created_at: string
}

// nm_orders table
export type NmOrder = {
  id: string
  listing_id: string
  buyer_id: string                   // references auth.users(id)
  seller_id: string                  // references nm_seller_profiles(id)
  quantity: number
  unit_price: number
  delivery_fee: number
  total_amount: number
  delivery_option: NmDeliveryOption
  delivery_address: string | null
  status: NmOrderStatus
  tracking_code: string | null
  notes: string | null
  cancelled_at: string | null
  delivered_at: string | null
  created_at: string
  updated_at: string
  // Joined relations (when fetched with select)
  listing?: { id: string; title: string; listing_images?: NmListingImage[] } | null
  seller_profile?: Partial<NmSellerProfile> | null
  buyer_profile?: { id: string; fullname: string | null; username: string; profile_image_url: string | null } | null
}

// nm_escrow table
export type NmEscrow = {
  id: string
  order_id: string
  buyer_id: string
  seller_id: string
  amount: number
  platform_fee: number
  seller_payout: number
  status: NmEscrowStatus
  funded_at: string | null
  released_at: string | null
  refunded_at: string | null
  dispute_opened_at: string | null
  dispute_resolved_at: string | null
  dispute_notes: string | null
  admin_notes: string | null
  wallet_ref: string | null
  created_at: string
  updated_at: string
}

// nm_bookings table
export type NmBooking = {
  id: string
  listing_id: string
  customer_id: string
  artisan_user_id: string
  booking_date: string
  booking_time: string | null
  address: string | null
  notes: string | null
  deposit_amount: number
  total_amount: number | null
  status: NmBookingStatus
  completed_at: string | null
  created_at: string
  updated_at: string
  // Joined
  listing?: { id: string; title: string; listing_images?: NmListingImage[] } | null
}

// nm_reviews table
export type NmReview = {
  id: string
  listing_id: string
  order_id: string | null
  reviewer_id: string
  rating: number
  comment: string | null
  photo_urls: string[]
  created_at: string
  // Joined
  reviewer?: {
    id: string
    fullname: string | null
    username: string
    profile_image_url: string | null
  } | null
}

// nm_saved_listings table
export type NmSavedListing = {
  id: string
  user_id: string
  listing_id: string
  created_at: string
}

// nm_seller_follows table
export type NmSellerFollow = {
  id: string
  seller_id: string
  follower_id: string
  created_at: string
}

// Top Stores rail — real nm_seller_profiles plus derived, non-fabricated stats
export type NmTopSeller = NmSellerProfile & {
  dominant_category_name: string | null
  follower_count: number
  is_following: boolean
}

// services_categories table (used for category filter grid)
export type ServiceCategory = {
  id: string
  name: string
  service_type: string
}

// ─────────────────────────────────────────────
// Jobs & Opportunities Tables
// ─────────────────────────────────────────────

export type JobType = 'full_time' | 'part_time' | 'contract' | 'internship' | 'freelance'
export type WorkplaceType = 'remote' | 'on_site' | 'hybrid'
export type JobSalaryPeriod = 'monthly' | 'yearly' | 'hourly' | 'project'
export type JobStatus = 'active' | 'paused' | 'closed'
export type ApplicationStatus = 'submitted' | 'in_review' | 'shortlisted' | 'interviewed' | 'rejected' | 'hired'

export interface Job {
  id: string
  employer_id: string
  title: string
  company_name: string
  company_logo_url: string | null
  category: string
  job_type: JobType
  workplace_type: WorkplaceType
  location_state: string | null
  location_city: string | null
  salary_min: number | null
  salary_max: number | null
  salary_currency: string
  salary_period: JobSalaryPeriod
  is_salary_negotiable: boolean
  description: string
  requirements: string[]
  responsibilities: string[]
  benefits: string[]
  tags: string[]
  application_url: string | null
  application_deadline: string | null
  status: JobStatus
  views_count: number
  applications_count: number
  created_at: string
  updated_at: string
  // Optional joined data
  employer?: {
    id: string
    display_name: string
    avatar_url: string | null
    username: string
    verified?: boolean
  } | null
  is_saved?: boolean
  has_applied?: boolean
}

export interface JobApplication {
  id: string
  job_id: string
  applicant_id: string
  full_name: string
  email: string
  phone: string | null
  resume_url: string | null
  cover_letter: string | null
  portfolio_url: string | null
  experience_years: number
  expected_salary: number | null
  status: ApplicationStatus
  employer_notes: string | null
  created_at: string
  updated_at: string
  job?: Job | null
  applicant?: {
    id: string
    display_name: string
    avatar_url: string | null
    username: string
    email?: string
  } | null
}

export interface JobBookmark {
  id: string
  user_id: string
  job_id: string
  created_at: string
  job?: Job | null
}

// ─────────────────────────────────────────────
// Business Launchpad — 7-Step Journey & CAC
// ─────────────────────────────────────────────

export type BusinessStage =
  | 'ideation'
  | 'planning'
  | 'registered'
  | 'launched'
  | 'scaling'

export interface BusinessProfile {
  id: string
  user_id: string
  name: string
  tagline: string | null
  category: string
  description: string | null
  location_state: string | null
  location_city: string | null
  logo_url: string | null
  stage: BusinessStage
  step_progress: number // 1 through 7
  created_at: string
  updated_at: string
}

export type CacApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'name_reservation'
  | 'filing'
  | 'approved'
  | 'rejected'

export interface CacApplication {
  id: string
  business_id: string
  user_id: string
  proposed_name_1: string
  proposed_name_2: string
  business_nature: string
  proprietor_full_name: string
  proprietor_nin: string
  proprietor_phone: string
  business_address: string
  business_city: string
  business_state: string
  fee_amount: number
  fee_paid: boolean
  payment_method: string
  payment_reference?: string | null
  status: CacApplicationStatus
  rejection_reason?: string | null
  cac_registration_number?: string | null
  certificate_url?: string | null
  submitted_at?: string | null
  approved_at?: string | null
  created_at: string
  updated_at: string
  business?: BusinessProfile | null
}

// ── ModusHive ───────────────────────────────────────────────

export type PlaybackPolicy = 'public' | 'signed'

export type PlaybackTokens = {
  playback: string
  thumbnail: string
  storyboard: string
}

export type VideoOwner = Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url' | 'verified'>

export type Video = {
  id: string
  owner_id: string
  title: string
  description: string | null
  kind: 'short' | 'live_replay'
  status: 'uploading' | 'processing' | 'ready' | 'errored'
  provider: string
  provider_asset_id: string | null
  playback_id: string | null
  playback_policy: PlaybackPolicy
  source_r2_key: string | null
  source_size_bytes: number | null
  duration_s: number | null
  aspect_ratio: string | null
  error_message: string | null
  created_at: string
  updated_at: string
}

/** A video as listing/detail pages render it: owner joined, thumbnail pre-signed. */
export type VideoWithOwner = Video & {
  owner: VideoOwner | null
  thumbnail_url: string | null
}

export type LiveStream = {
  id: string
  host_id: string
  title: string
  description: string | null
  status: 'idle' | 'live' | 'ended'
  provider: string
  provider_stream_id: string | null
  playback_id: string | null
  playback_policy: PlaybackPolicy
  chat_channel_id: string | null
  replay_video_id: string | null
  started_at: string | null
  ended_at: string | null
  created_at: string
  updated_at: string
  is_paid?: boolean
  ticket_price?: number
  currency?: string
  workshop_topics?: string[]
  scheduled_for?: string | null
  pinned_product_id?: string | null
  pinned_product_data?: PinnedProduct | null
  thumbnail_url?: string | null
}

export interface PinnedProduct {
  id: string
  title: string
  price: number
  description?: string | null
  cover_image_url?: string | null
  seller_id?: string
  seller_name?: string | null
  delivery_options?: string[]
}

export interface LiveStreamSale {
  id: string
  live_stream_id: string
  product_id?: string | null
  buyer_id: string
  creator_id: string
  product_title: string
  product_price: number
  quantity: number
  total_amount: number
  payment_method: 'wallet' | 'paystack'
  payment_reference?: string | null
  delivery_option: string
  delivery_address?: string | null
  created_at: string
}

export type LiveStreamTicket = {
  id: string
  live_stream_id: string
  buyer_id: string
  creator_id: string
  price_paid: number
  payment_method: 'wallet' | 'paystack'
  payment_reference: string | null
  created_at: string
}

export type LiveStreamWithHost = LiveStream & {
  host: VideoOwner | null
  thumbnail_url: string | null
}
