import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('briefing');
const { request, pass, db } = test;
const tokenOf = (url) => new URL(url).pathname.split('/').pop();

try {
  const owner = await test.createActor('Owner');
  const lagos = await test.createActor('Lagos Member');
  const secretary = await test.createActor('Lagos Secretary');
  const abujaSecretary = await test.createActor('Abuja Secretary');
  const org = await test.createWorkspace(owner, 'Decision organization');
  const personal = await test.createWorkspace(owner, 'Second space', 'group');
  const branch = async (name) => {
    const result = await request('/api/minutes/branches', { actor: owner, method: 'POST',
      body: { workspaceId: org.id, name, location: '', parentId: null } });
    assert.equal(result.status, 201, result.data?.error);
    return result.data.branch.id;
  };
  const lagosId = await branch('Lagos');
  const abujaId = await branch('Abuja');
  for (const [actor, role, assignedBranch] of [[lagos, 'member', lagosId], [secretary, 'secretary', lagosId], [abujaSecretary, 'secretary', abujaId]]) {
    const invite = await request('/api/minutes/invitations', { actor: owner, method: 'POST',
      body: { workspaceId: org.id, email: actor.email, role, branchIds: [assignedBranch] } });
    assert.equal(invite.status, 201, invite.data?.error);
    const accept = await request('/api/minutes/invitations', { actor, method: 'POST',
      body: { action: 'accept', token: tokenOf(invite.data.url) } });
    assert.equal(accept.status, 200, accept.data?.error);
  }
  const content = (title, decisions, actions = []) => ({ title, type: 'meeting',
    date: '2026-11-26', venue: '', chairperson: '', secretary: '', attendees: '', agenda: '',
    discussion: '', decisions, actions, nextMeeting: '' });
  async function publish(actor, workspaceId, branchId, visibility, body) {
    const created = await request('/api/minutes/records', { actor, method: 'POST',
      body: { workspaceId, branchId, visibility, content: body } });
    assert.equal(created.status, 201, created.data?.error);
    let record = created.data.record;
    for (const [acting, action] of [[actor, 'submit'], [owner, 'approve'], [owner, 'publish']]) {
      const response = await request('/api/minutes/records', { actor: acting, method: 'PATCH',
        body: { workspaceId, id: record.id, revision: record.revision, action } });
      assert.equal(response.status, 200, `${action}: ${response.data?.error}`);
      record = response.data.record;
    }
    return record;
  }
  const lagosRecord = await publish(secretary, org.id, lagosId, 'branch', content(
    'Lagos council', 'Restore the archive by July.', [{ id: 'archive', title: 'Catalogue the archive',
      assignee: 'Pilot Lagos Member', assigneeIds: [lagos.id], dueDate: '2026-11-01', done: false }]));
  await publish(abujaSecretary, org.id, abujaId, 'branch', content('Abuja council', 'Move to a new office.'));
  await publish(owner, personal.id, null, 'workspace', content('Family council', 'Preserve family photographs.'));

  const read = async (actor, q = '') => {
    const response = await request(`/api/minutes/briefing${q ? `?q=${encodeURIComponent(q)}` : ''}`, { actor });
    assert.equal(response.status, 200, response.data?.error);
    return response.data;
  };
  const ownerView = await read(owner);
  assert.equal(ownerView.decisions.length, 3);
  assert.deepEqual(new Set(ownerView.decisions.map((item) => item.workspaceId)), new Set([org.id, personal.id]));
  assert.equal(ownerView.decisions.find((item) => item.recordId === lagosRecord.id).actionOverdue, 1);
  pass('the owner sees source-linked decisions and live action status across two workspaces');

  const memberView = await read(lagos);
  assert.deepEqual(memberView.decisions.map((item) => item.recordId), [lagosRecord.id]);
  assert.deepEqual(memberView.actions.map((item) => item.actionId), ['archive']);
  assert.equal((await read(lagos, 'photographs')).decisions.length, 0);
  assert.equal((await read(lagos, 'Restore')).decisions.length, 1);
  assert.equal((await read(lagos, '[')).decisions.length, 0, 'search treats regex punctuation as text');
  assert.equal((await request('/api/minutes/briefing', { actor: null })).status, 401);
  pass('a branch member cannot discover another branch or workspace through search or anonymous access');

  const done = await request('/api/minutes/tasks', { actor: lagos, method: 'PATCH',
    body: { workspaceId: org.id, recordId: lagosRecord.id, actionId: 'archive', done: true } });
  assert.equal(done.status, 200, done.data?.error);
  const updated = await read(lagos);
  assert.equal(updated.actions.length, 0);
  assert.equal(updated.decisions[0].actionDone, 1);
  assert.equal(updated.decisions[0].actionOverdue, 0);
  pass('the decision pulse follows assigned task progress without changing the source record');

  const source = await db.collection('minutesrecords').findOne({ id: lagosRecord.id });
  const copies = Array.from({ length: 25 }, (_, index) => ({ ...source, _id: undefined, id: randomUUID(),
    title: `Pagination record ${index}`, decisions: 'Orbit planning.',
    date: `2026-10-${String((index % 28) + 1).padStart(2, '0')}`,
    actions: [{ id: `page-action-${index}`, title: `Follow-up ${index}`, assignee: owner.name,
      assigneeIds: [owner.id], dueDate: '2027-01-01', done: false }] }));
  copies[1].title = 'Orbit council';
  await db.collection('minutesrecords').insertMany(copies);
  const first = await request('/api/minutes/briefing?decisionPage=1&actionPage=1', { actor: owner });
  const second = await request('/api/minutes/briefing?decisionPage=2&actionPage=2', { actor: owner });
  assert.equal(first.status, 200, first.data?.error);
  assert.equal(second.status, 200, second.data?.error);
  assert.equal(first.data.decisions.length, 20);
  assert.equal(first.data.actions.length, 20);
  assert.equal(first.data.pagination.decisions.hasMore, true);
  assert.equal(first.data.pagination.actions.hasMore, true);
  assert.deepEqual(new Set([...first.data.decisions, ...second.data.decisions].map((item) => item.recordId)).size, 28);
  assert.equal(first.data.actions.length + second.data.actions.length, 25);
  const afterDecision = await request(`/api/minutes/briefing?decisionCursor=${first.data.pagination.decisions.nextCursor}`, { actor: owner });
  const afterAction = await request(`/api/minutes/briefing?actionCursor=${first.data.pagination.actions.nextCursor}`, { actor: owner });
  assert.deepEqual(afterDecision.data.decisions.map((item) => item.recordId), second.data.decisions.map((item) => item.recordId));
  assert.deepEqual(afterAction.data.actions.map((item) => item.actionId), second.data.actions.map((item) => item.actionId));
  const ranked = await request('/api/minutes/briefing?q=Orbit', { actor: owner });
  assert.equal(ranked.status, 200, ranked.data?.error);
  assert.equal(ranked.data.decisions[0].recordTitle, 'Orbit council', 'title weight outranks a body-only match');
  const rankedNext = await request(`/api/minutes/briefing?q=Orbit&decisionCursor=${ranked.data.pagination.decisions.nextCursor}`, { actor: owner });
  const rankedPageTwo = await request('/api/minutes/briefing?q=Orbit&decisionPage=2', { actor: owner });
  assert.deepEqual(rankedNext.data.decisions.map((item) => item.recordId), rankedPageTwo.data.decisions.map((item) => item.recordId));
  pass('decisions and actions continue across pages, and weighted search ranks title matches first');
} finally {
  await test.cleanup();
}
