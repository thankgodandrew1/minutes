/**
 * Email through a provider's HTTPS API. Hosts such as Render's free tier block SMTP ports, but not
 * HTTPS, so this keeps sign-up, password reset and notifications working there. No SDK is needed.
 */
export const EMAIL_API_PROVIDERS = ['resend', 'brevo', 'sendgrid', 'postmark'] as const;
export type EmailApiProvider = (typeof EMAIL_API_PROVIDERS)[number];
export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  /** The designed version. Inboxes that cannot show it fall back to the text. */
  html?: string;
}

/** "Minutes <no-reply@example.org>" or "no-reply@example.org" → name and address. */
export function parseSender(from: string) {
  const match = /^\s*(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/.exec(from);
  if (match) return { name: match[1].replace(/^"|"$/g, '').trim() || undefined, email: match[2] };
  return { name: undefined, email: from.trim() };
}

/** The exact request each provider expects. Pure, so it can be tested without sending anything. */
export function providerRequest(
  provider: EmailApiProvider,
  key: string,
  from: string,
  message: OutgoingEmail
): { url: string; headers: Record<string, string>; body: unknown } {
  const sender = parseSender(from);
  switch (provider) {
    case 'resend':
      return {
        url: 'https://api.resend.com/emails',
        headers: { Authorization: `Bearer ${key}` },
        body: { from, to: [message.to], subject: message.subject, text: message.text, ...(message.html ? { html: message.html } : {}) },
      };
    case 'brevo':
      return {
        url: 'https://api.brevo.com/v3/smtp/email',
        headers: { 'api-key': key },
        body: {
          sender: sender.name ? sender : { email: sender.email },
          to: [{ email: message.to }],
          subject: message.subject,
          textContent: message.text,
          ...(message.html ? { htmlContent: message.html } : {}),
        },
      };
    case 'sendgrid':
      return {
        url: 'https://api.sendgrid.com/v3/mail/send',
        headers: { Authorization: `Bearer ${key}` },
        body: {
          personalizations: [{ to: [{ email: message.to }] }],
          from: sender.name ? sender : { email: sender.email },
          subject: message.subject,
          // SendGrid requires text/plain first, then text/html.
          content: [{ type: 'text/plain', value: message.text }, ...(message.html ? [{ type: 'text/html', value: message.html }] : [])],
        },
      };
    case 'postmark':
      return {
        url: 'https://api.postmarkapp.com/email',
        headers: { 'X-Postmark-Server-Token': key, Accept: 'application/json' },
        body: {
          From: from,
          To: message.to,
          Subject: message.subject,
          TextBody: message.text,
          ...(message.html ? { HtmlBody: message.html } : {}),
          MessageStream: 'outbound',
        },
      };
  }
}

export function apiProvider(value = process.env.EMAIL_API_PROVIDER): EmailApiProvider | null {
  const provider = (value || '').trim().toLowerCase();
  return (EMAIL_API_PROVIDERS as readonly string[]).includes(provider) ? (provider as EmailApiProvider) : null;
}

export async function sendViaApi(message: OutgoingEmail) {
  const provider = apiProvider();
  const key = process.env.EMAIL_API_KEY || '';
  const from = process.env.EMAIL_FROM || '';
  if (!provider || !key || !from) throw new Error('Email API delivery is not configured.');
  const request = providerRequest(provider, key, from, message);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(request.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...request.headers },
      body: JSON.stringify(request.body),
      signal: controller.signal,
    });
    // The provider's message may echo the address; only the status is surfaced.
    if (!response.ok) throw new Error(`The email provider rejected the message (${response.status}).`);
  } finally {
    clearTimeout(timer);
  }
}
