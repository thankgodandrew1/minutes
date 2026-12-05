import type { NextApiRequest, NextApiResponse } from 'next';
import PreferenceModel from '@/models/MinutesPreference';
import { authenticated, apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';

/** The signed-in person's own settings. Nobody else can read or change them. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'PATCH'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'PATCH']);
    if (req.method === 'GET') {
      const saved = (await PreferenceModel.findOne({ userId: user.id }).select('voteEmails -_id').lean()) as { voteEmails?: boolean } | null;
      return res.json({ preferences: { voteEmails: saved?.voteEmails !== false } });
    }
    if (typeof req.body.voteEmails !== 'boolean') throw new HttpError(400, 'Choose whether to receive vote emails.');
    await PreferenceModel.updateOne(
      { userId: user.id },
      { $set: { voteEmails: req.body.voteEmails, updatedAt: new Date().toISOString() } },
      { upsert: true, runValidators: true }
    );
    return res.json({ preferences: { voteEmails: req.body.voteEmails } });
  } catch (error) {
    return apiError(res, error);
  }
}
