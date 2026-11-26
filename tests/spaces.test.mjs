import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planSpaceDeletion,
  relocatedVisibility,
  SpaceError,
  withoutSpace,
  workspaceForMember,
} from '../src/lib/minutes/spaces.ts';

const organization = {
  id: 'org',
  kind: 'organization',
  name: 'Meridian',
  createdAt: '',
  branches: [
    { id: 'lagos', name: 'Lagos', location: '', parentId: null },
    { id: 'ikeja', name: 'Ikeja', location: '', parentId: 'lagos' },
    { id: 'abuja', name: 'Abuja', location: '', parentId: null },
  ],
  members: [
    { userId: 'owner', name: 'Owner', email: 'o@x', role: 'owner', branchIds: [] },
    { userId: 'hq', name: 'HQ', email: 'h@x', role: 'head_admin', branchIds: [] },
    { userId: 'lagos-admin', name: 'Lagos admin', email: 'la@x', role: 'branch_admin', branchIds: ['lagos'] },
    { userId: 'lagos-member', name: 'Lagos member', email: 'lm@x', role: 'member', branchIds: ['lagos'] },
    { userId: 'both', name: 'Both', email: 'b@x', role: 'secretary', branchIds: ['lagos', 'abuja'] },
    { userId: 'abuja-sec', name: 'Abuja secretary', email: 'as@x', role: 'secretary', branchIds: ['abuja'] },
    { userId: 'ikeja-writer', name: 'Ikeja writer', email: 'iw@x', role: 'member', branchIds: [], branchGrants: [{ branchId: 'ikeja', access: 'editor' }] },
  ],
};

test('headquarters sees the whole organization', () => {
  for (const id of ['owner', 'hq']) assert.equal(workspaceForMember(organization, id), organization);
});
test('a Lagos member sees only Lagos and the people in Lagos, not headquarters or other branches', () => {
  const view = workspaceForMember(organization, 'lagos-member');
  assert.deepEqual(view.branches.map((branch) => branch.id), ['lagos']);
  assert.deepEqual(view.members.map((person) => person.userId).sort(), ['both', 'lagos-admin', 'lagos-member']);
  // Someone in Lagos and Abuja appears with Lagos only.
  assert.deepEqual(view.members.find((person) => person.userId === 'both').branchIds, ['lagos']);
});
test('parent membership does not reveal a child branch, and a child-only member sees no parent', () => {
  assert.equal(workspaceForMember(organization, 'lagos-admin').branches.some((branch) => branch.id === 'ikeja'), false);
  const ikeja = workspaceForMember(organization, 'ikeja-writer');
  assert.deepEqual(ikeja.branches, [{ id: 'ikeja', name: 'Ikeja', location: '', parentId: null }]);
  assert.deepEqual(ikeja.members.map((person) => person.userId), ['ikeja-writer']);
});
test('an organization member with no branch sees no branches and only themselves', () => {
  const lonely = { ...organization, members: [...organization.members, { userId: 'new', name: 'New', email: 'n@x', role: 'member', branchIds: [] }] };
  const view = workspaceForMember(lonely, 'new');
  assert.deepEqual(view.branches, []);
  assert.deepEqual(view.members.map((person) => person.userId), ['new']);
});

const group = {
  id: 'family',
  kind: 'group',
  name: 'Family',
  createdAt: '',
  branches: [],
  subspaces: [
    { id: 'reunion', name: 'Reunion', createdAt: '' },
    { id: 'savings', name: 'Savings', createdAt: '' },
  ],
  members: [
    { userId: 'owner', name: 'Owner', email: 'o@x', role: 'owner', branchIds: [] },
    { userId: 'daniel', name: 'Daniel', email: 'd@x', role: 'member', branchIds: [], subspaceGrants: [{ subspaceId: 'reunion', access: 'admin' }, { subspaceId: 'savings', access: 'editor' }] },
    { userId: 'ruth', name: 'Ruth', email: 'r@x', role: 'member', branchIds: [], subspaceGrants: [{ subspaceId: 'reunion', access: 'viewer' }] },
  ],
};
test('in a group, subspaces stay hidden unless granted, and others’ hidden grants are not revealed', () => {
  const ruth = workspaceForMember(group, 'ruth');
  assert.deepEqual(ruth.subspaces.map((space) => space.id), ['reunion']);
  assert.deepEqual(ruth.members.find((person) => person.userId === 'daniel').subspaceGrants, [{ subspaceId: 'reunion', access: 'admin' }]);
  assert.equal(workspaceForMember(group, 'owner'), group);
});

test('deleting needs the exact name typed, a valid destination, and no child branches', () => {
  const fails = (fn, status) => assert.throws(fn, (error) => error instanceof SpaceError && error.status === status);
  fails(() => planSpaceDeletion(organization, 'branch', 'abuja', null, 'abuja'), 400);
  fails(() => planSpaceDeletion(organization, 'branch', 'abuja', null, undefined), 400);
  fails(() => planSpaceDeletion(organization, 'branch', 'abuja', 'abuja', 'Abuja'), 400);
  fails(() => planSpaceDeletion(organization, 'branch', 'abuja', 'nowhere', 'Abuja'), 400);
  fails(() => planSpaceDeletion(organization, 'branch', 'lagos', null, 'Lagos'), 409);
  fails(() => planSpaceDeletion(organization, 'branch', 'gone', null, 'Gone'), 404);
  assert.deepEqual(planSpaceDeletion(organization, 'branch', 'abuja', null, ' Abuja ').destination, null);
  assert.equal(planSpaceDeletion(organization, 'branch', 'abuja', 'lagos', 'Abuja').destination, 'lagos');
  assert.equal(planSpaceDeletion(group, 'subspace', 'savings', '', 'Savings').destination, null);
});
test('moved records never become visible to more people than before', () => {
  assert.equal(relocatedVisibility('branch', 'branch', null), 'private');
  assert.equal(relocatedVisibility('subspace', 'subspace', null), 'private');
  assert.equal(relocatedVisibility('branch', 'branch', 'lagos'), 'private');
  assert.equal(relocatedVisibility('subspace', 'subspace', 'reunion'), 'private');
  for (const visibility of ['private', 'branch', 'workspace', 'public'])
    assert.equal(relocatedVisibility(visibility, 'branch', null), 'private');
  for (const visibility of ['private', 'workspace', 'public'])
    assert.equal(relocatedVisibility(visibility, 'subspace', 'reunion'), visibility);
});
test('removing a deleted branch from a member drops access and demotes an emptied branch role', () => {
  const both = organization.members.find((person) => person.userId === 'both');
  assert.deepEqual(withoutSpace(both, 'branch', 'abuja'), { ...both, branchIds: ['lagos'] });
  const admin = organization.members.find((person) => person.userId === 'lagos-admin');
  assert.equal(withoutSpace(admin, 'branch', 'lagos').role, 'member');
  const writer = organization.members.find((person) => person.userId === 'ikeja-writer');
  assert.deepEqual(withoutSpace(writer, 'branch', 'ikeja').branchGrants, []);
  const daniel = group.members.find((person) => person.userId === 'daniel');
  assert.deepEqual(withoutSpace(daniel, 'subspace', 'reunion').subspaceGrants, [{ subspaceId: 'savings', access: 'editor' }]);
});
