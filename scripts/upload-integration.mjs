// Connected checks for streamed attachment uploads: a video-sized file well above the old 25 MB cap,
// byte-range playback, size limits, cleanup of rejected uploads, and unchanged access checks.
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('uploads');
const { request, pass, db } = test;
const base = process.env.MINUTES_TEST_ORIGIN || process.env.APP_BASE_URL;
const MB = 1024 * 1024;
const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');
const cookieOf = (actor) =>
  actor
    ? Array.from(actor.jar)
        .map(([key, value]) => `${key}=${value}`)
        .join('; ')
    : '';
const chunks = db.collection('minutes_files.chunks');
const files = db.collection('minutes_files.files');
const workspaceIds = [];

/** Sends only headers that declare a large body, then waits: proves the server answers without reading it. */
function probe(path, actor, declaredBytes) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const outgoing = http.request(new URL(path, base), {
      method: 'POST',
      headers: {
        Origin: base,
        Cookie: cookieOf(actor),
        'Content-Type': 'multipart/form-data; boundary=probe',
        'Content-Length': String(declaredBytes),
      },
    });
    const timer = setTimeout(() => {
      settled = true;
      outgoing.destroy();
      reject(
        new Error(
          `${path}: the server waited for the body instead of answering`
        )
      );
    }, 60000);
    outgoing.on('response', (response) => {
      let text = '';
      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => {
        clearTimeout(timer);
        settled = true;
        outgoing.destroy();
        resolve({ status: response.statusCode, text });
      });
    });
    outgoing.on('error', (error) => {
      if (!settled) {
        clearTimeout(timer);
        reject(error);
      }
    });
    outgoing.flushHeaders();
  });
}
async function upload(actor, query, bytes, filename, type) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), filename);
  const response = await fetch(`${base}/api/attachments?${query}`, {
    method: 'POST',
    headers: { Origin: base, Cookie: cookieOf(actor) },
    body: form,
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}
function download(actor, id, range) {
  return fetch(`${base}/api/attachments?id=${id}`, {
    headers: { Cookie: cookieOf(actor), ...(range ? { Range: range } : {}) },
  });
}
const stored = async () => ({
  files: await files.countDocuments(),
  chunks: await chunks.countDocuments(),
});
const mp4 = (size) =>
  Buffer.concat([
    Buffer.from([0, 0, 0, 0x18]),
    Buffer.from('ftypisom'),
    Buffer.from([0, 0, 2, 0]),
    Buffer.from('isomiso2'),
    randomBytes(size - 24),
  ]);

try {
  const owner = await test.createActor('Owner');
  const viewer = await test.createActor('Viewer');
  const outsider = await test.createActor('Outsider');
  const workspace = await test.createWorkspace(owner, 'Upload pilot');
  workspaceIds.push(workspace.id);
  const W = workspace.id;
  const invite = await request('/api/minutes/invitations', {
    actor: owner,
    method: 'POST',
    body: {
      workspaceId: W,
      email: viewer.email,
      role: 'member',
      branchIds: [],
    },
  });
  assert.equal(invite.status, 201, invite.data?.error);
  const token = new URL(invite.data.url).pathname.split('/').pop();
  assert.equal(
    (
      await request('/api/minutes/invitations', {
        actor: viewer,
        method: 'POST',
        body: { action: 'accept', token },
      })
    ).status,
    200
  );
  const created = await request('/api/minutes/records', {
    actor: owner,
    method: 'POST',
    body: {
      workspaceId: W,
      branchId: null,
      visibility: 'workspace',
      content: {
        title: 'Annual general meeting',
        type: 'event',
        date: '2026-11-24',
        venue: '',
        chairperson: '',
        secretary: '',
        attendees: '',
        agenda: '',
        discussion: '',
        decisions: '',
        actions: [],
        nextMeeting: '',
      },
    },
  });
  assert.equal(created.status, 201, created.data?.error);
  let record = created.data.record;
  for (const action of ['submit', 'approve', 'publish']) {
    const result = await request('/api/minutes/records', {
      actor: owner,
      method: 'PATCH',
      body: {
        workspaceId: W,
        id: record.id,
        revision: record.revision,
        action,
      },
    });
    assert.equal(result.status, 200, `${action}: ${result.data?.error}`);
    record = result.data.record;
  }
  const query = `workspaceId=${W}&recordId=${record.id}`;
  // Compile the routes before timing-sensitive probes.
  await request(`/api/attachments?id=warm-up`, { actor: owner });
  const listed = await request(`/api/minutes/attachments?${query}`, {
    actor: owner,
  });
  assert.equal(listed.status, 200, listed.data?.error);
  const limits = listed.data.limits;
  assert.equal(limits.standardBytes, 25 * MB);
  assert.ok(
    limits.videoBytes > 25 * MB,
    'video limit should exceed the old 25 MB cap'
  );
  pass(
    `the form receives server limits: videos ${limits.videoBytes / MB} MB, other files 25 MB, ${Math.floor(limits.availableBytes / MB)} MB of storage available`
  );

  const declared = limits.videoBytes + 50 * MB;
  assert.equal(
    (await probe(`/api/attachments?${query}`, null, declared)).status,
    401
  );
  assert.equal(
    (await probe(`/api/attachments?${query}`, outsider, declared)).status,
    404
  );
  assert.equal(
    (await probe(`/api/attachments?${query}`, viewer, declared)).status,
    403
  );
  const oversize = await probe(`/api/attachments?${query}`, owner, declared);
  assert.equal(oversize.status, 413);
  assert.match(JSON.parse(oversize.text).error, /limit|storage/);
  pass(
    'sign-in, membership, attach permission and size are all checked before any upload data is read'
  );

  const videoMb = Math.min(
    Number(process.env.MINUTES_TEST_VIDEO_MB) || 60,
    Math.floor(limits.videoBytes / MB),
    Math.floor(limits.availableBytes / MB) - 2
  );
  assert.ok(
    videoMb > 25,
    `Need more than 25 MB of free file storage to test a video; only ${videoMb} MB fits.`
  );
  const video = mp4(videoMb * MB);
  const filename = `Réunion vidéo ${test.run}.mp4`;
  const started = Date.now();
  const uploaded = await upload(
    owner,
    `${query}&shareInMemories=true`,
    video,
    filename,
    'video/mp4'
  );
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  assert.equal(uploaded.status, 201, uploaded.data?.error);
  const attachment = uploaded.data.attachment;
  assert.equal(attachment.size, video.length);
  const meta = await db
    .collection('minutes_attachments')
    .findOne({ id: attachment.id });
  const file = await files.findOne({ _id: meta.storageId });
  assert.equal(file.length, video.length);
  assert.equal(
    await chunks.countDocuments({ files_id: meta.storageId }),
    Math.ceil(video.length / file.chunkSize)
  );
  pass(
    `a ${videoMb} MB video streams into GridFS and is stored intact (${seconds}s)`
  );

  const full = await download(viewer, attachment.id);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('accept-ranges'), 'bytes');
  assert.equal(full.headers.get('content-type'), 'video/mp4');
  assert.equal(Number(full.headers.get('content-length')), video.length);
  assert.ok(
    full.headers
      .get('content-disposition')
      .includes(`filename*=UTF-8''${encodeURIComponent(filename)}`),
    full.headers.get('content-disposition')
  );
  assert.equal(sha256(Buffer.from(await full.arrayBuffer())), sha256(video));
  const head = await download(viewer, attachment.id, 'bytes=0-15');
  assert.equal(head.status, 206);
  assert.equal(head.headers.get('content-range'), `bytes 0-15/${video.length}`);
  assert.ok(
    Buffer.from(await head.arrayBuffer()).equals(video.subarray(0, 16))
  );
  const middle = await download(
    viewer,
    attachment.id,
    `bytes=${MB}-${2 * MB - 1}`
  );
  assert.equal(middle.status, 206);
  assert.ok(
    Buffer.from(await middle.arrayBuffer()).equals(video.subarray(MB, 2 * MB))
  );
  const tail = await download(viewer, attachment.id, 'bytes=-10');
  assert.equal(tail.status, 206);
  assert.ok(Buffer.from(await tail.arrayBuffer()).equals(video.subarray(-10)));
  const beyond = await download(
    viewer,
    attachment.id,
    `bytes=${video.length}-`
  );
  assert.equal(beyond.status, 416);
  assert.equal(beyond.headers.get('content-range'), `bytes */${video.length}`);
  await beyond.arrayBuffer();
  pass(
    'readers download the exact bytes and can seek with byte ranges; accented filenames download safely'
  );

  const media = await request('/api/minutes/media', { actor: viewer });
  assert.ok(media.data.media.some((item) => item.id === attachment.id));
  assert.equal((await download(outsider, attachment.id)).status, 404);
  assert.equal((await download(null, attachment.id)).status, 401);
  pass(
    'Memories shows the shared video to readers only; outsiders and anonymous visitors are refused'
  );

  let before = await stored();
  const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(26 * MB)]);
  const tooLarge = await upload(
    owner,
    query,
    pdf,
    `minutes-${test.run}.pdf`,
    'application/pdf'
  );
  assert.equal(tooLarge.status, 413);
  assert.match(tooLarge.data.error, /25 MB limit for this file type/);
  assert.deepEqual(await stored(), before);
  pass(
    'a 26 MB PDF is refused with a readable 413 error and nothing is stored'
  );

  // No declared size (chunked): the limit must be enforced while streaming, then partial chunks removed.
  before = await stored();
  const boundary = `----minutes${test.run}`;
  const chunked = await new Promise((resolve, reject) => {
    const outgoing = http.request(new URL(`/api/attachments?${query}`, base), {
      method: 'POST',
      headers: {
        Origin: base,
        Cookie: cookieOf(owner),
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Transfer-Encoding': 'chunked',
      },
    });
    outgoing.on('response', (response) => {
      let text = '';
      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => resolve({ status: response.statusCode, text }));
    });
    outgoing.on('error', reject);
    const parts = [
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="stream-${test.run}.pdf"\r\nContent-Type: application/pdf\r\n\r\n`
      ),
      pdf,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ];
    (async () => {
      for (const part of parts)
        for (let offset = 0; offset < part.length; offset += MB)
          if (!outgoing.write(part.subarray(offset, offset + MB)))
            await new Promise((done) => outgoing.once('drain', done));
      outgoing.end();
    })().catch(reject);
  });
  assert.equal(chunked.status, 413);
  assert.match(JSON.parse(chunked.text).error, /25 MB limit/);
  assert.deepEqual(await stored(), before);
  pass(
    'uploads without a declared size are stopped mid-stream at the limit and partial chunks are removed'
  );

  before = await stored();
  const fake = await upload(
    owner,
    query,
    Buffer.from('this is plain text, not a video'),
    `fake-${test.run}.mp4`,
    'video/mp4'
  );
  assert.equal(fake.status, 400);
  assert.deepEqual(await stored(), before);
  const mov = Buffer.concat([
    Buffer.from([0, 0, 0, 0x14]),
    Buffer.from('ftypqt  '),
    randomBytes(64 * 1024),
  ]);
  const quicktime = await upload(
    owner,
    query,
    mov,
    `iphone-${test.run}.mov`,
    'video/quicktime'
  );
  assert.equal(quicktime.status, 201, quicktime.data?.error);
  assert.equal(quicktime.data.attachment.mime, 'video/quicktime');
  pass(
    'file content must match its declared type, and iPhone QuickTime videos are accepted'
  );

  const after = await request(`/api/minutes/attachments?${query}`, {
    actor: owner,
  });
  assert.equal(
    limits.availableBytes - after.data.limits.availableBytes,
    video.length + mov.length,
    'storage accounting should count exactly the accepted files'
  );
  pass('available storage decreases by exactly the accepted uploads');

  const unpublished = await request('/api/minutes/records', {
    actor: owner,
    method: 'PATCH',
    body: {
      workspaceId: W,
      id: record.id,
      revision: record.revision,
      action: 'unpublish',
    },
  });
  assert.equal(unpublished.status, 200, unpublished.data?.error);
  assert.equal(
    (await download(viewer, attachment.id, 'bytes=0-15')).status,
    404
  );
  assert.equal(
    (await request('/api/minutes/media', { actor: viewer })).data.media.some(
      (item) => item.id === attachment.id
    ),
    false
  );
  pass(
    'unpublishing the record removes the viewer’s file and Memories access on the next request'
  );
} finally {
  const metas = await db
    .collection('minutes_attachments')
    .find({ workspaceId: { $in: workspaceIds } })
    .toArray();
  const storageIds = metas.map((item) => item.storageId);
  // Also remove any file this run stored without metadata, should a check fail midway.
  const strays = await files.find({ filename: { $regex: test.run } }).toArray();
  storageIds.push(...strays.map((item) => item._id));
  await db
    .collection('minutes_attachments')
    .deleteMany({ workspaceId: { $in: workspaceIds } });
  if (storageIds.length) {
    await chunks.deleteMany({ files_id: { $in: storageIds } });
    await files.deleteMany({ _id: { $in: storageIds } });
  }
  await test.cleanup();
}
