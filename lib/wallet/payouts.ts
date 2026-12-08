import { createServiceClient } from '@/lib/supabase/service'
import {
  paystackBalanceKobo,
  paystackCreateRecipient,
  paystackInitiateTransfer,
  paystackVerifyTransfer,
} from '@/lib/payments/paystack'

/*
 * Withdrawal payouts — server-side only (NOT a 'use server' module).
 *
 * A withdrawal request has already taken the money off the balance (status
 * 'pending'). From there it is paid either automatically (tryAutoPayout,
 * right after the request) or by an admin (/app/admin/withdrawals): through a
 * Paystack transfer, or marked as paid outside the app, or rejected (refund).
 *
 * Money only moves inside the SQL functions in 20261208110000_wallet_payouts.sql,
 * which lock the row and act only from the expected status. The rules here:
 *   • Claim the row (pending → processing) BEFORE calling Paystack, so two
 *     callers can never both start a transfer.
 *   • If Paystack definitely did not start the transfer, put the request back
 *     in the admin queue (unclaim). If we don't know (timeout, 5xx), leave it
 *     'processing'; the webhook or the daily cron settles it from Paystack's
 *     answer. Never refund on a guess.
 *   • A transfer that Paystack later reports failed or reversed is refunded
 *     to the wallet (once).
 */

type Db = ReturnType<typeof createServiceClient>

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export function payoutConfig() {
  return {
    /** Off unless explicitly enabled: everything then waits for an admin. */
    autoEnabled: process.env.AUTO_PAYOUT_ENABLED === 'true',
    maxNGN: num(process.env.AUTO_PAYOUT_MAX, 50_000),
    dailyMaxNGN: num(process.env.AUTO_PAYOUT_DAILY_MAX, 100_000),
    minAccountAgeHours: 24,
  }
}

interface WithdrawalRow {
  id: string
  ref: string
  user_id: string
  amount: number
  status: string
  bank_code: string | null
  bank_name: string | null
  account_number: string | null
  account_name: string | null
  created_at: string
}

const WITHDRAWAL_COLS = 'id, ref, user_id, amount, status, bank_code, bank_name, account_number, account_name, created_at'

async function loadWithdrawal(db: Db, ref: string): Promise<WithdrawalRow | null> {
  const { data } = await db.from('transactions').select(WITHDRAWAL_COLS).eq('ref', ref).eq('type', 'withdrawal').maybeSingle()
  return data ? ({ ...data, amount: Number(data.amount) } as WithdrawalRow) : null
}

const kobo = (naira: number) => Math.round(naira * 100)
const formatNaira = (naira: number) => `₦${naira.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`

/** Paystack references: lowercase a-z, 0-9, - and _. A retry after a failed attempt gets a new one. */
function transferReference(ref: string, attempt: number): string {
  const base = ref.toLowerCase().replace(/[^a-z0-9_-]/g, '')
  return attempt <= 1 ? base : `${base}-r${attempt}`
}

/** Record why a request is waiting for an admin (creates the payouts row if needed). */
async function queueForAdmin(db: Db, w: WithdrawalRow, reason: string) {
  await db
    .from('withdrawal_payouts')
    .upsert(
      { ref: w.ref, user_id: w.user_id, amount_kobo: kobo(w.amount), queue_reason: reason, updated_at: new Date().toISOString() },
      { onConflict: 'ref' }
    )
}

async function rpcText(db: Db, fn: string, args: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await db.rpc(fn, args)
  if (error) {
    console.error(`${fn} failed`, { args: { ...args, p_actor: args.p_actor ?? null }, error: error.message })
    return null
  }
  return typeof data === 'string' ? data : null
}

// ─────────────────────────────────────────────────────────────────────────────
// Notifications (best-effort)
// ─────────────────────────────────────────────────────────────────────────────

type WithdrawalNotice = 'paid' | 'refunded' | 'reversed'

async function notifyUser(db: Db, w: WithdrawalRow, kind: WithdrawalNotice, reason?: string) {
  const amount = formatNaira(w.amount)
  const bank = w.bank_name ? `your ${w.bank_name} account` : 'your bank account'
  const text: Record<WithdrawalNotice, { title: string; body: string }> = {
    paid: { title: 'Withdrawal sent', body: `${amount} has been sent to ${bank}.` },
    refunded: {
      title: 'Withdrawal not completed',
      body: `We couldn't send ${amount} to ${bank}, so it's back in your wallet.${reason ? ` ${reason}` : ''}`,
    },
    reversed: { title: 'Withdrawal returned', body: `The bank returned ${amount}, so it's back in your wallet.` },
  }
  const { error } = await db.from('notifications').insert({
    user_id: w.user_id,
    type: 'wallet_withdrawal',
    category: 'funds',
    title: text[kind].title,
    body: text[kind].body.slice(0, 300),
    reference_type: 'wallet',
    data: { url: '/app/wallet', ref: w.ref },
    read: false,
  })
  if (error) console.error('withdrawal notification failed:', error.message)
}

// ─────────────────────────────────────────────────────────────────────────────
// Applying a Paystack transfer status (webhook, cron, immediate answers)
// ─────────────────────────────────────────────────────────────────────────────

const FAILED_TRANSFER = new Set(['failed', 'rejected', 'blocked', 'abandoned'])

export type ApplyOutcome = 'paid' | 'refunded' | 'reversed' | 'waiting' | 'unchanged' | 'error'

async function applyTransferStatus(
  db: Db,
  w: WithdrawalRow,
  status: string,
  transferCode: string | null,
  source: string
): Promise<ApplyOutcome> {
  if (status === 'success') {
    const r = await rpcText(db, 'withdrawal_complete', {
      p_ref: w.ref,
      p_actor: null,
      p_method: 'paystack',
      p_external_reference: transferCode,
      p_note: source,
    })
    if (r === 'completed') await notifyUser(db, w, 'paid')
    return r === 'completed' ? 'paid' : r ? 'unchanged' : 'error'
  }
  if (FAILED_TRANSFER.has(status) || status === 'reversed') {
    const reversal = status === 'reversed'
    const r = await rpcText(db, 'withdrawal_fail', {
      p_ref: w.ref,
      p_actor: null,
      p_reason: `Paystack transfer ${status} (${source})`,
      p_reversal: reversal,
    })
    if (r === 'refunded') await notifyUser(db, w, reversal ? 'reversed' : 'refunded', 'The bank transfer did not go through.')
    return r === 'refunded' ? (reversal ? 'reversed' : 'refunded') : r ? 'unchanged' : 'error'
  }
  if (status === 'otp') {
    await db
      .from('withdrawal_payouts')
      .update({
        last_error: 'Paystack is waiting for an OTP. Finalize it in the Paystack dashboard and turn off transfer OTP.',
        updated_at: new Date().toISOString(),
      })
      .eq('ref', w.ref)
  }
  return 'waiting' // pending / processing / received / queued / otp
}

// ─────────────────────────────────────────────────────────────────────────────
// Sending a payout
// ─────────────────────────────────────────────────────────────────────────────

export type PayoutResult =
  | { outcome: 'paid' | 'sent'; message: string }
  | { outcome: 'queued'; message: string }
  | { outcome: 'unknown'; message: string }
  | { outcome: 'skipped'; message: string }

/**
 * Pay a pending withdrawal through a Paystack transfer. `actorId` is the
 * admin's users.id, or null for an automatic payout.
 */
export async function sendPayout(ref: string, actorId: string | null): Promise<PayoutResult> {
  const db = createServiceClient()
  const w = await loadWithdrawal(db, ref)
  if (!w) return { outcome: 'skipped', message: 'Withdrawal not found.' }
  if (w.status !== 'pending') return { outcome: 'skipped', message: `This withdrawal is already ${w.status}.` }
  if (!w.bank_code || !w.account_number) {
    const reason = 'No bank code on this request. Pay it outside the app, or reject it so the user can request again.'
    await queueForAdmin(db, w, reason)
    return { outcome: 'queued', message: reason }
  }

  const { data: existing } = await db.from('withdrawal_payouts').select('attempts').eq('ref', ref).maybeSingle()
  const transferRef = transferReference(ref, (existing?.attempts ?? 0) + 1)

  const claim = await rpcText(db, 'withdrawal_claim', { p_ref: ref, p_actor: actorId, p_transfer_reference: transferRef })
  if (claim !== 'claimed') {
    return { outcome: 'skipped', message: claim === 'not_pending' ? 'Someone else is already paying this withdrawal.' : 'Could not start the payout.' }
  }

  const backToQueue = async (reason: string): Promise<PayoutResult> => {
    await rpcText(db, 'withdrawal_unclaim', { p_ref: ref, p_actor: actorId, p_reason: reason })
    return { outcome: 'queued', message: reason }
  }

  // Recipient: reuse the one for this account, or create it. Creating one moves no money.
  let recipientCode: string | null = null
  const { data: saved } = await db
    .from('payout_recipients')
    .select('recipient_code')
    .eq('user_id', w.user_id)
    .eq('bank_code', w.bank_code)
    .eq('account_number', w.account_number)
    .maybeSingle()
  recipientCode = saved?.recipient_code ?? null
  if (!recipientCode) {
    const created = await paystackCreateRecipient({
      name: w.account_name || 'Hubnovo user',
      accountNumber: w.account_number,
      bankCode: w.bank_code,
    })
    if (!created.ok) return backToQueue(`Paystack could not set up the recipient: ${created.message}`)
    recipientCode = created.data.recipient_code
    await db.from('payout_recipients').upsert(
      {
        user_id: w.user_id,
        bank_code: w.bank_code,
        account_number: w.account_number,
        account_name: w.account_name,
        recipient_code: recipientCode,
      },
      { onConflict: 'user_id,bank_code,account_number' }
    )
  }
  await db.from('withdrawal_payouts').update({ recipient_code: recipientCode }).eq('ref', ref)

  const transfer = await paystackInitiateTransfer({
    amountKobo: kobo(w.amount),
    recipientCode,
    reference: transferRef,
    reason: `Hubnovo withdrawal ${ref}`,
  })

  if (!transfer.ok) {
    if (transfer.definite && /duplicate|already/i.test(transfer.message)) {
      // A transfer with this reference exists: settle from what Paystack says about it.
      const verified = await paystackVerifyTransfer(transferRef)
      if (verified.ok) {
        const applied = await applyTransferStatus(db, w, verified.data.status, verified.data.transfer_code, 'verify after duplicate')
        return applied === 'paid'
          ? { outcome: 'paid', message: 'Paid.' }
          : { outcome: 'unknown', message: 'Paystack already has this transfer; waiting for its result.' }
      }
      return { outcome: 'unknown', message: 'Paystack already has this transfer; checking it again later.' }
    }
    if (transfer.definite) return backToQueue(`Paystack refused the transfer: ${transfer.message}`)
    await db
      .from('withdrawal_payouts')
      .update({ last_error: `No clear answer from Paystack (${transfer.message}). Checking again later.`, updated_at: new Date().toISOString() })
      .eq('ref', ref)
    return { outcome: 'unknown', message: 'Sent, but Paystack has not confirmed yet. It will be checked again automatically.' }
  }

  const t = transfer.data
  await db.from('withdrawal_payouts').update({ transfer_code: t.transfer_code, updated_at: new Date().toISOString() }).eq('ref', ref)

  if (FAILED_TRANSFER.has(t.status)) return backToQueue(`Paystack transfer ${t.status}${t.reason ? `: ${t.reason}` : ''}`)
  const applied = await applyTransferStatus(db, w, t.status, t.transfer_code, actorId ? 'admin approved' : 'auto payout')
  if (applied === 'paid') return { outcome: 'paid', message: 'Paid.' }
  return { outcome: 'sent', message: t.status === 'otp' ? 'Waiting for an OTP in the Paystack dashboard.' : 'Sent to Paystack.' }
}

// ─────────────────────────────────────────────────────────────────────────────
// Automatic payouts
// ─────────────────────────────────────────────────────────────────────────────

/** Why a withdrawal can't be paid automatically, or null when it can. */
async function autoPayoutBlocker(db: Db, w: WithdrawalRow): Promise<string | null> {
  const cfg = payoutConfig()
  if (!cfg.autoEnabled) return 'Automatic payouts are turned off.'
  if (!w.bank_code) return 'No bank code on this request.'
  if (w.amount > cfg.maxNGN) return `Above the automatic payout limit of ${formatNaira(cfg.maxNGN)}.`

  const { data: user } = await db.from('users').select('created_at').eq('id', w.user_id).maybeSingle()
  const ageHours = user?.created_at ? (Date.now() - new Date(user.created_at).getTime()) / 3_600_000 : 0
  if (ageHours < cfg.minAccountAgeHours) return 'Account is less than a day old.'

  const since = new Date(Date.now() - 24 * 3_600_000).toISOString()
  const { data: recent } = await db
    .from('transactions')
    .select('amount')
    .eq('user_id', w.user_id)
    .eq('type', 'withdrawal')
    .in('status', ['processing', 'success'])
    .gt('created_at', since)
    .neq('ref', w.ref)
  const today = (recent ?? []).reduce((sum, r) => sum + Number(r.amount || 0), 0)
  if (today + w.amount > cfg.dailyMaxNGN) return `Above the daily automatic payout limit of ${formatNaira(cfg.dailyMaxNGN)}.`

  const balance = await paystackBalanceKobo()
  if (balance === null) return 'Could not read the Paystack balance.'
  if (balance < kobo(w.amount)) return 'The Paystack balance is too low.'
  return null
}

/**
 * Right after a withdrawal request: pay it now if it qualifies, otherwise
 * record why it waits for an admin. Never throws; the request itself is
 * already safe (the money is held).
 */
export async function tryAutoPayout(ref: string): Promise<'pending' | 'processing' | 'success'> {
  try {
    const db = createServiceClient()
    const w = await loadWithdrawal(db, ref)
    if (!w || w.status !== 'pending') return 'pending'

    const blocker = await autoPayoutBlocker(db, w)
    if (blocker) {
      await queueForAdmin(db, w, blocker)
      return 'pending'
    }
    const r = await sendPayout(ref, null)
    return r.outcome === 'paid' ? 'success' : r.outcome === 'sent' || r.outcome === 'unknown' ? 'processing' : 'pending'
  } catch (err) {
    console.error('tryAutoPayout error', ref, err)
    return 'pending'
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin decisions without Paystack
// ─────────────────────────────────────────────────────────────────────────────

export async function markPaidOutside(
  ref: string,
  adminId: string,
  externalReference: string,
  note: string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = createServiceClient()
  const w = await loadWithdrawal(db, ref)
  if (!w) return { ok: false, error: 'Withdrawal not found.' }
  const r = await rpcText(db, 'withdrawal_complete', {
    p_ref: ref,
    p_actor: adminId,
    p_method: 'manual',
    p_external_reference: externalReference,
    p_note: note,
  })
  if (r === 'completed') {
    await notifyUser(db, w, 'paid')
    return { ok: true }
  }
  if (r === 'already_completed') return { ok: false, error: 'This withdrawal is already paid.' }
  if (r === 'not_completable') {
    return {
      ok: false,
      error: w.status === 'processing' ? 'A Paystack transfer is in progress for this one. Wait for its result.' : `This withdrawal is ${w.status}.`,
    }
  }
  return { ok: false, error: 'Could not update this withdrawal.' }
}

export async function rejectAndRefund(
  ref: string,
  adminId: string,
  reason: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = createServiceClient()
  const w = await loadWithdrawal(db, ref)
  if (!w) return { ok: false, error: 'Withdrawal not found.' }
  if (w.status === 'processing') return { ok: false, error: 'A Paystack transfer is in progress for this one. Wait for its result.' }
  const r = await rpcText(db, 'withdrawal_fail', { p_ref: ref, p_actor: adminId, p_reason: reason, p_reversal: false })
  if (r === 'refunded') {
    await notifyUser(db, w, 'refunded', reason)
    return { ok: true }
  }
  if (r === 'already_refunded') return { ok: false, error: 'This withdrawal was already refunded.' }
  if (r === 'not_refundable') return { ok: false, error: `This withdrawal is ${w.status} and can't be rejected.` }
  return { ok: false, error: 'Could not update this withdrawal.' }
}

// ─────────────────────────────────────────────────────────────────────────────
// Webhook + reconcile
// ─────────────────────────────────────────────────────────────────────────────

/**
 * transfer.success / transfer.failed / transfer.reversed. The status is read
 * back from Paystack rather than taken from the payload. Returns 'not_ours'
 * for transfers the app didn't start (made from the dashboard).
 */
export async function handleTransferEvent(transferReference: string): Promise<ApplyOutcome | 'not_ours'> {
  const db = createServiceClient()
  const { data: payout } = await db
    .from('withdrawal_payouts')
    .select('ref')
    .eq('transfer_reference', transferReference)
    .maybeSingle()
  if (!payout) return 'not_ours'

  const w = await loadWithdrawal(db, payout.ref)
  if (!w) return 'not_ours'
  const verified = await paystackVerifyTransfer(transferReference)
  if (!verified.ok) return 'error' // webhook answers 500 so Paystack retries; the cron is the backstop
  return applyTransferStatus(db, w, verified.data.status, verified.data.transfer_code, 'webhook')
}

const RECHECK_AFTER_MS = 30 * 60 * 1000
const STUCK_AFTER_MS = 72 * 60 * 60 * 1000

export interface PayoutReconcileSummary {
  checked: number
  paid: number
  refunded: number
  requeued: number
  waiting: number
  stuck: number
  errors: number
  queued_for_admin: number
}

/** Daily: settle transfers left 'processing' (missed webhook, timeouts). */
export async function reconcilePayouts(deadline: number): Promise<PayoutReconcileSummary> {
  const db = createServiceClient()
  const s: PayoutReconcileSummary = { checked: 0, paid: 0, refunded: 0, requeued: 0, waiting: 0, stuck: 0, errors: 0, queued_for_admin: 0 }

  const { count } = await db
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('type', 'withdrawal')
    .eq('status', 'pending')
  s.queued_for_admin = count ?? 0

  const { data: processing } = await db
    .from('withdrawal_payouts')
    .select('ref, transfer_reference, claimed_at')
    .not('claimed_at', 'is', null)
    .lt('claimed_at', new Date(Date.now() - RECHECK_AFTER_MS).toISOString())
    .is('settled_at', null)
    .order('last_checked_at', { ascending: true, nullsFirst: true })
    .limit(30)

  for (const p of processing ?? []) {
    if (Date.now() > deadline) break
    const w = await loadWithdrawal(db, p.ref)
    if (!w || w.status !== 'processing' || !p.transfer_reference) continue
    s.checked++
    await db.from('withdrawal_payouts').update({ last_checked_at: new Date().toISOString() }).eq('ref', p.ref)

    const verified = await paystackVerifyTransfer(p.transfer_reference)
    if (!verified.ok) {
      if (verified.notFound) {
        // Paystack never created it, so no money left: back to the admin queue.
        const r = await rpcText(db, 'withdrawal_unclaim', {
          p_ref: p.ref,
          p_actor: null,
          p_reason: 'Paystack has no record of this transfer.',
        })
        if (r === 'queued') s.requeued++
        else s.errors++
      } else s.errors++
      continue
    }
    const applied = await applyTransferStatus(db, w, verified.data.status, verified.data.transfer_code, 'daily check')
    if (applied === 'paid') s.paid++
    else if (applied === 'refunded' || applied === 'reversed') s.refunded++
    else if (applied === 'error') s.errors++
    else {
      s.waiting++
      if (p.claimed_at && Date.now() - new Date(p.claimed_at).getTime() > STUCK_AFTER_MS) s.stuck++
    }
  }
  return s
}
