import type { NextApiRequest, NextApiResponse } from 'next';
import PreferenceModel from '@/models/MinutesPreference';
import { authenticated, apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';

const SWITCHES = ['voteEmails', 'reviewEmails', 'reminderEmails', 'weeklyDigest'] as const;
type Switch = (typeof SWITCHES)[number];

/** The signed-in person's own email settings. Nobody else can read or change them. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'PATCH'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'PATCH']);
    if (req.method === 'PATCH') {
      const changes: Partial<Record<Switch, boolean>> = {};
      for (const name of SWITCHES)
        if (name in req.body) {
          if (typeof req.body[name] !== 'boolean') throw new HttpError(400, 'Each email setting is on or off.');
          changes[name] = req.body[name];
        }
      if (!Object.keys(changes).length) throw new HttpError(400, 'Choose a setting to change.');
      await PreferenceModel.updateOne(
        { userId: user.id },
        { $set: { ...changes, updatedAt: new Date().toISOString() } },
        { upsert: true, runValidators: true }
      );
    }
    const saved = (await PreferenceModel.findOne({ userId: user.id }).select('voteEmails reviewEmails reminderEmails weeklyDigest -_id').lean()) as
      | Partial<Record<Switch, boolean>>
      | null;
    return res.json({
      preferences: Object.fromEntries(SWITCHES.map((name) => [name, saved?.[name] !== false])) as Record<Switch, boolean>,
    });
  } catch (error) {
    return apiError(res, error);
  }
}
