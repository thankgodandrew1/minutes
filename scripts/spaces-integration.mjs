// Connected checks for branch isolation, adding existing members by email, and two-step
// deletion of branches and subspaces, against the running server and MongoDB.
import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('spaces');
const { request, pass, db } = test;
const content = (title) => ({
  title, type: 'meeting', date: '2026-11-25', venue: '', chairperson: '', secretary: '',
  attendees: '', agenda: '', discussion: 'Isolation fixture', decisions: '', actions: [], nextMeeting: '',
});
const tokenOf = (url) => new URL(url).pathname.split('/').pop();

try {
  const owner = await test.createActor('Owner');
  const lagosAdmin = await test.createActor('Lagos admin');
  const lagosMember = await test.createActor('Lagos member');
  const abujaSecretary = await test.createActor('Abuja secretary');
  const org = await test.createWorkspace(owner, 'Isolation organization');
  const W = org.id;
  const branch = async (name, parentId = null) => {
    const result = await request('/api/minutes/branches', { actor: owner, method: 'POST', body: { workspaceId: W, name, location: '', parentId } });
    assert.equal(result.status, 201, result.data?.error);
    return result.data.branch.id;
  };
  const lagos = await branch('Lagos');
  const ikeja = await branch('Ikeja', lagos);
  const abuja = await branch('Abuja');
  const join = async (actor, role, branchIds, workspaceId = W, extra = {}) => {
    const invite = await request('/api/minutes/invitations', { actor: owner, method: 'POST', body: { workspaceId, email: actor.email, role, branchIds, ...extra } });
    assert.equal(invite.status, 201, invite.data?.error);
    assert.equal((await request('/api/minutes/invitations', { actor, method: 'POST', body: { action: 'accept', token: tokenOf(invite.data.url) } })).status, 200);
  };
  await join(lagosAdmin, 'branch_admin', [lagos]);
  await join(lagosMember, 'member', [lagos]);
  await join(abujaSecretary, 'secretary', [abuja]);
  const viewOf = async (actor, id = W) =>
    (await request('/api/minutes/workspaces', { actor })).data.workspaces.find((space) => space.id === id);

  const memberView = await viewOf(lagosMember);
  assert.deepEqual(memberView.branches.map((item) => item.id), [lagos]);
  assert.deepEqual(memberView.members.map((person) => person.userId).sort(), [lagosAdmin.id, lagosMember.id].sort());
  assert.ok(!JSON.stringify(memberView).includes(abuja));
  assert.ok(!JSON.stringify(memberView).includes(owner.email));
  assert.deepEqual((await viewOf(lagosAdmin)).branches.map((item) => item.id), [lagos]);
  assert.equal((await viewOf(owner)).branches.length, 3);
  pass('a Lagos member sees only Lagos and its people: no headquarters staff, no other or child branches');

  const create = async (actor, branchId, visibility, title) => {
    const result = await request('/api/minutes/records', { actor, method: 'POST', body: { workspaceId: W, branchId, visibility, content: content(title) } });
    assert.equal(result.status, 201, result.data?.error);
    return result.data.record;
  };
  let broadcast = await create(owner, null, 'workspace', 'Organization-wide notice');
  for (const action of ['submit', 'approve', 'publish']) {
    const step = await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: { workspaceId: W, id: broadcast.id, revision: broadcast.revision, action } });
    assert.equal(step.status, 200, step.data?.error);
    broadcast = step.data.record;
  }
  const abujaRecord = await create(abujaSecretary, abuja, 'branch', 'Abuja branch matter');
  const readable = (await request(`/api/minutes/records?workspaceId=${W}`, { actor: lagosMember })).data.records.map((record) => record.id);
  assert.ok(readable.includes(broadcast.id));
  assert.ok(!readable.includes(abujaRecord.id));
  assert.equal((await request(`/api/minutes/records?workspaceId=${W}&id=${abujaRecord.id}`, { actor: lagosMember })).status, 404);
  pass('records published to the whole organization still reach Lagos; Abuja records do not');

  const added = await request('/api/minutes/invitations', { actor: lagosAdmin, method: 'POST', body: { workspaceId: W, email: abujaSecretary.email, role: 'member', branchIds: [lagos] } });
  assert.equal(added.status, 200, added.data?.error);
  assert.equal(added.data.added, true);
  assert.ok(!JSON.stringify(added.data).includes(abuja), 'the answer must not reveal the Abuja branch');
  assert.deepEqual((await viewOf(abujaSecretary)).branches.map((item) => item.id).sort(), [lagos, abuja].sort());
  assert.equal((await request('/api/minutes/invitations', { actor: lagosAdmin, method: 'POST', body: { workspaceId: W, email: abujaSecretary.email, role: 'member', branchIds: [abuja] } })).status, 403);
  pass('a branch admin adds an existing member to their own branch by email, without seeing their other branches');

  const removed = await request('/api/minutes/scope-members', { actor: lagosAdmin, method: 'PATCH', body: { workspaceId: W, userId: abujaSecretary.id, scope: 'branch', scopeId: lagos, access: null } });
  assert.equal(removed.status, 200, removed.data?.error);
  assert.equal(removed.data.member, null);
  pass('after removal, the person leaves the branch admin’s view entirely');

  const remove = (actor, body) => request('/api/minutes/branches', { actor, method: 'DELETE', body: { workspaceId: W, ...body } });
  assert.equal((await remove(lagosAdmin, { id: lagos, moveTo: null, confirmName: 'Lagos' })).status, 403);
  assert.equal((await remove(owner, { id: lagos, moveTo: null, confirmName: 'Lagos' })).status, 409);
  assert.equal((await remove(owner, { id: abuja, moveTo: null, confirmName: 'abuja' })).status, 400);
  assert.equal((await remove(owner, { id: abuja, moveTo: null })).status, 400);
  const pendingInvite = await request('/api/minutes/invitations', { actor: owner, method: 'POST', body: { workspaceId: W, email: `waiting-${test.run}@example.invalid`, role: 'member', branchIds: [abuja] } });
  assert.equal(pendingInvite.status, 201);
  pass('only headquarters can delete, never a branch with branches under it, and only with the exact name');

  const deleted = await remove(owner, { id: abuja, moveTo: null, confirmName: 'Abuja' });
  assert.equal(deleted.status, 200, deleted.data?.error);
  assert.equal(deleted.data.moved, 1);
  const kept = await db.collection('minutesrecords').findOne({ id: abujaRecord.id });
  assert.equal(kept.branchId, null);
  assert.equal(kept.visibility, 'private');
  assert.ok(kept.history.at(-1).action.includes('Moved to headquarters when Abuja was deleted'));
  const after = await db.collection('minutesworkspaces').findOne({ id: W });
  assert.ok(!after.branches.some((item) => item.id === abuja));
  const formerSecretary = after.members.find((person) => person.userId === abujaSecretary.id);
  assert.deepEqual(formerSecretary.branchIds, []);
  assert.equal(formerSecretary.role, 'member');
  assert.ok(!(after.invitations || []).some((invitation) => invitation.branchIds?.includes(abuja)));
  assert.equal((await request(`/api/minutes/records?workspaceId=${W}&id=${abujaRecord.id}`, { actor: abujaSecretary })).status, 404);
  pass('deleting Abuja keeps its record at headquarters as private, removes access and cancels its invitations');

  const portHarcourt = await branch('Port Harcourt');
  const portSecretary = await test.createActor('Port Harcourt secretary');
  await join(portSecretary, 'secretary', [portHarcourt]);
  const portRecord = await create(portSecretary, portHarcourt, 'branch', 'Port Harcourt record');
  const portGoal = await request('/api/minutes/goals', { actor: portSecretary, method: 'POST', body: {
    workspaceId: W, branchId: portHarcourt, title: 'Port Harcourt goal', description: '',
    targetDate: '2026-12-31', visibility: 'branch', milestones: [],
  } });
  assert.equal(portGoal.status, 201, portGoal.data?.error);
  const movedToLagos = await remove(owner, { id: portHarcourt, moveTo: lagos, confirmName: 'Port Harcourt' });
  assert.equal(movedToLagos.status, 200, movedToLagos.data?.error);
  assert.equal(movedToLagos.data.moved, 1);
  const relocated = await db.collection('minutesrecords').findOne({ id: portRecord.id });
  const relocatedGoal = await db.collection('minutes_goals').findOne({ id: portGoal.data.goal.id });
  assert.equal(relocated.branchId, lagos);
  assert.equal(relocated.visibility, 'private');
  assert.equal(relocatedGoal.branchId, lagos);
  assert.equal(relocatedGoal.visibility, 'private');
  assert.equal((await request(`/api/minutes/records?workspaceId=${W}&id=${portRecord.id}`, { actor: lagosMember })).status, 404);
  assert.equal((await request(`/api/minutes/records?workspaceId=${W}&id=${portRecord.id}`, { actor: owner })).status, 200);
  pass('headquarters can move a deleted branch into another branch; records and goals stay private');

  const family = await test.createWorkspace(owner, 'Isolation family', 'group');
  const subspace = async (name) => {
    const result = await request('/api/minutes/subspaces', { actor: owner, method: 'POST', body: { workspaceId: family.id, name } });
    assert.equal(result.status, 201, result.data?.error);
    return result.data.subspace.id;
  };
  const reunion = await subspace('Reunion');
  const savings = await subspace('Savings');
  const reunionMember = await test.createActor('Reunion member');
  await join(reunionMember, 'member', [], family.id, { subspaceGrants: [{ subspaceId: reunion, access: 'viewer' }] });
  await join(lagosMember, 'member', [], family.id, { subspaceGrants: [{ subspaceId: savings, access: 'editor' }] });
  const savingsRecord = await request('/api/minutes/records', { actor: lagosMember, method: 'POST', body: { workspaceId: family.id, subspaceId: savings, visibility: 'subspace', content: content('Savings minutes') } });
  assert.equal(savingsRecord.status, 201, savingsRecord.data?.error);
  const removeSubspace = (actor, body) => request('/api/minutes/subspaces', { actor, method: 'DELETE', body: { workspaceId: family.id, ...body } });
  assert.equal((await removeSubspace(lagosMember, { id: savings, moveTo: reunion, confirmName: 'Savings' })).status, 403);
  const subspaceDeleted = await removeSubspace(owner, { id: savings, moveTo: reunion, confirmName: 'Savings' });
  assert.equal(subspaceDeleted.status, 200, subspaceDeleted.data?.error);
  const movedRecord = await db.collection('minutesrecords').findOne({ id: savingsRecord.data.record.id });
  assert.equal(movedRecord.subspaceId, reunion);
  assert.equal(movedRecord.visibility, 'private');
  assert.equal((await request(`/api/minutes/records?workspaceId=${family.id}&id=${movedRecord.id}`, { actor: reunionMember })).status, 404);
  const familyAfter = await db.collection('minutesworkspaces').findOne({ id: family.id });
  assert.ok(!familyAfter.subspaces.some((item) => item.id === savings));
  assert.ok(!familyAfter.members.find((person) => person.userId === lagosMember.id).subspaceGrants.some((grant) => grant.subspaceId === savings));
  pass('deleting a subspace keeps relocated records private and removes former access');
} finally {
  await test.cleanup();
}
