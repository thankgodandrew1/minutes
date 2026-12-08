import test from 'node:test';
import assert from 'node:assert/strict';
import {
  branchRows,
  branchTrail,
  BranchError,
  validateBranchChange,
} from '../src/lib/minutes/branches.ts';
import { canCreate, canEdit, canRead } from '../src/lib/minutes/permissions.ts';

const branches = [
  { id: 'region', name: 'South West', location: '', parentId: null },
  { id: 'state', name: 'Lagos', location: '', parentId: 'region' },
  { id: 'branch', name: 'Ikeja', location: '', parentId: 'state' },
  { id: 'unit', name: 'Operations', location: '', parentId: 'branch' },
];
test('a hierarchy retains every level in order and in its displayed path', () => {
  assert.deepEqual(
    branchRows(branches.slice().reverse()).map(({ branch, depth }) => [
      branch.id,
      depth,
    ]),
    [
      ['region', 0],
      ['state', 1],
      ['branch', 2],
      ['unit', 3],
    ]
  );
  assert.equal(
    branchRows(branches)[3].path,
    'South West / Lagos / Ikeja / Operations'
  );
});
test('branches cannot be moved beneath themselves or their descendants', () => {
  assert.throws(
    () => validateBranchChange(branches, { ...branches[0], parentId: 'unit' }),
    BranchError
  );
  assert.throws(
    () => validateBranchChange(branches, { ...branches[1], parentId: 'state' }),
    BranchError
  );
});
test('parent references must exist in the same supplied workspace', () => {
  assert.throws(
    () =>
      validateBranchChange(branches, {
        id: 'new',
        name: 'New',
        location: '',
        parentId: 'foreign-workspace-branch',
      }),
    BranchError
  );
});
test('sibling names are unique after trimming and case normalization', () => {
  assert.throws(
    () =>
      validateBranchChange(branches, {
        id: 'new',
        name: ' lagos ',
        location: '',
        parentId: 'region',
      }),
    BranchError
  );
  assert.equal(
    validateBranchChange(branches, {
      id: 'new',
      name: 'Lagos',
      location: '',
      parentId: null,
    }).name,
    'Lagos'
  );
});
test('a branch can be renamed or moved to another valid parent', () => {
  assert.deepEqual(
    validateBranchChange(branches, {
      ...branches[2],
      name: ' Ikeja Central ',
      parentId: 'region',
    }),
    { ...branches[2], name: 'Ikeja Central', parentId: 'region' }
  );
  assert.equal(validateBranchChange(branches, branches[0]).name, 'South West');
});
test('historical orphan/cycle metadata cannot hang hierarchy rendering', () => {
  const malformed = [
    { id: 'a', name: 'A', location: '', parentId: 'b' },
    { id: 'b', name: 'B', location: '', parentId: 'a' },
    { id: 'c', name: 'C', location: '', parentId: 'missing' },
  ];
  assert.equal(branchRows(malformed).length, 3);
  assert.equal(branchTrail(malformed, 'a').length, 2);
});
const parentAdmin = {
  userId: 'parent-admin',
  role: 'branch_admin',
  branchIds: ['region'],
};
const childRecord = {
  authorId: 'child-secretary',
  branchId: 'branch',
  visibility: 'branch',
  approval: 'approved',
  publication: 'published',
  title: 'Child minutes',
};
test('parent membership grants no descendant record creation, reading, or editing', () => {
  assert.equal(canCreate(parentAdmin, 'branch'), false);
  assert.equal(canRead(childRecord, parentAdmin), false);
  assert.equal(
    canEdit(
      { ...childRecord, approval: 'draft', publication: 'draft' },
      parentAdmin
    ),
    false
  );
});
test('the same branch administrator can manage the exact assigned branch', () => {
  assert.equal(canCreate(parentAdmin, 'region'), true);
  assert.equal(
    canRead({ ...childRecord, branchId: 'region' }, parentAdmin),
    true
  );
});
test('headquarters publication can deliberately make a child record workspace-visible', () => {
  assert.equal(
    canRead({ ...childRecord, visibility: 'workspace' }, parentAdmin),
    true
  );
});
test('former authors lose restricted access when their branch membership is removed', () => {
  const formerAuthor = { ...parentAdmin, userId: 'child-secretary' };
  assert.equal(
    canRead({ ...childRecord, visibility: 'private' }, formerAuthor),
    false
  );
  assert.equal(
    canEdit(
      { ...childRecord, approval: 'draft', publication: 'draft' },
      formerAuthor
    ),
    false
  );
});
test('demoting an author to member removes draft editing rights', () => {
  const demoted = {
    userId: 'child-secretary',
    role: 'member',
    branchIds: ['branch'],
  };
  const draft = { ...childRecord, publication: 'draft', approval: 'draft' };
  assert.equal(canRead(draft, demoted), true);
  assert.equal(canEdit(draft, demoted), false);
});
