// Connected checks for captions, likes and the favorites list against the running server and MongoDB.
import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('favorites');
const { request, pass, db } = test;
const base = process.env.MINUTES_TEST_ORIGIN || process.env.APP_BASE_URL || 'http://localhost:3000';
const workspaceIds = [];
const cookie = (actor) => Array.from(actor.jar).map(([key, value]) => `${key}=${value}`).join('; ');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==', 'base64');
const tokenOf = (url) => new URL(url).pathname.split('/').pop();
async function upload(actor, query, file = { bytes: png, type: 'image/png', name: 'reunion.png' }) {
  const form = new FormData();
  form.append('file', new Blob([file.bytes], { type: file.type }), file.name);
  const response = await fetch(`${base}/api/attachments?${query}`, { method: 'POST', headers: { Origin: base, Cookie: cookie(actor) }, body: form });
  return { status: response.status, data: await response.json().catch(() => null) };
}

try {
  const owner = await test.createActor('Owner');
  const lagos = await test.createActor('Lagos Member');
  const abuja = await test.createActor('Abuja Member');
  const org = await test.createWorkspace(owner, 'Favorites organization');
  workspaceIds.push(org.id);
  const W = org.id;
  const branch = async (name) => (await request('/api/minutes/branches', { actor: owner, method: 'POST', body: { workspaceId: W, name, location: '', parentId: null } })).data.branch.id;
  const lagosId = await branch('Lagos');
  const abujaId = await branch('Abuja');
  for (const [actor, branchId] of [[lagos, lagosId], [abuja, abujaId]]) {
    const invite = await request('/api/minutes/invitations', { actor: owner, method: 'POST', body: { workspaceId: W, email: actor.email, role: 'member', branchIds: [branchId] } });
    assert.equal((await request('/api/minutes/invitations', { actor, method: 'POST', body: { action: 'accept', token: tokenOf(invite.data.url) } })).status, 200);
  }
  let record = (await request('/api/minutes/records', { actor: owner, method: 'POST', body: { workspaceId: W, branchId: null, visibility: 'workspace', content: {
    title: 'Annual gathering', type: 'event', date: '2026-11-26', venue: '', chairperson: '', secretary: '', attendees: '', agenda: '',
    discussion: '', decisions: '', actions: [], nextMeeting: '' } } })).data.record;
  for (const action of ['submit', 'approve', 'publish'])
    record = (await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: { workspaceId: W, id: record.id, revision: record.revision, action } })).data.record;
  const query = `workspaceId=${W}&recordId=${record.id}&shareInMemories=true`;

  assert.equal((await upload(owner, `${query}&caption=${'x'.repeat(201)}`)).status, 400);
  const uploaded = await upload(owner, `${query}&caption=${encodeURIComponent('  The garden chosen\nfor the reunion ')}`);
  assert.equal(uploaded.status, 201, uploaded.data?.error);
  const memoryId = uploaded.data.attachment.id;
  assert.equal(uploaded.data.attachment.caption, 'The garden chosen for the reunion');
  const mediaFor = async (actor) => (await request('/api/minutes/media', { actor })).data.media.find((item) => item.id === memoryId);
  assert.equal((await mediaFor(lagos)).caption, 'The garden chosen for the reunion');
  assert.equal((await mediaFor(lagos)).canEditCaption, false);
  assert.equal((await mediaFor(owner)).canEditCaption, true);
  pass('an upload keeps its caption (trimmed to one line); a caption over 200 characters is refused before upload');

  const editCaption = (actor, caption) => request('/api/minutes/attachments', { actor, method: 'PATCH', body: { workspaceId: W, id: memoryId, caption } });
  assert.equal((await editCaption(lagos, 'Mine now')).status, 403);
  assert.equal((await editCaption(owner, 'Members gathering at the reunion')).status, 200);
  assert.equal((await mediaFor(lagos)).caption, 'Members gathering at the reunion');
  pass('only people who can attach files to the record can change its caption');

  // Albums: a record's documents travel with its shared photos, only to people who can read the record.
  const text = (name) => ({ bytes: Buffer.from(`${name}\nSample programme for the album test.\n`), type: 'text/plain', name });
  // Headquarters reviews branch records but does not write them, so a Lagos secretary authors the Lagos event.
  const lagosSecretary = await test.createActor('Lagos Secretary');
  const secretaryInvite = await request('/api/minutes/invitations', { actor: owner, method: 'POST', body: { workspaceId: W, email: lagosSecretary.email, role: 'secretary', branchIds: [lagosId] } });
  assert.equal((await request('/api/minutes/invitations', { actor: lagosSecretary, method: 'POST', body: { action: 'accept', token: tokenOf(secretaryInvite.data.url) } })).status, 200);
  const createPublished = async (author, title, branchId, visibility) => {
    const created = await request('/api/minutes/records', { actor: author, method: 'POST', body: { workspaceId: W, branchId, visibility, content: {
      title, type: 'event', date: '2026-11-26', venue: '', chairperson: '', secretary: '', attendees: '', agenda: '',
      discussion: '', decisions: '', actions: [], nextMeeting: '' } } });
    assert.equal(created.status, 201, created.data?.error);
    let next = created.data.record;
    for (const [actor, action] of [[author, 'submit'], [owner, 'approve'], [owner, 'publish']]) {
      const step = await request('/api/minutes/records', { actor, method: 'PATCH', body: { workspaceId: W, id: next.id, revision: next.revision, action } });
      assert.equal(step.status, 200, `${action}: ${step.data?.error}`);
      next = step.data.record;
    }
    return next;
  };
  assert.equal((await upload(owner, query, { bytes: png, type: 'image/png', name: 'second.png' })).status, 201);
  const programme = await upload(owner, `workspaceId=${W}&recordId=${record.id}&shareInMemories=false`, text('programme.txt'));
  assert.equal(programme.status, 201, programme.data?.error);
  const lagosEvent = await createPublished(lagosSecretary, 'Lagos picnic', lagosId, 'branch');
  const lagosQuery = `workspaceId=${W}&recordId=${lagosEvent.id}`;
  const lagosPhoto = await upload(lagosSecretary, `${lagosQuery}&shareInMemories=true`);
  assert.equal(lagosPhoto.status, 201, lagosPhoto.data?.error);
  const lagosDoc = await upload(lagosSecretary, `${lagosQuery}&shareInMemories=false`, text('lagos-notes.txt'));
  assert.equal(lagosDoc.status, 201, lagosDoc.data?.error);
  const noMedia = await createPublished(owner, 'Notes only', null, 'workspace');
  const orphan = await upload(owner, `workspaceId=${W}&recordId=${noMedia.id}&shareInMemories=false`, text('orphan.txt'));
  const memoriesFor = async (actor) => (await request('/api/minutes/media', { actor })).data;
  const lagosMemories = await memoriesFor(lagos);
  const abujaMemories = await memoriesFor(abuja);
  assert.equal(lagosMemories.media.filter((item) => item.recordId === record.id).length, 2, 'both photos are in the album');
  assert.deepEqual(lagosMemories.documents.map((item) => item.filename).sort(), ['lagos-notes.txt', 'programme.txt']);
  assert.deepEqual(abujaMemories.documents.map((item) => item.filename), ['programme.txt'], 'Abuja never sees the Lagos branch album');
  assert.ok(!abujaMemories.media.some((item) => item.recordId === lagosEvent.id));
  assert.ok(![...lagosMemories.documents, ...abujaMemories.documents].some((item) => item.id === orphan.data.attachment.id), 'documents never make an album alone');
  const download = async (actor, id) => fetch(`${base}/api/attachments?id=${encodeURIComponent(id)}`, { headers: { Cookie: cookie(actor) } });
  const saved = await download(abuja, programme.data.attachment.id);
  assert.equal(saved.status, 200);
  assert.match(saved.headers.get('content-disposition') || '', /^attachment;/);
  assert.match(await saved.text(), /Sample programme/);
  assert.notEqual((await download(abuja, lagosDoc.data.attachment.id)).status, 200, 'Abuja cannot download the Lagos document');
  pass('memories carry each album’s documents, downloadable, only for records the viewer can read');

  const like = (actor, kind, itemId, favorite) => request('/api/minutes/favorites', { actor, method: 'POST', body: { workspaceId: W, kind, itemId, favorite } });
  assert.equal((await like(lagos, 'memory', memoryId, true)).status, 200);
  assert.equal((await like(lagos, 'memory', memoryId, true)).status, 200, 'liking twice is harmless');
  const afterAbuja = await like(abuja, 'memory', memoryId, true);
  assert.deepEqual(afterAbuja.data.likes, { count: 2, liked: true, names: [], others: 1 });
  const lagosView = (await mediaFor(lagos)).likes;
  assert.deepEqual(lagosView, { count: 2, liked: true, names: [], others: 1 });
  assert.ok(!JSON.stringify(lagosView).includes('Abuja'));
  assert.deepEqual((await mediaFor(owner)).likes.names.sort(), ['Pilot Abuja Member', 'Pilot Lagos Member']);
  pass('likes count everyone, but a Lagos member is never told the name of an Abuja liker; headquarters sees both');

  const now = Date.now();
  const quote = await request('/api/minutes/quotes', { actor: owner, method: 'POST', body: { workspaceId: W, text: 'Together we go far.', attribution: 'Proverb',
    startAt: new Date(now - 60000).toISOString(), endAt: new Date(now + 3600000).toISOString() } });
  const future = await request('/api/minutes/quotes', { actor: owner, method: 'POST', body: { workspaceId: W, text: 'Not yet showing.', attribution: '',
    startAt: new Date(now + 86400000).toISOString(), endAt: new Date(now + 2 * 86400000).toISOString() } });
  assert.equal((await like(lagos, 'quote', quote.data.quote.id, true)).status, 200);
  assert.equal((await like(lagos, 'quote', future.data.quote.id, true)).status, 404, 'members cannot like a quote they cannot see yet');
  const shown = (await request(`/api/minutes/quotes?workspaceId=${W}`, { actor: lagos })).data.active.find((item) => item.id === quote.data.quote.id);
  assert.deepEqual(shown.likes, { count: 1, liked: true, names: [], others: 0 });
  assert.equal((await request('/api/minutes/favorites', { actor: lagos, method: 'POST', body: { workspaceId: W, kind: 'record', itemId: memoryId, favorite: true } })).status, 400);
  pass('quotes can be liked while showing, with counts on the quotes page; unknown kinds are refused');

  const list = async (actor) => (await request('/api/minutes/favorites', { actor })).data;
  let mine = await list(lagos);
  assert.deepEqual(mine.memories.map((item) => item.id), [memoryId]);
  assert.equal(mine.memories[0].caption, 'Members gathering at the reunion');
  assert.deepEqual(mine.quotes.map((item) => item.id), [quote.data.quote.id]);
  assert.deepEqual((await list(owner)).memories, []);
  pass('the favorites page lists your own memories and quotes, with captions; nobody else’s');

  record = (await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: { workspaceId: W, id: record.id, revision: record.revision, action: 'unpublish' } })).data.record;
  mine = await list(lagos);
  assert.deepEqual(mine.memories, []);
  assert.equal((await like(lagos, 'memory', memoryId, true)).status, 404);
  assert.equal((await like(lagos, 'memory', memoryId, false)).status, 200, 'removing your own favorite always works');
  await request('/api/minutes/quotes', { actor: owner, method: 'PATCH', body: { workspaceId: W, id: quote.data.quote.id } });
  assert.deepEqual((await list(lagos)).quotes, []);
  pass('unpublishing a record or cancelling a quote removes it from favorites on the next request');
} finally {
  const metas = await db.collection('minutes_attachments').find({ workspaceId: { $in: workspaceIds } }).toArray();
  const storageIds = metas.map((item) => item.storageId);
  await db.collection('minutes_attachments').deleteMany({ workspaceId: { $in: workspaceIds } });
  await db.collection('minutes_favorites').deleteMany({ workspaceId: { $in: workspaceIds } });
  await db.collection('minutes_workspace_quotes').deleteMany({ workspaceId: { $in: workspaceIds } });
  if (storageIds.length) {
    await db.collection('minutes_files.chunks').deleteMany({ files_id: { $in: storageIds } });
    await db.collection('minutes_files.files').deleteMany({ _id: { $in: storageIds } });
  }
  await test.cleanup();
}
