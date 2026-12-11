import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { appOrigin, emailConfigured } from '@/lib/auth/config';
import { sendAuthEmail } from '@/lib/auth/email';
import { renderEmail } from '@/lib/emailDesign';
import {
  OperatorGrant,
  OperatorGuestLink,
  OperatorMail,
} from '@/models/MinutesOperator';

export const supportToken = () => randomBytes(32).toString('base64url');
export const supportHash = (value: string) =>
  createHash('sha256').update(value).digest('hex');

export async function guestLink(caseId: string, email: string) {
  const token = supportToken();
  await OperatorGuestLink.create({
    tokenHash: supportHash(token),
    caseId,
    email: email.toLowerCase(),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60_000),
  });
  return `${appOrigin()}/support/guest?token=${encodeURIComponent(token)}`;
}

export async function queueMail(
  to: string,
  subject: string,
  heading: string,
  body: string,
  url: string,
  action = 'Open case'
) {
  if (!to) return;
  const message = renderEmail({
    preheader: body,
    eyebrow: 'Minutes support',
    heading,
    blocks: [{ kind: 'text', text: body }],
    action: { label: action, url },
    footer:
      'This message concerns a Minutes support request. Please use the link to respond; replies to this email are not monitored.',
  });
  await OperatorMail.create({
    key: randomUUID(),
    to,
    subject,
    ...message,
    status: 'pending',
    attempts: 0,
    nextAttemptAt: new Date(),
    createdAt: new Date(),
  });
  await deliverSupportMail(1);
}

async function teamRecipients(assigneeId?: string | null) {
  if (assigneeId) {
    const assigned = await OperatorGrant.findOne({
      userId: assigneeId,
      status: 'active',
    })
      .select('email -_id')
      .lean();
    if (assigned && !Array.isArray(assigned) && assigned.email)
      return [String(assigned.email)];
  }
  const inbox = process.env.SUPPORT_ALERT_EMAIL?.trim();
  if (inbox) return [inbox];
  const grants = await OperatorGrant.find({
    status: 'active',
    role: { $in: ['support', 'operations', 'owner'] },
  })
    .select('email -_id')
    .lean();
  return Array.from(new Set(grants.map((grant) => String(grant.email))));
}

export async function notifyTeam(
  caseId: string,
  _title: string,
  kind: 'new' | 'reply' | 'assignment',
  assigneeId?: string | null
) {
  const recipients = await teamRecipients(assigneeId);
  const url = `${appOrigin()}/operator?case=${encodeURIComponent(caseId)}`;
  const body =
    kind === 'new'
      ? 'A new support request needs attention.'
      : kind === 'reply'
        ? 'A customer replied to a support request.'
        : 'A support request was assigned to you.';
  for (const to of recipients)
    await queueMail(
      to,
      `Minutes support: ${kind === 'new' ? 'new request' : kind === 'reply' ? 'customer reply' : 'assignment'}`,
      'Support request update',
      body,
      url
    );
}

export async function notifyCustomer(
  caseId: string,
  email: string,
  _title: string,
  kind: 'received' | 'reply' | 'resolved',
  guest = false
) {
  const url = guest
    ? await guestLink(caseId, email)
    : `${appOrigin()}/support?case=${encodeURIComponent(caseId)}`;
  const body =
    kind === 'received'
      ? 'We received your request. You can follow it and send updates from the case page.'
      : kind === 'resolved'
        ? 'Support has sent a resolution. Open the case to read it and reply if you still need help.'
        : 'Support replied to your request. Open the case to read the reply.';
  await queueMail(
    email,
    `Minutes support: ${kind === 'received' ? 'request received' : kind === 'resolved' ? 'case resolved' : 'new reply'}`,
    'Your support request',
    body,
    url
  );
}

export async function deliverSupportMail(limit = 20) {
  if (!emailConfigured()) return { sent: 0, failed: 0, configured: false };
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < limit; i++) {
    const now = new Date();
    const job = await OperatorMail.findOneAndUpdate(
      {
        $or: [
          { status: 'pending', nextAttemptAt: { $lte: now } },
          { status: 'sending', leaseUntil: { $lte: now } },
        ],
      },
      {
        $set: {
          status: 'sending',
          leaseUntil: new Date(now.getTime() + 60_000),
        },
        $inc: { attempts: 1 },
      },
      { sort: { nextAttemptAt: 1 }, new: true }
    );
    if (!job) break;
    try {
      await sendAuthEmail({
        to: job.to,
        subject: job.subject,
        text: job.text,
        html: job.html,
      });
      await OperatorMail.updateOne(
        { _id: job._id, status: 'sending' },
        { $set: { status: 'sent', sentAt: new Date(), leaseUntil: null } }
      );
      sent++;
    } catch {
      const attempts = Number(job.attempts);
      await OperatorMail.updateOne(
        { _id: job._id, status: 'sending' },
        {
          $set: {
            status: attempts >= 8 ? 'failed' : 'pending',
            leaseUntil: null,
            nextAttemptAt: new Date(
              Date.now() + Math.min(24 * 60 * 60_000, 60_000 * 2 ** attempts)
            ),
          },
        }
      );
      failed++;
    }
  }
  return { sent, failed, configured: true };
}
