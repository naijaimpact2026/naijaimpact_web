/*
 * What a notification email says and where its button goes.
 *
 * Mirrors the in-app wording and links in
 * components/app/notifications/notification-display.ts (TYPE_CONFIG and
 * notificationDestination). When you add or reword a notification type
 * there, update it here too.
 */

export interface NotificationForEmail {
  type: string
  title: string | null
  body: string | null
  data: Record<string, unknown> | null
  reference_id: string | null
  actorName: string | null
  actorUsername: string | null
}

export interface NotificationEmailContent {
  subject: string
  heading: string
  message: string
  buttonLabel: string
  /** In-app path, e.g. /app/feed/123 */
  path: string
}

const TEXT: Record<string, { label: string; text: (name: string | null) => string }> = {
  follow: { label: 'New follower', text: (n) => `${n ?? 'Someone'} started following you.` },
  new_follower: { label: 'New follower', text: (n) => `${n ?? 'Someone'} started following you.` },
  reaction: { label: 'New reaction', text: (n) => `${n ?? 'Someone'} reacted to your post.` },
  post_reaction: { label: 'New reaction', text: (n) => `${n ?? 'Someone'} reacted to your post.` },
  comment: { label: 'New comment', text: (n) => `${n ?? 'Someone'} commented on your post.` },
  post_comment: { label: 'New comment', text: (n) => `${n ?? 'Someone'} commented on your post.` },
  comment_reaction: { label: 'New reaction', text: (n) => `${n ?? 'Someone'} reacted to your comment.` },
  mention: { label: 'You were mentioned', text: (n) => `${n ?? 'Someone'} mentioned you in a post.` },
  post_share: { label: 'Your post was shared', text: (n) => `${n ?? 'Someone'} shared your post.` },

  funding_contribution: { label: 'New contribution', text: (n) => `${n ?? 'Someone'} contributed to your funding campaign.` },
  funding_milestone: { label: 'Funding milestone reached', text: () => 'Your funding campaign reached a milestone.' },
  funding_ended: { label: 'Funding campaign ended', text: () => 'Your funding campaign has ended.' },

  course_published: { label: 'New course available', text: (n) => `${n ?? 'A new course'} is now available on Hubnovo Learn.` },
  course_enrollment: { label: 'New course enrollment', text: (n) => `${n ?? 'Someone'} enrolled in your course.` },
  course_completed: { label: 'Course completed', text: (n) => `${n ?? 'A learner'} completed your course.` },

  competition: { label: 'Campus Competition update', text: () => 'There’s an update in the Campus Competition.' },
  artisan_job: { label: 'Job update', text: (n) => `${n ?? 'Someone'} updated a job with you.` },

  service_request: { label: 'New service request', text: (n) => `${n ?? 'Someone'} requested your service.` },
  service_completed: { label: 'Service completed', text: () => 'Your service request was completed.' },
  service_review: { label: 'New service review', text: (n) => `${n ?? 'Someone'} left a review for your service.` },

  ajo_contribution: { label: 'Ajo contribution', text: () => 'An Ajo contribution was made in your group.' },
  ajo_payout: { label: 'Ajo payout', text: () => 'You received an Ajo payout.' },
  loan_approved: { label: 'Loan approved', text: () => 'Your loan application was approved.' },
  loan_overdue: { label: 'Loan repayment overdue', text: () => 'Your loan repayment is overdue.' },
  goal_achieved: { label: 'Savings goal reached', text: () => 'You reached your savings goal.' },
  dispute_raised: { label: 'Dispute raised', text: () => 'A dispute was raised in your group.' },

  wallet_deposit: { label: 'Wallet deposit', text: () => 'Funds were credited to your Hubnovo wallet.' },
  wallet_withdrawal: { label: 'Wallet withdrawal', text: () => 'A withdrawal was made from your Hubnovo wallet.' },
  transaction_received: { label: 'Money received', text: (n) => `You received money from ${n ?? 'someone'}.` },
  transaction_sent: { label: 'Money sent', text: (n) => `You sent money to ${n ?? 'someone'}.` },
  transaction_payment_success: { label: 'Payment successful', text: () => 'Your payment was completed successfully.' },
  transaction_payment_failed: { label: 'Payment failed', text: () => 'Your payment could not be completed.' },
  transaction_pending: { label: 'Payment pending', text: () => 'Your payment is still being processed.' },

  opportunity_funding: { label: 'Funding opportunity', text: () => 'A new funding opportunity may be relevant to you.' },
  opportunity_job: { label: 'Job opportunity', text: () => 'A new job opportunity matches your profile.' },
  opportunity_scholarship: { label: 'Scholarship opportunity', text: () => 'A new scholarship opportunity is available.' },
  opportunity_grant: { label: 'Grant opportunity', text: () => 'A new grant opportunity is available.' },
  opportunity_business: { label: 'Business opportunity', text: () => 'A new business opportunity is available.' },
  opportunity_deadline: { label: 'Opportunity deadline', text: () => 'An opportunity deadline is approaching.' },

  update_platform: { label: 'Platform update', text: () => 'We have an update about the Hubnovo platform.' },
  update_feature: { label: 'New feature', text: () => 'A new Hubnovo feature is now available.' },
  update_maintenance: { label: 'Maintenance update', text: () => 'Scheduled maintenance may temporarily affect your experience.' },
  update_policy: { label: 'Policy update', text: () => 'Our policies have been updated.' },
  update_announcement: { label: 'Announcement', text: () => 'There’s a new announcement from Hubnovo.' },

  chat_message: { label: 'New chat activity', text: (n) => `${n ?? 'Someone'} sent you a message.` },
  system: { label: 'Notification', text: () => 'You have a new notification.' },
  welcome: { label: 'Welcome to Hubnovo', text: () => 'Your account is ready. Explore Hubnovo to get started.' },
}

const SOCIAL = new Set([
  'follow', 'new_follower', 'reaction', 'post_reaction', 'comment', 'post_comment',
  'comment_reaction', 'mention', 'post_share',
])

function dataUrl(n: NotificationForEmail, prefix: string): string | null {
  const url = n.data?.url
  return typeof url === 'string' && url.startsWith(prefix) && !url.startsWith('//') ? url : null
}

function destination(n: NotificationForEmail): { path: string; label: string } {
  const ref = n.reference_id
  switch (n.type) {
    case 'follow':
    case 'new_follower':
      return n.actorUsername
        ? { path: `/app/profile/${encodeURIComponent(n.actorUsername)}`, label: 'View profile' }
        : { path: '/app/notifications', label: 'Open Hubnovo' }
    case 'reaction':
    case 'post_reaction':
    case 'comment':
    case 'post_comment':
    case 'comment_reaction':
    case 'mention':
    case 'post_share':
      return { path: ref ? `/app/feed/${ref}` : '/app/feed', label: 'View post' }
    case 'course_published':
    case 'course_enrollment':
    case 'course_completed':
      return { path: ref ? `/app/learn/${ref}` : '/app/learn', label: 'View course' }
    case 'funding_contribution':
    case 'funding_milestone':
    case 'funding_ended':
      return { path: ref ? `/app/funding/${ref}` : '/app/funding', label: 'View campaign' }
    case 'competition':
      return { path: dataUrl(n, '/app/') ?? '/app/competitions', label: 'Open Campus Competition' }
    case 'artisan_job':
      return { path: ref ? `/app/artisans/jobs/${ref}` : '/app/artisans/jobs', label: 'View job' }
    case 'service_request':
    case 'service_completed':
    case 'service_review':
      return { path: ref ? `/app/services/${ref}` : '/app/services', label: 'View service' }
    case 'ajo_contribution':
    case 'ajo_payout':
    case 'dispute_raised':
      return { path: '/app/ajo', label: 'Open Ajo' }
    case 'loan_approved':
    case 'loan_overdue':
      return { path: ref ? `/app/loans/${ref}` : '/app/loans', label: 'View loan' }
    case 'goal_achieved':
      return { path: '/app/savings', label: 'View savings' }
    case 'wallet_deposit':
    case 'wallet_withdrawal':
    case 'transaction_received':
    case 'transaction_sent':
    case 'transaction_payment_success':
    case 'transaction_payment_failed':
    case 'transaction_pending':
      return { path: '/app/wallet', label: 'Open wallet' }
    case 'opportunity_funding':
    case 'opportunity_job':
    case 'opportunity_scholarship':
    case 'opportunity_grant':
    case 'opportunity_business':
    case 'opportunity_deadline':
      return { path: ref ? `/app/opportunities/${ref}` : '/app/opportunities', label: 'View opportunity' }
    case 'chat_message':
      return { path: dataUrl(n, '/app/chat') ?? '/app/chat', label: 'Open chat' }
    default:
      return { path: dataUrl(n, '/app/') ?? '/app/notifications', label: 'View notification' }
  }
}

function clean(value: string | null | undefined): string | null {
  const v = value?.replace(/\s+/g, ' ').trim()
  return v ? v : null
}

export function notificationEmailContent(n: NotificationForEmail): NotificationEmailContent {
  const entry = TEXT[n.type] ?? { label: 'New notification', text: () => 'You have a new notification on Hubnovo.' }
  const actor = clean(n.actorName)
  const title = clean(n.title)
  const body = clean(n.body)

  // Social rows are written by database triggers and are worded from the actor's name,
  // as in the app. Every other row that carries its own words uses them.
  const heading = SOCIAL.has(n.type) ? entry.label : title ?? entry.label
  const message = SOCIAL.has(n.type) ? entry.text(actor) : body ?? entry.text(actor)
  const { path, label } = destination(n)

  return {
    subject: SOCIAL.has(n.type) ? entry.text(actor) : heading,
    heading,
    message,
    buttonLabel: label,
    path,
  }
}
