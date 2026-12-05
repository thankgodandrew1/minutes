import test from 'node:test';
import assert from 'node:assert/strict';
import {
  workflowChanges,
  historyEvent,
  recordState,
  WorkflowError,
} from '../src/lib/minutes/workflow.ts';
import {
  ROLE_IDS,
  ROLE_PRESETS,
  assignableRoles,
  hasPresetPermission,
} from '../src/lib/minutes/roles.ts';
import { canAct, canEdit, canRead, onHeadquartersList, recordForReader, reviewedAtHeadquarters } from '../src/lib/minutes/permissions.ts';
import {
  rejectCustomGrants,
  validateAssignment,
  MembershipError,
} from '../src/lib/minutes/members.ts';
import { emptyContent } from '../src/lib/minutes/types.ts';

const owner = { userId: 'owner', role: 'owner', branchIds: [] };
const head = { userId: 'head', role: 'head_admin', branchIds: [] };
const admin = { userId: 'admin', role: 'branch_admin', branchIds: ['lagos'] };
const secretary = {
  userId: 'secretary',
  role: 'secretary',
  branchIds: ['lagos'],
};
const member = { userId: 'member', role: 'member', branchIds: ['lagos'] };
const draft = () => ({
  ...emptyContent(),
  id: 'record',
  workspaceId: 'workspace',
  branchId: 'lagos',
  authorId: 'secretary',
  authorName: 'Secretary',
  title: 'Workflow record',
  approval: 'draft',
  publication: 'draft',
  visibility: 'branch',
  revision: 1,
  history: [],
  createdAt: '',
  updatedAt: '',
});
const change = (record, actor, action, input) => ({
  ...record,
  ...workflowChanges(record, actor, action, input),
});
const fails = (fn, status) =>
  assert.throws(
    fn,
    (error) => error instanceof WorkflowError && error.status === status
  );

test('exactly five fixed role presets are defined, with no unknown-role privileges', () => {
  assert.deepEqual(ROLE_IDS, [
    'owner',
    'head_admin',
    'branch_admin',
    'secretary',
    'member',
  ]);
  assert.equal(Object.keys(ROLE_PRESETS).length, 5);
  for (const role of ['director', 'custom', 'constructor', 'toString'])
    assert.equal(hasPresetPermission(role, 'workspace_oversight'), false);
});
test('preset capabilities constrain approval and editing independently', () => {
  // Submitted to the branch's own administrators (the default).
  const pending = { ...draft(), approval: 'pending', reviewBy: 'space' };
  for (const actor of [owner, head, admin])
    assert.equal(canAct(pending, actor, 'approve'), true);
  for (const actor of [secretary, member])
    assert.equal(canAct(pending, actor, 'approve'), false);
  // Sent to headquarters: the branch admin no longer decides.
  const toHeadquarters = { ...pending, reviewBy: 'headquarters' };
  for (const actor of [owner, head])
    assert.equal(canAct(toHeadquarters, actor, 'approve'), true);
  for (const actor of [admin, secretary, member])
    assert.equal(canAct(toHeadquarters, actor, 'approve'), false);
  assert.equal(canEdit(draft(), secretary), true);
  assert.equal(canEdit(draft(), member), false);
});
test('assignment menus offer only supported roles for the workspace and assigning actor', () => {
  assert.deepEqual(assignableRoles('organization', owner.role), [
    'member',
    'secretary',
    'branch_admin',
    'head_admin',
  ]);
  assert.deepEqual(assignableRoles('organization', head.role), [
    'member',
    'secretary',
    'branch_admin',
  ]);
  assert.deepEqual(assignableRoles('group', owner.role), [
    'member',
    'head_admin',
  ]);
  assert.deepEqual(assignableRoles('personal', owner.role), []);
  assert.deepEqual(assignableRoles('organization', admin.role), ['member', 'secretary', 'branch_admin']);
});
test('custom role names and configurable grants are rejected', () => {
  assert.throws(
    () =>
      validateAssignment({ kind: 'organization', branches: [] }, 'custom', []),
    MembershipError
  );
  for (const key of ['permissions', 'grants', 'customRole', 'roleDefinition'])
    assert.throws(() => rejectCustomGrants({ [key]: [] }), MembershipError);
});
test('submission changes approval only, without publishing or broadening audience', () => {
  const record = { ...draft(), visibility: 'private' };
  assert.deepEqual(recordState(change(record, secretary, 'submit')), {
    approval: 'pending',
    publication: 'draft',
    visibility: 'private',
  });
});
test('approval does not publish or change private visibility', () => {
  const record = { ...draft(), approval: 'pending', visibility: 'private' };
  const approved = change(record, head, 'approve');
  assert.deepEqual(recordState(approved), {
    approval: 'approved',
    publication: 'draft',
    visibility: 'private',
  });
  assert.equal(canRead(approved), false);
});
test('requesting changes requires useful feedback and changes only approval', () => {
  const pending = { ...draft(), approval: 'pending' };
  assert.throws(() =>
    workflowChanges(pending, owner, 'request_changes', { note: ' ' })
  );
  const changes = workflowChanges(pending, owner, 'request_changes', {
    note: ' Clarify the final decision. ',
  });
  assert.deepEqual(changes, {
    approval: 'changes_requested',
    reviewNote: 'Clarify the final decision.',
  });
});
test('a corrected draft keeps changes-requested state until resubmission', () => {
  const record = {
    ...draft(),
    approval: 'changes_requested',
    reviewNote: 'Clarify.',
  };
  const edited = change(record, secretary, 'save', {
    content: {
      ...record,
      title: 'Corrected title',
      approval: 'approved',
      publication: 'published',
      visibility: 'public',
    },
  });
  assert.equal(edited.title, 'Corrected title');
  assert.deepEqual(recordState(edited), recordState(record));
  const submitted = change(edited, secretary, 'submit');
  assert.equal(submitted.approval, 'pending');
  assert.equal(submitted.reviewNote, '');
});
test('choosing a public audience leaves a pending draft unpublished and inaccessible anonymously', () => {
  const record = change(
    { ...draft(), approval: 'pending' },
    owner,
    'set_visibility',
    { visibility: 'public' }
  );
  assert.deepEqual(recordState(record), {
    approval: 'pending',
    publication: 'draft',
    visibility: 'public',
  });
  assert.equal(canRead(record), false);
  fails(() => workflowChanges(record, owner, 'publish'), 403);
});
test('publishing changes only publication, including approved private records', () => {
  const approved = { ...draft(), approval: 'approved', visibility: 'private' };
  assert.deepEqual(workflowChanges(approved, owner, 'publish'), {
    publication: 'published',
  });
  const published = change(approved, owner, 'publish');
  assert.equal(canRead(published), false);
  assert.equal(published.visibility, 'private');
});
test('publication cannot also change the audience', () => {
  const approved = { ...draft(), approval: 'approved' };
  fails(
    () => workflowChanges(approved, owner, 'publish', { visibility: 'public' }),
    400
  );
  fails(
    () =>
      workflowChanges(approved, admin, 'publish', { visibility: 'workspace' }),
    403
  );
  assert.deepEqual(
    workflowChanges(approved, admin, 'publish', { visibility: 'branch' }),
    { publication: 'published' }
  );
});
test('ordinary writers may restrict their drafts but cannot broaden or redistribute approved records', () => {
  assert.equal(
    change(draft(), secretary, 'set_visibility', { visibility: 'private' })
      .visibility,
    'private'
  );
  fails(
    () =>
      workflowChanges(draft(), secretary, 'set_visibility', {
        visibility: 'workspace',
      }),
    403
  );
  fails(
    () =>
      workflowChanges(
        { ...draft(), approval: 'approved' },
        secretary,
        'set_visibility',
        { visibility: 'private' }
      ),
    403
  );
  fails(
    () =>
      workflowChanges(
        { ...draft(), approval: 'approved' },
        admin,
        'set_visibility',
        { visibility: 'public' }
      ),
    403
  );
});
test('unpublishing preserves approval and selected visibility and does not unlock approved content', () => {
  const record = {
    ...draft(),
    approval: 'approved',
    publication: 'published',
    visibility: 'public',
  };
  const unpublished = change(record, owner, 'unpublish');
  assert.deepEqual(recordState(unpublished), {
    approval: 'approved',
    publication: 'draft',
    visibility: 'public',
  });
  assert.equal(canRead(unpublished), false);
  assert.equal(canEdit(unpublished, owner), false);
});
test('archiving preserves approval and audience while removing public access', () => {
  const record = {
    ...draft(),
    approval: 'approved',
    publication: 'published',
    visibility: 'public',
  };
  const archived = change(record, owner, 'archive');
  assert.deepEqual(recordState(archived), {
    approval: 'approved',
    publication: 'archived',
    visibility: 'public',
  });
  assert.equal(canRead(archived), false);
  fails(
    () =>
      workflowChanges(archived, owner, 'set_visibility', {
        visibility: 'private',
      }),
    403
  );
});
test('invalid audiences, missing branch scope, and unknown combined actions are rejected', () => {
  fails(
    () =>
      workflowChanges(draft(), owner, 'set_visibility', {
        visibility: 'everyone',
      }),
    400
  );
  fails(
    () =>
      workflowChanges(
        { ...draft(), branchId: null, visibility: 'private' },
        owner,
        'set_visibility',
        { visibility: 'branch' }
      ),
    400
  );
  fails(() => workflowChanges(draft(), owner, 'approve_and_publish'), 400);
});
test('every new history event snapshots the three fields, actor, and content separately', () => {
  const record = { ...draft(), approval: 'approved' };
  const event = historyEvent(
    record,
    { id: 'head', name: 'Head reviewer' },
    'approve',
    '2026-11-23T12:00:00Z',
    'Reviewed'
  );
  assert.deepEqual(event.state, recordState(record));
  assert.equal(event.actorId, 'head');
  assert.equal(event.note, 'Reviewed');
  assert.equal('history' in event.content, false);
  assert.equal('approval' in event.content, false);
});

test('a branch record is reviewed in its branch unless the writer sends it to headquarters', () => {
  const local = change(draft(), secretary, 'submit');
  assert.equal(local.reviewBy, 'space');
  assert.equal(reviewedAtHeadquarters(local), false);
  assert.equal(canAct(local, admin, 'approve'), true);
  assert.equal(canAct(local, admin, 'request_changes'), true);
  const approved = change(local, admin, 'approve');
  assert.equal(canAct(approved, admin, 'publish'), true);

  const sent = change(draft(), secretary, 'submit', { reviewBy: 'headquarters' });
  assert.equal(sent.reviewBy, 'headquarters');
  assert.equal(canAct(sent, admin, 'approve'), false);
  assert.equal(canAct(sent, head, 'approve'), true);

  // Headquarters records always go to headquarters, whatever is asked.
  const hq = change({ ...draft(), branchId: null, authorId: 'head' }, head, 'submit', { reviewBy: 'space' });
  assert.equal(hq.reviewBy, 'headquarters');
});
test('records submitted before routing existed stay with headquarters', () => {
  const legacy = { ...draft(), approval: 'pending' };
  delete legacy.reviewBy;
  assert.equal(reviewedAtHeadquarters(legacy), true);
  assert.equal(canAct(legacy, admin, 'approve'), false);
  assert.equal(canAct(legacy, head, 'approve'), true);
});
test("a branch's own records stay off headquarters' list until shared or sent there", () => {
  const internal = { ...draft(), reviewBy: 'space', approval: 'approved', publication: 'published', visibility: 'branch' };
  assert.equal(onHeadquartersList(internal), false);
  assert.equal(onHeadquartersList({ ...internal, visibility: 'workspace' }), true);
  assert.equal(onHeadquartersList({ ...internal, reviewBy: 'headquarters' }), true);
  assert.equal(onHeadquartersList({ ...internal, branchId: null }), true);
  // Headquarters can still read it: the list is a view, not a permission.
  assert.equal(canRead(internal, head), true);
});
test('subspace administrators review and publish their subspace records', () => {
  const subAdmin = { userId: 'sa', role: 'member', branchIds: [], subspaceGrants: [{ subspaceId: 'reunion', access: 'admin' }] };
  const writer = { userId: 'w', role: 'member', branchIds: [], subspaceGrants: [{ subspaceId: 'reunion', access: 'editor' }] };
  const record = { ...draft(), branchId: null, subspaceId: 'reunion', authorId: 'w', visibility: 'subspace' };
  const pending = change(record, writer, 'submit');
  assert.equal(canAct(pending, subAdmin, 'approve'), true);
  const approved = change(pending, subAdmin, 'approve');
  assert.equal(canAct(approved, subAdmin, 'publish'), true);
  assert.equal(canAct(approved, writer, 'publish'), false);
});
