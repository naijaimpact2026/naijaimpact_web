'use server'

// Admin withdrawal queue (/app/admin/withdrawals). Any account with role
// 'admin'. Money moves only through lib/wallet/payouts.ts and the SQL
// functions behind it; every action is recorded in withdrawal_actions.

import { revalidatePath } from 'next/cache'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { normalizeRole } from '@/lib/modushive/config'
import { paystackBalanceKobo } from '@/lib/payments/paystack'
import { markPaidOutside, payoutConfig, rejectAndRefund, sendPayout } from '@/lib/wallet/payouts'

export type AdminResult = { success: true; message?: string } | { success: false; error: string }

export interface AdminWithdrawal {
  ref: string
  status: string
  amount: number
  createdAt: string
  user: { id: string; displayName: string | null; username: string | null; joinedAt: string | null }
  bankName: string | null
  bankCode: string | null
  accountNumber: string | null
  accountName: string | null
  method: string | null
  queueReason: string | null
  lastError: string | null
  externalReference: string | null
  transferCode: string | null
  attempts: number
  settledAt: string | null
  actions: Array<{ action: string; note: string | null; at: string; by: string | null }>
}

export interface WithdrawalQueue {
  waiting: AdminWithdrawal[]
  processing: AdminWithdrawal[]
  done: AdminWithdrawal[]
  config: { autoEnabled: boolean; maxNGN: number; dailyMaxNGN: number; paystackBalanceNGN: number | null }
}

const REF_RE = /^[A-Za-z0-9_:-]{4,80}$/

async function requireAdmin() {
  const { authUser, profile } = await getCurrentUser()
  if (!authUser || !profile) throw new Error('Please sign in again.')
  if (normalizeRole(profile.role) !== 'admin') throw new Error('Admins only.')
  return profile
}

function refresh() {
  revalidatePath('/app/admin/withdrawals')
  revalidatePath('/app/wallet')
}

type TxRow = {
  ref: string
  status: string
  amount: number
  created_at: string
  user_id: string
  bank_name: string | null
  bank_code: string | null
  account_number: string | null
  account_name: string | null
}

export async function fetchWithdrawalQueue(): Promise<WithdrawalQueue> {
  await requireAdmin()
  const db = createServiceClient()
  const cols = 'ref, status, amount, created_at, user_id, bank_name, bank_code, account_number, account_name'

  const [open, done, balanceKobo] = await Promise.all([
    db
      .from('transactions')
      .select(cols)
      .eq('type', 'withdrawal')
      .in('status', ['pending', 'processing'])
      .order('created_at', { ascending: true })
      .limit(200),
    db
      .from('transactions')
      .select(cols)
      .eq('type', 'withdrawal')
      .in('status', ['success', 'failed', 'reversed', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(25),
    paystackBalanceKobo(),
  ])

  const rows = [...((open.data ?? []) as TxRow[]), ...((done.data ?? []) as TxRow[])].filter((r) => r.ref)
  const refs = rows.map((r) => r.ref)
  const userIds = Array.from(new Set(rows.map((r) => r.user_id)))

  const [payouts, actions, users] = await Promise.all([
    refs.length ? db.from('withdrawal_payouts').select('*').in('ref', refs) : Promise.resolve({ data: [] }),
    refs.length
      ? db.from('withdrawal_actions').select('ref, action, note, created_at, actor_id').in('ref', refs).order('created_at')
      : Promise.resolve({ data: [] }),
    userIds.length
      ? db.from('users').select('id, display_name, username, created_at').in('id', userIds)
      : Promise.resolve({ data: [] }),
  ])

  const payoutByRef = new Map(((payouts.data ?? []) as Array<Record<string, any>>).map((p) => [p.ref as string, p]))
  const userById = new Map(((users.data ?? []) as Array<Record<string, any>>).map((u) => [u.id as string, u]))
  const actionRows = (actions.data ?? []) as Array<{ ref: string; action: string; note: string | null; created_at: string; actor_id: string | null }>
  const actorIds = Array.from(new Set(actionRows.map((a) => a.actor_id).filter((id): id is string => !!id)))
  const { data: actors } = actorIds.length
    ? await db.from('users').select('id, display_name, username').in('id', actorIds)
    : { data: [] }
  const actorName = new Map(((actors ?? []) as Array<Record<string, any>>).map((a) => [a.id as string, (a.display_name || a.username || 'Admin') as string]))

  const toView = (r: TxRow): AdminWithdrawal => {
    const p = payoutByRef.get(r.ref)
    const u = userById.get(r.user_id)
    return {
      ref: r.ref,
      status: r.status,
      amount: Number(r.amount),
      createdAt: r.created_at,
      user: { id: r.user_id, displayName: u?.display_name ?? null, username: u?.username ?? null, joinedAt: u?.created_at ?? null },
      bankName: r.bank_name,
      bankCode: r.bank_code,
      accountNumber: r.account_number,
      accountName: r.account_name,
      method: p?.method ?? null,
      queueReason: p?.queue_reason ?? null,
      lastError: p?.last_error ?? null,
      externalReference: p?.external_reference ?? null,
      transferCode: p?.transfer_code ?? null,
      attempts: p?.attempts ?? 0,
      settledAt: p?.settled_at ?? null,
      actions: actionRows
        .filter((a) => a.ref === r.ref)
        .map((a) => ({ action: a.action, note: a.note, at: a.created_at, by: a.actor_id ? actorName.get(a.actor_id) ?? 'Admin' : null })),
    }
  }

  const openRows = ((open.data ?? []) as TxRow[]).filter((r) => r.ref).map(toView)
  const cfg = payoutConfig()
  return {
    waiting: openRows.filter((w) => w.status === 'pending'),
    processing: openRows.filter((w) => w.status === 'processing'),
    done: ((done.data ?? []) as TxRow[]).filter((r) => r.ref).map(toView),
    config: {
      autoEnabled: cfg.autoEnabled,
      maxNGN: cfg.maxNGN,
      dailyMaxNGN: cfg.dailyMaxNGN,
      paystackBalanceNGN: balanceKobo === null ? null : balanceKobo / 100,
    },
  }
}

/** Pay through a Paystack transfer now. */
export async function approveWithdrawal(ref: string): Promise<AdminResult> {
  try {
    const admin = await requireAdmin()
    if (!REF_RE.test(ref)) return { success: false, error: 'Withdrawal not found.' }
    const r = await sendPayout(ref, admin.id)
    refresh()
    if (r.outcome === 'paid' || r.outcome === 'sent' || r.outcome === 'unknown') return { success: true, message: r.message }
    return { success: false, error: r.message }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Something went wrong.' }
  }
}

/** Record a payout made outside the app (bank app, Paystack dashboard). */
export async function markWithdrawalPaid(ref: string, externalReference: string, note: string): Promise<AdminResult> {
  try {
    const admin = await requireAdmin()
    if (!REF_RE.test(ref)) return { success: false, error: 'Withdrawal not found.' }
    const ext = externalReference.trim()
    if (ext.length < 3) return { success: false, error: 'Enter the bank or transfer reference of the payment.' }
    const r = await markPaidOutside(ref, admin.id, ext.slice(0, 120), note.trim().slice(0, 500) || null)
    refresh()
    return r.ok ? { success: true, message: 'Marked as paid. The user has been notified.' } : { success: false, error: r.error }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Something went wrong.' }
  }
}

/** Reject and put the money back in the user's wallet. The reason is shown to the user. */
export async function rejectWithdrawal(ref: string, reason: string): Promise<AdminResult> {
  try {
    const admin = await requireAdmin()
    if (!REF_RE.test(ref)) return { success: false, error: 'Withdrawal not found.' }
    const why = reason.trim()
    if (why.length < 5) return { success: false, error: 'Write a short reason. The user will see it.' }
    const r = await rejectAndRefund(ref, admin.id, why.slice(0, 300))
    refresh()
    return r.ok ? { success: true, message: 'Rejected. The money is back in the user’s wallet.' } : { success: false, error: r.error }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Something went wrong.' }
  }
}
