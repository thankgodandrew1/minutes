import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { setServers } from 'node:dns';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { MINUTES_COLLECTIONS } from '../../src/lib/minutes/storage.ts';

export async function pilotFixtures(label) {
  dotenv.config({ path: '.env.local' });
  const base =
    process.env.MINUTES_TEST_ORIGIN ||
    process.env.APP_BASE_URL ||
    'http://localhost:3000';
  assert.equal(
    new URL(base).hostname,
    'localhost',
    'Use the local development server.'
  );
  assert.equal(
    process.env.AUTH_EMAIL_MODE,
    'local',
    'Tests must not send real emails.'
  );
  if (process.env.MONGODB_DNS_SERVERS)
    setServers(
      process.env.MONGODB_DNS_SERVERS.split(',').map((value) => value.trim())
    );
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: process.env.DATABASE_NAME,
    serverSelectionTimeoutMS: 8000,
  });
  const db = mongoose.connection.db;
  const run = `${label}-${Date.now()}-${randomBytes(4).toString('hex')}`;
  const actors = [];
  const workspaceIds = [];
  const sentinels = [];
  let passed = 0;
  function pass(message) {
    passed++;
    console.log(`PASS ${message}`);
  }
  async function request(
    route,
    { actor = actors[0], method = 'GET', body } = {}
  ) {
    const jar = actor?.jar || new Map();
    const response = await fetch(`${base}${route}`, {
      method,
      redirect: 'manual',
      headers: {
        Origin: base,
        Cookie: Array.from(jar)
          .map(([key, value]) => `${key}=${value}`)
          .join('; '),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const index = pair.indexOf('=');
      if (/Max-Age=0/i.test(cookie)) jar.delete(pair.slice(0, index));
      else jar.set(pair.slice(0, index), pair.slice(index + 1));
    }
    const text = await response.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* HTML page. */
    }
    return { status: response.status, data, headers: response.headers, text };
  }
  // Authentication throttling stays enabled; wait out a limit instead of failing the run.
  async function throttled(send) {
    for (let attempt = 0; ; attempt++) {
      const response = await send();
      if (response.status !== 429 || attempt >= 3) return response;
      const seconds = Number(response.headers.get('x-retry-after')) || 60;
      console.log(`Waiting ${seconds}s for the authentication rate limit…`);
      await new Promise((resolve) => setTimeout(resolve, (seconds + 1) * 1000));
    }
  }
  async function createActor(name) {
    const actor = {
      name,
      email: `${run}-${actors.length}@example.invalid`,
      jar: new Map(),
      id: '',
    };
    actors.push(actor);
    const password = randomBytes(24).toString('base64url');
    actor.password = password; // lets browser tests sign in through the real form
    const signup = await throttled(() =>
      request('/api/auth/sign-up/email', {
        actor,
        method: 'POST',
        body: {
          name: `Pilot ${name}`,
          email: actor.email,
          password,
          callbackURL: '/login?verified=1',
        },
      })
    );
    assert.equal(
      signup.status,
      200,
      `Registration: ${signup.data?.code || signup.status}`
    );
    const directory = path.join(process.cwd(), '.local-mail');
    let message;
    for (const file of (await readdir(directory))
      .filter((file) => file.endsWith('.json'))
      .sort()
      .reverse()) {
      const value = JSON.parse(
        await readFile(path.join(directory, file), 'utf8')
      );
      if (
        value.to === actor.email &&
        value.subject === 'Confirm your email for Minutes'
      ) {
        message = value;
        break;
      }
    }
    assert.ok(message, 'Expected local verification message.');
    const url = new URL(message.text.match(/https?:\/\/\S+/)[0]);
    assert.equal(url.origin, base);
    const verify = await request(url.pathname + url.search, { actor });
    assert.ok([200, 302].includes(verify.status));
    const login = await throttled(() =>
      request('/api/auth/sign-in/email', {
        actor,
        method: 'POST',
        body: { email: actor.email, password },
      })
    );
    assert.equal(
      login.status,
      200,
      `Sign-in: ${login.data?.code || login.status}`
    );
    const session = await request('/api/auth/get-session', { actor });
    assert.equal(session.status, 200);
    assert.equal(session.data.user.emailVerified, true);
    actor.id = session.data.user.id;
    return actor;
  }
  async function createWorkspace(actor, name, kind = 'organization') {
    const result = await request('/api/minutes/workspaces', {
      actor,
      method: 'POST',
      body: { name: `${run} ${name}`, kind },
    });
    assert.equal(result.status, 201);
    workspaceIds.push(result.data.workspace.id);
    return result.data.workspace;
  }
  async function sentinel(collection, values) {
    const document = {
      _id: new mongoose.Types.ObjectId(),
      ...values,
      fixtureRun: run,
    };
    sentinels.push({ collection, document });
    await db.collection(collection).insertOne(document);
    return document;
  }
  async function assertLegacyUnchanged() {
    for (const { collection, document } of sentinels) {
      const current = await db
        .collection(collection)
        .findOne({ _id: document._id });
      assert.deepEqual(
        JSON.parse(JSON.stringify(current)),
        JSON.parse(JSON.stringify(document)),
        `${collection}: legacy fixture changed`
      );
    }
  }
  async function cleanup() {
    try {
      const emails = actors.map((actor) => actor.email);
      const users = emails.length
        ? await db
            .collection('minutes_auth_users')
            .find({ email: { $in: emails } })
            .toArray()
        : [];
      const ids = users.flatMap((user) => [user._id, String(user._id)]);
      if (ids.length) {
        await db
          .collection('minutes_auth_sessions')
          .deleteMany({ userId: { $in: ids } });
        await db
          .collection('minutes_auth_accounts')
          .deleteMany({ userId: { $in: ids } });
      }
      if (emails.length)
        await db
          .collection('minutes_auth_users')
          .deleteMany({ email: { $in: emails } });
      if (workspaceIds.length) {
        await db
          .collection('minutes_task_progress')
          .deleteMany({ workspaceId: { $in: workspaceIds } });
        await db
          .collection('minutes_goals')
          .deleteMany({ workspaceId: { $in: workspaceIds } });
        await db
          .collection(MINUTES_COLLECTIONS.records)
          .deleteMany({ workspaceId: { $in: workspaceIds } });
        await db
          .collection(MINUTES_COLLECTIONS.workspaces)
          .deleteMany({ id: { $in: workspaceIds } });
      }
      for (const { collection, document } of sentinels)
        await db
          .collection(collection)
          .deleteOne({ _id: document._id, fixtureRun: run });
      const directory = path.join(process.cwd(), '.local-mail');
      try {
        for (const file of (await readdir(directory)).filter((file) =>
          file.endsWith('.json')
        )) {
          const value = JSON.parse(
            await readFile(path.join(directory, file), 'utf8')
          );
          if (emails.includes(value.to))
            await unlink(path.join(directory, file));
        }
      } catch {
        /* No local mail. */
      }
      console.log(
        `${passed} ${label} checks passed. Only this run's temporary fixtures were removed.`
      );
    } finally {
      await mongoose.disconnect();
    }
  }
  return {
    db,
    run,
    actors,
    request,
    createActor,
    createWorkspace,
    sentinel,
    assertLegacyUnchanged,
    pass,
    cleanup,
  };
}
