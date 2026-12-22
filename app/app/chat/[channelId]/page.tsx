'use client'

import { useEffect, useState, useMemo, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useTheme } from 'next-themes'
import 'stream-chat-react/dist/css/index.css'
import
    {
        Chat,
        Channel,
        Window,
        MessageList,
        MessageComposer,
        Thread,
        useChannelStateContext,
        useChannelActionContext,
        useMessageContext,
        useChatContext,
        ComponentProvider,
        type ThreadHeaderProps,
    } from 'stream-chat-react'
import type { Channel as StreamChannel } from 'stream-chat'
import
    {
        ArrowLeft,
        Loader2,
        MoreVertical,
        Bell,
        BellOff,
        Check,
        CheckCheck,
        Clock,
        User as UserIcon,
        Users,
        Pin,
        Search,
        X,
        ChevronUp,
        ChevronDown,
        ChevronRight,
        Images,
        UserPlus,
        LogOut,
        Trash2,
        Ban,
        ShieldCheck,
    } from 'lucide-react'
import { useChatClient } from '@/components/app/ChatProvider'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import
{
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import
{
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import GroupInfoModal from '@/components/app/chat/GroupInfoModal'
import AddMembersModal from '@/components/app/chat/AddMembersModal'
import SharedMediaDrawer from '@/components/app/chat/SharedMediaDrawer'
import ChatWallpaper from '@/components/app/chat/ChatWallpaper'
import ChatEmptyStateIndicator from '@/components/app/chat/ChatEmptyStateIndicator'
import { ForwardMessageProvider, useForwardMessage } from '@/components/app/chat/ForwardMessageContext'
import ForwardMessageModal from '@/components/app/chat/ForwardMessageModal'
import { CustomMessageActions } from '@/components/app/chat/ForwardMessageAction'
import { MessageInfoProvider, useMessageInfo } from '@/components/app/chat/MessageInfoContext'
import MessageInfoHost from '@/components/app/chat/MessageInfoModal'
import { ChatCallButtons, JoinCallBanner } from '@/components/app/calls/CallButtons'
import { customReactionOptions, CustomReactionSelector } from '@/components/app/chat/chat-emojis'
import {
    getUserProfileById,
    leaveGroupChat,
    deleteOrHideConversation,
    blockUserChat,
    unblockUserChat,
    fetchBlockedUsers,
} from '@/lib/actions/chat'
import { playSendMessageSound, playReceiveMessageSound } from '@/lib/chat-sound'
import { toast } from '@/components/toast'

function formatLastSeen(dateStr?: string | Date): string
{
    if (!dateStr) return 'Offline'
    const date = new Date(dateStr)
    const now = new Date()
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000)
    if (diffSec < 60) return 'Active just now'
    if (diffSec < 3600) return `Active ${Math.floor(diffSec / 60)}m ago`
    if (diffSec < 86400) return `Active ${Math.floor(diffSec / 3600)}h ago`
    return `Last seen ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}

// ─── Custom channel header ───────────────────────────────────────────────────

interface CustomChannelHeaderProps
{
    onToggleSearch: () => void
    isSearchOpen: boolean
    isBlocked?: boolean
    onUnblock?: () => Promise<void>
    isUnblocking?: boolean
    onBlocked?: () => void
}

function CustomChannelHeader({
    onToggleSearch,
    isSearchOpen,
    isBlocked = false,
    onUnblock,
    isUnblocking = false,
    onBlocked,
}: CustomChannelHeaderProps)
{
    const router = useRouter()
    const { channel } = useChannelStateContext()
    const [groupInfoOpen, setGroupInfoOpen] = useState(false)
    const [sharedMediaOpen, setSharedMediaOpen] = useState(false)
    const [addMembersOpen, setAddMembersOpen] = useState(false)
    const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)
    const [isLeaving, setIsLeaving] = useState(false)
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [blockConfirmOpen, setBlockConfirmOpen] = useState(false)
    const [isBlocking, setIsBlocking] = useState(false)
    const [, setPresenceTick] = useState(0)

    // Listen to real-time presence events so online/offline state updates instantly
    useEffect(() =>
    {
        const client = channel._client
        if (!client) return

        const handlePresenceChange = (event: any) =>
        {
            if (event.user?.id && channel.state.members[event.user.id])
            {
                setPresenceTick((t) => t + 1)
            }
        }

        client.on('user.presence.changed', handlePresenceChange)
        client.on('user.updated', handlePresenceChange)

        return () =>
        {
            client.off('user.presence.changed', handlePresenceChange)
            client.off('user.updated', handlePresenceChange)
        }
    }, [channel])

    const rawData = channel.data as Record<string, unknown> | undefined
    const customData = rawData?.custom as Record<string, unknown> | undefined
    const channelName = typeof rawData?.name === 'string' ? rawData.name : typeof customData?.name === 'string' ? customData.name : undefined
    const channelImage = typeof rawData?.image === 'string' ? rawData.image : typeof customData?.image === 'string' ? customData.image : undefined

    const members = Object.values(channel.state.members)
    const currentUserId = channel._client.userID
    const otherMembers = members.filter((m) => m.user?.id !== currentUserId)
    const isGroup = (channel.id ?? '').startsWith('group_') || Boolean((customData as any)?.isGroup) || otherMembers.length > 1
    const otherMember = otherMembers[0]

    const name =
        channelName ||
        otherMembers.map((m) => m.user?.name ?? m.user?.id ?? '?').join(', ') ||
        'Conversation'

    const initials = name
        .split(' ')
        .map((p) => p[0] ?? '')
        .join('')
        .toUpperCase()
        .slice(0, 2)

    // Online status computation
    const onlineCount = members.filter((m) => m.user?.online).length
    const isOtherOnline = !isGroup && Boolean(otherMember?.user?.online)
    const otherLastActive = otherMember?.user?.last_active

    const [isMuted, setIsMuted] = useState(() => Boolean(channel.muteStatus()?.muted))

    useEffect(() =>
    {
        const updateMute = () =>
        {
            setIsMuted(Boolean(channel.muteStatus()?.muted))
        }

        updateMute()
        channel.on('channel.updated', updateMute)
        channel.on('channel.muted', updateMute)
        channel.on('channel.unmuted', updateMute)

        return () =>
        {
            channel.off('channel.updated', updateMute)
            channel.off('channel.muted', updateMute)
            channel.off('channel.unmuted', updateMute)
        }
    }, [channel])

    const handleToggleMute = async () =>
    {
        try
        {
            if (isMuted)
            {
                await channel.unmute()
                setIsMuted(false)
                toast.success('Notifications unmuted')
            } else
            {
                await channel.mute()
                setIsMuted(true)
                toast.success('Notifications muted for this conversation')
            }
        } catch (err)
        {
            console.error('Failed to toggle mute:', err)
            toast.error('Failed to update notifications')
        }
    }

    // Action: navigate to user's profile
    const handleViewProfile = async () =>
    {
        if (isGroup)
        {
            setGroupInfoOpen(true)
            return
        }

        if (!otherMember?.user?.id) return

        const directUsername = (otherMember.user as any)?.username
        if (directUsername)
        {
            router.push(`/app/profile/${directUsername}`)
            return
        }

        try
        {
            const profile = await getUserProfileById(otherMember.user.id)
            if (profile?.username)
            {
                router.push(`/app/profile/${profile.username}`)
            }
        } catch (err)
        {
            console.error('Failed to get profile for navigation:', err)
        }
    }

    const handleLeaveGroup = async () =>
    {
        if (!channel.id) return
        try
        {
            setIsLeaving(true)
            await leaveGroupChat(channel.id)
            toast.success('You left the group')
            setLeaveConfirmOpen(false)
            router.push('/app/chat')
        } catch (err: any)
        {
            console.error('Failed to leave group:', err)
            toast.error(err.message || 'Failed to leave group')
        } finally
        {
            setIsLeaving(false)
        }
    }

    const handleDeleteConversation = async () =>
    {
        if (!channel.id) return
        try
        {
            setIsDeleting(true)
            await deleteOrHideConversation(channel.id)
            toast.success('Conversation deleted')
            setDeleteConfirmOpen(false)
            router.push('/app/chat')
        } catch (err: any)
        {
            console.error('Failed to delete conversation:', err)
            toast.error(err.message || 'Failed to delete conversation')
        } finally
        {
            setIsDeleting(false)
        }
    }

    const handleBlockUser = async () =>
    {
        if (!otherMember?.user?.id) return
        try
        {
            setIsBlocking(true)
            await blockUserChat(otherMember.user.id, channel.id)
            toast.success(`Blocked ${otherMember.user.name || 'user'}. Conversation history preserved.`)
            setBlockConfirmOpen(false)
            if (onBlocked)
            {
                onBlocked()
            }
        } catch (err: any)
        {
            console.error('Failed to block user:', err)
            toast.error(err.message || 'Failed to block user')
        } finally
        {
            setIsBlocking(false)
        }
    }

    return (
        <>
            <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card sticky top-0 z-10 w-full shrink-0">
                <button
                    onClick={() => router.push('/app/chat')}
                    className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors -ml-1.5 shrink-0"
                    aria-label="Back"
                >
                    <ArrowLeft className="w-5 h-5" />
                </button>

                {/* Avatar with click to view profile/group info & online status indicator */}
                <div
                    onClick={handleViewProfile}
                    className="relative cursor-pointer shrink-0 group"
                    title={isGroup ? 'View Group Info' : 'View Profile'}
                >
                    <Avatar className="h-9 w-9 border border-border group-hover:border-primary/50 transition-colors">
                        <AvatarImage src={channelImage || otherMember?.user?.image} />
                        <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs">
                            {initials}
                        </AvatarFallback>
                    </Avatar>
                    {!isGroup && (
                        <span
                            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-card ${
                                isOtherOnline ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground/30'
                            }`}
                        />
                    )}
                </div>

                {/* Title & dynamic online presence */}
                <div
                    onClick={handleViewProfile}
                    className="flex-1 min-w-0 cursor-pointer group"
                    title={isGroup ? 'View Group Info' : 'View Profile'}
                >
                    <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-sm font-bold text-foreground truncate group-hover:text-primary transition-colors">
                            {name}
                        </p>
                        {isBlocked && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20 shrink-0">
                                <Ban className="w-3 h-3" />
                                Blocked
                            </span>
                        )}
                        {isMuted && (
                            <span title="Notifications muted">
                                <BellOff className="w-3.5 h-3.5 text-muted-foreground/60 shrink-0" />
                            </span>
                        )}
                    </div>
                    {isGroup ? (
                        <p className="text-[11px] text-muted-foreground leading-tight font-medium">
                            {members.length} members
                            {onlineCount > 0 && (
                                <span className="text-emerald-500 font-semibold"> · {onlineCount} online</span>
                            )}
                        </p>
                    ) : (
                        <p className="text-[11px] leading-tight font-medium flex items-center">
                            {isOtherOnline ? (
                                <span className="text-emerald-500 flex items-center font-semibold">
                                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1 animate-pulse" />
                                    Online
                                </span>
                            ) : (
                                <span className="text-muted-foreground">
                                    {formatLastSeen(otherLastActive)}
                                </span>
                            )}
                        </p>
                    )}
                </div>

                {/* Voice / video call (Stream Video) */}
                {channel.id && <ChatCallButtons channelId={channel.id} disabled={isBlocked} />}

                {/* Search In Conversation button (Step 3) */}
                <button
                    onClick={onToggleSearch}
                    className={`p-1.5 rounded-full hover:bg-muted transition-colors shrink-0 outline-hidden ${
                        isSearchOpen ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground'
                    }`}
                    aria-label="Search conversation"
                    title="Search conversation (Cmd+F)"
                >
                    <Search className="w-5 h-5" />
                </button>

                {/* 3-Dots Dropdown Options Menu */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 outline-hidden"
                            aria-label="Conversation options"
                        >
                            <MoreVertical className="w-5 h-5" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56 bg-card border-border shadow-lg p-1.5">
                        {isGroup ? (
                            <>
                                <DropdownMenuItem
                                    onClick={() => setGroupInfoOpen(true)}
                                    className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium"
                                >
                                    <Users className="w-4 h-4 text-primary" />
                                    Group Info & Members
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => setAddMembersOpen(true)}
                                    className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium"
                                >
                                    <UserPlus className="w-4 h-4 text-primary" />
                                    Add Members
                                </DropdownMenuItem>
                            </>
                        ) : (
                            <DropdownMenuItem
                                onClick={handleViewProfile}
                                className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium"
                            >
                                <UserIcon className="w-4 h-4 text-primary" />
                                View Profile
                            </DropdownMenuItem>
                        )}

                        <DropdownMenuItem
                            onClick={onToggleSearch}
                            className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium"
                        >
                            <Search className="w-4 h-4 text-primary" />
                            Search in Conversation
                        </DropdownMenuItem>

                        <DropdownMenuItem
                            onClick={() => setSharedMediaOpen(true)}
                            className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium"
                        >
                            <Images className="w-4 h-4 text-primary" />
                            Shared Media & Files
                        </DropdownMenuItem>

                        <DropdownMenuSeparator className="my-1 border-border/50" />

                        <DropdownMenuItem
                            onClick={handleToggleMute}
                            className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium"
                        >
                            {isMuted ? (
                                <>
                                    <Bell className="w-4 h-4 text-primary" />
                                    Unmute notifications
                                </>
                            ) : (
                                <>
                                    <BellOff className="w-4 h-4 text-muted-foreground" />
                                    Mute notifications
                                </>
                            )}
                        </DropdownMenuItem>

                        <DropdownMenuSeparator className="my-1 border-border/50" />

                        {isGroup ? (
                            <DropdownMenuItem
                                onClick={() => setLeaveConfirmOpen(true)}
                                className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 focus:text-rose-500 focus:bg-rose-500/10"
                            >
                                <LogOut className="w-4 h-4" />
                                Leave Group
                            </DropdownMenuItem>
                        ) : (
                            <>
                                <DropdownMenuItem
                                    onClick={() => setDeleteConfirmOpen(true)}
                                    className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 focus:text-rose-500 focus:bg-rose-500/10"
                                >
                                    <Trash2 className="w-4 h-4" />
                                    Delete Conversation
                                </DropdownMenuItem>
                                {isBlocked ? (
                                    <DropdownMenuItem
                                        onClick={onUnblock}
                                        disabled={isUnblocking}
                                        className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium text-primary hover:text-primary hover:bg-primary/10 focus:text-primary focus:bg-primary/10"
                                    >
                                        <ShieldCheck className="w-4 h-4 text-primary" />
                                        {isUnblocking ? 'Unblocking...' : `Unblock ${otherMember?.user?.name || 'User'}`}
                                    </DropdownMenuItem>
                                ) : (
                                    <DropdownMenuItem
                                        onClick={() => setBlockConfirmOpen(true)}
                                        className="flex items-center gap-2.5 px-3 py-2 cursor-pointer rounded-lg text-sm font-medium text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 focus:text-rose-500 focus:bg-rose-500/10"
                                    >
                                        <Ban className="w-4 h-4" />
                                        Block {otherMember?.user?.name || 'User'}
                                    </DropdownMenuItem>
                                )}
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Group info modal */}
            {isGroup && (
                <GroupInfoModal
                    isOpen={groupInfoOpen}
                    onClose={() => setGroupInfoOpen(false)}
                    channel={channel}
                    currentUserId={currentUserId}
                    onOpenSharedMedia={() => setSharedMediaOpen(true)}
                />
            )}

            {/* Add Members Modal (Step 5) */}
            {isGroup && (
                <AddMembersModal
                    isOpen={addMembersOpen}
                    onClose={() => setAddMembersOpen(false)}
                    channel={channel}
                />
            )}

            {/* Shared Media, Files & Links Drawer (Step 4) */}
            <SharedMediaDrawer
                isOpen={sharedMediaOpen}
                onClose={() => setSharedMediaOpen(false)}
                channel={channel}
            />

            {/* Confirmation Dialog: Leave Group */}
            <AlertDialog
                open={leaveConfirmOpen}
                onOpenChange={(open) => !open && setLeaveConfirmOpen(false)}
            >
                <AlertDialogContent className="bg-card border-border text-foreground">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-foreground">
                            Leave {name}?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-muted-foreground text-xs">
                            Are you sure you want to leave this group chat? You will stop receiving messages from this group.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel
                            disabled={isLeaving}
                            className="rounded-xl text-xs"
                        >
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleLeaveGroup}
                            disabled={isLeaving}
                            className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold"
                        >
                            {isLeaving ? 'Leaving...' : 'Leave Group'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Confirmation Dialog: Delete Conversation */}
            <AlertDialog
                open={deleteConfirmOpen}
                onOpenChange={(open) => !open && setDeleteConfirmOpen(false)}
            >
                <AlertDialogContent className="bg-card border-border text-foreground">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-foreground">
                            Delete Conversation?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-muted-foreground text-xs">
                            This conversation will be removed from your chat list and your chat history will be cleared. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel
                            disabled={isDeleting}
                            className="rounded-xl text-xs"
                        >
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDeleteConversation}
                            disabled={isDeleting}
                            className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold"
                        >
                            {isDeleting ? 'Deleting...' : 'Delete Conversation'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Confirmation Dialog: Block User */}
            <AlertDialog
                open={blockConfirmOpen}
                onOpenChange={(open) => !open && setBlockConfirmOpen(false)}
            >
                <AlertDialogContent className="bg-card border-border text-foreground">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-foreground">
                            Block {otherMember?.user?.name || 'User'}?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-muted-foreground text-xs">
                            Blocked users will not be able to send you messages or see your presence. You can unblock them at any time.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel
                            disabled={isBlocking}
                            className="rounded-xl text-xs"
                        >
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleBlockUser}
                            disabled={isBlocking}
                            className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold"
                        >
                            {isBlocking ? 'Blocking...' : 'Block User'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}

// ─── Step 3: In-Chat Search Bar ───────────────────────────────────────────────

function InChatSearchBar({ onClose }: { onClose: () => void })
{
    const { messages } = useChannelStateContext()
    const { jumpToMessage } = useChannelActionContext()
    const [query, setQuery] = useState('')
    const [currentIndex, setCurrentIndex] = useState(0)
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() =>
    {
        inputRef.current?.focus()
    }, [])

    const searchResults = useMemo(() =>
    {
        const trimmed = query.trim().toLowerCase()
        if (!trimmed) return []
        return (messages || []).filter((m) =>
            m.text?.toLowerCase().includes(trimmed)
        )
    }, [query, messages])

    // Jump to the latest result when query changes
    useEffect(() =>
    {
        if (searchResults.length > 0)
        {
            const targetIdx = searchResults.length - 1
            setCurrentIndex(targetIdx)
            jumpToMessage(searchResults[targetIdx].id, 25, 2000)
        } else
        {
            setCurrentIndex(0)
        }
    }, [query, searchResults, jumpToMessage])

    const handleNext = () =>
    {
        if (searchResults.length === 0) return
        const nextIdx = (currentIndex + 1) % searchResults.length
        setCurrentIndex(nextIdx)
        jumpToMessage(searchResults[nextIdx].id, 25, 2000)
    }

    const handlePrev = () =>
    {
        if (searchResults.length === 0) return
        const prevIdx = (currentIndex - 1 + searchResults.length) % searchResults.length
        setCurrentIndex(prevIdx)
        jumpToMessage(searchResults[prevIdx].id, 25, 2000)
    }

    const handleKeyDown = (e: React.KeyboardEvent) =>
    {
        if (e.key === 'Escape')
        {
            onClose()
        } else if (e.key === 'Enter')
        {
            if (e.shiftKey)
            {
                handlePrev()
            } else
            {
                handleNext()
            }
        }
    }

    return (
        <div className="flex items-center gap-2 px-3 py-2 bg-card border-b border-border text-sm shrink-0 z-10 shadow-xs animate-in slide-in-from-top-1 duration-150">
            <Search className="w-4 h-4 text-muted-foreground shrink-0 ml-1" />
            <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search messages in conversation..."
                className="flex-1 min-w-0 bg-transparent text-foreground placeholder:text-muted-foreground text-xs sm:text-sm focus:outline-hidden"
            />

            {query.trim() && (
                <span className="text-[11px] text-muted-foreground whitespace-nowrap px-1">
                    {searchResults.length > 0 ? (
                        <>
                            {currentIndex + 1} of {searchResults.length}
                        </>
                    ) : (
                        'No matches'
                    )}
                </span>
            )}

            <div className="flex items-center gap-0.5 shrink-0">
                <button
                    onClick={handlePrev}
                    disabled={searchResults.length === 0}
                    className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Previous match (Shift+Enter)"
                    aria-label="Previous match"
                >
                    <ChevronUp className="w-4 h-4" />
                </button>
                <button
                    onClick={handleNext}
                    disabled={searchResults.length === 0}
                    className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Next match (Enter)"
                    aria-label="Next match"
                >
                    <ChevronDown className="w-4 h-4" />
                </button>
                <button
                    onClick={onClose}
                    className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors ml-0.5"
                    title="Close search (Esc)"
                    aria-label="Close search"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        </div>
    )
}

// ─── Pinned Message Banner ────────────────────────────────────────────────────

function PinnedMessageBanner()
{
    const { pinnedMessages } = useChannelStateContext()
    const { jumpToMessage } = useChannelActionContext()
    const { client } = useChatContext()
    const [currentIndex, setCurrentIndex] = useState(0)

    const list = pinnedMessages || []
    if (list.length === 0) return null

    const activeIndex = currentIndex < list.length ? currentIndex : 0
    const currentPin = list[activeIndex]
    if (!currentPin) return null

    const pinAuthor = currentPin.pinned_by?.name || currentPin.pinned_by?.id || (currentPin.user?.name || currentPin.user?.id || 'Message')
    const textSnippet = currentPin.text || (currentPin.attachments?.length ? 'Shared attachment' : 'Pinned message')

    const handleJump = () =>
    {
        jumpToMessage(currentPin.id, 25, 2000)
    }

    const handleUnpin = async (e: React.MouseEvent) =>
    {
        e.stopPropagation()
        try
        {
            await client.unpinMessage(currentPin.id)
            toast.success('Message unpinned')
        } catch (err)
        {
            console.error('Failed to unpin message:', err)
            toast.error('Failed to unpin message')
        }
    }

    return (
        <div className="flex items-center justify-between px-3.5 py-1.5 bg-card/95 border-b border-border/70 text-xs shrink-0 backdrop-blur-xs z-9 shadow-xs transition-colors">
            <div
                onClick={handleJump}
                className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer group"
                title="Click to jump to message"
            >
                <div className="w-6 h-6 rounded-full bg-amber-500/15 dark:bg-amber-400/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Pin className="w-3.5 h-3.5 fill-amber-500/30 rotate-45" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-foreground text-[11px] truncate">
                            Pinned Message
                        </p>
                        {list.length > 1 && (
                            <span className="text-[10px] text-muted-foreground font-medium">
                                ({activeIndex + 1}/{list.length})
                            </span>
                        )}
                        <span className="text-[10px] text-muted-foreground truncate">
                            · {pinAuthor}
                        </span>
                    </div>
                    <p className="text-muted-foreground truncate text-[11px] group-hover:text-foreground transition-colors">
                        {textSnippet}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-2">
                {list.length > 1 && (
                    <button
                        onClick={(e) =>
                        {
                            e.stopPropagation()
                            setCurrentIndex((i) => (i + 1) % list.length)
                        }}
                        className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                        title="Next pinned message"
                        aria-label="Next pinned message"
                    >
                        <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                )}
                <button
                    onClick={handleUnpin}
                    className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-destructive transition-colors"
                    title="Unpin message"
                    aria-label="Unpin message"
                >
                    <X className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    )
}

// ─── Custom Pin Indicator (Pill badge above message) ──────────────────────────

function CustomPinIndicator({ message }: { message?: any })
{
    const { client } = useChatContext()
    if (!message?.pinned) return null

    const isOwnPin = message.pinned_by?.id === client.user?.id
    const pinAuthor = isOwnPin ? 'You' : (message.pinned_by?.name || message.pinned_by?.id || 'Admin')

    return (
        <div className="flex items-center gap-1.5 px-2.5 py-0.5 mb-1.5 rounded-full bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 text-[11px] font-semibold tracking-tight w-fit select-none shadow-xs">
            <Pin className="w-3 h-3 fill-amber-500/40 dark:fill-amber-400/40 rotate-45 shrink-0" />
            <span>Pinned by {pinAuthor}</span>
        </div>
    )
}

// ─── Custom Thread Header ─────────────────────────────────────────────────────

function CustomThreadHeader({ closeThread, thread }: ThreadHeaderProps)
{
    const authorName = thread?.user?.name || thread?.user?.id || 'User'
    const replyCount = thread?.reply_count ?? 0

    useEffect(() =>
    {
        const handleKeyDown = (e: KeyboardEvent) =>
        {
            if (e.key === 'Escape') closeThread()
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [closeThread])

    return (
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card sticky top-0 z-10 w-full shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
                <button
                    onClick={closeThread}
                    className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors -ml-1.5 shrink-0"
                    aria-label="Back to conversation"
                    title="Back to conversation"
                >
                    <ArrowLeft className="w-5 h-5 md:hidden" />
                    <X className="w-5 h-5 hidden md:block" />
                </button>
                <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">
                        Thread Replies
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate leading-tight font-medium">
                        Replying to <span className="text-foreground font-semibold">{authorName}</span>
                        {replyCount > 0 && ` · ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`}
                    </p>
                </div>
            </div>

            <button
                onClick={closeThread}
                className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0"
                aria-label="Close thread"
                title="Close thread (Esc)"
            >
                <X className="w-5 h-5" />
            </button>
        </div>
    )
}

// ─── Custom Message Status (Seen with Sky-Blue Double Tick) ───────────────────

function CustomMessageStatus()
{
    const { isMyMessage, message, readBy, deliveredTo, threadList } = useMessageContext()
    const { client } = useChatContext()
    const { channel } = useChannelStateContext()
    const { setInfoMessage } = useMessageInfo()

    if (!isMyMessage() || message.type === 'error') return null

    const myId = client.user?.id
    const isSending = message.status === 'sending'

    // WhatsApp rules: in a group, blue "Seen" only once EVERY other member has read it,
    // two grey ticks once it reached every other member. In a 1:1 the "everyone" is one person.
    const memberCount = Number((channel.data as { member_count?: number } | undefined)?.member_count)
        || Object.keys(channel.state.members ?? {}).length
    const others = Math.max(memberCount - 1, 1)
    const readers = (readBy ?? []).filter((u) => u.id !== myId).length
    const receivers = new Set([...(deliveredTo ?? []), ...(readBy ?? [])].map((u) => u.id).filter((id) => id !== myId)).size
    const isRead = !threadList && readers >= others
    const isDelivered = !threadList && !isRead && receivers >= others

    const openInfo = (e: React.MouseEvent) =>
    {
        e.stopPropagation()
        setInfoMessage(message)
    }

    if (isSending)
    {
        return (
            <span className="inline-flex items-center text-muted-foreground/60 mr-1" title="Sending...">
                <Clock className="w-3 h-3 animate-spin" />
            </span>
        )
    }

    if (isRead)
    {
        return (
            <button
                type="button"
                onClick={openInfo}
                className="inline-flex items-center gap-0.5 text-sky-400 dark:text-sky-400 font-semibold text-[11px] mr-1 select-none cursor-pointer hover:opacity-80"
                title="Seen - tap for message info"
            >
                <span>Seen</span>
                <CheckCheck className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
        )
    }

    return (
        <button
            type="button"
            onClick={openInfo}
            className="inline-flex items-center text-muted-foreground/70 dark:text-white/60 mr-1 select-none cursor-pointer hover:opacity-80"
            title={`${isDelivered ? 'Delivered' : 'Sent'} - tap for message info`}
        >
            {isDelivered
                ? <CheckCheck className="w-3.5 h-3.5 stroke-[2]" />
                : <Check className="w-3.5 h-3.5 stroke-[2]" />}
        </button>
    )
}

// ─── Forward Modal Host ───────────────────────────────────────────────────────

function ForwardModalHost({ client, currentChannelId }: { client: any; currentChannelId?: string })
{
    const { forwardMessage, setForwardMessage } = useForwardMessage()
    if (!forwardMessage) return null

    return (
        <ForwardMessageModal
            isOpen={Boolean(forwardMessage)}
            onClose={() => setForwardMessage(null)}
            message={forwardMessage}
            client={client}
            currentChannelId={currentChannelId}
        />
    )
}

// ─── Custom Message List Avatar (Consistent Profile Picture Rendering) ─────────

function CustomStreamAvatar({ imageUrl, userName, initials: customInitials, className }: any)
{
    const initials = customInitials || (userName
        ? userName.split(' ').map((p: string) => p[0] ?? '').join('').toUpperCase().slice(0, 2)
        : '?')

    return (
        <Avatar className={`h-8 w-8 rounded-full border border-border shrink-0 ${className || ''}`}>
            <AvatarImage src={imageUrl} alt={userName || 'User'} className="object-cover" />
            <AvatarFallback className="bg-primary/10 text-primary font-bold text-[11px]">
                {initials}
            </AvatarFallback>
        </Avatar>
    )
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function ChannelPage()
{
    const { channelId } = useParams<{ channelId: string }>()
    const { client, isReady } = useChatClient()
    const router = useRouter()
    const { resolvedTheme } = useTheme()
    const [channel, setChannel] = useState<StreamChannel | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isSearchOpen, setIsSearchOpen] = useState(false)
    const [blockedUserIds, setBlockedUserIds] = useState<Set<string>>(new Set())
    const [isUnblocking, setIsUnblocking] = useState(false)

    useEffect(() =>
    {
        let isMounted = true
        fetchBlockedUsers()
            .then((list) =>
            {
                if (isMounted)
                {
                    setBlockedUserIds(new Set(list.map((u) => u.id)))
                }
            })
            .catch((err) =>
            {
                console.error('Failed to load blocked users:', err)
            })
        return () =>
        {
            isMounted = false
        }
    }, [])

    const currentUserId = client?.userID
    const members = Object.values(channel?.state?.members || {})
    const otherMember = members.find((m) => m.user?.id !== currentUserId)
    const otherUserId = otherMember?.user?.id
    const isChannelMarkedBlocked = Boolean(
        currentUserId && (channel?.data as any)?.[`blocked_by_${currentUserId}`]
    )
    const isBlocked = Boolean(
        (otherUserId && blockedUserIds.has(otherUserId)) || isChannelMarkedBlocked
    )

    const handleUnblock = async () =>
    {
        if (!otherUserId || !channel) return
        try
        {
            setIsUnblocking(true)
            await unblockUserChat(otherUserId, channel.id)
            setBlockedUserIds((prev) =>
            {
                const next = new Set(prev)
                next.delete(otherUserId)
                return next
            })
            if (currentUserId && (channel.data as any)?.[`blocked_by_${currentUserId}`])
            {
                delete (channel.data as any)[`blocked_by_${currentUserId}`]
            }
            toast.success('User unblocked')
        } catch (err: any)
        {
            console.error('Failed to unblock user:', err)
            toast.error(err.message || 'Failed to unblock user')
        } finally
        {
            setIsUnblocking(false)
        }
    }

    // Keyboard shortcut Cmd+F / Ctrl+F to toggle in-conversation search
    useEffect(() =>
    {
        const handleKeyDown = (e: KeyboardEvent) =>
        {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f')
            {
                e.preventDefault()
                setIsSearchOpen((prev) => !prev)
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [])

    useEffect(() =>
    {
        if (!isReady || !client || !channelId) return
        let cancelled = false
        let watchedChannel: ReturnType<typeof client.channel> | null = null

        async function loadChannel()
        {
            try
            {
                setLoading(true)
                setError(null)
                const ch = client!.channel('messaging', channelId as string)
                await ch.watch()
                watchedChannel = ch
                if (cancelled)
                {
                    // Unmounted while watch() was in flight — stop watching
                    // immediately rather than leaving it subscribed for the
                    // rest of the session.
                    ch.stopWatching().catch(() => {})
                    return
                }
                await ch.markRead().catch(() => {})
                setChannel(ch)
            } catch (err)
            {
                console.error('[ChannelPage] Failed to load channel:', err)
                if (!cancelled) setError('Could not load this conversation.')
            } finally
            {
                if (!cancelled) setLoading(false)
            }
        }

        loadChannel()
        return () =>
        {
            cancelled = true
            watchedChannel?.stopWatching().catch(() => {})
        }
    }, [isReady, client, channelId])

    // Mark channel read when window gains focus
    useEffect(() =>
    {
        if (!channel) return
        const onFocus = () =>
        {
            channel.markRead().catch(() => {})
        }
        window.addEventListener('focus', onFocus)
        return () => window.removeEventListener('focus', onFocus)
    }, [channel])

    const handleSendMessage = (ch: StreamChannel, message: any, options?: any) =>
    {
        playSendMessageSound()
        return ch.sendMessage(message, options)
    }

    // Play sounds on receiving messages from other users (if not muted)
    useEffect(() =>
    {
        if (!channel || !client) return

        const handleNewMessage = (event: any) =>
        {
            const senderId = event.message?.user?.id || event.user?.id
            if (!senderId) return

            if (senderId !== client.userID)
            {
                const isMuted = Boolean(channel.muteStatus()?.muted)
                if (!isMuted)
                {
                    playReceiveMessageSound()
                }
                channel.markRead().catch(() => {})
            }
        }

        channel.on('message.new', handleNewMessage)
        return () =>
        {
            try
            {
                channel.off('message.new', handleNewMessage)
            } catch {
                // Ignore if channel was closed
            }
        }
    }, [channel, client])

    if (!isReady || loading)
    {
        return (
            <div className="flex items-center justify-center min-h-[calc(100dvh-4rem)] bg-background">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        )
    }

    if (error || !channel)
    {
        return (
            <div className="flex flex-col items-center justify-center min-h-[calc(100dvh-4rem)] bg-background gap-4 px-6">
                <p className="text-muted-foreground text-center">{error ?? 'Conversation not found.'}</p>
                <button
                    onClick={() => router.push('/app/chat')}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-card text-sm font-medium text-foreground hover:bg-muted transition-colors"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Chat
                </button>
            </div>
        )
    }

    const streamTheme = resolvedTheme === 'dark' ? 'str-chat__theme-dark' : 'str-chat__theme-light'

    return (
        <ForwardMessageProvider>
        <MessageInfoProvider>
            <div className={`relative flex flex-col h-[calc(100dvh-4rem)] w-full overflow-hidden bg-background ${isBlocked ? 'chat-view-blocked' : ''}`}>
                <ChatWallpaper />
                <Chat client={client!} theme={streamTheme}>
                    <Channel channel={channel} doSendMessageRequest={handleSendMessage} EmptyPlaceholder={<ChatEmptyStateIndicator />}>
                        <ComponentProvider
                            value={{
                                Avatar: CustomStreamAvatar as any,
                                MessageStatus: CustomMessageStatus,
                                PinIndicator: CustomPinIndicator,
                                ThreadHeader: CustomThreadHeader,
                                MessageActions: CustomMessageActions,
                                reactionOptions: customReactionOptions as any,
                                ReactionSelector: CustomReactionSelector as any,
                                EmptyStateIndicator: ChatEmptyStateIndicator,
                            }}
                        >
                            <Window>
                                <CustomChannelHeader
                                    onToggleSearch={() => setIsSearchOpen((v) => !v)}
                                    isSearchOpen={isSearchOpen}
                                    isBlocked={isBlocked}
                                    onUnblock={handleUnblock}
                                    isUnblocking={isUnblocking}
                                    onBlocked={() =>
                                    {
                                        if (otherUserId)
                                        {
                                            setBlockedUserIds((prev) => new Set([...prev, otherUserId]))
                                        }
                                    }}
                                />
                                {isBlocked && (
                                    <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/20 text-rose-500 text-xs font-medium z-10 shrink-0">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Ban className="w-4 h-4 shrink-0" />
                                            <span className="truncate">This user is blocked. Previous messages are preserved.</span>
                                        </div>
                                        <button
                                            onClick={handleUnblock}
                                            disabled={isUnblocking}
                                            className="shrink-0 px-3 py-1 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-600 transition-colors disabled:opacity-50"
                                        >
                                            {isUnblocking ? 'Unblocking...' : 'Unblock'}
                                        </button>
                                    </div>
                                )}
                                {!isBlocked && <JoinCallBanner channelId={channelId as string} />}
                                {isSearchOpen && (
                                    <InChatSearchBar onClose={() => setIsSearchOpen(false)} />
                                )}
                                <PinnedMessageBanner />
                                <MessageList returnAllReadData />
                                {isBlocked ? (
                                    <div className="p-4 border-t border-border bg-card/95 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3 z-10 shrink-0">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                                                <Ban className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">
                                                    Conversation is blocked
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                    Unblock {otherMember?.user?.name || 'this user'} to send and receive new messages.
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={handleUnblock}
                                            disabled={isUnblocking}
                                            className="w-full sm:w-auto px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
                                        >
                                            {isUnblocking ? 'Unblocking...' : 'Unblock User'}
                                        </button>
                                    </div>
                                ) : (
                                    <MessageComposer audioRecordingEnabled={true} />
                                )}
                            </Window>
                            <Thread />
                            <MessageInfoHost />
                        </ComponentProvider>
                    </Channel>
                </Chat>
                <ForwardModalHost client={client} currentChannelId={channelId as string} />
                <style dangerouslySetInnerHTML={{
                    __html: `
                        .str-chat .str-chat__empty-channel,
                        .str-chat__empty-channel,
                        .str-chat__empty-channel-text,
                        .str-chat .str-chat__message-list,
                        .str-chat__message-list,
                        .str-chat .str-chat__message-list-scroll,
                        .str-chat__message-list-scroll,
                        .str-chat .str-chat__main-panel-inner,
                        .str-chat__main-panel-inner {
                            background: transparent !important;
                            background-color: transparent !important;
                        }
                        .chat-view-blocked .str-chat__list,
                        .chat-view-blocked .str-chat__message-list {
                            backdrop-filter: blur(8px) !important;
                            -webkit-backdrop-filter: blur(8px) !important;
                            background-color: rgba(6, 17, 28, 0.45) !important;
                        }
                        /* Message bubble and attachment image constraints */
                        .str-chat .str-chat__message-attachment,
                        .str-chat .str-chat__message-attachment--image,
                        .str-chat .str-chat__gallery,
                        .str-chat .str-chat__gallery-image {
                            max-width: 360px !important;
                            border-radius: 16px !important;
                            overflow: hidden !important;
                        }
                        .str-chat .str-chat__message-attachment img,
                        .str-chat .str-chat__message-attachment--image img,
                        .str-chat .str-chat__gallery img,
                        .str-chat .str-chat__modal-gallery__image img {
                            max-width: 360px !important;
                            max-height: 280px !important;
                            width: auto !important;
                            height: auto !important;
                            object-fit: cover !important;
                            border-radius: 16px !important;
                            display: block !important;
                        }
                        .str-chat .str-chat__context-menu,
                        .str-chat__context-menu,
                        .str-chat .str-chat__attachment-selector-actions-menu,
                        .str-chat__attachment-selector-actions-menu,
                        [data-str-chat-placement] > .str-chat__context-menu,
                        [data-str-chat-dialog-state] > .str-chat__context-menu,
                        .str-chat__dialog-contents .str-chat__context-menu,
                        .str-chat .str-chat__context-menu__body,
                        .str-chat__context-menu__body,
                        [data-testid="attachment-selector-actions-menu"] {
                            background-color: #ffffff !important;
                            background: #ffffff !important;
                            opacity: 1 !important;
                            backdrop-filter: none !important;
                            -webkit-backdrop-filter: none !important;
                            border: 1px solid hsl(214, 24%, 88%) !important;
                            border-radius: 16px !important;
                            box-shadow: 0 16px 40px -6px rgba(15, 23, 42, 0.22), 0 2px 8px rgba(15, 23, 42, 0.08) !important;
                            overflow: hidden !important;
                            z-index: 1000 !important;
                        }
                        html.dark .str-chat .str-chat__context-menu,
                        html.dark .str-chat__context-menu,
                        html.dark .str-chat .str-chat__attachment-selector-actions-menu,
                        html.dark .str-chat__attachment-selector-actions-menu,
                        html.dark [data-str-chat-placement] > .str-chat__context-menu,
                        html.dark [data-str-chat-dialog-state] > .str-chat__context-menu,
                        html.dark .str-chat__dialog-contents .str-chat__context-menu,
                        html.dark .str-chat .str-chat__context-menu__body,
                        html.dark .str-chat__context-menu__body,
                        html.dark [data-testid="attachment-selector-actions-menu"],
                        .str-chat__theme-dark .str-chat__context-menu,
                        .str-chat__theme-dark .str-chat__attachment-selector-actions-menu {
                            background-color: #0f2238 !important;
                            background: #0f2238 !important;
                            opacity: 1 !important;
                            backdrop-filter: none !important;
                            -webkit-backdrop-filter: none !important;
                            border: 1px solid rgba(255, 255, 255, 0.14) !important;
                            box-shadow: 0 20px 48px -6px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.08) !important;
                        }
                    `
                }} />
            </div>
        </MessageInfoProvider>
        </ForwardMessageProvider>
    )
}
