import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaLines, appendToAgenda, hasWork, mattersArising } from '../src/lib/minutes/continuity.ts';
import { applyTemplate, RECORD_TEMPLATES } from '../src/lib/minutes/templates.ts';
import { draftKey, keptAgo } from '../src/lib/minutes/drafts.ts';
import { emptyContent } from '../src/lib/minutes/types.ts';

const action = (id, title, extra = {}) => ({ id, title, assignee: 'Tunde', assigneeIds: ['t'], dueDate: '', done: false, ...extra });
const record = (id, date, actions, extra = {}) => ({
  ...emptyContent(), id, workspaceId: 'org', branchId: 'lagos', subspaceId: null, authorId: 'x', authorName: 'X', visibility: 'branch',
  approval: 'approved', publication: 'published', createdAt: '', updatedAt: '', revision: 1, history: [],
  title: `Meeting ${id}`, type: 'meeting', date, actions, ...extra,
});
const place = { workspaceId: 'org', branchId: 'lagos', subspaceId: null };
const notDone = (r, a) => a.done;

test('matters arising gathers open actions from this space only, earliest due first', () => {
  const records = [
    record('r1', '2026-10-01', [action('a1', 'Book the hall', { dueDate: '2026-12-01' }), action('a2', 'Done already', { done: true })]),
    record('r2', '2026-11-17', [action('a3', 'Print flyers', { dueDate: '2026-11-30' }), action('a4', 'Call the caterer')]),
    record('r3', '2026-11-20', [action('a5', 'Abuja task')], { branchId: 'abuja' }),
    record('r4', '2026-11-21', [action('a6', 'Still a draft')], { approval: 'pending' }),
    record('r5', '2026-11-22', [action('a7', 'Archived')], { publication: 'archived' }),
    record('r6', '2026-11-23', [], { type: 'event', title: 'Outreach' }),
  ];
  const { previous, items } = mattersArising(records, place, notDone);
  assert.deepEqual(items.map((item) => item.title), ['Print flyers', 'Book the hall', 'Call the caterer']);
  assert.equal(previous.id, 'r2', 'the last meeting, not the later event');
  const progressDone = (r, a) => a.id === 'a3';
  assert.deepEqual(mattersArising(records, place, progressDone).items.map((item) => item.title), ['Book the hall', 'Call the caterer', 'Done already']);
  assert.deepEqual(mattersArising(records, { ...place, branchId: null }, notDone).items, [], 'headquarters is its own space');
});
test('carried items become agenda lines once, after what is already there', () => {
  const { items } = mattersArising([record('r2', '2026-11-17', [action('a3', 'Print flyers', { dueDate: '2026-11-30' })])], place, notDone);
  const lines = agendaLines(items);
  assert.deepEqual(lines, ['Matters arising: Print flyers — Tunde (due 30 Nov)']);
  const agenda = appendToAgenda('Opening\nReports', lines);
  assert.equal(agenda, 'Opening\nReports\nMatters arising: Print flyers — Tunde (due 30 Nov)');
  assert.equal(appendToAgenda(agenda, lines), agenda, 'adding twice changes nothing');
  assert.equal(appendToAgenda('', lines), lines[0]);
});
test('templates fill empty fields only, for their own kind', () => {
  const board = RECORD_TEMPLATES.find((template) => template.id === 'board');
  const filled = applyTemplate({ ...emptyContent(), title: 'Board' }, board);
  assert.match(filled.agenda, /^Opening and apologies\nConfirmation of the last minutes\nMatters arising/);
  assert.equal(filled.title, 'Board');
  const kept = applyTemplate({ ...emptyContent(), agenda: 'My own agenda' }, board);
  assert.equal(kept.agenda, 'My own agenda');
  assert.ok(RECORD_TEMPLATES.some((template) => template.type === 'event') && RECORD_TEMPLATES.some((template) => template.type === 'meeting'));
});
test('drafts are kept per person, workspace and record, and only when they hold work', () => {
  assert.equal(draftKey('u1', 'org', null), 'minutes-draft:v1:u1:org:new');
  assert.equal(draftKey('u1', 'org', 'r9'), 'minutes-draft:v1:u1:org:r9');
  assert.equal(hasWork(emptyContent()), false);
  assert.equal(hasWork({ ...emptyContent(), discussion: 'Notes' }), true);
  assert.equal(hasWork({ ...emptyContent(), actions: [action('a', ' ')] }), false);
  const now = Date.parse('2026-11-26T12:00:00Z');
  assert.equal(keptAgo('2026-11-26T11:59:40Z', now), 'just now');
  assert.equal(keptAgo('2026-11-26T11:55:00Z', now), '5 minutes ago');
  assert.equal(keptAgo('2026-11-26T09:00:00Z', now), '3 hours ago');
});
