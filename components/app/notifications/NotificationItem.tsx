'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import {
    ArrowRight,
    Ellipsis,
    Eye,
    Trash2,
    BellOff,
    X,
} from 'lucide-react'

import type {
    NotificationWithActor,
    NotificationType,
} from '@/lib/types'

import {
    notificationConfig,
    notificationDestination,
    notificationText,
    timeAgo,
} from './notification-display'

interface NotificationItemProps {
    notification: NotificationWithActor
    onRead?: (notificationId: string) => void
    onMarkUnread?: (notificationId: string) => void
    onDelete?: (notificationId: string) => void
    onMute?: (type: NotificationType) => void
}

export default function NotificationItem({
    notification,
    onRead,
    onMarkUnread,
    onDelete,
    onMute,
}: NotificationItemProps) {
    const router = useRouter()

    const [menuOpen, setMenuOpen] = useState(false)
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)

    const { Icon, colour, iconBackground } = notificationConfig(notification.type)
    const { headline, message: actionText } = notificationText(notification)

    // Clicking the row and clicking its action button always go to the same
    // place (see notification-display.ts).
    const destination = notificationDestination(notification)
    const actionLabel = destination.href
        ? destination.label
        : null

    const handleNotificationAction = () => {
        const href = destination.href
        if (!href) return

        if (!notification.read && onRead) {
            onRead(notification.id)
        }

        router.push(href)
    }

    const handleClick = () => {
        if (!notification.read && onRead) {
            onRead(notification.id)
        }

        handleNotificationAction()
    }

    const handleMarkUnread = () => {
        setMenuOpen(false)
        onMarkUnread?.(notification.id)
    }

    const handleDelete = () => {
        setMenuOpen(false)
        setDeleteConfirmOpen(true)
    }

    const confirmDelete = () => {
        setDeleteConfirmOpen(false)
        onDelete?.(notification.id)
    }

    const cancelDelete = () => {
        setDeleteConfirmOpen(false)
    }

    const handleMute = () => {
        setMenuOpen(false)
        onMute?.(notification.type)
    }

    return (
        <div
            onClick={handleClick}
            role="button"
            tabIndex={destination.href ? 0 : undefined}
            onKeyDown={(event) => {
                if (
                    destination.href &&
                    (event.key === 'Enter' || event.key === ' ')
                ) {
                    event.preventDefault()
                    handleClick()
                }
            }}
            className={`group relative flex items-start gap-3 border-b border-border/60 px-4 py-4 transition-colors sm:px-6 ${
                notification.read
                    ? 'bg-background hover:bg-muted/40'
                    : 'bg-primary/[0.04] hover:bg-primary/[0.07]'
                } ${destination.href ? 'cursor-pointer' : ''}            }`}
        >
            {/* Unread indicator */}
            <div className="flex w-2 flex-shrink-0 items-center justify-center pt-2">
                {!notification.read && (
                    <span
                        className="h-2 w-2 rounded-full bg-primary"
                        aria-label="Unread"
                    />
                )}
            </div>

            {/* Notification type icon — matches the screenshot */}
            <div
                className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg ${iconBackground} ${colour}`}
            >
                <Icon className="h-5 w-5" aria-hidden="true" />
            </div>

            {/* Main notification content */}
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <h3
                        className={`truncate text-sm font-semibold ${
                            notification.read
                                ? 'text-foreground'
                                : 'text-foreground'
                        }`}
                    >
                        {headline}
                    </h3>
                </div>

                <p
                    className={`mt-1 text-xs leading-relaxed sm:text-sm ${
                        notification.read
                            ? 'text-muted-foreground'
                            : 'text-muted-foreground'
                    }`}
                >
                    {actionText}
                </p>

                {/* Time */}
                {notification.created_at && (
                    <div className="mt-3 flex items-center">
                        <time
                            dateTime={notification.created_at}
                            className="whitespace-nowrap text-xs text-muted-foreground"
                        >
                            {timeAgo(notification.created_at)}
                        </time>
                    </div>
                )}
            </div>

            {/* Right-side actions — View action sits close to the 3 dots */}
            <div className="relative flex flex-shrink-0 items-start gap-2">
                {actionLabel && (
                    <button
                        type="button"
                        onClick={(event) => {
                            event.stopPropagation()
                            handleNotificationAction()
                        }}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                    >
                        {actionLabel}
                        <ArrowRight className="h-3 w-3" />
                    </button>
                )}

                <button
                    type="button"
                    aria-label="Notification actions"
                    aria-expanded={menuOpen}
                    onClick={(event) => {
                        event.stopPropagation()
                        setMenuOpen((open) => !open)
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                    <Ellipsis className="h-4 w-4" />
                </button>

                {menuOpen && (
                    <div
                        onClick={(event) => event.stopPropagation()}
                        className="absolute right-0 top-9 z-50 w-48 overflow-hidden rounded-xl border border-border bg-background py-1 shadow-lg"
                    >
                        <button
                            type="button"
                            onClick={
                                notification.read
                                    ? handleMarkUnread
                                    : () => {
                                          setMenuOpen(false)
                                          onRead?.(notification.id)
                                      }
                            }
                            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-foreground hover:bg-muted"
                        >
                            <Eye className="h-4 w-4" />
                            {notification.read
                                ? 'Mark as unread'
                                : 'Mark as read'}
                        </button>

                        <button
                            type="button"
                            onClick={handleMute}
                            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-foreground hover:bg-muted"
                        >
                            <BellOff className="h-4 w-4" />
                            Mute this type
                        </button>

                        <button
                            type="button"
                            onClick={handleDelete}
                            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20"
                        >
                            <Trash2 className="h-4 w-4" />
                            Delete
                        </button>
                    </div>
                )}
            </div>

            {/* Delete confirmation */}
            {deleteConfirmOpen && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
                    onClick={cancelDelete}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-notification-title"
                        className="w-full max-w-sm rounded-2xl border border-border bg-background p-5 shadow-2xl"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h3
                                    id="delete-notification-title"
                                    className="text-base font-semibold text-foreground"
                                >
                                    Delete notification?
                                </h3>
                                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                                    This notification will be permanently removed.
                                </p>
                            </div>

                            <button
                                type="button"
                                aria-label="Close"
                                onClick={cancelDelete}
                                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={cancelDelete}
                                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                onClick={confirmDelete}
                                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700"
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )

}