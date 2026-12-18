/*
 * The four topic switches on public.users. Turning one off stops that topic's
 * pop-ups and emails. Plain data, so both the server (emails) and the browser
 * (pop-ups) use it.
 *
 * users.notifications_email is the separate on/off switch for all
 * notification emails; pop-ups are switched per device in the browser
 * (components/app/notifications/popup-preference.ts).
 */

export type TopicPreference =
    | 'notifications_follows'
    | 'notifications_reactions'
    | 'notifications_comments'
    | 'notifications_mentions'

export type TopicPreferences = Record<TopicPreference, boolean>

/** The topic switch that covers this notification type, or null if none does (it always comes through). */
export function preferenceFor(type: string): TopicPreference | null
{
    switch (type)
    {
        case 'follow':
        case 'new_follower':
            return 'notifications_follows'
        case 'reaction':
        case 'post_reaction':
        case 'comment_reaction':
        case 'post_share':
            return 'notifications_reactions'
        case 'comment':
        case 'post_comment':
            return 'notifications_comments'
        case 'mention':
            return 'notifications_mentions'
        default:
            return null
    }
}
