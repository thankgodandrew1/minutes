import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, collectCalendarEvents, escapeText, foldLine } from '../src/lib/minutes/calendar.ts';

const workspace = {
  id: 'org', name: 'Meridian', kind: 'organization', createdAt: '',
  branches: [{ id: 'lagos', name: 'Lagos', location: '', parentId: null }],
  members: [{ userId: 'me', name: 'Ada', email: '', role: 'member', branchIds: ['lagos'] }],
};
const member = workspace.members[0];
const record = (extra) => ({
  id: 'r1', workspaceId: 'org', branchId: 'lagos', subspaceId: null, authorId: 'x', authorName: 'X', visibility: 'branch',
  approval: 'approved', publication: 'published', createdAt: '', updatedAt: '', revision: 1, history: [],
  title: 'Lagos monthly meeting', type: 'meeting', date: '2026-11-17', venue: '', chairperson: '', secretary: '', attendees: '',
  agenda: '', discussion: '', decisions: '', nextMeeting: '2026-12-15',
  actions: [
    { id: 'a1', title: 'Book the hall', assignee: 'Ada', assigneeIds: ['me'], dueDate: '2026-12-01', done: false },
    { id: 'a2', title: 'Someone else’s task', assignee: 'Bo', assigneeIds: ['bo'], dueDate: '2026-12-02', done: false },
    { id: 'a3', title: 'Already done', assignee: 'Ada', assigneeIds: ['me'], dueDate: '2026-12-03', done: false },
    { id: 'a4', title: 'No date', assignee: 'Ada', assigneeIds: ['me'], dueDate: '', done: false },
  ],
  ...extra,
});
const base = {
  userId: 'me', origin: 'https://minutes.example', today: '2026-11-26', spaces: [{ workspace, member }],
  records: [record()], progress: [{ recordId: 'r1', actionId: 'a3', userId: 'me', done: true }], resolutions: [], goals: [],
};

test('the calendar holds my open, dated actions and the next meeting of each space', () => {
  const events = collectCalendarEvents(base);
  assert.deepEqual(events.map((event) => event.title), ['Due: Book the hall', 'Meeting: Meridian · Lagos']);
  assert.equal(events[0].url, 'https://minutes.example/?workspaceId=org&recordId=r1');
  assert.equal(events[1].date, '2026-12-15');
});
test('drafts, archived records and past next meetings stay out; the latest record sets the next meeting', () => {
  assert.deepEqual(collectCalendarEvents({ ...base, records: [record({ approval: 'pending' })] }).map((event) => event.category), ['Meeting']);
  assert.deepEqual(collectCalendarEvents({ ...base, records: [record({ publication: 'archived' })] }), []);
  assert.deepEqual(collectCalendarEvents({ ...base, records: [record({ nextMeeting: '2026-11-20', actions: [] })] }), []);
  const older = record({ id: 'r0', date: '2026-10-01', nextMeeting: '2026-12-01', actions: [] });
  const meetings = collectCalendarEvents({ ...base, records: [older, record({ actions: [] })] });
  assert.deepEqual(meetings.map((event) => event.date), ['2026-12-15']);
});
test('votes appear only while I can vote; goals only when they are mine', () => {
  const vote = { id: 'v1', workspaceId: 'org', title: 'Saturdays', status: 'open', canVote: true, myChoice: null, closesAt: '2026-11-30T17:00:00.000Z' };
  const goal = { id: 'g1', workspaceId: 'org', title: 'Reach 500 families', status: 'active', targetDate: '2027-03-31', creatorId: 'other',
    milestones: [{ id: 'm1', title: 'One', assigneeIds: ['me'], done: true }, { id: 'm2', title: 'Two', assigneeIds: [], done: false }] };
  const events = collectCalendarEvents({ ...base, records: [], resolutions: [vote, { ...vote, id: 'v2', canVote: false }], goals: [goal, { ...goal, id: 'g2', milestones: [] }] });
  assert.deepEqual(events.map((event) => event.uid), ['vote-v1', 'goal-g1']);
  assert.match(events[0].description, /18:00 \(Lagos time\)/);
  assert.equal(events[0].title, 'Vote needed: Saturdays');
  assert.equal(events[1].description, '1 of 2 milestones still open (Meridian).');
});
test('the file follows RFC 5545: escaped text, CRLF lines folded at 75 octets, all-day dates', () => {
  assert.equal(escapeText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  const long = `SUMMARY:${'Ọ̀'.repeat(40)}`;
  const folded = foldLine(long);
  for (const line of folded.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(folded.split('\r\n').map((line, i) => (i ? line.slice(1) : line)).join(''), long);
  const text = buildCalendar('Minutes — Ada', collectCalendarEvents(base), new Date('2026-11-26T10:00:00Z'));
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(text), 'every line ends with CRLF');
  assert.match(text, /DTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261202/);
  assert.match(text, /DTSTAMP:20261126T100000Z/);
  assert.match(text, /UID:action-r1-a1@minutes/);
  assert.match(text, /X-WR-CALNAME:Minutes — Ada/);
});
