import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('corrections');
const { request, pass } = test;
const tokenOf = (url) => new URL(url).pathname.split('/').pop();
const content = (title, decisions, actions = []) => ({ title, type: 'meeting', date: '2026-11-26',
  venue: '', chairperson: '', secretary: '', attendees: '', agenda: '', discussion: '',
  decisions, actions, nextMeeting: '' });

try {
  const owner = await test.createActor('Owner');
  const secretary = await test.createActor('Lagos Secretary');
  const reader = await test.createActor('Lagos Member');
  const outsider = await test.createActor('Abuja Member');
  const workspace = await test.createWorkspace(owner, 'Living history');
  const branch = async (name) => {
    const response = await request('/api/minutes/branches', { actor: owner, method: 'POST',
      body: { workspaceId: workspace.id, name, location: '', parentId: null } });
    assert.equal(response.status, 201, response.data?.error);
    return response.data.branch.id;
  };
  const lagosId = await branch('Lagos');
  const abujaId = await branch('Abuja');
  for (const [actor, role, branchId] of [[secretary, 'secretary', lagosId], [reader, 'member', lagosId], [outsider, 'member', abujaId]]) {
    const invited = await request('/api/minutes/invitations', { actor: owner, method: 'POST',
      body: { workspaceId: workspace.id, email: actor.email, role, branchIds: [branchId] } });
    assert.equal(invited.status, 201, invited.data?.error);
    const accepted = await request('/api/minutes/invitations', { actor, method: 'POST',
      body: { action: 'accept', token: tokenOf(invited.data.url) } });
    assert.equal(accepted.status, 200, accepted.data?.error);
  }
  const W = workspace.id;
  const step = async (actor, record, action, extra = {}) => {
    const response = await request('/api/minutes/records', { actor, method: 'PATCH',
      body: { workspaceId: W, id: record.id, revision: record.revision, action, ...extra } });
    return response;
  };
  const proposed = await request('/api/minutes/records', { actor: secretary, method: 'POST',
    body: { workspaceId: W, branchId: lagosId, visibility: 'branch',
      content: content('Archive council', 'Keep the archive in Lagos.', [{ id: 'catalogue', title: 'Catalogue papers',
        assignee: 'Pilot Lagos Member', assigneeIds: [reader.id], dueDate: '', done: false }]) } });
  assert.equal(proposed.status, 201, proposed.data?.error);
  let original = proposed.data.record;
  for (const [actor, action] of [[secretary, 'submit'], [owner, 'approve'], [owner, 'publish']]) {
    const response = await step(actor, original, action);
    assert.equal(response.status, 200, `${action}: ${response.data?.error}`);
    original = response.data.record;
  }
  const relation = (actor, recordId) => request(`/api/minutes/corrections?workspaceId=${W}&recordId=${recordId}`, { actor });
  const before = (await relation(reader, original.id)).data;
  assert.equal(before.source, null);
  assert.equal(before.correction, null);
  assert.deepEqual(before.trail.map((item) => item.id), [original.id]);
  assert.equal((await relation(outsider, original.id)).status, 404);
  assert.equal((await request('/api/minutes/corrections', { actor: reader, method: 'POST',
    body: { workspaceId: W, recordId: original.id, reason: 'The location was recorded incorrectly.' } })).status, 403);
  pass('a member or another branch cannot propose or discover a restricted correction');

  const create = (actor, id, reason) => request('/api/minutes/corrections', { actor, method: 'POST',
    body: { workspaceId: W, recordId: id, reason } });
  const draftResponse = await create(secretary, original.id, 'The archive location was recorded incorrectly.');
  assert.equal(draftResponse.status, 201, draftResponse.data?.error);
  let draft = draftResponse.data.record;
  assert.equal(draft.correctionOfId, original.id);
  assert.equal(draft.visibility, 'private');
  assert.deepEqual(draft.actions, [], 'old task assignments are not duplicated');
  assert.equal((await create(secretary, original.id, 'Another attempted correction.')).status, 409);
  assert.equal((await relation(reader, original.id)).data.correction, null, 'the private proposal stays hidden');
  assert.equal((await relation(owner, original.id)).data.correction.id, draft.id);
  const unchanged = await step(secretary, draft, 'submit');
  assert.equal(unchanged.status, 400);
  const originalAgain = await request(`/api/minutes/records?workspaceId=${W}&id=${original.id}`, { actor: reader });
  assert.equal(originalAgain.data.record.decisions, original.decisions);
  assert.equal(originalAgain.data.record.revision, original.revision);
  pass('the original stays untouched, duplicate proposals are blocked, and an unchanged copy cannot be submitted');

  let response = await step(secretary, draft, 'save', { content: content('Archive council', 'Move the archive to the Lagos heritage room.') });
  assert.equal(response.status, 200, response.data?.error); draft = response.data.record;
  response = await step(secretary, draft, 'submit');
  assert.equal(response.status, 200, response.data?.error); draft = response.data.record;
  response = await step(owner, draft, 'approve');
  assert.equal(response.status, 200, response.data?.error); draft = response.data.record;
  response = await step(owner, draft, 'publish');
  assert.equal(response.status, 400, 'the private draft cannot silently replace a branch-visible source');
  response = await step(owner, draft, 'set_visibility', { visibility: 'branch' });
  assert.equal(response.status, 200, response.data?.error); draft = response.data.record;
  response = await step(owner, draft, 'publish');
  assert.equal(response.status, 200, response.data?.error); draft = response.data.record;
  assert.equal((await relation(reader, original.id)).data.correction.id, draft.id);
  assert.equal((await relation(reader, draft.id)).data.source.id, original.id);
  const briefing = await request(`/api/minutes/briefing?q=${encodeURIComponent('Keep the archive')}`, { actor: reader });
  assert.equal(briefing.status, 200, briefing.data?.error);
  assert.equal(briefing.data.decisions.find((item) => item.recordId === original.id).correctionId, draft.id);
  assert.equal((await relation(outsider, draft.id)).status, 404);
  pass('review, audience matching, publication, and the permissioned briefing connect both versions');

  const secondResponse = await create(secretary, draft.id, 'A newly found archive inventory corrects the revised location.');
  assert.equal(secondResponse.status, 201, secondResponse.data?.error);
  let second = secondResponse.data.record;
  for (const [actor, action, extra] of [
    [secretary, 'save', { content: content('Archive council', 'Move the archive to the Lagos museum vault.') }],
    [secretary, 'submit', {}], [owner, 'approve', {}],
    [owner, 'set_visibility', { visibility: 'branch' }], [owner, 'publish', {}],
  ]) {
    const result = await step(actor, second, action, extra);
    assert.equal(result.status, 200, `${action}: ${result.data?.error}`);
    second = result.data.record;
  }
  const thread = (await relation(reader, draft.id)).data.trail;
  assert.deepEqual(thread.map((item) => item.id), [original.id, draft.id, second.id]);
  assert.equal(thread[2].correctionReason, 'A newly found archive inventory corrects the revised location.');
  assert.deepEqual((await relation(outsider, draft.id)).status, 404);
  pass('a reader can traverse three historical versions, while another branch cannot discover the thread');

  // A public correction gives anonymous readers a visible route from old to new.
  const publicCreated = await request('/api/minutes/records', { actor: owner, method: 'POST',
    body: { workspaceId: W, branchId: null, visibility: 'public',
      content: content('Public chronology', 'The museum opened in May.') } });
  assert.equal(publicCreated.status, 201, publicCreated.data?.error);
  let publicOriginal = publicCreated.data.record;
  for (const action of ['submit', 'approve', 'publish']) {
    const result = await step(owner, publicOriginal, action);
    assert.equal(result.status, 200, result.data?.error); publicOriginal = result.data.record;
  }
  const publicDraft = await create(owner, publicOriginal.id, 'The opening month in the public chronology was wrong.');
  assert.equal(publicDraft.status, 201, publicDraft.data?.error);
  let newer = publicDraft.data.record;
  for (const [action, extra] of [['save', { content: content('Public chronology', 'The museum opened in June.') }],
    ['submit', {}], ['approve', {}], ['set_visibility', { visibility: 'public' }], ['publish', {}]]) {
    const result = await step(owner, newer, action, extra);
    assert.equal(result.status, 200, `${action}: ${result.data?.error}`); newer = result.data.record;
  }
  const oldPage = await request(`/public/${publicOriginal.id}`, { actor: null });
  const newPage = await request(`/public/${newer.id}`, { actor: null });
  assert.equal(oldPage.status, 200);
  assert.equal(newPage.status, 200);
  assert.match(oldPage.text, /A correction was published later/);
  assert.match(oldPage.text, new RegExp(`/public/${newer.id}`));
  assert.match(newPage.text, /This record corrects an earlier record/);
  assert.match(newPage.text, /The opening month in the public chronology was wrong/);
  pass('public readers see the correction trail on both pages, with the original preserved');
} finally {
  await test.cleanup();
}
