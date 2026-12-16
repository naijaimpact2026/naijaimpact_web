'use client'

import { useEffect, useMemo, useState } from 'react'
import type { LocalMessage, UserResponse } from 'stream-chat'
import { useChannelStateContext, useChatContext } from 'stream-chat-react'
import { Check, CheckCheck, Clock } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useMessageInfo } from './MessageInfoContext'

/**
 * WhatsApp-style "Message info" for your own message:
 * Read by / Delivered to / Not delivered yet, updating live.
 *
 * Read and delivery progress comes from Stream's per-channel receipts tracker
 * (`channel.messageReceiptsTracker`), which the SDK keeps up to date from
 * `message.read` / `message.delivered` events. Delivery receipts are enabled on
 * the `messaging` channel type.
 */
export default function MessageInfoHost() {
  const { infoMessage, setInfoMessage } = useMessageInfo()
  if (!infoMessage) return null
  return <MessageInfoModal message={infoMessage} onClose={() => setInfoMessage(null)} />
}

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

function formatTime(d?: Date | string | null): string {
  if (!d) return ''
  const date = typeof d === 'string' ? new Date(d) : d
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function MessageInfoModal({ message, onClose }: { message: LocalMessage; onClose: () => void }) {
  const { channel } = useChannelStateContext()
  const { client } = useChatContext()
  const myId = client.user?.id
  const [tick, setTick] = useState(0)

  // Re-render whenever someone reads, receives, or comes online / goes offline.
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
    const createdAt = message.created_at ? new Date(message.created_at).getTime() : Date.now()
    const ref = { msgId: message.id, timestampMs: createdAt }
    const tracker = channel.messageReceiptsTracker

    const notMe = (u: UserResponse) => u.id !== myId && u.id !== message.user?.id
    const readers = tracker.readersForMessage(ref).filter(notMe)
    const delivered = tracker.deliveredNotReadForMessage(ref).filter(notMe)

    const seen = new Set([...readers, ...delivered].map((u) => u.id))
    const pending: UserResponse[] = Object.values(channel.state.members ?? {})
      .map((m) => m.user)
      .filter((u): u is UserResponse => Boolean(u && notMe(u) && !seen.has(u.id)))

    // Prefer the freshest user object (online status) from the members list.
    const fresh = (u: UserResponse) => channel.state.members?.[u.id]?.user ?? u
    return {
      readers: readers.map(fresh),
      delivered: delivered.map(fresh),
      pending,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, message.id, message.created_at, myId, tick])

  const readTimeFor = (userId: string): string | null => {
    // Exact when this message is their latest read; otherwise "read" without time.
    const state = channel.state.read?.[userId]
    if (state?.last_read_message_id === message.id) return formatTime(state.last_read)
    return null
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border">
          <DialogTitle>Message info</DialogTitle>
          <DialogDescription className="sr-only">
            Who has read and received this message
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-4 bg-muted/40 border-b border-border">
          <div className="ml-auto max-w-[85%] w-fit rounded-2xl rounded-br-md bg-primary text-primary-foreground px-3.5 py-2 shadow-sm">
            <p className="text-sm whitespace-pre-wrap break-words line-clamp-4">
              {messagePreview(message)}
            </p>
            <p className="text-[10px] opacity-80 text-right mt-1">
              {formatTime(message.created_at)}
            </p>
          </div>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-border">
          <Section
            title="Read by"
            icon={<CheckCheck className="w-4 h-4 text-sky-500" />}
            users={readers}
            empty="No one has read it yet"
            subtitle={(u) => readTimeFor(u.id)}
          />
          <Section
            title="Delivered to"
            icon={<CheckCheck className="w-4 h-4 text-muted-foreground" />}
            users={delivered}
            empty="No one is waiting to read it"
          />
          <Section
            title="Not delivered yet"
            icon={<Check className="w-4 h-4 text-muted-foreground" />}
            users={pending}
            empty="Everyone has received it"
            emptyIcon={<Clock className="w-3.5 h-3.5" />}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Section({
  title,
  icon,
  users,
  empty,
  emptyIcon,
  subtitle,
}: {
  title: string
  icon: React.ReactNode
  users: UserResponse[]
  empty: string
  emptyIcon?: React.ReactNode
  subtitle?: (u: UserResponse) => string | null
}) {
  return (
    <section className="px-5 py-3">
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h3>
        <span className="ml-auto text-xs font-semibold text-muted-foreground">{users.length}</span>
      </div>
      {users.length === 0 ? (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5 py-1">
          {emptyIcon}
          {empty}
        </p>
      ) : (
        <ul className="space-y-1">
          {users.map((u) => {
            const name = u.name || (u as { username?: string }).username || 'User'
            const sub = subtitle?.(u)
            return (
              <li key={u.id} className="flex items-center gap-3 py-1.5">
                <div className="relative shrink-0">
                  <Avatar className="w-9 h-9">
                    {u.image ? <AvatarImage src={u.image as string} alt={name} /> : null}
                    <AvatarFallback className="text-xs font-semibold">
                      {name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {u.online && (
                    <span
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-background"
                      title="Online now"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">{name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {sub ? sub : u.online ? 'Online now' : ''}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
