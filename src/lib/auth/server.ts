import type { IncomingMessage, ServerResponse } from 'node:http';
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { betterAuth } from 'better-auth';
import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { fromNodeHeaders } from 'better-auth/node';
import { connectToDatabase } from '@/utils/db';
import { appOrigin, authConfigured } from './config';
import { sendAuthEmail } from './email';

async function createAuth() {
  if (!authConfigured()) throw new Error('Authentication is not configured.');
  if (
    process.env.NODE_ENV === 'production' &&
    !appOrigin().startsWith('https://')
  )
    throw new Error('Production authentication requires HTTPS.');
  const mongo = await connectToDatabase();
  const db = mongo.connection.db!;
  // Enforce uniqueness before accepting registrations, not in a background build.
  await Promise.all([
    db
      .collection('minutes_auth_users')
      .createIndex({ email: 1 }, { unique: true }),
    db
      .collection('minutes_auth_sessions')
      .createIndex({ token: 1 }, { unique: true }),
    db
      .collection('minutes_auth_sessions')
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection('minutes_auth_accounts')
      .createIndex({ providerId: 1, accountId: 1 }, { unique: true }),
  ]);
  return betterAuth({
    appName: 'Minutes',
    baseURL: appOrigin(),
    secret: process.env.AUTH_SECRET!,
    trustedOrigins: [appOrigin()],
    database: mongodbAdapter(db, {
      ...(process.env.MONGODB_TRANSACTIONS === 'true'
        ? { client: mongo.connection.getClient() }
        : {}),
      transaction: process.env.MONGODB_TRANSACTIONS === 'true',
    }),
    user: { modelName: 'minutes_auth_users' },
    account: { modelName: 'minutes_auth_accounts' },
    verification: { modelName: 'minutes_auth_verifications' },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) =>
        sendAuthEmail({
          to: user.email,
          subject: 'Reset your Minutes password',
          text: `Reset your password using this link. It expires in one hour.\n\n${url}\n\nIf you did not request this, ignore this message.`,
        }),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: false,
      expiresIn: 3600,
      sendVerificationEmail: async ({ user, url }) =>
        sendAuthEmail({
          to: user.email,
          subject: 'Verify your Minutes email',
          text: `Verify your email address to activate your Minutes account. This link expires in one hour.\n\n${url}\n\nIf you did not create this account, ignore this message.`,
        }),
    },
    session: {
      modelName: 'minutes_auth_sessions',
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: false },
    },
    advanced: {
      cookiePrefix: 'minutes',
      useSecureCookies: appOrigin().startsWith('https://'),
      ipAddress: { ipAddressHeaders: ['x-minutes-client-ip'] },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      modelName: 'minutes_auth_rate_limits',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 8 },
        '/sign-up/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: 3 },
        '/send-verification-email': { window: 60, max: 3 },
      },
    },
    logger: { disabled: true },
  });
}
type AuthInstance = Awaited<ReturnType<typeof createAuth>>;
const cache = globalThis as typeof globalThis & {
  minutesAuth?: Promise<AuthInstance>;
};
export function getAuth() {
  if (!cache.minutesAuth)
    cache.minutesAuth = createAuth().catch((error) => {
      cache.minutesAuth = undefined;
      throw error;
    });
  return cache.minutesAuth;
}
export async function getSession(req: IncomingMessage, _res?: ServerResponse) {
  if (!authConfigured()) return null;
  if (!req.headers.cookie) return null;
  const auth = await getAuth();
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });
  if (!session) return null;
  return {
    ...session,
    user: {
      ...session.user,
      sub: session.user.id,
      email_verified: session.user.emailVerified,
    },
  };
}
export function withApiAuthRequired(handler: NextApiHandler): NextApiHandler {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const session = await getSession(req, res);
      if (!session)
        return res.status(401).json({ error: 'Please sign in to continue.' });
      if (!['GET', 'HEAD'].includes(req.method || '')) {
        if (req.headers.origin !== appOrigin())
          return res
            .status(403)
            .json({ error: 'Request origin is not allowed.' });
      }
      return handler(req, res);
    } catch {
      return res
        .status(503)
        .json({ error: 'Sign-in is temporarily unavailable.' });
    }
  };
}
