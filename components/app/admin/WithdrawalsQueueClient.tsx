'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Banknote, Check, Copy, Loader2, Send, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/toast'
import {
  approveWithdrawal,
  markWithdrawalPaid,
  rejectWithdrawal,
  type AdminWithdrawal,
  type WithdrawalQueue,
} from '@/lib/actions/admin-withdrawals'

const naira = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
const day = (iso: string) => new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
const ageDays = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
const who = (w: AdminWithdrawal) => w.user.displayName || (w.user.username ? `@${w.user.username}` : w.user.id.slice(0, 8))

const ACTION_LABEL: Record<string, string> = {
  claimed: 'Sent to Paystack',
  returned_to_queue: 'Back in the queue',
  paid: 'Paid by Paystack',
  marked_paid: 'Marked as paid outside the app',
  failed_refunded: 'Failed, refunded',
  reversed_refunded: 'Reversed by the bank, refunded',
}

const STATUS_TONE: Record<string, string> = {
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  failed: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
  reversed: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
  rejected: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
}

const inputClass =
  'w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'

function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }}
      className="inline-flex items-center gap-1.5 font-mono font-semibold text-foreground hover:text-primary"
      aria-label={`Copy ${value}`}
    >
      {value}
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 opacity-60" />}
    </button>
  )
}

function BankDetails({ w }: { w: AdminWithdrawal }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-2xl bg-muted/50 p-4 text-sm">
      <dt className="text-muted-foreground">Bank</dt>
      <dd className="font-medium text-foreground">{w.bankName ?? '—'}</dd>
      <dt className="text-muted-foreground">Account</dt>
      <dd>{w.accountNumber ? <CopyValue value={w.accountNumber} /> : '—'}</dd>
      <dt className="text-muted-foreground">Name</dt>
      <dd className="font-medium uppercase text-foreground">{w.accountName ?? '—'}</dd>
    </dl>
  )
}

function History({ w }: { w: AdminWithdrawal }) {
  if (w.actions.length === 0) return null
  return (
    <ol className="space-y-1 border-l border-border pl-3 text-xs text-muted-foreground">
      {w.actions.map((a, i) => (
        <li key={i}>
          <span className="font-medium text-foreground">{ACTION_LABEL[a.action] ?? a.action}</span>
          {a.by ? ` by ${a.by}` : ' (automatic)'} · {day(a.at)}
          {a.note ? ` — ${a.note}` : ''}
        </li>
      ))}
    </ol>
  )
}

type Mode = 'idle' | 'paid' | 'reject'

function WaitingCard({ w, paystackReady }: { w: AdminWithdrawal; paystackReady: boolean }) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('idle')
  const [externalRef, setExternalRef] = useState('')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [pending, start] = useTransition()
  const age = ageDays(w.createdAt)

  function run(action: () => Promise<{ success: true; message?: string } | { success: false; error: string }>) {
    start(async () => {
      const res = await action()
      if (res.success) {
        toast.success(res.message ?? 'Done.')
        setMode('idle')
        router.refresh()
      } else toast.error(res.error)
    })
  }

  return (
    <article className="rounded-3xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-2xl font-bold text-foreground">{naira(w.amount)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {who(w)} · requested {day(w.createdAt)}
            {w.user.joinedAt ? ` · joined ${day(w.user.joinedAt)}` : ''}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            age >= 3 ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400' : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
          }`}
        >
          Waiting {age === 0 ? 'since today' : `${age} day${age === 1 ? '' : 's'}`}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <BankDetails w={w} />
        {w.queueReason && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Not paid automatically: </span>
            {w.queueReason}
          </p>
        )}
        <History w={w} />
      </div>

      {mode === 'idle' && (
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <Button
            className="h-11"
            disabled={pending || !w.bankCode}
            title={!w.bankCode ? 'No bank code on this request' : undefined}
            onClick={() => {
              if (confirm(`Send ${naira(w.amount)} to ${w.accountName ?? 'this account'} through Paystack now?`)) {
                run(() => approveWithdrawal(w.ref))
              }
            }}
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Send className="mr-1.5 h-4 w-4" />Pay with Paystack</>}
          </Button>
          <Button variant="outline" className="h-11" disabled={pending} onClick={() => setMode('paid')}>
            <Banknote className="mr-1.5 h-4 w-4" />I paid it myself
          </Button>
          <Button variant="outline" className="h-11 text-rose-600 hover:text-rose-700" disabled={pending} onClick={() => setMode('reject')}>
            <Undo2 className="mr-1.5 h-4 w-4" />Reject and refund
          </Button>
          {!paystackReady && (
            <p className="text-xs text-muted-foreground sm:col-span-3">
              Paystack balance unavailable. Paying with Paystack may fail; you can pay outside the app instead.
            </p>
          )}
        </div>
      )}

      {mode === 'paid' && (
        <div className="mt-4 space-y-2">
          <p className="text-sm text-foreground">
            Pay {naira(w.amount)} to the account above from your bank app or the Paystack dashboard, then record it here.
          </p>
          <input
            value={externalRef}
            onChange={(e) => setExternalRef(e.target.value)}
            placeholder="Bank or transfer reference"
            className={inputClass}
          />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className={inputClass} />
          <div className="flex gap-2">
            <Button className="h-11 flex-1" disabled={pending} onClick={() => run(() => markWithdrawalPaid(w.ref, externalRef, note))}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Mark as paid'}
            </Button>
            <Button variant="ghost" className="h-11" disabled={pending} onClick={() => setMode('idle')}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {mode === 'reject' && (
        <div className="mt-4 space-y-2">
          <p className="text-sm text-foreground">The money goes back to the user’s wallet. They will see your reason.</p>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason, e.g. the account name doesn’t match your profile"
            className={`${inputClass} resize-none`}
          />
          <div className="flex gap-2">
            <Button
              className="h-11 flex-1 bg-rose-600 text-white hover:bg-rose-700"
              disabled={pending}
              onClick={() => run(() => rejectWithdrawal(w.ref, reason))}
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Reject and refund'}
            </Button>
            <Button variant="ghost" className="h-11" disabled={pending} onClick={() => setMode('idle')}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </article>
  )
}

function ProcessingRow({ w }: { w: AdminWithdrawal }) {
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-foreground">
          {naira(w.amount)} <span className="font-normal text-muted-foreground">to {w.accountName ?? who(w)} · {w.bankName}</span>
        </p>
        <span className="text-xs text-muted-foreground">Sent {day(w.actions.at(-1)?.at ?? w.createdAt)}</span>
      </div>
      {w.lastError && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{w.lastError}</p>}
    </li>
  )
}

function DoneRow({ w }: { w: AdminWithdrawal }) {
  const last = w.actions.at(-1)
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <div>
        <span className="font-semibold text-foreground">{naira(w.amount)}</span>{' '}
        <span className="text-muted-foreground">
          {who(w)} · {day(w.createdAt)}
          {last?.note ? ` · ${last.note}` : ''}
        </span>
      </div>
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_TONE[w.status] ?? 'bg-muted text-muted-foreground'}`}>
        {w.status === 'success' ? 'paid' : w.status}
      </span>
    </li>
  )
}

export default function WithdrawalsQueueClient({ queue }: { queue: WithdrawalQueue }) {
  const { config } = queue
  const waitingTotal = queue.waiting.reduce((s, w) => s + w.amount, 0)

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Withdrawals</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {queue.waiting.length === 0
              ? 'Nothing waiting.'
              : `${queue.waiting.length} waiting · ${naira(waitingTotal)} · oldest first. The money is already held from each user’s balance.`}
          </p>
        </div>
        <dl className="flex flex-wrap gap-2 text-xs">
          <div className="rounded-xl border border-border px-3 py-2">
            <dt className="text-muted-foreground">Automatic payouts</dt>
            <dd className={`font-semibold ${config.autoEnabled ? 'text-emerald-600' : 'text-foreground'}`}>
              {config.autoEnabled ? `On · up to ${naira(config.maxNGN)}, ${naira(config.dailyMaxNGN)}/day` : 'Off'}
            </dd>
          </div>
          <div className="rounded-xl border border-border px-3 py-2">
            <dt className="text-muted-foreground">Paystack balance</dt>
            <dd className="font-semibold text-foreground">
              {config.paystackBalanceNGN === null ? 'Unavailable' : naira(config.paystackBalanceNGN)}
            </dd>
          </div>
        </dl>
      </div>

      {queue.waiting.length > 0 && (
        <section className="grid items-start gap-5 xl:grid-cols-2">
          {queue.waiting.map((w) => (
            <WaitingCard key={w.ref} w={w} paystackReady={config.paystackBalanceNGN !== null} />
          ))}
        </section>
      )}

      {queue.processing.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-foreground">Sent, waiting for the bank</h2>
          <p className="text-xs text-muted-foreground">
            Settled automatically when Paystack confirms. If a transfer fails, the money goes back to the user’s wallet.
          </p>
          <ul className="grid gap-2 xl:grid-cols-2">
            {queue.processing.map((w) => (
              <ProcessingRow key={w.ref} w={w} />
            ))}
          </ul>
        </section>
      )}

      {queue.done.length > 0 && (
        <section>
          <h2 className="font-semibold text-foreground">Recent</h2>
          <ul className="mt-1 divide-y divide-border">
            {queue.done.map((w) => (
              <DoneRow key={w.ref} w={w} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
