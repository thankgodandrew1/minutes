import type { NextApiRequest, NextApiResponse } from 'next';
import { getSession } from '@/lib/auth/server';
import { appOrigin, authConfigured } from '@/lib/auth/config';
import { connectToDatabase } from '@/utils/db';
import WorkspaceModel from '@/models/MinutesWorkspace';
import { membership } from './permissions';
import type { Member, Workspace } from './types';
import { InputError } from './validation';

export { authConfigured } from '@/lib/auth/config';
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
export async function authenticated(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!authConfigured())
    throw new HttpError(
      503,
      'Sign-in is not configured. The local demo is available on the home page.'
    );
  const session = await getSession(req, res);
  if (!session?.user?.sub)
    throw new HttpError(401, 'Please sign in to continue.');
  if (req.method !== 'GET') {
    const origin = req.headers.origin;
    const expected = appOrigin();
    if (!origin || origin !== expected)
      throw new HttpError(403, 'Request origin is not allowed.');
    if (
      ['POST', 'PUT', 'PATCH'].includes(req.method || '') &&
      req.body &&
      !req.headers['content-type']?.startsWith('application/json')
    )
      throw new HttpError(415, 'Use application/json.');
    if (
      req.url?.startsWith('/api/minutes/') &&
      (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))
    )
      throw new HttpError(400, 'Please provide a JSON object.');
  }
  await connectToDatabase();
  return {
    id: session.user.sub as string,
    name: String(session.user.name || session.user.email || 'Member'),
    email: String(session.user.email || ''),
    emailVerified: session.user.email_verified === true,
  };
}
export async function scopedWorkspace(
  id: unknown,
  userId: string
): Promise<{ workspace: Workspace; member: Member }> {
  if (typeof id !== 'string' || id.length > 100)
    throw new HttpError(400, 'Invalid workspace.');
  const workspace = (await WorkspaceModel.findOne({
    id,
    'members.userId': userId,
  }).lean()) as unknown as Workspace | null;
  if (!workspace) throw new HttpError(404, 'Workspace not found.');
  return { workspace, member: membership(workspace, userId)! };
}
export function apiError(res: NextApiResponse, error: unknown) {
  if (error instanceof HttpError)
    return res.status(error.status).json({ error: error.message });
  if (error instanceof InputError)
    return res.status(400).json({ error: error.message });
  console.error(
    'Minutes API error:',
    error instanceof Error ? error.name : 'Unknown error'
  );
  return res
    .status(500)
    .json({ error: 'Unable to complete this request. Please try again.' });
}
export function methodNotAllowed(res: NextApiResponse, methods: string[]) {
  res.setHeader('Allow', methods.join(', '));
  return res.status(405).json({ error: 'Method not allowed.' });
}
// Legacy endpoints must derive identity from the session, never a browser-supplied ID.
export async function legacyIdentity(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    return await authenticated(req, res);
  } catch (error) {
    apiError(res, error);
    return null;
  }
}
