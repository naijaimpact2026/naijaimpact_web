'use client'

import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { User } from '@/lib/types'
import Sidebar from './Sidebar'
import BottomNav from './BottomNav'
import TopBar from './TopBar'
import { UnreadCountProvider, useUnreadCount } from './UnreadCountContext'
import NotificationListener from './NotificationListener'
import NotificationPopups from './notifications/NotificationPopups'
import ChatProvider from './ChatProvider'
import CallProvider from './calls/CallProvider'
import { disconnectChatUser } from '@/lib/stream'
import SignOutPromptModal, { type SignOutFeedback } from './SignOutPromptModal'
import { recordSignOutFeedback } from '@/lib/actions/auth'
import NovoCompanion from './mascot'
import { MiniPlayerProvider } from './modushive/MiniPlayerContext'
import MiniPlayerOverlay from './modushive/MiniPlayerOverlay'
import OnePlayerAtATime from './OnePlayerAtATime'

interface AppShellInnerProps
{
    children: React.ReactNode
    user: User | null
}

function AppShellInner({ children, user }: AppShellInnerProps)
{
    const router = useRouter()
    const pathname = usePathname()
    const { messageCount, notificationCount } = useUnreadCount()
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const [signOutModalOpen, setSignOutModalOpen] = useState(false)
    const [isSigningOut, setIsSigningOut] = useState(false)

    const isChatConversation = pathname.startsWith('/app/chat/')

    const handleConfirmSignOut = async (feedback?: SignOutFeedback) =>
    {
        setIsSigningOut(true)
        try
        {
            if (feedback?.rating || feedback?.note)
            {
                recordSignOutFeedback(feedback).catch(() => {})
            }
            await disconnectChatUser()
            const supabase = createClient()
            await supabase.auth.signOut()
            router.push('/')
            router.refresh()
        }
        catch (err)
        {
            console.error('Sign out error:', err)
        }
        finally
        {
            setIsSigningOut(false)
            setSignOutModalOpen(false)
        }
    }

    return (
        <div className="flex min-h-screen bg-background text-foreground">
            <TopBar
                user={user}
                notificationCount={notificationCount}
                messageCount={messageCount}
                onMenuToggle={() => setSidebarOpen((v) => !v)}
            />

            {/* Sidebar — persistent rail on lg+ (sits below the top bar), overlay drawer below lg */}
            <Sidebar
                user={user}
                onSignOut={() => setSignOutModalOpen(true)}
                messageCount={messageCount}
                notificationCount={notificationCount}
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                hasBottomNav={!isChatConversation}
            />

            {/* Backdrop for sidebar — mobile/tablet only, sidebar is persistent on lg+ */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                    aria-hidden="true"
                />
            )}

            {/* Main content — full width, no left margin offset. min-w-0 lets this
                flex item shrink to the screen: without it, any wide child (carousel,
                long link) stretches main past the viewport and mobile browsers zoom
                the whole page out to fit. No per-route remount/fade either — it
                flashed the whole page on every navigation, worst on tablets. */}
            <main className={`flex-1 min-w-0 min-h-screen pt-16 ${isChatConversation ? 'pb-0' : 'pb-16'} lg:pb-0 overflow-x-clip`}>
                <div className="w-full">
                    {children}
                </div>
            </main>

            {/* Mobile bottom nav — hide inside active chat conversations so composer is unobstructed */}
            {!isChatConversation && (
                <BottomNav
                    messageCount={messageCount}
                    notificationCount={notificationCount}
                    onMenuToggle={() => setSidebarOpen((v) => !v)}
                />
            )}

            {/* AI Animated Mascot Companion */}
            <NovoCompanion user={user} />

            {/* YouTube-style floating mini-player */}
            <MiniPlayerOverlay />

            {/* Starting a video pauses any other playing video (TikTok / Instagram style) */}
            <OnePlayerAtATime />
            {/* New notifications pop up under the top bar (fed by NotificationListener) */}
            {user && <NotificationPopups />}

            {/* Sign-out Confirmation & Question Modal */}
            <SignOutPromptModal
                isOpen={signOutModalOpen}
                onClose={() => setSignOutModalOpen(false)}
                onConfirmSignOut={handleConfirmSignOut}
                isSigningOut={isSigningOut}
            />
        </div>
    )
}

interface AppShellProps
{
    children: React.ReactNode
    user: User | null
    initialNotificationCount?: number
}

export default function AppShell({ children, user, initialNotificationCount = 0 }: AppShellProps)
{
    return (
        <UnreadCountProvider initialNotificationCount={initialNotificationCount}>
            {user && (
                <NotificationListener
                    userId={user.id}
                    initialUnreadCount={initialNotificationCount}
                    topics={{
                        notifications_follows: user.notifications_follows,
                        notifications_reactions: user.notifications_reactions,
                        notifications_comments: user.notifications_comments,
                        notifications_mentions: user.notifications_mentions,
                    }}
                />
            )}
            <ChatProvider>
                <CallProvider>
                    <MiniPlayerProvider>
                        <AppShellInner user={user}>{children}</AppShellInner>
                    </MiniPlayerProvider>
                </CallProvider>
            </ChatProvider>
        </UnreadCountProvider>
    )
}
