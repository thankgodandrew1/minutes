import type { NextApiRequest, NextApiResponse } from 'next';
import { createHash, randomBytes } from 'crypto';
import CalendarFeedModel from '@/models/MinutesCalendarFeed';
import { appOrigin } from '@/lib/auth/config';
import { authenticated, apiError, methodNotAllowed } from '@/lib/minutes/server';

/** Creates, replaces or turns off the person's private calendar link. The link itself is shown once. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'DELETE'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST', 'DELETE']);
    if (req.method === 'GET') {
      const feed = await CalendarFeedModel.findOne({ userId: user.id }).select('createdAt lastUsedAt -_id').lean();
      return res.json({ feed: feed || null });
    }
    if (req.method === 'DELETE') {
      await CalendarFeedModel.deleteOne({ userId: user.id });
      return res.json({ feed: null });
    }
    // A new link replaces the old one, which stops working straight away.
    const token = randomBytes(32).toString('base64url');
    const createdAt = new Date().toISOString();
    await CalendarFeedModel.findOneAndUpdate(
      { userId: user.id },
      { $set: { tokenHash: createHash('sha256').update(token).digest('hex'), createdAt, lastUsedAt: null } },
      { upsert: true, runValidators: true }
    );
    return res.status(201).json({ url: `${appOrigin()}/api/calendar/${token}.ics`, feed: { createdAt, lastUsedAt: null } });
  } catch (error) {
    return apiError(res, error);
  }
}
