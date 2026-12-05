import type { NextApiRequest, NextApiResponse } from 'next';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/utils/db';

/**
 * For uptime monitors and the host's health check: is the app up, and can it reach the database?
 * It reveals nothing else. A free Render service that is pinged every ~10 minutes stays awake.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  const started = Date.now();
  let database: 'up' | 'down' | 'not configured' = 'not configured';
  if (process.env.MONGODB_URI) {
    try {
      await Promise.race([
        (async () => {
          await connectToDatabase();
          await mongoose.connection.db?.admin().ping();
        })(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
      ]);
      database = 'up';
    } catch {
      database = 'down';
    }
  }
  const ok = database !== 'down';
  return res.status(ok ? 200 : 503).json({ ok, database, ms: Date.now() - started, time: new Date().toISOString() });
}
