// Provision the first platform owner from an existing verified Minutes account.
// For emergency recovery, use --recover and document the reason in the incident log.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { setServers } from 'node:dns';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();
const emailArg = process.argv.find((arg) => arg.startsWith('--email='));
const email = emailArg?.slice('--email='.length).trim().toLowerCase();
const check = process.argv.includes('--check');
const recover = process.argv.includes('--recover');
const reasonArg = process.argv.find((arg) => arg.startsWith('--reason='));
const reason = reasonArg?.slice('--reason='.length).trim() || '';
if (
  !email ||
  !process.env.MONGODB_URI ||
  !process.env.DATABASE_NAME ||
  (recover && reason.length < 12) ||
  (check && recover)
) {
  console.error(
    'Usage: npm run operator:bootstrap -- --email=verified@example.com [--check | --recover --reason="documented incident reason"]'
  );
  process.exit(1);
}
if (process.env.MONGODB_DNS_SERVERS)
  setServers(
    process.env.MONGODB_DNS_SERVERS.split(',').map((part) => part.trim())
  );
await mongoose.connect(process.env.MONGODB_URI, {
  dbName: process.env.DATABASE_NAME,
  serverSelectionTimeoutMS: 10000,
});
try {
  const db = mongoose.connection.db;
  const account = await db
    .collection('minutes_auth_users')
    .findOne({ email }, { projection: { _id: 1, emailVerified: 1 } });
  const grants = db.collection('minutes_operator_grants');
  const anyGrants = await grants.countDocuments({});
  if (check) {
    console.log(
      JSON.stringify(
        {
          database: process.env.DATABASE_NAME,
          accountFound: !!account?._id,
          emailVerified: account?.emailVerified === true,
          operatorGrants: anyGrants,
          readyForFirstOwner:
            account?.emailVerified === true && anyGrants === 0,
        },
        null,
        2
      )
    );
  } else {
    if (!account?._id || account.emailVerified !== true)
      throw new Error('Create and verify this Minutes account first.');
    const userId = String(account._id);
    if (!recover && anyGrants)
      throw new Error(
        'Operators already exist. Use the operator console to grant access.'
      );
    if (recover && (await grants.findOne({ userId }))?.role !== 'owner')
      throw new Error('Recovery can reset only an existing platform owner.');
    const now = new Date();
    const code = randomBytes(24).toString('base64url');
    const hash = createHash('sha256').update(code).digest('hex');
    const audit = db.collection('minutes_operator_audit');
    await audit.insertOne({
      id: randomUUID(),
      at: now,
      actorId: 'local-cli',
      action: recover ? 'operator.emergency_recovery' : 'operator.bootstrap',
      outcome: 'attempted',
      targetType: 'operator',
      targetId: userId,
      reason,
    });
    await grants.updateOne(
      { userId },
      {
        $set: {
          email,
          role: 'owner',
          status: 'pending',
          setupCodeHash: hash,
          setupExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
          passwordHash: null,
          totpSecret: null,
          lastTotpStep: -1,
          failedAttempts: 0,
          lockedUntil: null,
          grantedBy: 'local-cli',
          updatedAt: now,
        },
        $setOnInsert: { userId, createdAt: now },
      },
      { upsert: true }
    );
    await db.collection('minutes_operator_sessions').deleteMany({ userId });
    await audit.insertOne({
      id: randomUUID(),
      at: new Date(),
      actorId: 'local-cli',
      action: recover ? 'operator.emergency_recovery' : 'operator.bootstrap',
      outcome: 'succeeded',
      targetType: 'operator',
      targetId: userId,
      reason,
    });
    console.log(
      'Platform owner prepared. Sign in, open /operator, and complete authenticator setup.'
    );
    console.log(`One-time setup code (expires in 24 hours): ${code}`);
  }
} catch (error) {
  console.error(
    error instanceof Error ? error.message : 'Unable to provision operator.'
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
