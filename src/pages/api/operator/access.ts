import { randomBytes } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import {
  operatorIdentity,
  operatorCookie,
  setOperatorCookie,
  auditOperator,
} from '@/lib/operator/server';
import { OperatorGrant, OperatorSession } from '@/models/MinutesOperator';
import {
  decryptSecret,
  encryptSecret,
  hashToken,
  matchingTotpStep,
  newTotpSecret,
} from '@/lib/operator/totp';

const selectPrivate =
  '+totpSecret +setupCodeHash +setupExpiresAt +lastTotpStep +failedAttempts +lockedUntil';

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

async function verifyCode(userId: string, code: unknown) {
  const grant = await OperatorGrant.findOne({ userId }).select(selectPrivate);
  if (!grant?.totpSecret)
    throw new HttpError(403, 'Set up an authenticator first.');
  if (grant.lockedUntil && grant.lockedUntil > new Date())
    throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const step = matchingTotpStep(
    decryptSecret(grant.totpSecret),
    code,
    Date.now(),
    grant.lastTotpStep
  );
  if (step === null) {
    await failure(userId);
    throw new HttpError(403, 'Invalid authenticator code.');
  }
  const updated = await OperatorGrant.findOneAndUpdate(
    {
      userId,
      lastTotpStep: { $lt: step },
      status: { $in: ['pending', 'active'] },
    },
    {
      $set: {
        lastTotpStep: step,
        failedAttempts: 0,
        lockedUntil: null,
        status: 'active',
        setupCodeHash: null,
        setupExpiresAt: null,
        updatedAt: new Date(),
      },
    },
    { new: true }
  );
  if (!updated)
    throw new HttpError(
      409,
      'That code was already used. Wait for the next code.'
    );
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const { user, authSessionId, grant } = await operatorIdentity(req, res);
    if (req.method === 'GET') {
      const token = operatorCookie(req);
      const verified =
        grant.status === 'active' &&
        /^[A-Za-z0-9_-]{43}$/.test(token) &&
        !!(await OperatorSession.exists({
          tokenHash: hashToken(token),
          userId: user.id,
          authSessionId,
          expiresAt: { $gt: new Date() },
        }));
      return res.json({ status: grant.status, role: grant.role, verified });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
    const action = req.body?.action;
    if (action === 'logout') {
      const token = operatorCookie(req);
      if (token)
        await OperatorSession.deleteOne({
          tokenHash: hashToken(token),
          userId: user.id,
        });
      setOperatorCookie(res, null);
      return res.json({ ok: true });
    }
    if (grant.lockedUntil && grant.lockedUntil > new Date())
      throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
    if (action === 'begin') {
      if (grant.status !== 'pending')
        throw new HttpError(409, 'Enrollment is unavailable.');
      const setupCode = req.body?.setupCode;
      if (
        typeof setupCode !== 'string' ||
        !grant.setupCodeHash ||
        !grant.setupExpiresAt ||
        grant.setupExpiresAt < new Date() ||
        hashToken(setupCode) !== grant.setupCodeHash
      ) {
        await failure(user.id);
        throw new HttpError(403, 'Invalid or expired setup code.');
      }
      let secret = grant.totpSecret
        ? decryptSecret(grant.totpSecret)
        : newTotpSecret();
      if (!grant.totpSecret) {
        const updated = await OperatorGrant.updateOne(
          { userId: user.id, status: 'pending', totpSecret: null },
          { $set: { totpSecret: encryptSecret(secret), updatedAt: new Date() } }
        );
        if (!updated.matchedCount) {
          const latest = await OperatorGrant.findOne({
            userId: user.id,
            status: 'pending',
          }).select('+totpSecret');
          if (!latest?.totpSecret)
            throw new HttpError(409, 'Enrollment changed. Please retry.');
          secret = decryptSecret(latest.totpSecret);
        }
      }
      await auditOperator(
        user.id,
        'operator.enrollment_started',
        'succeeded',
        'operator',
        user.id
      );
      const uri = `otpauth://totp/${encodeURIComponent(`Minutes Operator:${user.email}`)}?secret=${secret}&issuer=${encodeURIComponent('Minutes Operator')}&algorithm=SHA1&digits=6&period=30`;
      return res.json({ secret, uri });
    }
    if (action !== 'complete' && action !== 'verify')
      throw new HttpError(400, 'Unknown action.');
    if (action === 'complete' && grant.status !== 'pending')
      throw new HttpError(409, 'Enrollment is already complete.');
    if (action === 'verify' && grant.status !== 'active')
      throw new HttpError(403, 'Complete enrollment first.');
    await verifyCode(user.id, req.body?.code);
    const token = randomBytes(32).toString('base64url');
    await OperatorSession.create({
      tokenHash: hashToken(token),
      userId: user.id,
      authSessionId,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 20 * 60_000),
    });
    setOperatorCookie(res, token);
    await auditOperator(
      user.id,
      action === 'complete'
        ? 'operator.enrollment_completed'
        : 'operator.step_up',
      'succeeded',
      'operator',
      user.id
    );
    return res.json({ ok: true, role: grant.role, verified: true });
  } catch (error) {
    return apiError(res, error);
  }
}
