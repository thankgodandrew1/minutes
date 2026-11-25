import test from 'node:test';
import assert from 'node:assert/strict';
import { recordForReader } from '../src/lib/minutes/permissions.ts';
const record = {
  id: 'record',
  authorId: 'secretary',
  branchId: 'lagos',
  visibility: 'workspace',
  approval: 'approved',
  publication: 'published',
  title: 'Final minutes',
  history: [{ content: { discussion: 'Private preliminary notes' } }],
};
test('published-record readers do not receive private draft snapshots', () => {
  const result = recordForReader(record, {
    userId: 'reader',
    role: 'member',
    branchIds: ['abuja'],
  });
  assert.equal(result.title, 'Final minutes');
  assert.deepEqual(result.history, []);
  assert.equal(result.historyVisible, false);
});
test('authors and authorized reviewers retain history within their scope', () => {
  for (const actor of [
    { userId: 'secretary', role: 'secretary', branchIds: ['lagos'] },
    { userId: 'admin', role: 'branch_admin', branchIds: ['lagos'] },
    { userId: 'head', role: 'head_admin', branchIds: [] },
  ])
    assert.deepEqual(recordForReader(record, actor).history, record.history);
});
test('writer roles do not grant historical snapshots from other branches', () => {
  const result = recordForReader(record, {
    userId: 'other',
    role: 'branch_admin',
    branchIds: ['abuja'],
  });
  assert.deepEqual(result.history, []);
});
