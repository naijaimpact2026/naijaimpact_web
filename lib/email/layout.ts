/*
 * One Hubnovo email layout: logo, heading, message, an optional button and a
 * footer. Table-based with inline styles so it renders in Gmail, Outlook and
 * Apple Mail. Every value passed in is escaped here.
 */

export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL
  if (explicit) return explicit.replace(/\/+$/, '')
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL
  if (production) return `https://${production.replace(/\/+$/, '')}`
  return 'https://hubnovo.com'
}

/** Absolute URL for an in-app path; anything that is not a site path falls back to the site root. */
export function absoluteUrl(path: string | null | undefined): string {
  const base = siteUrl()
  if (!path || !path.startsWith('/') || path.startsWith('//')) return base
  return `${base}${path}`
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface EmailLayout {
  /** Shown in the inbox list next to the subject. */
  preheader?: string
  greeting?: string
  heading: string
  /** Plain text; blank lines become paragraphs. */
  message: string
  button?: { label: string; url: string }
  /** Small print under the message, e.g. why they got this email. */
  footer?: string
  /** Links after the small print, e.g. settings and unsubscribe. */
  footerLinks?: { label: string; url: string }[]
}

function paragraphs(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#404040;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`,
    )
    .join('')
}

export function renderEmailHtml(email: EmailLayout): string {
  const base = siteUrl()
  const button = email.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;">
        <tr><td style="border-radius:8px;background:#171717;">
          <a href="${escapeHtml(email.button.url)}" target="_blank"
             style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
            ${escapeHtml(email.button.label)}
          </a>
        </td></tr>
      </table>`
    : ''
  const footerLink = (email.footerLinks ?? [])
    .map(
      (link) =>
        `<a href="${escapeHtml(link.url)}" style="color:#525252;text-decoration:underline;">${escapeHtml(link.label)}</a>`,
    )
    .join(' &middot; ')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(email.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
${email.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(email.preheader)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f5f5;">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
      <tr><td style="padding:0 4px 20px;">
        <a href="${escapeHtml(base)}" target="_blank" style="text-decoration:none;">
          <img src="${escapeHtml(base)}/logo-wordmark.png" alt="Hubnovo" height="40" style="display:block;height:40px;width:auto;border:0;">
        </a>
      </td></tr>
      <tr><td style="background:#ffffff;border:1px solid #e5e5e5;border-radius:12px;padding:32px 28px;">
        ${email.greeting ? `<p style="margin:0 0 12px;font-size:15px;line-height:24px;color:#404040;">${escapeHtml(email.greeting)}</p>` : ''}
        <h1 style="margin:0 0 16px;font-size:20px;line-height:28px;font-weight:700;color:#171717;">${escapeHtml(email.heading)}</h1>
        ${paragraphs(email.message)}
        ${button}
      </td></tr>
      <tr><td style="padding:20px 4px 0;font-size:12px;line-height:18px;color:#737373;">
        ${email.footer ? `${escapeHtml(email.footer)}<br>` : ''}${footerLink ? `${footerLink}<br>` : ''}
        Hubnovo &middot; <a href="${escapeHtml(base)}" style="color:#737373;text-decoration:none;">${escapeHtml(base.replace(/^https?:\/\//, ''))}</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`
}

export function renderEmailText(email: EmailLayout): string {
  return [
    email.greeting,
    email.heading,
    '',
    email.message,
    email.button ? `\n${email.button.label}: ${email.button.url}` : '',
    '',
    '—',
    email.footer,
    ...(email.footerLinks ?? []).map((link) => `${link.label}: ${link.url}`),
    `Hubnovo · ${siteUrl()}`,
  ]
    .filter((line) => line !== undefined)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
