// Server-only Paystack helpers. Never import from client components.

export interface PaystackTransaction {
  reference: string
  status: string // success | failed | abandoned | ongoing | pending | processing | queued | reversed
  amount: number // kobo
  currency: string
  gateway_response?: string
  customer?: { email?: string }
  metadata?: Record<string, unknown> | string | null
}

export type VerifyResult =
  | { ok: true; tx: PaystackTransaction }
  | { ok: false; notFound: boolean; message: string }

/** Look a transaction up on Paystack by reference. Never throws. */
export async function paystackVerify(reference: string): Promise<VerifyResult> {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) return { ok: false, notFound: false, message: 'PAYSTACK_SECRET_KEY is not set' }

  try {
    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    const body = await res.json().catch(() => null)
    if (res.ok && body?.status && body.data) return { ok: true, tx: body.data as PaystackTransaction }

    const message: string = body?.message ?? `Paystack returned ${res.status}`
    // Paystack answers 400 "Transaction reference not found" for refs it never saw
    // (the buyer closed checkout before paying).
    return { ok: false, notFound: /not found/i.test(message), message }
  } catch (err) {
    return { ok: false, notFound: false, message: err instanceof Error ? err.message : 'Network error' }
  }
}

export type InitializeResult =
  | { ok: true; authorizationUrl: string; accessCode: string }
  | { ok: false; unavailable: boolean; message: string }

/**
 * Open a hosted Paystack checkout for a reference the server already recorded
 * (payment_intents). The mobile app loads `authorizationUrl` in a browser /
 * WebView; settlement still happens through the webhook, the callback, the
 * verify endpoint or the reconcile cron. Never throws.
 */
export async function paystackInitialize(input: {
  reference: string
  email: string
  amountKobo: number
  callbackUrl?: string
  metadata?: Record<string, unknown>
}): Promise<InitializeResult> {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) return { ok: false, unavailable: true, message: 'PAYSTACK_SECRET_KEY is not set' }

  try {
    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: input.reference,
        email: input.email,
        amount: input.amountKobo,
        currency: 'NGN',
        ...(input.callbackUrl ? { callback_url: input.callbackUrl } : {}),
        ...(input.metadata ? { metadata: input.metadata } : {}),
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    const body = await res.json().catch(() => null)
    if (res.ok && body?.status && body.data?.authorization_url) {
      return { ok: true, authorizationUrl: body.data.authorization_url, accessCode: body.data.access_code }
    }
    return { ok: false, unavailable: res.status >= 500, message: body?.message ?? `Paystack returned ${res.status}` }
  } catch (err) {
    return { ok: false, unavailable: true, message: err instanceof Error ? err.message : 'Network error' }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Transfers (withdrawal payouts)
//
// Every call says whether the outcome is certain. `definite: false` means we
// don't know whether Paystack acted (timeout, 5xx), so the caller must not
// assume the transfer failed: it stays 'processing' and is verified later.
// ─────────────────────────────────────────────────────────────────────────────

type PaystackCall<T> = { ok: true; data: T } | { ok: false; definite: boolean; status: number; message: string }

async function paystackRequest<T>(path: string, init?: { method?: 'GET' | 'POST'; body?: unknown }): Promise<PaystackCall<T>> {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) return { ok: false, definite: true, status: 0, message: 'PAYSTACK_SECRET_KEY is not set' }
  try {
    const res = await fetch(`https://api.paystack.co${path}`, {
      method: init?.method ?? 'GET',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
    const body = await res.json().catch(() => null)
    if (res.ok && body?.status) return { ok: true, data: body.data as T }
    return {
      ok: false,
      // 4xx: Paystack refused the request, so nothing happened. 5xx: unknown.
      definite: res.status >= 400 && res.status < 500,
      status: res.status,
      message: body?.message ?? `Paystack returned ${res.status}`,
    }
  } catch (err) {
    return { ok: false, definite: false, status: 0, message: err instanceof Error ? err.message : 'Network error' }
  }
}

/** Available NGN balance on the Paystack account, in kobo. Null when unknown. */
export async function paystackBalanceKobo(): Promise<number | null> {
  const r = await paystackRequest<Array<{ currency: string; balance: number }>>('/balance')
  if (!r.ok) return null
  const ngn = r.data.find((b) => b.currency === 'NGN')
  return ngn ? Number(ngn.balance) : null
}

/** Create a NUBAN transfer recipient (Paystack returns the existing one for the same account). */
export async function paystackCreateRecipient(input: {
  name: string
  accountNumber: string
  bankCode: string
}): Promise<PaystackCall<{ recipient_code: string }>> {
  return paystackRequest('/transferrecipient', {
    method: 'POST',
    body: {
      type: 'nuban',
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
      currency: 'NGN',
    },
  })
}

export interface PaystackTransfer {
  reference: string
  transfer_code: string
  status: string // success | pending | processing | received | otp | failed | reversed | abandoned | blocked | rejected
  amount: number // kobo
  reason?: string
}

/**
 * Start a transfer from the Paystack balance. `reference` must be unique,
 * lowercase, and only use a-z, 0-9, - and _. Paystack refuses a second
 * transfer with the same reference, so a retry can't pay twice.
 */
export async function paystackInitiateTransfer(input: {
  amountKobo: number
  recipientCode: string
  reference: string
  reason: string
}): Promise<PaystackCall<PaystackTransfer>> {
  return paystackRequest('/transfer', {
    method: 'POST',
    body: {
      source: 'balance',
      amount: input.amountKobo,
      recipient: input.recipientCode,
      reference: input.reference,
      reason: input.reason,
      currency: 'NGN',
    },
  })
}

/** Look a transfer up by our reference. A 404 / "not found" is definite. */
export async function paystackVerifyTransfer(reference: string): Promise<PaystackCall<PaystackTransfer> & { notFound?: boolean }> {
  const r = await paystackRequest<PaystackTransfer>(`/transfer/verify/${encodeURIComponent(reference)}`)
  if (!r.ok && (r.status === 404 || /not found/i.test(r.message))) return { ...r, notFound: true }
  return r
}

/** Paystack sends metadata as an object, but older clients may send a JSON string. */
export function parseMetadata(metadata: PaystackTransaction['metadata']): Record<string, unknown> {
  if (!metadata) return {}
  if (typeof metadata === 'string') {
    try {
      const parsed = JSON.parse(metadata)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }
  return metadata
}
