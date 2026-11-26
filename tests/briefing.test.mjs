import test from 'node:test';
import assert from 'node:assert/strict';
import { projectBriefing } from '../src/lib/minutes/briefing.ts';

const workspace = {
  id: 'org', name: 'Meridian', kind: 'organization', createdAt: '', subspaces: [],
  branches: [
    { id: 'lagos', name: 'Lagos', location: '', parentId: null },
    { id: 'abuja', name: 'Abuja', location: '', parentId: null },
  ],
  members: [
    { userId: 'owner', name: 'Owner', email: 'owner@example.test', role: 'owner', branchIds: [] },
    { userId: 'lagos', name: 'Lagos member', email: 'lagos@example.test', role: 'member', branchIds: ['lagos'] },
    { userId: 'abuja', name: 'Abuja member', email: 'abuja@example.test', role: 'member', branchIds: ['abuja'] },
  ],
};
const record = (id, branchId, visibility, decisions, actions = []) => ({
  id, workspaceId: 'org', branchId, subspaceId: null, authorId: 'owner', authorName: 'Owner',
  title: `${id} meeting`, type: 'meeting', date: '2026-11-20', venue: '', chairperson: '',
  secretary: '', attendees: '', agenda: '', discussion: '', decisions, actions, nextMeeting: '',
  visibility, approval: 'approved', publication: 'published', revision: 1, createdAt: '', updatedAt: '', history: [],
});

test('the briefing keeps published decisions permissioned and hides the name of an inaccessible source branch', () => {
  const records = [
    record('local', 'lagos', 'branch', 'Fund the Lagos archive'),
    record('public', 'abuja', 'public', 'Share the public report'),
    record('secret', 'abuja', 'branch', 'Abuja private matter'),
    { ...record('draft', 'lagos', 'branch', 'Unapproved proposal'), approval: 'draft' },
    { ...record('other-workspace', 'lagos', 'branch', 'Wrong workspace'), workspaceId: 'elsewhere' },
  ];
  const briefing = projectBriefing(workspace, 'lagos', records, records);
  assert.deepEqual(briefing.decisions.map((item) => item.recordId), ['local', 'public']);
  assert.equal(briefing.decisions[1].place, 'Another branch');
  assert.deepEqual(projectBriefing(workspace, 'outsider', records, records), { decisions: [], actions: [] });
});

test('decision pulse and personal actions use each assignee’s separate progress', () => {
  const actions = [
    { id: 'done', title: 'Collect reports', assigneeIds: ['lagos'], dueDate: '2026-11-01', done: false },
    { id: 'open', title: 'Publish index', assigneeIds: ['lagos'], dueDate: '2026-11-02', done: false },
    { id: 'other', title: 'Review budget', assigneeIds: ['abuja'], dueDate: '', done: false },
  ];
  const source = record('project', 'lagos', 'branch', 'Build a shared archive', actions);
  const progress = [{ recordId: 'project', actionId: 'done', userId: 'lagos', done: true }];
  const briefing = projectBriefing(workspace, 'lagos', [source], [source], progress, 'archive');
  assert.equal(briefing.decisions[0].actionTotal, 3);
  assert.equal(briefing.decisions[0].actionDone, 1);
  assert.equal(briefing.decisions[0].actionOverdue, 1);
  assert.deepEqual(briefing.actions.map((item) => item.actionId), ['open']);
  assert.equal(projectBriefing(workspace, 'lagos', [source], [source], progress, 'missing').decisions.length, 0);
});
