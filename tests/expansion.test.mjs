import test from 'node:test';
import assert from 'node:assert/strict';
import { canAct, canCreate, canEdit, canRead, publicRecordCriteria } from '../src/lib/minutes/permissions.ts';
import { canAttach, matchesFileSignature } from '../src/lib/minutes/attachments.ts';
import { canEditGoal, canReadGoal } from '../src/lib/minutes/goals.ts';
import { emptyContent } from '../src/lib/minutes/types.ts';
import { parseContent } from '../src/lib/minutes/validation.ts';

const headquarters = { userId: 'hq', role: 'head_admin', branchIds: [] };
const branchAdmin = { userId: 'admin', role: 'member', branchIds: [], branchGrants: [{ branchId: 'a', access: 'admin' }] };
const branchEditor = { userId: 'editor', role: 'member', branchIds: [], branchGrants: [{ branchId: 'a', access: 'editor' }] };
const branchViewer = { userId: 'viewer', role: 'member', branchIds: [], branchGrants: [{ branchId: 'a', access: 'viewer' }] };
const record = (overrides = {}) => ({ ...emptyContent(), id: 'r', workspaceId: 'w', branchId: 'a', subspaceId: null,
  authorId: 'editor', approval: 'draft', publication: 'draft', visibility: 'branch', title: 'Meeting', ...overrides });

test('headquarters reads branch content and makes review decisions without editing it', () => {
  const draft = record();
  assert.equal(canRead(draft, headquarters), true);
  assert.equal(canEdit(draft, headquarters), false);
  assert.equal(canAct(record({ approval: 'pending' }), headquarters, 'approve'), true);
  assert.equal(canAct(record({ approval: 'approved' }), headquarters, 'publish'), true);
});
test('exact branch grants distinguish viewing, editing and administration', () => {
  assert.equal(canCreate(branchViewer, 'a'), false);
  assert.equal(canCreate(branchEditor, 'a'), true);
  assert.equal(canCreate(branchAdmin, 'a'), true);
  assert.equal(canCreate(branchAdmin, 'child'), false);
  assert.equal(canRead(record({ approval: 'approved', publication: 'published' }), branchViewer), true);
  assert.equal(canRead(record(), branchViewer), false);
  assert.equal(canRead(record(), branchAdmin), true);
  assert.equal(canEdit(record(), branchEditor), true);
  assert.equal(canEdit(record({ authorId: 'someone-else' }), branchEditor), false);
  assert.equal(canAttach(record({ approval: 'approved' }), branchAdmin), true);
  assert.equal(canAttach(record(), headquarters), false);
});
test('restricted subspaces never become public records or memories', () => {
  const subspace = record({ branchId: null, subspaceId: 'family', approval: 'approved', publication: 'published', visibility: 'subspace' });
  const viewer = { userId: 'family-viewer', role: 'member', branchIds: [], subspaceGrants: [{ subspaceId: 'family', access: 'viewer' }] };
  assert.equal(canRead(subspace, viewer), true);
  assert.equal(canRead(subspace, { ...viewer, subspaceGrants: [] }), false);
  assert.equal(canRead({ ...subspace, visibility: 'public' }, undefined), false);
  assert.deepEqual(publicRecordCriteria.subspaceId, { $in: [null, ''] });
});
test('goal visibility and assigned progress stay within their scopes', () => {
  const goal = { id: 'g', workspaceId: 'w', branchId: 'a', subspaceId: null, creatorId: 'editor', title: 'Goal', description: '',
    targetDate: '', visibility: 'branch', status: 'active', milestones: [], revision: 1 };
  assert.equal(canReadGoal(goal, branchViewer), true);
  assert.equal(canReadGoal(goal, { ...branchViewer, branchGrants: [] }), false);
  assert.equal(canEditGoal(goal, headquarters), false);
  assert.equal(canEditGoal(goal, branchAdmin), true);
});
test('task IDs and assignee IDs survive content validation without accepting duplicates', () => {
  const content = { ...emptyContent(), title: 'Meeting', actions: [{ id: 'stable-id', title: 'Follow up', assignee: 'A', assigneeIds: ['a', 'b', 'a'], dueDate: '', done: false }] };
  assert.deepEqual(parseContent(content).actions[0].assigneeIds, ['a', 'b']);
  assert.equal(parseContent(content).actions[0].id, 'stable-id');
  assert.throws(() => parseContent({ ...content, actions: [content.actions[0], content.actions[0]] }));
});
test('uploaded image signatures must match their declared type', () => {
  assert.equal(matchesFileSignature('image/png', Buffer.from('<script>alert(1)</script>')), false);
  assert.equal(matchesFileSignature('image/png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true);
});
