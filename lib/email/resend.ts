/*
 * Sending email through Resend (https://resend.com/docs/api-reference).
 * Plain fetch, no SDK. Server only: RESEND_API_KEY must never reach the browser.
 *
 *   RESEND_API_KEY   required
 *   EMAIL_FROM       "Name <address@verified-domain>"; the domain must be verified in Resend
 *   EMAIL_REPLY_TO   optional default reply-to
 *
 * Never throws: every call resolves to { ok } or { ok: false, error, status }.
 */

const API = 'https://api.resend.com'
const DEFAULT_FROM = 'Hubnovo <notifications@hubnovo.com>'
const TIMEOUT_MS = 15_000

export interface EmailMessage {
  to: string | string[]
  subject: string
  html: string
  text?: string
  from?: string
  replyTo?: string | string[]
  headers?: Record<string, string>
  tags?: { name: string; value: string }[]
}

export type SendResult =
  | { ok: true; id: string | null }
  | { ok: false; error: string; status: number; retryAfterMs: number | null }

export type BatchResult =
  | { ok: true; ids: (string | null)[] }
  | { ok: false; error: string; status: number; retryAfterMs: number | null }

export function emailConfigured(): boolean {
  return !!process.env.RESEND_API_KEY
}

function toPayload(message: EmailMessage) {
  const replyTo = message.replyTo ?? process.env.EMAIL_REPLY_TO ?? undefined
  return {
    from: message.from ?? process.env.EMAIL_FROM ?? DEFAULT_FROM,
    to: message.to,
    subject: message.subject,
    html: message.html,
    ...(message.text ? { text: message.text } : {}),
    ...(replyTo ? { reply_to: replyTo } : {}),
    ...(message.headers ? { headers: message.headers } : {}),
    ...(message.tags ? { tags: message.tags } : {}),
  }
}

async function post(
  path: string,
  body: unknown,
  idempotencyKey?: string,
): Promise<{ ok: true; json: any } | { ok: false; error: string; status: number; retryAfterMs: number | null }> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY is not set', status: 0, retryAfterMs: null }

  try {
    const res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    })
    const json = await res.json().catch(() => null)
    if (res.ok) return { ok: true, json }

    const retryAfter = Number(res.headers.get('retry-after'))
    return {
      ok: false,
      status: res.status,
      error: (json?.message as string) || `Resend responded ${res.status}`,
      retryAfterMs: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : null,
    }
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err), retryAfterMs: null }
  }
}

/** Send one email. */
export async function sendEmail(message: EmailMessage, idempotencyKey?: string): Promise<SendResult> {
  const res = await post('/emails', toPayload(message), idempotencyKey)
  if (!res.ok) return res
  return { ok: true, id: (res.json?.id as string) ?? null }
}

/** Send up to 100 emails in one request. All succeed or the whole request fails. */
export async function sendEmailBatch(messages: EmailMessage[], idempotencyKey?: string): Promise<BatchResult> {
  if (messages.length === 0) return { ok: true, ids: [] }
  if (messages.length > 100) return { ok: false, status: 0, error: 'At most 100 emails per batch', retryAfterMs: null }

  const res = await post('/emails/batch', messages.map(toPayload), idempotencyKey)
  if (!res.ok) return res
  const data: { id?: string }[] = Array.isArray(res.json?.data) ? res.json.data : []
  return { ok: true, ids: messages.map((_, i) => data[i]?.id ?? null) }
}

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/

export function isDeliverableAddress(value: string | null | undefined): value is string {
  return !!value && value.length <= 254 && EMAIL_RE.test(value.trim())
}
