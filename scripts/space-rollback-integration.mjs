// Force a failure after record and goal moves to prove MongoDB rolls back the whole deletion.
import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';
import { deleteSpace } from '../src/lib/minutes/spaceDeletion.ts';

const test = await pilotFixtures('space-rollback');
const { db, request, pass } = test;
try {
  const owner = await test.createActor('Owner');
  const writer = await test.createActor('Writer');
  const workspace = await test.createWorkspace(owner, 'Rollback organization');
  const W = workspace.id;
  const createdBranch = await request('/api/minutes/branches', { actor: owner, method: 'POST', body: {
    workspaceId: W, name: 'Lagos', location: '', parentId: null,
  } });
  assert.equal(createdBranch.status, 201, createdBranch.data?.error);
  const branchId = createdBranch.data.branch.id;
  const invite = async (email, role) => request('/api/minutes/invitations', { actor: owner, method: 'POST', body: {
    workspaceId: W, email, role, branchIds: [branchId],
  } });
  const writerInvite = await invite(writer.email, 'secretary');
  assert.equal(writerInvite.status, 201, writerInvite.data?.error);
  const token = new URL(writerInvite.data.url).pathname.split('/').pop();
  assert.equal((await request('/api/minutes/invitations', { actor: writer, method: 'POST', body: { action: 'accept', token } })).status, 200);
  assert.equal((await invite(`pending-${test.run}@example.invalid`, 'member')).status, 201);

  const record = await request('/api/minutes/records', { actor: writer, method: 'POST', body: {
    workspaceId: W, branchId, visibility: 'branch', content: {
      title: 'Lagos minutes', type: 'meeting', date: '2026-11-25', venue: '', chairperson: '',
      secretary: '', attendees: '', agenda: '', discussion: 'Rollback check', decisions: '',
      actions: [], nextMeeting: '',
    },
  } });
  assert.equal(record.status, 201, record.data?.error);
  const goal = await request('/api/minutes/goals', { actor: writer, method: 'POST', body: {
    workspaceId: W, branchId, title: 'Lagos goal', description: '', targetDate: '2026-12-31',
    visibility: 'branch', milestones: [],
  } });
  assert.equal(goal.status, 201, goal.data?.error);
  const beforeWorkspace = await db.collection('minutesworkspaces').findOne({ id: W });
  const beforeRecord = await db.collection('minutesrecords').findOne({ id: record.data.record.id });
  const beforeGoal = await db.collection('minutes_goals').findOne({ id: goal.data.goal.id });

  await assert.rejects(
    deleteSpace(beforeWorkspace, owner, 'branch', {
      id: branchId, moveTo: null, confirmName: 'Lagos', branchRevision: beforeWorkspace.branchRevision,
    }, { afterContentMove: () => { throw new Error('forced rollback'); } }),
    /forced rollback/
  );
  const afterWorkspace = await db.collection('minutesworkspaces').findOne({ id: W });
  const afterRecord = await db.collection('minutesrecords').findOne({ id: beforeRecord.id });
  const afterGoal = await db.collection('minutes_goals').findOne({ id: beforeGoal.id });
  assert.deepEqual(afterWorkspace.branches, beforeWorkspace.branches);
  assert.deepEqual(afterWorkspace.members, beforeWorkspace.members);
  assert.deepEqual(afterWorkspace.invitations, beforeWorkspace.invitations);
  assert.equal(afterWorkspace.branchRevision, beforeWorkspace.branchRevision);
  assert.equal(afterRecord.branchId, beforeRecord.branchId);
  assert.equal(afterRecord.visibility, beforeRecord.visibility);
  assert.equal(afterRecord.revision, beforeRecord.revision);
  assert.deepEqual(afterRecord.history, beforeRecord.history);
  assert.equal(afterGoal.branchId, beforeGoal.branchId);
  assert.equal(afterGoal.visibility, beforeGoal.visibility);
  assert.equal(afterGoal.revision, beforeGoal.revision);
  pass('a failure after content moves rolls back the branch, grants, invitations, record and goal');
} finally {
  await test.cleanup();
}
