import { timingSafeEqual } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import { connectToDatabase } from '@/utils/db';
import { deliverSupportMail } from '@/lib/operator/supportMail';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
    const secret = process.env.CRON_SECRET || '';
    const supplied = String(req.headers.authorization || '').replace(
      /^Bearer\s+/i,
      ''
    );
    const a = Buffer.from(secret);
    const b = Buffer.from(supplied);
    if (secret.length < 16 || a.length !== b.length || !timingSafeEqual(a, b))
      throw new HttpError(401, 'Not authorized.');
    await connectToDatabase();
    return res.json(await deliverSupportMail(50));
  } catch (error) {
    return apiError(res, error);
  }
}
