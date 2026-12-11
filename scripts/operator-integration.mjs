// Connected operator smoke test. Run only against a disposable minutes_operator_test_* database.
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readdir, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { setServers } from 'node:dns';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config({ path: '.env.local' });
const base = process.env.APP_BASE_URL || '';
assert.equal(
  new URL(base).hostname,
  'localhost',
  'Run only against localhost.'
);
assert.match(
  process.env.DATABASE_NAME || '',
  /^minutes_operator_test_[a-zA-Z0-9_]+$/,
  'Use a disposable operator test database.'
);
assert.equal(process.env.AUTH_EMAIL_MODE, 'local', 'Use the local outbox.');
if (process.env.MONGODB_DNS_SERVERS)
  setServers(
    process.env.MONGODB_DNS_SERVERS.split(',').map((part) => part.trim())
  );
const email = `operator-test-${Date.now()}-${randomBytes(3).toString('hex')}@example.invalid`;
const supportEmail = `operator-test-${Date.now()}-${randomBytes(3).toString('hex')}@example.invalid`;
const guestEmail = `guest-test-${Date.now()}-${randomBytes(3).toString('hex')}@example.invalid`;
const password = randomBytes(24).toString('base64url');
const operatorPassword = randomBytes(24).toString('base64url');
const supportOperatorPassword = randomBytes(24).toString('base64url');
const jar = new Map();
const supportJar = new Map();
let passed = 0;
const pass = (name) => {
  passed++;
  console.log(`PASS ${name}`);
};
async function request(
  route,
  method = 'GET',
  body,
  origin = base,
  cookieJar = jar
) {
  const response = await fetch(`${base}${route}`, {
    method,
    redirect: 'manual',
    headers: {
      Origin: origin,
      Cookie: [...cookieJar]
        .map(([key, value]) => `${key}=${value}`)
        .join('; '),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0];
    const at = pair.indexOf('=');
    if (/Max-Age=0/i.test(cookie)) cookieJar.delete(pair.slice(0, at));
    else cookieJar.set(pair.slice(0, at), pair.slice(at + 1));
  }
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  return { status: response.status, data, text };
}
function totp(secret, stepOffset = 0) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const character of secret) {
    value = (value << 5) | chars.indexOf(character);
    bits += 5;
    if (bits >= 8) bytes.push((value >>> (bits -= 8)) & 255);
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + stepOffset));
  const digest = createHmac('sha1', Buffer.from(bytes))
    .update(counter)
    .digest();
  const offset = digest[digest.length - 1] & 15;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000)
    .toString()
    .padStart(6, '0');
}
await mongoose.connect(process.env.MONGODB_URI, {
  dbName: process.env.DATABASE_NAME,
  serverSelectionTimeoutMS: 10000,
});
let safeToDrop = false;
try {
  const db = mongoose.connection.db;
  for (const { name } of await db
    .listCollections({}, { nameOnly: true })
    .toArray()) {
    if (!name.startsWith('system.'))
      assert.equal(
        await db.collection(name).countDocuments({}),
        0,
        'Test database must be empty.'
      );
  }
  assert.equal(
    await db.collection('minutes_auth_users').estimatedDocumentCount(),
    0,
    'Test database must be empty.'
  );
  safeToDrop = true;
  assert.equal((await request('/api/operator/console')).status, 401);
  pass('anonymous operator API denied');
  const signup = await request('/api/auth/sign-up/email', 'POST', {
    name: 'Operator Test',
    email,
    password,
    callbackURL: '/login?verified=1',
  });
  assert.equal(signup.status, 200, `Signup: ${signup.status}`);
  assert.ok(
    signup.data?.user?.id,
    `Signup did not create an account: ${signup.text}`
  );
  const account = await db.collection('minutes_auth_users').findOne({ email });
  assert.ok(account?._id);
  await db
    .collection('minutes_auth_users')
    .updateOne({ _id: account._id }, { $set: { emailVerified: true } });
  const login = await request('/api/auth/sign-in/email', 'POST', {
    email,
    password,
  });
  assert.equal(login.status, 200, `Login: ${login.status}`);
  assert.equal((await request('/api/operator/console')).status, 401);
  pass('regular Minutes sign-in does not unlock operator access');
  const accountId = String(account?._id || '');
  const authSession = await request('/api/auth/get-session');
  assert.equal(
    authSession.data?.user?.id,
    accountId,
    'The test client and direct database connection must use the same account.'
  );
  const bootstrap = spawnSync(
    process.execPath,
    ['scripts/operator-bootstrap.mjs', `--email=${email}`],
    { cwd: process.cwd(), encoding: 'utf8' }
  );
  assert.equal(bootstrap.status, 0, `Bootstrap: ${bootstrap.stderr}`);
  const setupCode = bootstrap.stdout.match(
    /One-time setup code \(expires in 24 hours\): ([A-Za-z0-9_-]+)/
  )?.[1];
  assert.ok(setupCode, 'Bootstrap must return a one-time code.');
  assert.equal(
    await db
      .collection('minutes_operator_grants')
      .countDocuments({ userId: accountId }),
    1
  );
  const pendingAccess = await request('/api/operator/access');
  assert.equal(
    pendingAccess.status,
    200,
    `Pending access: ${pendingAccess.status} ${pendingAccess.data?.error || ''}`
  );
  assert.equal(pendingAccess.data.authenticated, false);
  assert.equal(
    (
      await request('/api/operator/access', 'POST', {
        action: 'begin',
        email,
        setupCode: 'wrong',
      })
    ).status,
    403
  );
  const begin = await request('/api/operator/access', 'POST', {
    action: 'begin',
    email,
    setupCode,
  });
  assert.equal(
    begin.status,
    200,
    `Begin: ${begin.status} ${begin.data?.error || ''}`
  );
  assert.match(begin.data.secret, /^[A-Z2-7]{32}$/);
  const resumed = await request('/api/operator/access', 'POST', {
    action: 'begin',
    email,
    setupCode,
  });
  assert.equal(resumed.data.secret, begin.data.secret);
  assert.equal((await request('/api/operator/console')).status, 401);
  const complete = await request('/api/operator/access', 'POST', {
    action: 'complete',
    email,
    setupCode,
    password: operatorPassword,
    code: totp(begin.data.secret),
  });
  assert.equal(
    complete.status,
    200,
    `Complete: ${complete.status} ${complete.data?.error || ''}`
  );
  assert.equal(
    (await request('/api/operator/access')).data.authenticated,
    true
  );
  pass('one-time setup creates separate operator credentials');
  const overview = await request('/api/operator/console?section=overview');
  assert.equal(overview.status, 200, `Overview: ${overview.status}`);
  assert.equal(overview.data.summary.accounts, 1);
  assert.ok(
    !overview.text.includes(password) &&
      !overview.text.includes(operatorPassword) &&
      !overview.text.includes(begin.data.secret)
  );
  pass('metadata-only overview');
  assert.equal(
    (await request('/api/operator/access', 'POST', { action: 'logout' }))
      .status,
    200
  );
  assert.equal((await request('/api/operator/console')).status, 401);
  assert.equal(
    (await request('/api/auth/get-session')).data?.user?.id,
    accountId
  );
  assert.equal(
    (
      await request('/api/operator/access', 'POST', {
        action: 'login',
        email,
        password,
        code: totp(begin.data.secret, 1),
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request('/api/operator/access', 'POST', {
        action: 'login',
        email,
        password: operatorPassword,
        code: totp(begin.data.secret, 1),
      })
    ).status,
    200
  );
  assert.equal((await request('/api/operator/console')).status, 200);
  pass('operator password and authenticator are separate from product sign-in');
  const supportSignup = await request(
    '/api/auth/sign-up/email',
    'POST',
    {
      name: 'Support Test',
      email: supportEmail,
      password,
      callbackURL: '/login?verified=1',
    },
    base,
    supportJar
  );
  assert.equal(
    supportSignup.status,
    200,
    `Support signup: ${supportSignup.status}`
  );
  const supportAccount = await db
    .collection('minutes_auth_users')
    .findOne({ email: supportEmail });
  assert.ok(supportAccount?._id);
  await db
    .collection('minutes_auth_users')
    .updateOne({ _id: supportAccount._id }, { $set: { emailVerified: true } });
  assert.equal(
    (
      await request(
        '/api/auth/sign-in/email',
        'POST',
        { email: supportEmail, password },
        base,
        supportJar
      )
    ).status,
    200
  );
  const supportId = String(supportAccount?._id || '');
  const supportPage = await request(
    '/support',
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(supportPage.status, 200);
  assert.match(supportPage.text, /How can we help/);
  assert.ok(!supportPage.text.includes('/images/favicon.ico'));
  assert.equal(
    (await request('/support', 'GET', undefined, base, new Map())).status,
    307
  );
  pass(
    'support page renders directly for members and sends visitors to sign-in'
  );
  const granted = await request(
    '/api/operator/console?section=operators',
    'POST',
    { action: 'grant', email: supportEmail, role: 'support' }
  );
  assert.equal(
    granted.status,
    200,
    `Grant: ${granted.status} ${granted.data?.error || ''}`
  );
  assert.ok(granted.data.setupCode);
  const supportBegin = await request(
    '/api/operator/access',
    'POST',
    { action: 'begin', email: supportEmail, setupCode: granted.data.setupCode },
    base,
    supportJar
  );
  assert.equal(
    supportBegin.status,
    200,
    `Support begin: ${supportBegin.status}`
  );
  assert.equal(
    (
      await request(
        '/api/operator/access',
        'POST',
        {
          action: 'complete',
          email: supportEmail,
          setupCode: granted.data.setupCode,
          password: supportOperatorPassword,
          code: totp(supportBegin.data.secret),
        },
        base,
        supportJar
      )
    ).status,
    200
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=operators',
        'GET',
        undefined,
        base,
        supportJar
      )
    ).status,
    403
  );
  for (const section of [
    'overview',
    'accounts',
    'workspaces',
    'incidents',
    'audit',
    'backup',
    'system',
  ]) {
    assert.equal(
      (
        await request(
          `/api/operator/console?section=${section}`,
          'GET',
          undefined,
          base,
          supportJar
        )
      ).status,
      403,
      `Support must not access ${section}.`
    );
  }
  assert.equal(
    (
      await request(
        '/api/operator/console?section=flags',
        'PATCH',
        { key: 'uploads', enabled: false, reason: 'Denied fixture' },
        base,
        supportJar
      )
    ).status,
    403
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'POST',
        { title: 'Support fixture', note: 'Support may write cases.' },
        base,
        supportJar
      )
    ).status,
    200
  );
  pass('support role can handle cases but not platform controls');
  const customerCase = await request(
    '/api/support/cases',
    'POST',
    {
      title: 'Customer request',
      category: 'bug',
      message: 'The save button is not responding.',
    },
    base,
    supportJar
  );
  assert.equal(customerCase.status, 201, `Customer case: ${customerCase.text}`);
  const caseId = customerCase.data.id;
  assert.ok(caseId);
  const customerDetail = await request(
    `/api/support/cases?id=${caseId}`,
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(customerDetail.status, 200);
  assert.equal(
    customerDetail.data.case.messages[0].text,
    'The save button is not responding.'
  );
  assert.equal(
    (
      await request(
        `/api/support/cases?id=${caseId}&since=${encodeURIComponent(customerDetail.data.case.updatedAt)}`,
        'GET',
        undefined,
        base,
        supportJar
      )
    ).data.unchanged,
    true
  );
  assert.equal((await request(`/api/support/cases?id=${caseId}`)).status, 404);
  const caseList = await request(
    '/api/operator/console?section=cases&status=active',
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(caseList.status, 200);
  assert.equal(
    caseList.data.rows.find((row) => row.id === caseId)?.reporter?.email,
    supportEmail
  );
  assert.ok(!('notes' in caseList.data.rows.find((row) => row.id === caseId)));
  const context = await request(
    `/api/operator/console?section=case_context&email=${encodeURIComponent(supportEmail)}`,
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(context.data.account.id, supportId);
  assert.equal(
    (
      await request(
        '/api/operator/console?section=case_agents',
        'GET',
        undefined,
        base,
        supportJar
      )
    ).status,
    200
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'PATCH',
        {
          id: caseId,
          note: 'Investigating internally',
          visibility: 'internal',
        },
        base,
        supportJar
      )
    ).status,
    200
  );
  const afterInternal = await request(
    `/api/support/cases?id=${caseId}`,
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(afterInternal.data.case.messages.length, 1);
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'PATCH',
        {
          id: caseId,
          note: 'Please try again now.',
          visibility: 'customer',
          status: 'waiting',
        },
        base,
        supportJar
      )
    ).status,
    200
  );
  const afterReply = await request(
    `/api/support/cases?id=${caseId}`,
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(afterReply.data.case.messages.length, 2);
  assert.equal(afterReply.data.case.messages[1].text, 'Please try again now.');
  assert.equal(
    (
      await request(
        `/api/operator/console?section=cases&id=${caseId}&since=${encodeURIComponent(afterReply.data.case.updatedAt)}`,
        'GET',
        undefined,
        base,
        supportJar
      )
    ).data.unchanged,
    true
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'PATCH',
        {
          id: caseId,
          expectedUpdatedAt: customerDetail.data.case.updatedAt,
          status: 'open',
        },
        base,
        supportJar
      )
    ).status,
    409
  );
  assert.equal(
    (await request('/api/support/cases', 'GET', undefined, base, supportJar))
      .data.unreadCases,
    1
  );
  assert.equal(
    (
      await request('/api/support/cases', 'PATCH', {
        action: 'read',
        id: caseId,
      })
    ).status,
    404
  );
  assert.equal(
    (
      await request(
        '/api/support/cases',
        'PATCH',
        { action: 'read', id: caseId },
        base,
        supportJar
      )
    ).status,
    200
  );
  assert.equal(
    (await request('/api/support/cases', 'GET', undefined, base, supportJar))
      .data.unreadCases,
    0
  );
  assert.equal(
    (
      await request(
        '/api/support/cases',
        'PATCH',
        { id: caseId, message: 'It works now.' },
        base,
        supportJar
      )
    ).status,
    200
  );
  assert.equal(
    (
      await request(
        `/api/operator/console?section=cases&id=${caseId}&since=${encodeURIComponent(afterReply.data.case.updatedAt)}`,
        'GET',
        undefined,
        base,
        supportJar
      )
    ).data.case.status,
    'open'
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases&id=' + caseId,
        'GET',
        undefined,
        base,
        supportJar
      )
    ).data.case.status,
    'open'
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'PATCH',
        { id: caseId, status: 'resolved' },
        base,
        supportJar
      )
    ).status,
    400
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'PATCH',
        {
          id: caseId,
          status: 'resolved',
          note: 'Internal only',
          visibility: 'internal',
        },
        base,
        supportJar
      )
    ).status,
    400
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'PATCH',
        {
          id: caseId,
          status: 'resolved',
          note: 'We repaired the save action.',
          visibility: 'customer',
        },
        base,
        supportJar
      )
    ).status,
    200
  );
  const resolvedCase = await request(
    `/api/support/cases?id=${caseId}`,
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(resolvedCase.data.case.status, 'resolved');
  assert.ok(resolvedCase.data.case.resolvedAt);
  assert.equal(
    resolvedCase.data.case.messages.at(-1).text,
    'We repaired the save action.'
  );
  assert.equal(
    (await request('/api/support/cases', 'GET', undefined, base, supportJar))
      .data.unreadCases,
    1
  );
  assert.equal(
    (
      await request(
        '/api/support/cases',
        'PATCH',
        { id: caseId, message: 'The issue returned.' },
        base,
        supportJar
      )
    ).status,
    200
  );
  const reopenedCase = await request(
    `/api/support/cases?id=${caseId}`,
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(reopenedCase.data.case.status, 'open');
  assert.equal(reopenedCase.data.case.resolvedAt, null);
  pass('resolution requires a visible explanation and a customer can reopen');
  pass(
    'customer cases link identity, hide internal notes and keep replies private to the reporter'
  );
  const guestJar = new Map();
  assert.equal(
    (
      await request(
        '/api/support/guest',
        'POST',
        {
          action: 'request',
          name: 'Locked Out',
          email: guestEmail,
          title: 'Cannot access account',
          category: 'account',
          message: 'I cannot sign in.',
        },
        base,
        guestJar
      )
    ).status,
    200
  );
  assert.equal(
    await db
      .collection('minutes_operator_cases')
      .countDocuments({ guestEmail }),
    0
  );
  const guestFiles = await readdir(path.join(process.cwd(), '.local-mail'));
  const verificationMail = (
    await Promise.all(
      guestFiles.map(async (file) =>
        JSON.parse(
          await readFile(path.join(process.cwd(), '.local-mail', file), 'utf8')
        )
      )
    )
  ).find((mail) => mail.to === guestEmail && mail.subject.includes('Confirm'));
  const verifyUrl = verificationMail?.text.match(
    /https?:\/\/[^\s]+\/support\/guest\?verify=[^\s]+/
  )?.[0];
  assert.ok(verifyUrl, 'Guest verification message must contain a link.');
  const guestToken = new URL(verifyUrl).searchParams.get('verify');
  const confirmed = await request(
    '/api/support/guest',
    'POST',
    { action: 'verify', token: guestToken },
    base,
    guestJar
  );
  assert.equal(confirmed.status, 201, `Guest verify: ${confirmed.text}`);
  const accessToken = new URL(confirmed.data.url).searchParams.get('token');
  const guestCase = await request(
    `/api/support/guest?token=${accessToken}`,
    'GET',
    undefined,
    base,
    guestJar
  );
  assert.equal(guestCase.status, 200);
  assert.equal(guestCase.data.case.messages[0].text, 'I cannot sign in.');
  assert.equal(
    (
      await request(
        '/api/support/guest?token=invalid',
        'GET',
        undefined,
        base,
        guestJar
      )
    ).status,
    401
  );
  const guestCaseId = guestCase.data.case.id;
  await db.collection('minutes_operator_cases').updateOne(
    { id: guestCaseId },
    {
      $set: { createdAt: new Date(Date.now() - 5 * 60 * 60_000) },
    }
  );
  const attention = await request(
    '/api/operator/console?section=cases&queue=overdue',
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(attention.status, 200);
  assert.ok(attention.data.overdueCount >= 1);
  assert.ok(attention.data.rows.some((item) => item.id === guestCaseId));
  const unassigned = await request(
    '/api/operator/console?section=cases&queue=unassigned',
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.ok(unassigned.data.rows.some((item) => item.id === guestCaseId));
  const teamGuest = await request(
    `/api/operator/console?section=cases&id=${guestCaseId}`,
    'GET',
    undefined,
    base,
    supportJar
  );
  assert.equal(teamGuest.data.case.reporter.email, guestEmail);
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'PATCH',
        {
          id: guestCaseId,
          note: 'Private investigation',
          visibility: 'internal',
        },
        base,
        supportJar
      )
    ).status,
    200
  );
  assert.equal(
    (
      await request(
        `/api/support/guest?token=${accessToken}`,
        'GET',
        undefined,
        base,
        guestJar
      )
    ).data.case.messages.length,
    1
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'PATCH',
        {
          id: guestCaseId,
          note: 'Please try again.',
          visibility: 'customer',
          status: 'waiting',
        },
        base,
        supportJar
      )
    ).status,
    200
  );
  assert.equal(
    (
      await request(
        `/api/support/guest?token=${accessToken}`,
        'GET',
        undefined,
        base,
        guestJar
      )
    ).data.case.messages.length,
    2
  );
  assert.equal(
    (
      await request(
        '/api/support/guest',
        'PATCH',
        { token: accessToken, message: 'Still locked out.' },
        base,
        guestJar
      )
    ).status,
    200
  );
  assert.equal(
    (
      await request(
        `/api/support/guest?token=${accessToken}`,
        'GET',
        undefined,
        base,
        guestJar
      )
    ).data.case.status,
    'open'
  );
  assert.ok(
    (await db
      .collection('minutes_operator_mail')
      .countDocuments({ to: guestEmail, status: 'sent' })) >= 2
  );
  pass(
    'signed-out intake verifies email, limits case access and supports replies'
  );
  const roleChange = await request(
    '/api/operator/console?section=operators',
    'PATCH',
    {
      id: supportId,
      action: 'role',
      role: 'auditor',
      reason: 'Fixture permission change',
    }
  );
  assert.equal(
    roleChange.status,
    200,
    `Role change: ${roleChange.status} ${roleChange.data?.error || ''}`
  );
  assert.equal(
    (
      await request(
        '/api/operator/console?section=cases',
        'GET',
        undefined,
        base,
        supportJar
      )
    ).status,
    401
  );
  assert.equal(
    await db
      .collection('minutes_operator_sessions')
      .countDocuments({ userId: supportId }),
    0
  );
  assert.equal(
    (
      await request('/api/operator/console?section=operators', 'PATCH', {
        id: supportId,
        action: 'disable',
        reason: 'Fixture access removal',
      })
    ).status,
    200
  );
  assert.equal(
    (await request('/api/operator/access', 'GET', undefined, base, supportJar))
      .data.authenticated,
    false
  );
  pass('role change and disable revoke operator access');
  const caseCreated = await request(
    '/api/operator/console?section=cases',
    'POST',
    { title: 'Test case', note: 'Fixture note', priority: 'normal' }
  );
  assert.equal(
    caseCreated.status,
    200,
    `Case: ${caseCreated.status} ${caseCreated.data?.error || ''}`
  );
  assert.equal(
    (await request('/api/operator/console?section=cases')).data.rows[0].title,
    'Test case'
  );
  pass('support case persisted');
  const incident = await request(
    '/api/operator/console?section=incidents',
    'POST',
    { title: 'Test incident', note: 'Fixture timeline', severity: 'minor' }
  );
  assert.equal(
    incident.status,
    200,
    `Incident: ${incident.status} ${incident.data?.error || ''}`
  );
  assert.equal(
    (
      await request('/api/operator/console?section=incidents', 'PATCH', {
        id: incident.data.id,
        status: 'resolved',
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request('/api/operator/console?section=incidents', 'PATCH', {
        id: incident.data.id,
        status: 'resolved',
        note: 'Service recovered and monitoring is complete.',
      })
    ).status,
    200
  );
  const resolvedIncident = await request(
    `/api/operator/console?section=incidents&id=${incident.data.id}`
  );
  assert.equal(resolvedIncident.data.incident.status, 'resolved');
  assert.ok(resolvedIncident.data.incident.resolvedAt);
  pass('incident persisted');
  assert.equal(
    (
      await request('/api/operator/console?section=flags', 'PATCH', {
        key: 'new_workspaces',
        enabled: false,
        reason: 'Fixture pause',
      })
    ).status,
    200
  );
  assert.equal(
    (
      await request('/api/minutes/workspaces', 'POST', {
        name: 'Blocked fixture',
        kind: 'personal',
      })
    ).status,
    503
  );
  assert.equal(
    (
      await request('/api/operator/console?section=flags', 'PATCH', {
        key: 'new_workspaces',
        enabled: true,
        reason: 'Fixture resume',
      })
    ).status,
    200
  );
  pass('feature switch enforced in product API');
  const deniedOrigin = await request(
    '/api/operator/console?section=cases',
    'POST',
    { title: 'No', note: 'No' },
    'https://foreign.example'
  );
  assert.equal(deniedOrigin.status, 403);
  const deniedLoginOrigin = await request(
    '/api/operator/access',
    'POST',
    { action: 'login', email, password: operatorPassword, code: '000000' },
    'https://foreign.example'
  );
  assert.equal(deniedLoginOrigin.status, 403);
  pass('cross-origin operator login and mutation denied');
  assert.ok(
    (await db
      .collection('minutes_operator_audit')
      .countDocuments({ outcome: 'succeeded' })) >= 4
  );
  pass('platform actions audited');
  const revoke = await request(
    '/api/operator/console?section=accounts',
    'POST',
    {
      action: 'revoke_sessions',
      id: accountId,
      reason: 'Fixture session revocation',
    }
  );
  assert.equal(revoke.status, 200, `Revoke: ${revoke.status}`);
  assert.ok(!(await request('/api/auth/get-session')).data?.user);
  assert.equal((await request('/api/operator/console')).status, 200);
  assert.equal(
    (await request('/api/operator/access', 'POST', { action: 'logout' }))
      .status,
    200
  );
  assert.equal((await request('/api/operator/console')).status, 401);
  pass('product and operator sessions are independent');
} finally {
  // Atlas shared-tier credentials may not permit dropDatabase. Empty only this freshly verified test database.
  if (safeToDrop) {
    for (const collection of await mongoose.connection.db
      .listCollections({}, { nameOnly: true })
      .toArray()) {
      if (!collection.name.startsWith('system.'))
        await mongoose.connection.db.collection(collection.name).deleteMany({});
    }
  }
  await mongoose.disconnect();
  const directory = path.join(process.cwd(), '.local-mail');
  for (const file of await readdir(directory).catch(() => [])) {
    if (!file.endsWith('.json')) continue;
    const name = path.join(directory, file);
    const message = JSON.parse(await readFile(name, 'utf8'));
    if (
      message.to === email ||
      message.to === supportEmail ||
      message.to === guestEmail
    )
      await unlink(name);
  }
}
console.log(`${passed} connected operator checks passed.`);
