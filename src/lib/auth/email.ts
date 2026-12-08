import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { appOrigin, emailConfigured, emailMode } from './config';
import { sendViaApi } from './emailApi';

export async function sendAuthEmail(message: {
  to: string;
  subject: string;
  text: string;
}) {
  if (!emailConfigured())
    throw new Error('Authentication email delivery is not configured.');
  if (emailMode() === 'local') {
    // A development-only outbox, never a public API and never logged to stdout.
    const directory = path.join(process.cwd(), '.local-mail');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(
      path.join(directory, `${Date.now()}-${randomUUID()}.json`),
      JSON.stringify({
        ...message,
        createdAt: new Date().toISOString(),
        origin: appOrigin(),
      }),
      { mode: 0o600 }
    );
    return;
  }
  if (emailMode() === 'api') return sendViaApi(message);
  const port = Number(process.env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    ...(process.env.SMTP_USER
      ? {
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD,
          },
        }
      : {}),
  });
  await transport.sendMail({ from: process.env.EMAIL_FROM, ...message });
}
