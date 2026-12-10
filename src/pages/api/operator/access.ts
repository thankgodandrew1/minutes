import { randomBytes } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import { connectToDatabase } from '@/utils/db';
import {
  assertOperatorOrigin,
  auditOperator,
  currentOperator,
  limitOperatorAttempt,
  operatorCookie,
  setOperatorCookie,
} from '@/lib/operator/server';
import { OperatorGrant, OperatorSession } from '@/models/MinutesOperator';
import {
  decryptSecret,
  encryptSecret,
  hashToken,
  matchingTotpStep,
  newTotpSecret,
} from '@/lib/operator/totp';
import {
  hashOperatorPassword,
  validOperatorPassword,
  verifyOperatorPassword,
} from '@/lib/operator/password';

const selectPrivate =
  '+passwordHash +totpSecret +setupCodeHash +setupExpiresAt +lastTotpStep +failedAttempts +lockedUntil';

function emailOf(value: unknown) {
  if (
    typeof value !== 'string' ||
    value.length > 320 ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim())
  )
    throw new HttpError(400, 'Enter a valid operator email.');
  return value.trim().toLowerCase();
}

async function failure(userId: string) {
  const grant = await OperatorGrant.findOneAndUpdate(
    { userId },
    { $inc: { failedAttempts: 1 } },
    { new: true }
  ).select(selectPrivate);
  if (grant && grant.failedAttempts >= 5)
    await OperatorGrant.updateOne(
      { userId },
      {
        $set: {
          failedAttempts: 0,
          lockedUntil: new Date(Date.now() + 15 * 60_000),
        },
      }
    );
}

function assertUnlocked(grant: { lockedUntil?: Date | null }) {
  if (grant.lockedUntil && grant.lockedUntil > new Date())
    throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
}

async function pendingGrant(email: string, setupCode: unknown) {
  const grant = await OperatorGrant.findOne({ email }).select(selectPrivate);
  if (grant) assertUnlocked(grant);
  if (
    !grant ||
    grant.status !== 'pending' ||
    typeof setupCode !== 'string' ||
    !grant.setupCodeHash ||
    !grant.setupExpiresAt ||
    grant.setupExpiresAt < new Date() ||
    hashToken(setupCode) !== grant.setupCodeHash
  ) {
    if (grant) await failure(grant.userId);
    throw new HttpError(403, 'Invalid or expired operator setup code.');
  }
  return grant;
}

async function verifiedStep(
  grant: InstanceType<typeof OperatorGrant>,
  code: unknown,
  changes: Record<string, unknown> = {}
) {
  if (!grant.totpSecret)
    throw new HttpError(403, 'Set up an authenticator first.');
  const step = matchingTotpStep(
    decryptSecret(grant.totpSecret),
    code,
    Date.now(),
    grant.lastTotpStep
  );
  if (step === null) {
    await failure(grant.userId);
    throw new HttpError(403, 'Invalid operator credentials.');
  }
  const updated = await OperatorGrant.findOneAndUpdate(
    {
      userId: grant.userId,
      status: grant.status,
      lastTotpStep: { $lt: step },
      ...(grant.status === 'pending'
        ? { setupCodeHash: grant.setupCodeHash }
        : {}),
    },
    {
      $set: {
        lastTotpStep: step,
        failedAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date(),
        ...changes,
      },
    },
    { new: true }
  );
  if (!updated)
    throw new HttpError(
      409,
      'That code was already used. Wait for the next code.'
    );
  return updated;
}

async function issueSession(res: NextApiResponse, userId: string) {
  const token = randomBytes(32).toString('base64url');
  await OperatorSession.create({
    tokenHash: hashToken(token),
    userId,
    kind: 'independent',
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 20 * 60_000),
  });
  setOperatorCookie(res, token);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (req.method === 'GET') {
      const operator = await currentOperator(req);
      return res.json(
        operator
          ? { authenticated: true, role: operator.role, email: operator.email }
          : { authenticated: false }
      );
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
    assertOperatorOrigin(req);
    const action = req.body?.action;
    if (action === 'logout') {
      const token = operatorCookie(req);
      if (token) {
        await connectToDatabase();
        await OperatorSession.deleteOne({ tokenHash: hashToken(token) });
      }
      setOperatorCookie(res, null);
      return res.json({ ok: true });
    }
    if (!['begin', 'complete', 'login'].includes(action))
      throw new HttpError(400, 'Unknown operator action.');
    await limitOperatorAttempt(req);
    const email = emailOf(req.body?.email);
    if (action === 'begin') {
      const grant = await pendingGrant(email, req.body?.setupCode);
      let secret = grant.totpSecret
        ? decryptSecret(grant.totpSecret)
        : newTotpSecret();
      if (!grant.totpSecret) {
        const updated = await OperatorGrant.updateOne(
          { userId: grant.userId, status: 'pending', totpSecret: null },
          { $set: { totpSecret: encryptSecret(secret), updatedAt: new Date() } }
        );
        if (!updated.matchedCount) {
          const latest = await OperatorGrant.findOne({
            userId: grant.userId,
            status: 'pending',
          }).select('+totpSecret');
          if (!latest?.totpSecret)
            throw new HttpError(409, 'Enrollment changed. Please retry.');
          secret = decryptSecret(latest.totpSecret);
        }
      }
      await auditOperator(
        grant.userId,
        'operator.enrollment_started',
        'succeeded',
        'operator',
        grant.userId
      );
      const uri = `otpauth://totp/${encodeURIComponent(`Minutes Operator:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('Minutes Operator')}&algorithm=SHA1&digits=6&period=30`;
      return res.json({ secret, uri });
    }
    if (action === 'complete') {
      const grant = await pendingGrant(email, req.body?.setupCode);
      if (!validOperatorPassword(req.body?.password))
        throw new HttpError(
          400,
          'Use an operator password between 14 and 128 characters.'
        );
      const passwordHash = await hashOperatorPassword(req.body.password);
      await verifiedStep(grant, req.body?.code, {
        passwordHash,
        status: 'active',
        setupCodeHash: null,
        setupExpiresAt: null,
      });
      await auditOperator(
        grant.userId,
        'operator.enrollment_completed',
        'succeeded',
        'operator',
        grant.userId
      );
      await issueSession(res, grant.userId);
      return res.json({ ok: true });
    }
    const grant = await OperatorGrant.findOne({
      email,
      status: 'active',
    }).select(selectPrivate);
    if (!grant) throw new HttpError(403, 'Invalid operator credentials.');
    assertUnlocked(grant);
    if (
      !(await verifyOperatorPassword(req.body?.password, grant.passwordHash))
    ) {
      await failure(grant.userId);
      throw new HttpError(403, 'Invalid operator credentials.');
    }
    await verifiedStep(grant, req.body?.code);
    await auditOperator(
      grant.userId,
      'operator.login',
      'succeeded',
      'operator',
      grant.userId
    );
    await issueSession(res, grant.userId);
    return res.json({ ok: true });
  } catch (error) {
    return apiError(res, error);
  }
}
