// Implementation choices 7–11: read scope, content lock, invitations and public criteria.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  canRead,
  contentLocked,
  editableContentFilter,
  publicRecordCriteria,
  PUBLIC_RECORD_FIELDS,
  readableRecordsFilter,
} from '../src/lib/minutes/permissions.ts';
import { workflowChanges, WorkflowError } from '../src/lib/minutes/workflow.ts';
import {
  APPROVAL_STATES,
  PUBLICATION_STATES,
  RECORD_ACTIONS,
  VISIBILITIES,
} from '../src/lib/minutes/states.ts';
import { ROLE_IDS } from '../src/lib/minutes/roles.ts';
import { emptyContent } from '../src/lib/minutes/types.ts';
import {
  canManageInvitation,
  hashInvitationToken,
  invitationId,
  invitationSummary,
  isInvitationToken,
  pendingInvitations,
} from '../src/lib/minutes/invitations.ts';

/** Evaluates the small MongoDB query subset the read filters use. */
function matches(filter, doc) {
  return Object.entries(filter).every(([key, condition]) => {
    if (key === '$or') return condition.some((part) => matches(part, doc));
    if (key === '$and') return condition.every((part) => matches(part, doc));
    const value = doc[key] ?? null;
    if (condition && typeof condition === 'object' && !Array.isArray(condition))
      return Object.entries(condition).every(([operator, operand]) => {
        if (operator === '$in') return operand.includes(value);
        if (operator === '$ne') return value !== operand;
        throw new Error(`Unsupported operator in test matcher: ${operator}`);
      });
    return value === condition;
  });
}
function* records() {
  for (const approval of APPROVAL_STATES)
    for (const publication of PUBLICATION_STATES)
      for (const visibility of VISIBILITIES)
        for (const branchId of [null, 'a', 'b'])
          for (const authorId of ['actor', 'someone-else'])
            yield {
              id: `${approval}-${publication}-${visibility}-${branchId}-${authorId}`,
              workspaceId: 'w',
              approval,
              publication,
              visibility,
              branchId,
              authorId,
              title: 'Record',
            };
}
function* members() {
  for (const role of ROLE_IDS)
    for (const branchIds of [[], ['a'], ['a', 'b']])
      yield { userId: 'actor', role, branchIds };
}

test('the MongoDB read filter and canRead agree for every role, branch scope and record state', () => {
  let compared = 0;
  for (const member of members())
    for (const record of records()) {
      assert.equal(
        matches(readableRecordsFilter('w', member), record),
        canRead(record, member),
        `${member.role} ${JSON.stringify(member.branchIds)} → ${record.id}`
      );
      compared++;
    }
  assert.equal(compared, ROLE_IDS.length * 3 * APPROVAL_STATES.length * PUBLICATION_STATES.length * VISIBILITIES.length * 3 * 2);
});
test('the read filter never returns records from another workspace', () => {
  for (const member of members())
    for (const record of records())
      assert.equal(
        matches(readableRecordsFilter('w', member), {
          ...record,
          workspaceId: 'other',
        }),
        false
      );
});
test('owners and headquarters administrators have explicit oversight of every record', () => {
  for (const role of ['owner', 'head_admin'])
    for (const record of records())
      assert.equal(
        canRead(record, { userId: 'hq', role, branchIds: [] }),
        true
      );
});
test('branch administrators see non-private drafts only in their exact branch', () => {
  const admin = { userId: 'admin', role: 'branch_admin', branchIds: ['a'] };
  for (const record of records()) {
    if (record.publication === 'published' && record.approval === 'approved')
      continue;
    const expected = record.branchId === 'a' && record.visibility !== 'private';
    assert.equal(canRead(record, admin), expected, record.id);
  }
});
test('ordinary members see only published, approved records allowed by their audience', () => {
  const reader = { userId: 'reader', role: 'member', branchIds: ['a'] };
  for (const record of records()) {
    const audience =
      record.visibility === 'workspace' ||
      record.visibility === 'public' ||
      (record.visibility === 'branch' && record.branchId === 'a');
    assert.equal(
      canRead(record, reader),
      record.approval === 'approved' &&
        record.publication === 'published' &&
        audience,
      record.id
    );
  }
});
test('the public query criteria match anonymous canRead exactly', () => {
  for (const record of records())
    assert.equal(matches(publicRecordCriteria, record), canRead(record));
});
test('public pages select content fields only', () => {
  const fields = PUBLIC_RECORD_FIELDS.split(/\s+/);
  assert.ok(fields.includes('-_id'));
  for (const hidden of [
    'id',
    'workspaceId',
    'branchId',
    'authorId',
    'authorName',
    'revision',
    'history',
    'reviewNote',
    'visibility',
  ])
    assert.equal(fields.includes(hidden), false, hidden);
});

const content = { ...emptyContent(), title: 'Changed', discussion: 'Changed' };
const writers = [
  { userId: 'owner', role: 'owner', branchIds: [] },
  { userId: 'head', role: 'head_admin', branchIds: [] },
  { userId: 'author', role: 'branch_admin', branchIds: ['a'] },
  { userId: 'author', role: 'secretary', branchIds: ['a'] },
  { userId: 'author', role: 'member', branchIds: ['a'] },
];
const recordIn = (approval, publication, visibility = 'branch') => ({
  ...emptyContent(),
  id: 'r',
  workspaceId: 'w',
  branchId: 'a',
  authorId: 'author',
  authorName: 'Author',
  title: 'Approved decision',
  discussion: 'As approved',
  approval,
  publication,
  visibility,
  revision: 4,
  history: [],
  createdAt: '',
  updatedAt: '',
});

test('the database edit precondition matches the content lock', () => {
  for (const approval of APPROVAL_STATES)
    for (const publication of PUBLICATION_STATES)
      assert.equal(
        matches(editableContentFilter, { approval, publication }),
        !contentLocked({ approval, publication })
      );
});
test('no role can save content into a reviewing, approved, published or archived record', () => {
  for (const approval of APPROVAL_STATES)
    for (const publication of PUBLICATION_STATES) {
      if (!contentLocked({ approval, publication })) continue;
      for (const actor of writers)
        assert.throws(
          () =>
            workflowChanges(recordIn(approval, publication), actor, 'save', {
              content,
            }),
          (error) => error instanceof WorkflowError && error.status === 403,
          `${actor.role} saved ${approval}/${publication}`
        );
    }
});
test('once approved, no action changes content or withdraws approval', () => {
  const stateKeys = ['approval', 'publication', 'visibility', 'reviewNote'];
  for (const publication of PUBLICATION_STATES)
    for (const visibility of VISIBILITIES)
      for (const actor of writers)
        for (const action of RECORD_ACTIONS) {
          let changes;
          try {
            changes = workflowChanges(
              recordIn('approved', publication, visibility),
              actor,
              action,
              {
                content,
                note: 'Reopen',
                visibility: visibility === 'private' ? 'branch' : 'private',
              }
            );
          } catch (error) {
            assert.ok(error instanceof WorkflowError);
            continue;
          }
          for (const key of Object.keys(changes))
            assert.ok(stateKeys.includes(key), `${action} changed ${key}`);
          assert.notEqual(changes.approval, 'changes_requested');
          assert.ok([undefined, 'approved'].includes(changes.approval));
        }
});

const token = 'ab'.repeat(32);
test('invitation tokens are stored only as SHA-256 hashes', () => {
  const hash = hashInvitationToken(token);
  assert.equal(hash, createHash('sha256').update(token).digest('hex'));
  assert.notEqual(hash, token);
  assert.equal(hash.includes(token), false);
});
test('only well-formed 256-bit hex tokens are looked up', () => {
  assert.equal(isInvitationToken(token), true);
  for (const value of [
    token.toUpperCase(),
    token.slice(1),
    `${token}0`,
    `../${token.slice(3)}`,
    { $gt: '' },
    null,
  ])
    assert.equal(isInvitationToken(value), false);
});
test('invitation summaries expose a management ID but never the token or its hash', () => {
  const tokenHash = hashInvitationToken(token);
  const summary = invitationSummary(
    {
      tokenHash,
      email: 'person@example.com',
      role: 'member',
      branchIds: ['a'],
      expiresAt: '2026-12-01T00:00:00.000Z',
      createdAt: '2026-11-24T00:00:00.000Z',
      invitedBy: 'owner',
    },
    'organization',
    'owner'
  );
  const serialized = JSON.stringify(summary);
  assert.equal(serialized.includes(token), false);
  assert.equal(serialized.includes(tokenHash), false);
  assert.equal(serialized.includes('invitedBy'), false);
  assert.equal(summary.id, invitationId(tokenHash));
  assert.equal(summary.canRevoke, true);
});
test('expired and malformed invitations are not pending', () => {
  const now = '2026-11-24T00:00:00.000Z';
  const list = [
    { tokenHash: 'x', expiresAt: '2026-11-25T00:00:00.000Z' },
    { tokenHash: 'y', expiresAt: now },
    { tokenHash: 'z', expiresAt: '2026-11-23T00:00:00.000Z' },
    { expiresAt: '2026-11-25T00:00:00.000Z' },
    null,
  ];
  assert.deepEqual(
    pendingInvitations(list, now).map((i) => i.tokenHash),
    ['x']
  );
});
test('administrators can replace or revoke only invitations for roles they could grant', () => {
  assert.equal(
    canManageInvitation('organization', 'owner', { role: 'head_admin' }),
    true
  );
  assert.equal(
    canManageInvitation('organization', 'head_admin', { role: 'head_admin' }),
    false
  );
  assert.equal(
    canManageInvitation('organization', 'head_admin', { role: 'secretary' }),
    true
  );
  assert.equal(
    canManageInvitation('organization', 'branch_admin', { role: 'member' }),
    false
  );
  assert.equal(
    canManageInvitation('group', 'owner', { role: 'head_admin' }),
    true
  );
});
