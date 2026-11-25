import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAct,
  canCreate,
  canEdit,
  canRead,
} from '../src/lib/minutes/permissions.ts';
import { parseContent, InputError } from '../src/lib/minutes/validation.ts';

const owner = { userId: 'owner', role: 'owner', branchIds: [] };
const branchAdmin = {
  userId: 'branch-admin',
  role: 'branch_admin',
  branchIds: ['lagos'],
};
const secretary = {
  userId: 'secretary',
  role: 'secretary',
  branchIds: ['lagos'],
};
const member = { userId: 'member', role: 'member', branchIds: ['lagos'] };
const outsider = { userId: 'outsider', role: 'member', branchIds: ['abuja'] };
const record = {
  authorId: 'secretary',
  branchId: 'lagos',
  visibility: 'branch',
  approval: 'draft',
  publication: 'draft',
  title: 'Branch meeting',
};

test('private drafts are visible only to their author and headquarters', () => {
  const privateRecord = { ...record, visibility: 'private' };
  assert.equal(canRead(privateRecord, secretary), true);
  assert.equal(canRead(privateRecord, owner), true);
  assert.equal(canRead(privateRecord, branchAdmin), false);
  assert.equal(canRead(privateRecord, member), false);
  assert.equal(canRead(privateRecord), false);
});
test('branch drafts do not leak to regular members or other branches', () => {
  assert.equal(canRead(record, branchAdmin), true);
  assert.equal(canRead(record, member), false);
  assert.equal(canRead(record, outsider), false);
});
test('branch members can read published branch records', () => {
  const published = {
    ...record,
    approval: 'approved',
    publication: 'published',
  };
  assert.equal(canRead(published, member), true);
  assert.equal(canRead(published, outsider), false);
});
test('workspace publication reaches members across branches', () => {
  assert.equal(
    canRead(
      {
        ...record,
        approval: 'approved',
        publication: 'published',
        visibility: 'workspace',
      },
      outsider
    ),
    true
  );
});
test('public access requires explicit public visibility, approval and publication', () => {
  assert.equal(canRead({ ...record, visibility: 'public' }), false);
  assert.equal(
    canRead({ ...record, visibility: 'public', publication: 'published' }),
    false
  );
  assert.equal(
    canRead({
      ...record,
      visibility: 'public',
      publication: 'published',
      approval: 'approved',
    }),
    true
  );
  assert.equal(
    canRead({
      ...record,
      visibility: 'public',
      publication: 'archived',
      approval: 'approved',
    }),
    false
  );
});
test('record creation is scoped to assigned branches', () => {
  assert.equal(canCreate(secretary, 'lagos'), true);
  assert.equal(canCreate(secretary, 'abuja'), false);
  assert.equal(canCreate(branchAdmin, null), false);
  assert.equal(canCreate(member, 'lagos'), false);
  assert.equal(canCreate(owner, null), true);
});
test('a secretary can edit a draft and submit it, but cannot approve it', () => {
  assert.equal(canEdit(record, secretary), true);
  assert.equal(canAct(record, secretary, 'submit'), true);
  assert.equal(
    canAct({ ...record, approval: 'pending' }, secretary, 'approve'),
    false
  );
});
test('headquarters can approve only a submitted draft', () => {
  assert.equal(canAct(record, owner, 'approve'), false);
  assert.equal(
    canAct({ ...record, approval: 'pending' }, owner, 'approve'),
    true
  );
  assert.equal(
    canAct({ ...record, approval: 'approved' }, owner, 'approve'),
    false
  );
});
test('reviewing and approved content cannot be silently overwritten', () => {
  for (const approval of ['pending', 'approved']) {
    assert.equal(canEdit({ ...record, approval }, secretary), false);
    assert.equal(canEdit({ ...record, approval }, owner), false);
  }
  assert.equal(
    canEdit({ ...record, approval: 'changes_requested' }, secretary),
    true
  );
});
test('only headquarters can publish outside the branch', () => {
  const approved = { ...record, approval: 'approved' };
  assert.equal(canAct(approved, branchAdmin, 'publish'), true);
  assert.equal(
    canAct({ ...approved, visibility: 'workspace' }, branchAdmin, 'publish'),
    false
  );
  assert.equal(
    canAct({ ...approved, visibility: 'public' }, branchAdmin, 'publish'),
    false
  );
  assert.equal(
    canAct({ ...approved, visibility: 'workspace' }, owner, 'publish'),
    true
  );
});
test('archiving and unpublishing are headquarters actions', () => {
  assert.equal(canAct(record, branchAdmin, 'archive'), false);
  assert.equal(canAct(record, owner, 'archive'), true);
  assert.equal(
    canAct({ ...record, publication: 'published' }, owner, 'unpublish'),
    true
  );
  assert.equal(canAct(record, owner, 'unpublish'), false);
});
const input = {
  title: ' Meeting ',
  type: 'meeting',
  date: '2026-11-21',
  venue: '',
  chairperson: '',
  secretary: '',
  attendees: '',
  agenda: '',
  discussion: '',
  decisions: '',
  nextMeeting: '',
  actions: [],
};
test('validation selects allowed content fields and trims strings', () => {
  const parsed = parseContent({
    ...input,
    authorId: 'forged',
    workspaceId: 'other',
    approval: 'approved',
  });
  assert.equal(parsed.title, 'Meeting');
  assert.equal('authorId' in parsed, false);
  assert.equal('approval' in parsed, false);
});
test('invalid dates, blank titles, and malformed actions are rejected', () => {
  for (const value of [
    { ...input, date: '2026-02-31' },
    { ...input, title: ' ' },
    { ...input, actions: [null] },
    { ...input, actions: 'fake' },
  ])
    assert.throws(() => parseContent(value), InputError);
});
test('oversized content is rejected', () => {
  assert.throws(
    () => parseContent({ ...input, discussion: 'x'.repeat(50001) }),
    InputError
  );
});
