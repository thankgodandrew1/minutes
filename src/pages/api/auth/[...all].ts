import type { NextApiRequest, NextApiResponse } from 'next';
import { toNodeHandler } from 'better-auth/node';
import { getAuth } from '@/lib/auth/server';
import { authConfigured } from '@/lib/auth/config';
export const config = { api: { bodyParser: false } };
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!authConfigured())
    return res
      .status(503)
      .json({
        error:
          'Authentication is not configured. Check the private environment settings.',
      });
  if (!['GET', 'POST'].includes(req.method || '')) {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  // Never trust a client-supplied IP header. Configure a trusted proxy at deployment.
  req.headers['x-minutes-client-ip'] = req.socket.remoteAddress || '127.0.0.1';
  try {
    const auth = await getAuth();
    return await toNodeHandler(auth.handler)(req, res);
  } catch {
    if (!res.headersSent)
      return res
        .status(503)
        .json({
          error: 'Authentication is temporarily unavailable. Please try again.',
        });
  }
}
