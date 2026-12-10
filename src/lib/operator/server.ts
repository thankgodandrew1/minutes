import { randomUUID } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { appOrigin } from '@/lib/auth/config';
import { clientAddress } from '@/lib/auth/clientAddress';
import { HttpError } from '@/lib/minutes/server';
import { connectToDatabase } from '@/utils/db';
import {
  OperatorAttempt,
  OperatorAudit,
  OperatorGrant,
  OperatorSession,
} from '@/models/MinutesOperator';
import { hashToken } from './totp';
import { canOperate, type OperatorAction, type OperatorRole } from './policy';

export type OperatorIdentity = {
  id: string;
  email: string;
  role: OperatorRole;
};

export function assertOperatorOrigin(req: NextApiRequest) {
  if (req.headers.origin !== appOrigin())
    throw new HttpError(403, 'Request origin is not allowed.');
  if (!req.headers['content-type']?.startsWith('application/json'))
    throw new HttpError(415, 'Use application/json.');
}

export async function limitOperatorAttempt(req: NextApiRequest) {
  await connectToDatabase();
  const address = clientAddress(
    req.socket.remoteAddress,
    req.headers['x-forwarded-for']
  );
  const now = new Date();
  const addressHash = hashToken(address);
  await OperatorAttempt.create({
    addressHash,
    at: now,
    expiresAt: new Date(now.getTime() + 15 * 60_000),
  });
  const count = await OperatorAttempt.countDocuments({
    addressHash,
    at: { $gte: new Date(now.getTime() - 15 * 60_000) },
  });
  if (count > 20)
    throw new HttpError(429, 'Too many operator attempts. Try again later.');
}

export function operatorCookie(req: NextApiRequest) {
  const raw = req.headers.cookie || '';
  const part = raw
    .split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith('minutes_operator='));
  return part?.slice('minutes_operator='.length) || '';
}

export function setOperatorCookie(res: NextApiResponse, token: string | null) {
  const secure = appOrigin().startsWith('https://') ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `minutes_operator=${token || ''}; Path=/api/operator; HttpOnly; SameSite=Strict${secure}; Max-Age=${token ? 1200 : 0}`
  );
}

export async function currentOperator(
  req: NextApiRequest
): Promise<OperatorIdentity | null> {
  const token = operatorCookie(req);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  await connectToDatabase();
  const session = await OperatorSession.findOne({
    tokenHash: hashToken(token),
    kind: 'independent',
    expiresAt: { $gt: new Date() },
  });
  if (!session) return null;
  const grant = await OperatorGrant.findOne({
    userId: session.userId,
    status: 'active',
  });
  if (!grant) return null;
  return {
    id: grant.userId,
    email: grant.email,
    role: grant.role as OperatorRole,
  };
}

export async function requireOperator(
  req: NextApiRequest,
  _res: NextApiResponse,
  action: OperatorAction = 'view'
): Promise<OperatorIdentity> {
  const operator = await currentOperator(req);
  if (!operator) throw new HttpError(401, 'Sign in to the operator console.');
  if (!canOperate(operator.role, action))
    throw new HttpError(403, 'This operator role cannot perform that action.');
  if (req.method !== 'GET') assertOperatorOrigin(req);
  return operator;
}

export async function auditOperator(
  actorId: string,
  action: string,
  outcome: 'attempted' | 'succeeded' | 'failed',
  targetType?: string,
  targetId?: string,
  reason = ''
) {
  // Platform audit writes fail closed; privileged mutations require a durable event.
  await OperatorAudit.create({
    id: randomUUID(),
    at: new Date(),
    actorId,
    action,
    outcome,
    targetType: targetType || null,
    targetId: targetId || null,
    reason,
  });
}

export async function invalidateOperatorSessions(userId: string) {
  await OperatorSession.deleteMany({ userId });
}
