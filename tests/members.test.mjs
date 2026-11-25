import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageMember,
  MembershipError,
  validateAssignment,
} from '../src/lib/minutes/members.ts';
const owner = { userId: 'owner', role: 'owner', branchIds: [] };
const admin = { userId: 'admin', role: 'head_admin', branchIds: [] };
const member = { userId: 'member', role: 'member', branchIds: [] };
const workspace = {
  kind: 'organization',
  branches: [{ id: 'parent' }, { id: 'child', parentId: 'parent' }],
};
test('only the owner can grant headquarters access or manage other headquarters administrators', () => {
  assert.equal(canManageMember(owner, member, 'head_admin'), true);
  assert.equal(canManageMember(admin, member, 'head_admin'), false);
  assert.equal(canManageMember(admin, admin), false);
  assert.equal(canManageMember(member, member, 'head_admin'), false);
});
test('the ownership role cannot be reassigned through member management', () => {
  assert.equal(canManageMember(owner, owner, 'member'), false);
  assert.equal(canManageMember(owner, member, 'owner'), false);
});
test('branch assignment stays explicit and removes only duplicate selections', () => {
  assert.deepEqual(
    validateAssignment(workspace, 'secretary', ['parent', 'parent']),
    { role: 'secretary', branchIds: ['parent'] }
  );
  assert.throws(
    () => validateAssignment(workspace, 'secretary', ['foreign']),
    MembershipError
  );
  assert.throws(
    () => validateAssignment(workspace, 'secretary', []),
    MembershipError
  );
  assert.deepEqual(validateAssignment(workspace, 'member', []), {
    role: 'member',
    branchIds: [],
  });
});
test('groups and personal spaces cannot accidentally acquire branch roles', () => {
  assert.throws(
    () =>
      validateAssignment({ ...workspace, kind: 'group' }, 'branch_admin', [
        'parent',
      ]),
    MembershipError
  );
  assert.throws(
    () => validateAssignment({ ...workspace, kind: 'personal' }, 'member', []),
    MembershipError
  );
});
