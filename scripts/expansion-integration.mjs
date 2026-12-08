import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('expansion');
const { request, pass, db } = test;
const workspaceIds = [];
const base = process.env.MINUTES_TEST_ORIGIN || process.env.APP_BASE_URL;
const content = (title, assigneeIds = []) => ({ title, type: 'meeting', date: '2026-11-24', venue: '', chairperson: '', secretary: '',
  attendees: '', agenda: '', discussion: '', decisions: '', nextMeeting: '',
  actions: [{ id: 'follow-up', title: 'Follow up', assignee: 'Assigned member', assigneeIds, dueDate: '', done: false }] });
const tokenOf = (url) => new URL(url).pathname.split('/').pop();
try {
  const owner = await test.createActor('Owner');
  const viewer = await test.createActor('Viewer');
  const branchMember = await test.createActor('Branch member');
  const group = await test.createWorkspace(owner, 'Family', 'group');
  workspaceIds.push(group.id);
  const subspaceResult = await request('/api/minutes/subspaces', { actor: owner, method: 'POST', body: { workspaceId: group.id, name: 'Family archive' } });
  assert.equal(subspaceResult.status, 201, subspaceResult.data?.error);
  const subspaceId = subspaceResult.data.subspace.id;
  const invite = await request('/api/minutes/invitations', { actor: owner, method: 'POST', body: { workspaceId: group.id, email: viewer.email, role: 'member' } });
  assert.equal(invite.status, 201, invite.data?.error);
  assert.equal((await request('/api/minutes/invitations', { actor: viewer, method: 'POST', body: { action: 'accept', token: tokenOf(invite.data.url) } })).status, 200);
  const beforeGrant = await request('/api/minutes/workspaces', { actor: viewer });
  assert.deepEqual(beforeGrant.data.workspaces.find((space) => space.id === group.id).subspaces, []);
  const grant = await request('/api/minutes/scope-members', { actor: owner, method: 'PATCH', body: {
    workspaceId: group.id, userId: viewer.id, scope: 'subspace', scopeId: subspaceId, access: 'viewer' } });
  assert.equal(grant.status, 200, grant.data?.error);
  assert.equal((await request('/api/minutes/workspaces', { actor: viewer })).data.workspaces.find((space) => space.id === group.id).subspaces.length, 1);
  pass('group invitations omit branches and subspace names stay hidden until a scoped grant is given');

  const created = await request('/api/minutes/records', { actor: owner, method: 'POST', body: {
    workspaceId: group.id, subspaceId, visibility: 'subspace', content: content('Family history', [viewer.id]) } });
  assert.equal(created.status, 201, created.data?.error);
  let record = created.data.record;
  const recordUrl = `/api/minutes/records?workspaceId=${group.id}&id=${record.id}`;
  assert.equal((await request(recordUrl, { actor: viewer })).status, 404);
  for (const action of ['submit', 'approve', 'publish']) {
    const changed = await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: { workspaceId: group.id, id: record.id, revision: record.revision, action } });
    assert.equal(changed.status, 200, changed.data?.error);
    record = changed.data.record;
  }
  assert.equal((await request(recordUrl, { actor: viewer })).status, 200);
  assert.equal((await request(`/public/${record.id}`, { actor: null })).status, 404);
  assert.equal((await request('/api/minutes/records', { actor: viewer, method: 'POST', body: {
    workspaceId: group.id, subspaceId, content: content('Viewer cannot write') } })).status, 403);
  pass('view-only subspace members see published records but cannot create or publish them publicly');

  const task = await request('/api/minutes/tasks', { actor: viewer, method: 'PATCH', body: {
    workspaceId: group.id, recordId: record.id, actionId: 'follow-up', done: true } });
  assert.equal(task.status, 200, task.data?.error);
  const storedRecord = await db.collection('minutesrecords').findOne({ id: record.id });
  assert.equal(storedRecord.actions[0].done, false);
  assert.equal((await request(`/api/minutes/tasks?workspaceId=${group.id}&recordId=${record.id}`, { actor: viewer })).data.progress[0].done, true);
  pass('assigned viewer completes a task without changing the approved record snapshot');

  const goalResult = await request('/api/minutes/goals', { actor: owner, method: 'POST', body: {
    workspaceId: group.id, subspaceId, title: 'Preserve family stories', description: '', targetDate: '2026-12-31', visibility: 'subspace',
    milestones: [{ id: 'story', title: 'Record one story', assigneeIds: [viewer.id], done: false }] } });
  assert.equal(goalResult.status, 201, goalResult.data?.error);
  const goal = goalResult.data.goal;
  assert.equal((await request(`/api/minutes/goals?workspaceId=${group.id}`, { actor: viewer })).data.goals.length, 1);
  assert.equal((await request('/api/minutes/goals', { actor: viewer, method: 'PATCH', body: {
    workspaceId: group.id, id: goal.id, revision: goal.revision, action: 'progress', milestoneId: 'story', done: true } })).status, 200);
  pass('a view-only goal assignee updates only assigned milestone progress');

  const quote = await request('/api/minutes/quotes', { actor: owner, method: 'POST', body: {
    workspaceId: group.id, text: 'Remember together', attribution: 'Family archive',
    startAt: new Date(Date.now() - 60000).toISOString(), endAt: new Date(Date.now() + 3600000).toISOString() } });
  assert.equal(quote.status, 201, quote.data?.error);
  assert.equal((await request(`/api/minutes/quotes?workspaceId=${group.id}`, { actor: viewer })).data.active.length, 1);
  assert.equal((await request('/api/minutes/quotes', { actor: viewer, method: 'POST', body: {
    workspaceId: group.id, text: 'Unauthorized', startAt: new Date().toISOString(), endAt: new Date(Date.now() + 100000).toISOString() } })).status, 403);
  pass('workspace quotes appear during their scheduled window and only owners may schedule them');

  const form = new FormData();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==', 'base64');
  form.append('file', new Blob([png], { type: 'image/png' }), 'memory.png');
  const uploadResponse = await fetch(`${base}/api/attachments?workspaceId=${group.id}&recordId=${record.id}&shareInMemories=true`, {
    method: 'POST', headers: { Origin: base, Cookie: Array.from(owner.jar).map(([key, value]) => `${key}=${value}`).join('; ') }, body: form });
  const uploadData = await uploadResponse.json();
  assert.equal(uploadResponse.status, 201, uploadData.error);
  const attachmentId = uploadData.attachment.id;
  const media = await request('/api/minutes/media', { actor: viewer });
  assert.equal(media.status, 200);
  assert.equal(media.data.media.some((item) => item.id === attachmentId && item.recordId === record.id), true);
  assert.equal((await request(`/api/attachments?id=${attachmentId}`, { actor: viewer })).status, 200);
  assert.equal((await request(`/api/attachments?id=${attachmentId}`, { actor: null })).status, 401);
  pass('opted-in image appears across workspaces and the file route enforces membership');

  assert.equal((await request('/api/minutes/scope-members', { actor: owner, method: 'PATCH', body: {
    workspaceId: group.id, userId: viewer.id, scope: 'subspace', scopeId: subspaceId, access: null } })).status, 200);
  assert.equal((await request(recordUrl, { actor: viewer })).status, 404);
  assert.equal((await request('/api/minutes/media', { actor: viewer })).data.media.some((item) => item.id === attachmentId), false);
  assert.equal((await request(`/api/attachments?id=${attachmentId}`, { actor: viewer })).status, 404);
  assert.equal((await request(`/api/minutes/goals?workspaceId=${group.id}`, { actor: viewer })).data.goals.length, 0);
  pass('revoking subspace access immediately removes record, goal, Memories and file access');

  // A subspace administrator invites someone by email directly into their subspace.
  const reunion = await request('/api/minutes/subspaces', { actor: owner, method: 'POST', body: { workspaceId: group.id, name: 'Reunion' } });
  assert.equal(reunion.status, 201, reunion.data?.error);
  const reunionId = reunion.data.subspace.id;
  assert.equal((await request('/api/minutes/scope-members', { actor: owner, method: 'PATCH', body: {
    workspaceId: group.id, userId: viewer.id, scope: 'subspace', scopeId: reunionId, access: 'admin' } })).status, 200);
  const subspaceInvite = (body) => request('/api/minutes/invitations', { actor: viewer, method: 'POST', body: { workspaceId: group.id, ...body } });
  assert.equal((await subspaceInvite({ email: branchMember.email, role: 'member', branchIds: [],
    subspaceGrants: [{ subspaceId, access: 'viewer' }] })).status, 403);
  assert.equal((await subspaceInvite({ email: branchMember.email, role: 'head_admin', branchIds: [],
    subspaceGrants: [{ subspaceId: reunionId, access: 'viewer' }] })).status, 403);
  const intoReunion = await subspaceInvite({ email: branchMember.email, role: 'member', branchIds: [],
    subspaceGrants: [{ subspaceId: reunionId, access: 'editor' }] });
  assert.equal(intoReunion.status, 201, intoReunion.data?.error);
  assert.deepEqual(intoReunion.data.invitation.subspaceGrants, [{ subspaceId: reunionId, access: 'editor' }]);
  assert.equal((await request('/api/minutes/invitations', { actor: branchMember, method: 'POST', body: { action: 'accept', token: tokenOf(intoReunion.data.url) } })).status, 200);
  const joined = (await request('/api/minutes/workspaces', { actor: branchMember })).data.workspaces.find((space) => space.id === group.id);
  assert.deepEqual(joined.subspaces.map((space) => space.id), [reunionId]);
  assert.deepEqual(joined.members.find((person) => person.userId === branchMember.id).subspaceGrants, [{ subspaceId: reunionId, access: 'editor' }]);
  assert.equal((await request('/api/minutes/records', { actor: branchMember, method: 'POST', body: {
    workspaceId: group.id, subspaceId: reunionId, content: content('Reunion planning') } })).status, 201);
  assert.equal((await request(recordUrl, { actor: branchMember })).status, 404);
  pass('subspace administrators invite people by email straight into their subspace, and nowhere else');

  const org = await test.createWorkspace(owner, 'Organization');
  workspaceIds.push(org.id);
  const branchResult = await request('/api/minutes/branches', { actor: owner, method: 'POST', body: { workspaceId: org.id, name: 'Lagos', location: '', parentId: null } });
  assert.equal(branchResult.status, 201);
  const branchId = branchResult.data.branch.id;
  const branchInvite = await request('/api/minutes/invitations', { actor: owner, method: 'POST', body: {
    workspaceId: org.id, email: viewer.email, role: 'branch_admin', branchIds: [branchId] } });
  assert.equal(branchInvite.status, 201, branchInvite.data?.error);
  assert.equal((await request('/api/minutes/invitations', { actor: viewer, method: 'POST', body: { action: 'accept', token: tokenOf(branchInvite.data.url) } })).status, 200);
  const scopedInvite = await request('/api/minutes/invitations', { actor: viewer, method: 'POST', body: {
    workspaceId: org.id, email: branchMember.email, role: 'member', branchIds: [branchId] } });
  assert.equal(scopedInvite.status, 201, scopedInvite.data?.error);
  assert.equal((await request('/api/minutes/invitations', { actor: branchMember, method: 'POST', body: {
    action: 'accept', token: tokenOf(scopedInvite.data.url) } })).status, 200);
  assert.equal((await request('/api/minutes/invitations', { actor: viewer, method: 'POST', body: {
    workspaceId: org.id, email: `outside-${test.run}@example.invalid`, role: 'member', branchIds: [] } })).status, 403);
  pass('branch administrators invite members only to their assigned branches');
  const branchRecord = await request('/api/minutes/records', { actor: viewer, method: 'POST', body: {
    workspaceId: org.id, branchId, visibility: 'branch', content: content('Branch meeting') } });
  assert.equal(branchRecord.status, 201, branchRecord.data?.error);
  assert.equal((await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: {
    workspaceId: org.id, id: branchRecord.data.record.id, revision: 1, action: 'save', content: content('Headquarters rewrite') } })).status, 403);
  const submitted = await request('/api/minutes/records', { actor: viewer, method: 'PATCH', body: {
    workspaceId: org.id, id: branchRecord.data.record.id, revision: 1, action: 'submit' } });
  assert.equal(submitted.status, 200, submitted.data?.error);
  // The branch has its own administrator, so the branch decides; headquarters reads but does not approve.
  assert.equal((await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: {
    workspaceId: org.id, id: branchRecord.data.record.id, revision: submitted.data.record.revision, action: 'approve' } })).status, 403);
  assert.equal((await request(`/api/minutes/records?workspaceId=${org.id}&id=${branchRecord.data.record.id}`, { actor: owner })).status, 200);
  assert.equal((await request('/api/minutes/records', { actor: viewer, method: 'PATCH', body: {
    workspaceId: org.id, id: branchRecord.data.record.id, revision: submitted.data.record.revision, action: 'approve' } })).status, 200);
  pass('headquarters reads branch records but neither edits nor approves them; the branch administrator decides');
} finally {
  if (workspaceIds.length) {
    const filter = { workspaceId: { $in: workspaceIds } };
    const files = await db.collection('minutes_attachments').find(filter).toArray();
    const storageIds = files.map((item) => item.storageId);
    await db.collection('minutes_attachments').deleteMany(filter);
    await db.collection('minutes_task_progress').deleteMany(filter);
    await db.collection('minutes_goals').deleteMany(filter);
    await db.collection('minutes_workspace_quotes').deleteMany(filter);
    if (storageIds.length) {
      await db.collection('minutes_files.chunks').deleteMany({ files_id: { $in: storageIds } });
      await db.collection('minutes_files.files').deleteMany({ _id: { $in: storageIds } });
    }
  }
  await test.cleanup();
}
