import { randomUUID } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getSession } from '@/lib/auth/server';
import { authenticated, HttpError } from '@/lib/minutes/server';
import { appOrigin } from '@/lib/auth/config';
import {
  OperatorAudit,
  OperatorGrant,
  OperatorSession,
} from '@/models/MinutesOperator';
import { hashToken } from './totp';
import { canOperate, type OperatorAction, type OperatorRole } from './policy';

export type OperatorIdentity = {
  id: string;
  name: string;
  email: string;
  authSessionId: string;
  role: OperatorRole;
};

export async function operatorIdentity(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const user = await authenticated(req, res);
  if (!user.emailVerified)
    throw new HttpError(
      403,
      'Verify your email before entering the operator console.'
    );
  const session = await getSession(req, res);
  if (!session?.session?.id) throw new HttpError(401, 'Please sign in again.');
  const grant = await OperatorGrant.findOne({ userId: user.id }).select(
    '+totpSecret +setupCodeHash +setupExpiresAt +lastTotpStep +failedAttempts +lockedUntil'
  );
  if (!grant || grant.status === 'disabled')
    throw new HttpError(403, 'Operator access is unavailable.');
  return { user, authSessionId: session.session.id as string, grant };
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

export async function requireOperator(
  req: NextApiRequest,
  res: NextApiResponse,
  action: OperatorAction = 'view'
): Promise<OperatorIdentity> {
  const { user, authSessionId, grant } = await operatorIdentity(req, res);
  if (grant.status !== 'active')
    throw new HttpError(403, 'Complete operator enrollment.');
  if (!canOperate(grant.role as OperatorRole, action))
    throw new HttpError(403, 'This operator role cannot perform that action.');
  const token = operatorCookie(req);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new HttpError(428, 'Enter your authenticator code to continue.');
  const step = await OperatorSession.findOne({
    tokenHash: hashToken(token),
    userId: user.id,
    authSessionId,
    expiresAt: { $gt: new Date() },
  }).lean();
  if (!step)
    throw new HttpError(
      428,
      'Operator verification expired. Enter a new code.'
    );
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    authSessionId,
    role: grant.role as OperatorRole,
  };
}

export async function auditOperator(
  actorId: string,
  action: string,
  outcome: 'attempted' | 'succeeded' | 'failed',
  targetType?: string,
  targetId?: string,
  reason = ''
) {
  // Platform audit writes fail closed; unlike workspace activity this log guards privileged mutations.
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
