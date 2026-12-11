import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVE_DAYS, activeRecently, lastActivity, personMark, recognitionsFor, RECOGNITIONS } from '../src/lib/minutes/badges.ts';

const content = (actions = []) => ({ title: 'T', type: 'meeting', date: '2026-12-01', venue: '', chairperson: '', secretary: '', attendees: '', agenda: '', discussion: '', decisions: '', actions, nextMeeting: '' });
let next = 0;
function record({ author = 'ada', date = '2026-12-01', type = 'meeting', actions = [], history = [] } = {}) {
  next += 1;
  return {
    ...content(actions), id: `r${next}`, type, date, workspaceId: 'w', branchId: null, authorId: author, authorName: author,
    visibility: 'workspace', approval: 'approved', publication: 'published', createdAt: `${date}T09:00:00.000Z`, updatedAt: `${date}T09:00:00.000Z`,
    revision: 1, history,
  };
}
const version = (at, actorId, action, actions = []) => ({ at, by: actorId, actorId, action, content: content(actions) });
const earned = (badges) => badges.filter((badge) => badge.earned).map((badge) => badge.id);

test('everyone carries one mark: their role, or a verified tick for members', () => {
  assert.equal(personMark('owner'), 'owner');
  assert.equal(personMark('head_admin'), 'head_admin');
  assert.equal(personMark('branch_admin'), 'branch_admin');
  assert.equal(personMark('secretary'), 'secretary');
  assert.equal(personMark('member'), 'verified');
});

test('activity is the latest record someone wrote, changed or reviewed, and counts for a week', () => {
  const records = [
    record({ author: 'ada', date: '2026-11-01' }),
    record({ author: 'tunde', date: '2026-11-20', history: [version('2026-12-08T10:00:00.000Z', 'ada', 'approve')] }),
  ];
  assert.equal(lastActivity('ada', records), '2026-12-08T10:00:00.000Z');
  assert.equal(lastActivity('tunde', records), '2026-11-20T09:00:00.000Z');
  assert.equal(lastActivity('nobody', records), null);
  const now = Date.parse('2026-12-10T12:00:00.000Z');
  assert.ok(activeRecently('2026-12-08T10:00:00.000Z', now));
  assert.ok(!activeRecently('2026-11-20T09:00:00.000Z', now));
  assert.ok(!activeRecently(null, now));
  assert.equal(ACTIVE_DAYS, 7);
});

test('recognition is earned from records, with progress toward the rest', () => {
  const none = recognitionsFor('ada', []);
  assert.deepEqual(none.map((badge) => badge.id), RECOGNITIONS.map((badge) => badge.id));
  assert.deepEqual(earned(none), []);
  const records = ['2026-09-03', '2026-10-01', '2026-11-05', '2026-11-20'].map((date) => record({ author: 'ada', date }));
  const badges = recognitionsFor('ada', records);
  assert.deepEqual(earned(badges), ['first-record', 'rhythm'], 'three months in a row, counting a month once');
  const scribe = badges.find((badge) => badge.id === 'scribe');
  assert.deepEqual([scribe.count, scribe.goal, scribe.earned], [4, 10, false]);
  assert.deepEqual(earned(recognitionsFor('ada', ['2026-01-01', '2026-03-01', '2026-05-01'].map((date) => record({ date })))), ['first-record'], 'gaps break the run');
});

test('approvals, goal milestones and on-time actions each earn their badge', () => {
  const approvals = Array.from({ length: 5 }, () => record({ author: 'tunde', history: [version('2026-12-02T10:00:00.000Z', 'ada', 'approve')] }));
  assert.ok(earned(recognitionsFor('ada', approvals)).includes('reviewer'));
  const goals = [{ milestones: [1, 2, 3].map((n) => ({ id: `m${n}`, title: '', assigneeIds: ['ada'], done: true })) }];
  assert.ok(earned(recognitionsFor('ada', [], goals)).includes('milestones'));

  const action = (id, dueDate) => ({ id, title: id, assignee: 'Ada', assigneeIds: ['ada'], dueDate, done: true });
  const finished = (id, dueDate, doneAt) =>
    record({ author: 'tunde', actions: [action(id, dueDate)], history: [version(`${doneAt}T10:00:00.000Z`, 'ada', 'save', [action(id, dueDate)])] });
  const onTime = [1, 2, 3, 4].map((n) => finished(`a${n}`, '2026-12-05', '2026-12-04'));
  assert.ok(!earned(recognitionsFor('ada', onTime)).includes('follow-through'));
  assert.ok(!earned(recognitionsFor('ada', [...onTime, finished('late', '2026-12-05', '2026-12-09')])).includes('follow-through'), 'a late action does not count');
  assert.ok(earned(recognitionsFor('ada', [...onTime, finished('a5', '2026-12-05', '2026-12-05')])).includes('follow-through'), 'done on the due date counts');
});
