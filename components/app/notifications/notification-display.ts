/*
 * How a notification looks and where it goes in the app: its icon, colours,
 * wording and destination. Shared by the notifications list (NotificationItem)
 * and the pop-ups (NotificationPopups) so the two always agree.
 *
 * Emails word and link notifications on the server in
 * lib/email/notification-content.ts. When you add or reword a type here,
 * update it there too.
 */

import {
    UserPlus,
    Heart,
    MessageCircle,
    AtSign,
    Share2,
    TrendingUp,
    CheckCircle,
    AlertTriangle,
    CreditCard,
    Flag,
    BriefcaseBusiness,
    GraduationCap,
    Store,
    Bell,
    Trophy,
} from 'lucide-react'

import type { ElementType } from 'react'

import type {
    NotificationWithActor,
    NotificationType,
} from '@/lib/types'

export function timeAgo(dateString: string): string {
    const now = Date.now()
    const then = new Date(dateString).getTime()
    const diff = Math.floor((now - then) / 1000)

    if (diff < 60) return 'Just now'
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`

    return new Date(dateString).toLocaleDateString('en-NG', {
        month: 'short',
        day: 'numeric',
    })
}

export interface NotificationTypeConfig {
    Icon: ElementType
    colour: string
    iconBackground: string
    label: string
    getText: (actorName: string | null) => string
}

const TYPE_CONFIG: Partial<Record<NotificationType, NotificationTypeConfig>> = {
    // Social
    follow: {
        Icon: UserPlus,
        colour: 'text-blue-600',
        iconBackground: 'bg-blue-50',
        label: 'New Follower',
        getText: (name) => `${name ?? 'Someone'} started following you.`,
    },
    new_follower: {
        Icon: UserPlus,
        colour: 'text-blue-600',
        iconBackground: 'bg-blue-50',
        label: 'New Follower',
        getText: (name) => `${name ?? 'Someone'} started following you.`,
    },
    reaction: {
        Icon: Heart,
        colour: 'text-rose-500',
        iconBackground: 'bg-rose-50',
        label: 'Post Engagement',
        getText: (name) => `${name ?? 'Someone'} reacted to your post.`,
    },
    post_reaction: {
        Icon: Heart,
        colour: 'text-rose-500',
        iconBackground: 'bg-rose-50',
        label: 'Post Engagement',
        getText: (name) => `${name ?? 'Someone'} reacted to your post.`,
    },
    comment: {
        Icon: MessageCircle,
        colour: 'text-blue-500',
        iconBackground: 'bg-blue-50',
        label: 'Post Comment',
        getText: (name) => `${name ?? 'Someone'} commented on your post.`,
    },
    post_comment: {
        Icon: MessageCircle,
        colour: 'text-blue-500',
        iconBackground: 'bg-blue-50',
        label: 'Post Comment',
        getText: (name) => `${name ?? 'Someone'} commented on your post.`,
    },
    comment_reaction: {
        Icon: Heart,
        colour: 'text-rose-500',
        iconBackground: 'bg-rose-50',
        label: 'Comment Engagement',
        getText: (name) => `${name ?? 'Someone'} reacted to your comment.`,
    },
    mention: {
        Icon: AtSign,
        colour: 'text-purple-500',
        iconBackground: 'bg-purple-50',
        label: 'Mention',
        getText: (name) => `${name ?? 'Someone'} mentioned you in a post.`,
    },
    post_share: {
        Icon: Share2,
        colour: 'text-sky-600',
        iconBackground: 'bg-sky-50',
        label: 'Post Shared',
        getText: (name) => `${name ?? 'Someone'} shared your post.`,
    },

    // Funding
    funding_contribution: {
        Icon: TrendingUp,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Funding Contribution',
        getText: (name) => `${name ?? 'Someone'} contributed to your funding campaign.`,
    },
    funding_milestone: {
        Icon: TrendingUp,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Funding Milestone',
        getText: () => 'Your funding campaign reached a milestone.',
    },
    funding_ended: {
        Icon: CheckCircle,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Funding Completed',
        getText: () => 'Your funding campaign has ended.',
    },

    // Learning
    course_published: {
        Icon: GraduationCap,
        colour: 'text-violet-600',
        iconBackground: 'bg-violet-50',
        label: 'New Course Available',
        getText: (name) => `${name ?? 'A new course'} is now available on Hubnovo Learn.`,
    },
    course_enrollment: {
        Icon: GraduationCap,
        colour: 'text-violet-600',
        iconBackground: 'bg-violet-50',
        label: 'Course Enrollment',
        getText: (name) => `${name ?? 'Someone'} enrolled in your course.`,
    },
    course_completed: {
        Icon: GraduationCap,
        colour: 'text-violet-600',
        iconBackground: 'bg-violet-50',
        label: 'Course Completed',
        getText: (name) => `${name ?? 'A learner'} completed your course.`,
    },

    // Hubnovo World (Campus Competition): title/body come from the row
    competition: {
        Icon: Trophy,
        colour: 'text-amber-600',
        iconBackground: 'bg-amber-50 dark:bg-amber-500/15',
        label: 'Campus Competition',
        getText: () => 'There’s an update in the Campus Competition.',
    },

    // Artisan hiring (escrow jobs)
    artisan_job: {
        Icon: BriefcaseBusiness,
        colour: 'text-primary',
        iconBackground: 'bg-primary/10',
        label: 'Job Update',
        getText: (name) => `${name ?? 'Someone'} updated a job with you.`,
    },

    // Services
    service_request: {
        Icon: BriefcaseBusiness,
        colour: 'text-amber-600',
        iconBackground: 'bg-amber-50',
        label: 'Service Request',
        getText: (name) => `${name ?? 'Someone'} requested your service.`,
    },
    service_completed: {
        Icon: CheckCircle,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Service Completed',
        getText: () => 'Your service request was completed.',
    },
    service_review: {
        Icon: MessageCircle,
        colour: 'text-blue-600',
        iconBackground: 'bg-blue-50',
        label: 'Service Review',
        getText: (name) => `${name ?? 'Someone'} left a review for your service.`,
    },

    // Ajo / loans / savings / disputes
    ajo_contribution: {
        Icon: TrendingUp,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Ajo Contribution',
        getText: () => 'An Ajo contribution was made in your group.',
    },
    ajo_payout: {
        Icon: CreditCard,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Ajo Payout',
        getText: () => 'You received an Ajo payout.',
    },
    loan_approved: {
        Icon: CheckCircle,
        colour: 'text-green-600',
        iconBackground: 'bg-green-50',
        label: 'Loan Approved',
        getText: () => 'Your loan application was approved.',
    },
    loan_overdue: {
        Icon: AlertTriangle,
        colour: 'text-amber-600',
        iconBackground: 'bg-amber-50',
        label: 'Loan Overdue',
        getText: () => 'Your loan repayment is overdue.',
    },
    goal_achieved: {
        Icon: CheckCircle,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Savings Goal Achieved',
        getText: () => 'You reached your savings goal.',
    },
    dispute_raised: {
        Icon: Flag,
        colour: 'text-red-600',
        iconBackground: 'bg-red-50',
        label: 'Dispute Raised',
        getText: () => 'A dispute was raised in your group.',
    },

    // Wallet / transactions
    wallet_deposit: {
        Icon: CreditCard,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Wallet Deposit',
        getText: () => 'Funds were credited to your Hubnovo wallet.',
    },
    wallet_withdrawal: {
        Icon: CreditCard,
        colour: 'text-orange-600',
        iconBackground: 'bg-orange-50',
        label: 'Wallet Withdrawal',
        getText: () => 'A withdrawal was made from your Hubnovo wallet.',
    },
    transaction_received: {
        Icon: CreditCard,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Money Received',
        getText: (name) => `You received money from ${name ?? 'someone'}.`,
    },
    transaction_sent: {
        Icon: CreditCard,
        colour: 'text-blue-600',
        iconBackground: 'bg-blue-50',
        label: 'Money Sent',
        getText: (name) => `You sent money to ${name ?? 'someone'}.`,
    },
    transaction_payment_success: {
        Icon: CheckCircle,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Payment Successful',
        getText: () => 'Your payment was completed successfully.',
    },
    transaction_payment_failed: {
        Icon: AlertTriangle,
        colour: 'text-red-600',
        iconBackground: 'bg-red-50',
        label: 'Payment Failed',
        getText: () => 'Your payment could not be completed.',
    },
    transaction_pending: {
        Icon: AlertTriangle,
        colour: 'text-amber-600',
        iconBackground: 'bg-amber-50',
        label: 'Payment Pending',
        getText: () => 'Your payment is still being processed.',
    },

    // Opportunities / updates
    opportunity_funding: {
        Icon: TrendingUp,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Funding Opportunity',
        getText: () => 'A new funding opportunity may be relevant to you.',
    },
    opportunity_job: {
        Icon: BriefcaseBusiness,
        colour: 'text-green-600',
        iconBackground: 'bg-green-50',
        label: 'Job Opportunity',
        getText: () => 'A new job opportunity matches your profile.',
    },
    opportunity_scholarship: {
        Icon: GraduationCap,
        colour: 'text-violet-600',
        iconBackground: 'bg-violet-50',
        label: 'Scholarship Opportunity',
        getText: () => 'A new scholarship opportunity is available.',
    },
    opportunity_grant: {
        Icon: TrendingUp,
        colour: 'text-emerald-600',
        iconBackground: 'bg-emerald-50',
        label: 'Grant Opportunity',
        getText: () => 'A new grant opportunity is available.',
    },
    opportunity_business: {
        Icon: Store,
        colour: 'text-orange-600',
        iconBackground: 'bg-orange-50',
        label: 'Business Opportunity',
        getText: () => 'A new business opportunity is available.',
    },
    opportunity_deadline: {
        Icon: AlertTriangle,
        colour: 'text-amber-600',
        iconBackground: 'bg-amber-50',
        label: 'Opportunity Deadline',
        getText: () => 'An opportunity deadline is approaching.',
    },
    update_platform: {
        Icon: Bell,
        colour: 'text-slate-600',
        iconBackground: 'bg-slate-50',
        label: 'Platform Update',
        getText: () => 'We have an update about the Hubnovo platform.',
    },
    update_feature: {
        Icon: Bell,
        colour: 'text-blue-600',
        iconBackground: 'bg-blue-50',
        label: 'New Feature',
        getText: () => 'A new Hubnovo feature is now available.',
    },
    update_maintenance: {
        Icon: Bell,
        colour: 'text-amber-600',
        iconBackground: 'bg-amber-50',
        label: 'Maintenance Update',
        getText: () => 'Scheduled maintenance may temporarily affect your experience.',
    },
    update_policy: {
        Icon: Bell,
        colour: 'text-slate-600',
        iconBackground: 'bg-slate-50',
        label: 'Policy Update',
        getText: () => 'Our policies have been updated.',
    },
    update_announcement: {
        Icon: Bell,
        colour: 'text-blue-600',
        iconBackground: 'bg-blue-50',
        label: 'Announcement',
        getText: () => 'There is a new announcement from Hubnovo.',
    },
    system: {
        Icon: Bell,
        colour: 'text-slate-600',
        iconBackground: 'bg-slate-50',
        label: 'System Update',
        getText: () => 'We have an important update for you.',
    },
    welcome: {
        Icon: Bell,
        colour: 'text-blue-600',
        iconBackground: 'bg-blue-50',
        label: 'Welcome',
        getText: () => 'Welcome to Hubnovo. We are glad to have you here.',
    },
    chat_message: {
        Icon: MessageCircle,
        colour: 'text-blue-600',
        iconBackground: 'bg-blue-50',
        label: 'New Message',
        getText: (name) => `${name ?? 'Someone'} sent you a message.`,
    },
}

const FALLBACK_CONFIG: NotificationTypeConfig = {
    Icon: Bell,
    colour: 'text-slate-600',
    iconBackground: 'bg-slate-50',
    label: 'Notification',
    getText: () => 'You have a new notification.',
}

export function notificationConfig(type: NotificationType): NotificationTypeConfig {
    return TYPE_CONFIG[type] ?? FALLBACK_CONFIG
}

export function actorDisplayName(notification: NotificationWithActor): string | null {
    return notification.actor?.display_name ?? notification.actor?.username ?? null
}

// Server-written notifications (Campus Competition, group-chat invites, wallet) carry their own words.
const OWN_TEXT = new Set<NotificationType>([
    'competition',
    'chat_message',
    'wallet_withdrawal',
    'wallet_deposit',
])

/** The headline and sentence shown for a notification. */
export function notificationText(notification: NotificationWithActor): {
    headline: string
    message: string
} {
    const { label, getText } = notificationConfig(notification.type)
    const ownText = OWN_TEXT.has(notification.type)

    return {
        headline: ownText && notification.title ? notification.title : label,
        message: ownText && notification.body ? notification.body : getText(actorDisplayName(notification)),
    }
}

/*
 * Where a notification leads, and the label for that action.
 *
 * reference_id is the entity ID supplied when the notification is
 * created. Social notifications are the only ones that use the
 * actor's username for the profile destination.
 *
 * href is null only when there is nowhere specific to go (a follow
 * whose actor has no username).
 */
export function notificationDestination(notification: NotificationWithActor): {
    href: string | null
    label: string
} {
    const referenceId = notification.reference_id

    switch (notification.type) {
        // ─── Profiles ─────────────────────────────────────────────
        case 'follow':
        case 'new_follower': {
            const username = notification.actor?.username
            return {
                href: username ? `/app/profile/${username}` : null,
                label: 'View Profile',
            }
        }

        // ─── Posts ────────────────────────────────────────────────
        case 'reaction':
        case 'post_reaction':
        case 'comment':
        case 'post_comment':
        case 'comment_reaction':
        case 'mention':
        case 'post_share':
            return {
                href: referenceId ? `/app/feed/${referenceId}` : null,
                label: 'View Post',
            }

        // ─── Courses ──────────────────────────────────────────────
        case 'course_published':
        case 'course_enrollment':
        case 'course_completed':
            return {
                href: referenceId ? `/app/learn/${referenceId}` : '/app/learn',
                label: 'View Course',
            }

        // ─── Funding ──────────────────────────────────────────────
        case 'funding_contribution':
        case 'funding_milestone':
        case 'funding_ended':
            return {
                href: referenceId
                    ? `/app/funding/${referenceId}`
                    : '/app/funding',
                label: referenceId ? 'View Campaign' : 'View Funding',
            }

        // ─── Services ─────────────────────────────────────────────
        case 'competition': {
            const url = typeof notification.data?.url === 'string' ? notification.data.url : null
            return {
                href: url && url.startsWith('/app/') ? url : '/app/competitions',
                label: 'Open',
            }
        }

        case 'artisan_job':
            return {
                href: referenceId ? `/app/artisans/jobs/${referenceId}` : '/app/artisans/jobs',
                label: 'View Job',
            }

        case 'service_request':
        case 'service_completed':
        case 'service_review':
            return {
                href: referenceId
                    ? `/app/services/${referenceId}`
                    : '/app/services',
                label: referenceId ? 'View Service' : 'View Services',
            }

        // ─── Ajo ─────────────────────────────────────────────────
        case 'ajo_contribution':
        case 'ajo_payout':
        case 'dispute_raised':
            return {
                href: '/app/ajo',
                label: 'View Ajo',
            }

        // ─── Loans ────────────────────────────────────────────────
        case 'loan_approved':
        case 'loan_overdue':
            return {
                href: referenceId
                    ? `/app/loans/${referenceId}`
                    : '/app/loans',
                label: referenceId ? 'View Loan' : 'View Loans',
            }

        // ─── Savings ──────────────────────────────────────────────
        case 'goal_achieved':
            return {
                href: '/app/savings',
                label: 'View Savings',
            }

        // ─── Wallet / transactions ────────────────────────────────
        case 'wallet_deposit':
        case 'wallet_withdrawal':
        case 'transaction_received':
        case 'transaction_sent':
        case 'transaction_payment_success':
        case 'transaction_payment_failed':
        case 'transaction_pending':
            return {
                href: '/app/wallet',
                label: 'View Wallet',
            }

        // ─── Opportunities ────────────────────────────────────────
        case 'opportunity_funding':
        case 'opportunity_job':
        case 'opportunity_scholarship':
        case 'opportunity_grant':
        case 'opportunity_business':
        case 'opportunity_deadline':
            return {
                href: referenceId
                    ? `/app/opportunities/${referenceId}`
                    : '/app/opportunities',
                label: referenceId
                    ? 'View Opportunity'
                    : 'View Opportunities',
            }

        // ─── Chat ─────────────────────────────────────────────────
        case 'chat_message': {
            const url = typeof notification.data?.url === 'string' ? notification.data.url : null
            return {
                href: url && url.startsWith('/app/chat') ? url : '/app/chat',
                label: 'Open Chat',
            }
        }

        // ─── Platform/system notifications ────────────────────────
        // These don't point to a specific entity, so take the user
        // back to the notifications area.
        case 'update_platform':
        case 'update_feature':
        case 'update_maintenance':
        case 'update_policy':
        case 'update_announcement':
        case 'system':
        case 'welcome':
        default:
            return {
                href: '/app/notifications',
                label: 'View Notification',
            }
    }
}
