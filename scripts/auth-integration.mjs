import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { setServers } from 'node:dns';

dotenv.config({ path: '.env.local' });
const base =
  process.env.MINUTES_TEST_ORIGIN ||
  process.env.APP_BASE_URL ||
  'http://localhost:3000';
assert.equal(
  new URL(base).hostname,
  'localhost',
  'Run this test only against the local pilot.'
);
assert.equal(
  process.env.AUTH_EMAIL_MODE,
  'local',
  'Use the local outbox; never email test users.'
);
if (process.env.MONGODB_DNS_SERVERS)
  setServers(process.env.MONGODB_DNS_SERVERS.split(','));
const run = `${Date.now()}-${randomBytes(4).toString('hex')}`;
const emails = [
  `pilot-${run}-owner@example.invalid`,
  `pilot-${run}-member@example.invalid`,
];
const password = randomBytes(24).toString('base64url');
const nextPassword = randomBytes(24).toString('base64url');
const userIds = [];
const workspaceIds = [];
const jars = [new Map(), new Map(), new Map()];
let passed = 0;
function pass(label) {
  passed++;
  console.log(`PASS ${label}`);
}
async function request(
  route,
  { method = 'GET', body, jar = jars[0], origin = base, extraHeaders = {} } = {}
) {
  const response = await fetch(`${base}${route}`, {
    method,
    redirect: 'manual',
    headers: {
      Origin: origin,
      Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...extraHeaders,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const cookies = response.headers.getSetCookie();
  for (const cookie of cookies) {
    const [pair] = cookie.split(';');
    const at = pair.indexOf('=');
    if (/Max-Age=0/i.test(cookie)) jar.delete(pair.slice(0, at));
    else jar.set(pair.slice(0, at), pair.slice(at + 1));
  }
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  return {
    status: response.status,
    data,
    text,
    cookies,
    headers: response.headers,
  };
}
async function mail(email, subject) {
  const directory = path.join(process.cwd(), '.local-mail');
  for (const file of (await readdir(directory))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse()) {
    const value = JSON.parse(
      await readFile(path.join(directory, file), 'utf8')
    );
    if (value.to === email && value.subject === subject) return value;
  }
  throw new Error(`Expected a local ${subject} message; none was saved.`);
}
async function verify(email, jar) {
  const message = await mail(email, 'Confirm your email for Minutes');
  const url = new URL(message.text.match(/https?:\/\/\S+/)[0]);
  assert.equal(url.origin, base);
  const result = await request(url.pathname + url.search, { jar });
  assert.ok(
    [200, 302].includes(result.status),
    `Verification returned ${result.status}`
  );
}
try {
  // Wait for the dev compilation before the sensitive workflow; no real credentials are printed.
  const page = await request('/login');
  assert.equal(page.status, 200);
  assert.ok(page.text.includes('auth-email'));
  pass('email/password form is served');
  for (let i = 0; i < emails.length; i++) {
    const signup = await request('/api/auth/sign-up/email', {
      method: 'POST',
      body: {
        name: `Pilot Test ${i}`,
        email: emails[i],
        password,
        callbackURL: '/login?verified=1',
      },
      jar: jars[i],
    });
    assert.equal(
      signup.status,
      200,
      `Sign-up returned ${signup.status}: ${signup.data?.code || 'unknown error'}`
    );
    if (signup.data?.user?.id) userIds.push(signup.data.user.id);
    const unsigned = await request('/api/auth/get-session', { jar: jars[i] });
    assert.equal(unsigned.data, null);
    if (!i) {
      const unverified = await request('/api/auth/sign-in/email', {
        method: 'POST',
        body: { email: emails[i], password },
        jar: jars[i],
      });
      assert.equal(unverified.status, 403);
      pass('unverified accounts cannot sign in');
    }
    await verify(emails[i], jars[i]);
    const login = await request('/api/auth/sign-in/email', {
      method: 'POST',
      body: { email: emails[i], password },
      jar: jars[i],
    });
    assert.equal(login.status, 200, `Sign-in returned ${login.status}`);
    assert.ok(
      login.cookies.some((c) => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c))
    );
    const session = await request('/api/auth/get-session', { jar: jars[i] });
    assert.equal(session.data.user.emailVerified, true);
    assert.ok(!JSON.stringify(session.data).includes(password));
    if (!userIds.includes(session.data.user.id))
      userIds.push(session.data.user.id);
  }
  pass('two accounts register, verify, and receive HttpOnly sessions');
  const sessionAgain = await request('/api/auth/sign-in/email', {
    method: 'POST',
    body: { email: emails[0], password },
    jar: jars[2],
  });
  assert.equal(sessionAgain.status, 200);
  const tampered = new Map(
    [...jars[0]].map(([key, value]) => [key, value + 'forged'])
  );
  assert.equal(
    (await request('/api/auth/get-session', { jar: tampered })).data,
    null
  );
  pass('tampered cookies do not authenticate');
  const csrf = await request('/api/auth/sign-out', {
    method: 'POST',
    body: {},
    origin: 'https://untrusted.invalid',
  });
  assert.equal(csrf.status, 403);
  pass('cross-origin authentication writes are rejected');
  const workspace = await request('/api/minutes/workspaces', {
    method: 'POST',
    body: { name: `Pilot isolation ${run}`, kind: 'organization' },
  });
  assert.equal(workspace.status, 201);
  workspaceIds.push(workspace.data.workspace.id);
  const workspaceId = workspaceIds[0];
  const record = await request('/api/minutes/records', {
    method: 'POST',
    body: {
      workspaceId,
      authorId: 'forged',
      content: {
        title: `Integration record ${run}`,
        type: 'meeting',
        date: '2026-11-21',
        venue: '',
        chairperson: '',
        secretary: '',
        attendees: '',
        agenda: '',
        discussion: 'Private test content',
        decisions: '',
        actions: [],
        nextMeeting: '',
      },
    },
  });
  assert.equal(record.status, 201);
  assert.equal(record.data.record.authorId, userIds[0]);
  const denied = await request(
    `/api/minutes/records?workspaceId=${workspaceId}`,
    { jar: jars[1] }
  );
  assert.equal(denied.status, 404);
  assert.equal(
    (
      await request(`/api/minutes/records?workspaceId=${workspaceId}`, {
        jar: new Map(),
      })
    ).status,
    401
  );
  pass('private records reject other accounts and forged identity');
  const persisted = await request(
    `/api/minutes/records?workspaceId=${workspaceId}`,
    { jar: jars[2] }
  );
  assert.equal(persisted.data.records[0].id, record.data.record.id);
  pass('records persist across independent sessions');
  let current = record.data.record;
  for (const action of ['submit', 'approve', 'set_visibility', 'publish']) {
    const result = await request('/api/minutes/records', {
      method: 'PATCH',
      body: {
        workspaceId,
        id: current.id,
        revision: current.revision,
        action,
        visibility: 'public',
      },
    });
    assert.equal(result.status, 200, action);
    current = result.data.record;
  }
  assert.equal(
    (await request(`/public/${current.id}`, { jar: new Map() })).status,
    200
  );
  assert.equal(
    (
      await request('/api/minutes/records', {
        method: 'PATCH',
        body: { workspaceId, id: current.id, revision: 1, action: 'archive' },
      })
    ).status,
    409
  );
  const unpublished = await request('/api/minutes/records', {
    method: 'PATCH',
    body: {
      workspaceId,
      id: current.id,
      revision: current.revision,
      action: 'unpublish',
    },
  });
  assert.equal(unpublished.status, 200);
  assert.equal(
    (await request(`/public/${current.id}`, { jar: new Map() })).status,
    404
  );
  pass('approval, public publication, stale-write rejection, and unpublishing');
  const invite = await request('/api/minutes/invitations', {
    method: 'POST',
    body: { workspaceId, email: emails[1], role: 'member', branchIds: [] },
  });
  assert.equal(invite.status, 201);
  const inviteToken = new URL(invite.data.url).pathname.split('/').pop();
  assert.equal(
    (
      await request('/api/minutes/invitations', {
        method: 'POST',
        body: { action: 'accept', token: inviteToken },
      })
    ).status,
    404
  );
  assert.equal(
    (
      await request('/api/minutes/invitations', {
        method: 'POST',
        body: { action: 'accept', token: inviteToken },
        jar: jars[1],
      })
    ).status,
    200
  );
  assert.equal(
    (
      await request('/api/minutes/invitations', {
        method: 'POST',
        body: { action: 'accept', token: inviteToken },
        jar: jars[1],
      })
    ).status,
    404
  );
  pass('invitations require the correct verified email and are single use');
  const reset = await request('/api/auth/request-password-reset', {
    method: 'POST',
    body: { email: emails[0], redirectTo: '/login?mode=reset' },
  });
  assert.equal(reset.status, 200);
  const resetMail = await mail(emails[0], 'Reset your Minutes password');
  const resetUrl = new URL(resetMail.text.match(/https?:\/\/\S+/)[0]);
  const resetPage = await request(resetUrl.pathname + resetUrl.search);
  assert.equal(resetPage.status, 302);
  const location = new URL(resetPage.headers.get('location'), base);
  const token = location.searchParams.get('token');
  assert.ok(token);
  const change = await request('/api/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword: nextPassword },
  });
  assert.equal(change.status, 200);
  assert.equal((await request('/api/auth/get-session')).data, null);
  assert.equal(
    (await request('/api/auth/get-session', { jar: jars[2] })).data,
    null
  );
  assert.notEqual(
    (
      await request('/api/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword: password },
      })
    ).status,
    200
  );
  pass('password reset revokes both old sessions and consumes its token');
  assert.equal(
    (
      await request('/api/auth/sign-in/email', {
        method: 'POST',
        body: { email: emails[0], password },
      })
    ).status,
    401
  );
  assert.equal(
    (
      await request('/api/auth/sign-in/email', {
        method: 'POST',
        body: { email: emails[0], password: nextPassword },
      })
    ).status,
    200
  );
  pass('only the new password signs in');
  const oldJar = new Map(jars[1]);
  assert.equal(
    (
      await request('/api/auth/sign-out', {
        method: 'POST',
        body: {},
        jar: jars[1],
      })
    ).status,
    200
  );
  assert.equal(
    (await request('/api/auth/get-session', { jar: oldJar })).data,
    null
  );
  pass('sign-out revokes the server session');
  let limited = false;
  for (let i = 0; i < 12; i++) {
    const attempt = await request('/api/auth/sign-in/email', {
      method: 'POST',
      body: { email: emails[0], password: 'wrong-password-123' },
      extraHeaders: { 'x-minutes-client-ip': `192.0.2.${i + 1}` },
    });
    if (attempt.status === 429) {
      limited = true;
      break;
    }
  }
  assert.equal(limited, true);
  pass('rate limits resist client-supplied IP spoofing');
  console.log(`${passed} integration checks passed.`);
} finally {
  // Remove only records created by this run; existing users/workspaces are untouched.
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: process.env.DATABASE_NAME,
    serverSelectionTimeoutMS: 8000,
  });
  const db = mongoose.connection.db;
  const users = await db
    .collection('minutes_auth_users')
    .find({ email: { $in: emails } })
    .toArray();
  const ids = users.map((u) => String(u._id));
  const objectIds = users.map((u) => u._id);
  await db
    .collection('minutes_auth_sessions')
    .deleteMany({ userId: { $in: [...ids, ...objectIds] } });
  await db
    .collection('minutes_auth_accounts')
    .deleteMany({ userId: { $in: [...ids, ...objectIds] } });
  await db
    .collection('minutes_auth_users')
    .deleteMany({ email: { $in: emails } });
  if (workspaceIds.length) {
    await db
      .collection('minutesrecords')
      .deleteMany({ workspaceId: { $in: workspaceIds } });
    await db
      .collection('minutesworkspaces')
      .deleteMany({ id: { $in: workspaceIds } });
  }
  await mongoose.disconnect();
  try {
    const directory = path.join(process.cwd(), '.local-mail');
    for (const file of (await readdir(directory)).filter((f) =>
      f.endsWith('.json')
    )) {
      const value = JSON.parse(
        await readFile(path.join(directory, file), 'utf8')
      );
      if (emails.includes(value.to)) await unlink(path.join(directory, file));
    }
  } catch {
    /* No mail to clean. */
  }
  console.log(
    'Temporary test accounts, workspace records, and local emails cleaned up.'
  );
}
