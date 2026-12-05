import type { NextApiRequest, NextApiResponse } from 'next';
import { timingSafeEqual } from 'crypto';
import PreferenceModel from '@/models/MinutesPreference';
import ReminderLogModel from '@/models/MinutesReminderLog';
import { sendAuthEmail } from '@/lib/auth/email';
import { appOrigin, emailConfigured } from '@/lib/auth/config';
import { authenticated, apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import { connectToDatabase } from '@/utils/db';
import { buildDigest, collectReminders, isoWeek } from '@/lib/minutes/reminders';
import { lagosToday, reminderSources } from '@/lib/minutes/reminderData';
import { digestEmail, digestIsEmpty, remindersEmail } from '@/lib/minutes/emailTemplates';

function cronAuthorized(req: NextApiRequest) {
  const secret = process.env.CRON_SECRET || '';
  const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (secret.length < 16 || !given) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * GET (signed in): preview your own reminders and weekly digest, without sending anything.
 * POST (scheduler, with CRON_SECRET): send today's reminders, and on Mondays the weekly digest.
 * Each reminder is logged before sending, so a person never receives the same one twice.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (req.method === 'GET') {
      const user = await authenticated(req, res);
      const [mine] = await reminderSources(new Date(), [user.id]);
      if (!mine) return res.json({ reminders: null, digest: null });
      const url = appOrigin();
      const items = collectReminders(mine.source);
      const digest = buildDigest(mine.source);
      return res.json({
        reminders: items.length ? remindersEmail({ name: mine.name, items, url }) : null,
        digest: digestIsEmpty(digest) ? null : digestEmail({ name: mine.name, digest, url }),
      });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
    if (!cronAuthorized(req)) throw new HttpError(401, 'Not authorized.');
    await connectToDatabase();
    const production = process.env.NODE_ENV === 'production';
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    // Tests may pin the date and the people; production always uses the real clock and everyone.
    const now = !production && typeof body.now === 'string' ? new Date(body.now) : new Date();
    const only = !production && Array.isArray(body.userIds) ? body.userIds.filter((id: unknown) => typeof id === 'string') : undefined;
    const dryRun = body.dryRun === true;
    const today = lagosToday(now);
    const monday = new Date(`${today}T12:00:00Z`).getUTCDay() === 1;
    const digestDay = monday || (!production && body.digest === true);
    const people = await reminderSources(now, only);
    const preferences = new Map(
      ((await PreferenceModel.find({ userId: { $in: people.map((person) => person.userId) } }).lean()) as unknown as {
        userId: string;
        reminderEmails?: boolean;
        weeklyDigest?: boolean;
      }[]).map((entry) => [entry.userId, entry])
    );
    const canSend = emailConfigured() && !dryRun;
    const url = appOrigin();
    let reminders = 0;
    let digests = 0;
    const preview: { userId: string; reminders: string[]; digest: boolean }[] = [];
    for (const person of people) {
      if (!person.email) continue;
      const choice = preferences.get(person.userId);
      const due = choice?.reminderEmails === false ? [] : collectReminders(person.source);
      const already = due.length
        ? new Set(
            ((await ReminderLogModel.find({ userId: person.userId, key: { $in: due.map((item) => item.key) } }).select('key -_id').lean()) as unknown as {
              key: string;
            }[]).map((entry) => entry.key)
          )
        : new Set<string>();
      const toSend = due.filter((item) => !already.has(item.key));
      const week = `digest:${isoWeek(today)}`;
      const wantsDigest = digestDay && choice?.weeklyDigest !== false;
      const digest = wantsDigest ? buildDigest(person.source) : null;
      const digestReady =
        !!digest && !digestIsEmpty(digest) && !(await ReminderLogModel.exists({ userId: person.userId, key: week }));
      if (!production) preview.push({ userId: person.userId, reminders: toSend.map((item) => item.key), digest: digestReady });
      if (!canSend) continue;
      if (toSend.length) {
        // Log first: if two runs overlap, only one of them owns each key and sends it.
        const claimed = await claim(person.userId, toSend.map((item) => item.key));
        const mine = toSend.filter((item) => claimed.has(item.key));
        if (mine.length) {
          await sendAuthEmail({ to: person.email, ...remindersEmail({ name: person.name, items: mine, url }) }).then(
            () => reminders++,
            () => console.error('Minutes reminder email failed')
          );
        }
      }
      if (digestReady && digest && (await claim(person.userId, [week])).has(week))
        await sendAuthEmail({ to: person.email, ...digestEmail({ name: person.name, digest, url }) }).then(
          () => digests++,
          () => console.error('Minutes digest email failed')
        );
    }
    return res.json({ ok: true, people: people.length, reminders, digests, dryRun, emailConfigured: emailConfigured(), ...(production ? {} : { preview }) });
  } catch (error) {
    return apiError(res, error);
  }
}
/** Inserts log entries; returns the keys this call inserted (duplicates belong to an earlier send). */
async function claim(userId: string, keys: string[]) {
  const claimed = new Set<string>();
  for (const key of keys) {
    try {
      await ReminderLogModel.create({ userId, key, sentAt: new Date() });
      claimed.add(key);
    } catch {
      /* Already logged by an earlier or overlapping run. */
    }
  }
  return claimed;
}
