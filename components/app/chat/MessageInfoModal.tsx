'use client'

import { useEffect, useMemo, useState } from 'react'
import type { LocalMessage, UserResponse } from 'stream-chat'
import { useChannelStateContext, useChatContext } from 'stream-chat-react'
import { ArrowLeft, Check, CheckCheck, MoreHorizontal } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import ChatWallpaper from './ChatWallpaper'
import { useMessageInfo } from './MessageInfoContext'

/**
 * WhatsApp-style "Message info" for your own message:
 * READ BY / DELIVERED TO / NOT DELIVERED YET, updating live.
 *
 * Progress comes from Stream's per-channel receipts tracker
 * (`channel.messageReceiptsTracker`), kept up to date by the SDK from
 * `message.read` / `message.delivered` events. Delivery receipts are enabled on
 * the `messaging` channel type.
 */
export default function MessageInfoHost() {
  const { infoMessage, setInfoMessage } = useMessageInfo()
  if (!infoMessage) return null
  return <MessageInfoPanel message={infoMessage} onClose={() => setInfoMessage(null)} />
}

const COLLAPSED_COUNT = 5

function messagePreview(message: LocalMessage): string {
  const text = message.text?.trim()
  if (text) return text
  const a = message.attachments?.[0]
  if (!a) return 'Message'
  switch (a.type) {
    case 'image':
      return 'Photo'
    case 'video':
      return 'Video'
    case 'voiceRecording':
    case 'audio':
      return 'Voice note'
    default:
      return 'Attachment'
  }
}

function toDate(d?: Date | string | null): Date | null {
  if (!d) return null
  const date = typeof d === 'string' ? new Date(d) : d
  return Number.isNaN(date.getTime()) ? null : date
}

function clock(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
}

/** WhatsApp style: "today 16:51", "yesterday 09:10", "12 Dec 09:10". */
function whenLabel(d?: Date | string | null): string | null {
  const date = toDate(d)
  if (!date) return null
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000)
  if (days === 0) return `today ${clock(date)}`
  if (days === 1) return `yesterday ${clock(date)}`
  return `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${clock(date)}`
}

function dayChip(d?: Date | string | null): string {
  const date = toDate(d)
  if (!date) return ''
  const label = whenLabel(date) ?? ''
  if (label.startsWith('today')) return 'Today'
  if (label.startsWith('yesterday')) return 'Yesterday'
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

interface Row {
  user: UserResponse
  time: string | null
}

function MessageInfoPanel({ message, onClose }: { message: LocalMessage; onClose: () => void }) {
  const { channel } = useChannelStateContext()
  const { client } = useChatContext()
  const myId = client.user?.id
  const [tick, setTick] = useState(0)

  // Re-render whenever someone reads, receives, joins/leaves, or goes online/offline.
  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    const subs = [
      channel.on('message.read', bump),
      channel.on('message.delivered', bump),
      channel.on('member.added', bump),
      channel.on('member.removed', bump),
      client.on('user.presence.changed', bump),
    ]
    return () => subs.forEach((s) => s.unsubscribe())
  }, [channel, client])

  const { readers, delivered, pending } = useMemo(() => {
    const created = toDate(message.created_at) ?? new Date()
    const ref = { msgId: message.id, timestampMs: created.getTime() }
    const tracker = channel.messageReceiptsTracker
    const reads = channel.state.read ?? {}
    const members = channel.state.members ?? {}

    const notMe = (u: UserResponse) => u.id !== myId && u.id !== message.user?.id
    const fresh = (u: UserResponse) => members[u.id]?.user ?? u

    // A time is shown only when it is exact for THIS message: i.e. this message is the
    // person's latest read / latest delivered. Stream keeps one read/delivered mark per
    // person, so for older messages the exact moment isn't stored.
    const readers: Row[] = tracker
      .readersForMessage(ref)
      .filter(notMe)
      .map((u) => {
        const r = reads[u.id]
        return {
          user: fresh(u),
          time: r?.last_read_message_id === message.id ? whenLabel(r.last_read) : null,
        }
      })

    const delivered: Row[] = tracker
      .deliveredNotReadForMessage(ref)
      .filter(notMe)
      .map((u) => {
        const r = reads[u.id]
        return {
          user: fresh(u),
          time:
            r?.last_delivered_message_id === message.id ? whenLabel(r.last_delivered_at) : null,
        }
      })

    const seen = new Set([...readers, ...delivered].map((r) => r.user.id))
    const pending: Row[] = Object.values(members)
      .map((m) => m.user)
      .filter((u): u is UserResponse => Boolean(u && notMe(u) && !seen.has(u.id)))
      .map((u) => ({ user: u, time: null }))

    return { readers, delivered, pending }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, message.id, message.created_at, myId, tick])

  const everyoneRead = readers.length > 0 && delivered.length === 0 && pending.length === 0
  const everyoneGot = pending.length === 0 && (readers.length > 0 || delivered.length > 0)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="p-0 gap-0 overflow-hidden flex flex-col bg-background
          top-0 left-0 translate-x-0 translate-y-0 w-screen max-w-none h-[100dvh] rounded-none border-0
          sm:top-[50%] sm:left-[50%] sm:translate-x-[-50%] sm:translate-y-[-50%] sm:w-full sm:max-w-md sm:h-[min(760px,92dvh)] sm:rounded-2xl sm:border"
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-3 py-3 border-b border-border bg-card shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-muted transition-colors"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <DialogTitle className="flex-1 text-center pr-9 text-base font-semibold">
            Message info
          </DialogTitle>
          <DialogDescription className="sr-only">
            Who has read and received this message
          </DialogDescription>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Message on the chat wallpaper */}
          <div className="relative px-4 pt-4 pb-5 overflow-hidden">
            <ChatWallpaper />
            <div className="relative z-10 flex flex-col items-center gap-3">
              <span className="px-3 py-1 rounded-full bg-black/70 text-white text-xs font-semibold">
                {dayChip(message.created_at)}
              </span>
              <div className="self-end max-w-[85%] rounded-2xl rounded-br-md bg-primary text-primary-foreground px-3.5 pt-2 pb-1.5 shadow-md">
                <p className="text-[15px] leading-snug whitespace-pre-wrap break-words line-clamp-[8]">
                  {messagePreview(message)}
                </p>
                <p className="flex items-center justify-end gap-1 text-[11px] opacity-80 mt-1">
                  {toDate(message.created_at) ? clock(toDate(message.created_at)!) : ''}
                  {everyoneRead ? (
                    <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                  ) : everyoneGot ? (
                    <CheckCheck className="w-3.5 h-3.5" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="px-4 py-5 space-y-6">
            <Section
              title="Read by"
              icon={<CheckCheck className="w-4 h-4 text-sky-500" />}
              rows={readers}
              empty="No one has read it yet"
            />
            <Section
              title="Delivered to"
              icon={<CheckCheck className="w-4 h-4 text-muted-foreground" />}
              rows={delivered}
              empty={readers.length ? 'Everyone who received it has read it' : 'Not delivered to anyone yet'}
            />
            {pending.length > 0 && (
              <Section
                title="Not delivered yet"
                icon={<Check className="w-4 h-4 text-muted-foreground" />}
                rows={pending}
                empty=""
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Section({
  title,
  icon,
  rows,
  empty,
}: {
  title: string
  icon: React.ReactNode
  rows: Row[]
  empty: string
}) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? rows : rows.slice(0, COLLAPSED_COUNT)
  const hidden = rows.length - shown.length

  return (
    <section>
      <div className="flex items-center gap-2 px-1 mb-2">
        {icon}
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        {rows.length > 0 && (
          <span className="text-xs font-semibold text-muted-foreground">{rows.length}</span>
        )}
      </div>

      <div className="rounded-2xl bg-card border border-border overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-4 py-3.5 text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul>
            {shown.map(({ user: u, time }, i) => {
              const name = u.name || (u as { username?: string }).username || 'User'
              const handle = (u as { username?: string }).username
              return (
                <li key={u.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="relative shrink-0">
                    <Avatar className="w-11 h-11">
                      {u.image ? <AvatarImage src={u.image as string} alt={name} /> : null}
                      <AvatarFallback className="text-xs font-semibold">
                        {name.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    {u.online && (
                      <span
                        className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-card"
                        title="Online now"
                      />
                    )}
                  </div>
                  <div
                    className={`min-w-0 flex-1 flex items-center gap-3 py-1 ${
                      i < shown.length - 1 ? 'border-b border-border/70' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-medium text-foreground truncate">{name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {u.online ? (
                          <span className="text-emerald-500 font-medium">Online now</span>
                        ) : handle && handle !== name ? (
                          `@${handle}`
                        ) : (
                          ''
                        )}
                      </p>
                    </div>
                    {time && (
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{time}</span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="w-full flex items-center justify-center py-2 border-t border-border/70 text-muted-foreground hover:bg-muted/50 transition-colors"
            aria-label={`Show ${hidden} more`}
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        )}
      </div>
    </section>
  )
}
