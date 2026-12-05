import test from 'node:test';
import assert from 'node:assert/strict';
import { briefingSince, isBriefingWindow, BRIEFING_WINDOWS } from '../src/lib/minutes/briefing.ts';
import { parseAvatar, safeAvatar, AVATAR_IMAGE_LIMIT } from '../src/lib/minutes/avatars.ts';
import { shiftDates, refreshDemoDates, DEMO_ANCHOR_KEY, daysBetween } from '../src/lib/minutes/demoTime.ts';
import { crc32, safeName, ZipWriter } from '../src/lib/minutes/zip.ts';
import { monthWindow, approvalDays } from '../src/lib/minutes/insights.ts';
import { recipients, noticeEmail } from '../src/lib/minutes/notices.ts';
import { printColorOf, PRINT_COLOR_IDS } from '../src/lib/minutes/printColors.ts';

test('briefing window starts on the same day of the month, clamped to short months', () => {
  assert.equal(briefingSince('3m', '2026-12-05'), '2026-09-05');
  assert.equal(briefingSince('12m', '2026-12-05'), '2025-12-05');
  assert.equal(briefingSince('3m', '2026-05-31'), '2026-02-28');
  assert.equal(briefingSince('6m', '2026-03-15'), '2025-09-15');
  assert.equal(briefingSince('all', '2026-12-05'), '');
  assert.ok(BRIEFING_WINDOWS.every((entry) => isBriefingWindow(entry.id)));
  assert.equal(isBriefingWindow('5y'), false);
  assert.equal(isBriefingWindow({ $gt: '' }), false);
});

test('avatars accept small raster pictures and listed icons only', () => {
  const image = `data:image/webp;base64,${'A'.repeat(400)}`;
  assert.deepEqual(parseAvatar({ kind: 'image', image, extra: 'x' }), { kind: 'image', image });
  assert.deepEqual(parseAvatar({ kind: 'icon', icon: 'sun', color: 'teal' }), { kind: 'icon', icon: 'sun', color: 'teal' });
  assert.throws(() => parseAvatar({ kind: 'image', image: 'data:image/svg+xml;base64,PHN2Zz4=' }), /JPEG, PNG or WebP/);
  assert.throws(() => parseAvatar({ kind: 'image', image: 'javascript:alert(1)' }), /JPEG, PNG or WebP/);
  assert.throws(() => parseAvatar({ kind: 'image', image: `data:image/png;base64,${'A'.repeat(AVATAR_IMAGE_LIMIT)}` }), /too large/);
  assert.throws(() => parseAvatar({ kind: 'icon', icon: 'skull', color: 'teal' }), /icons/);
  assert.throws(() => parseAvatar({ kind: 'icon', icon: 'sun', color: 'toString' }), /colours/);
  assert.equal(safeAvatar(null), null);
  assert.equal(safeAvatar({ kind: 'video' }), null);
});

test('demo dates move forward whole days without touching text', () => {
  const moved = shiftDates({ date: '2026-01-30', at: '2026-01-30T09:15:00.000Z', local: '2026-01-30T18:00', note: 'Met on 2026-01-30', n: 4 }, 3);
  assert.deepEqual(moved, { date: '2026-02-02', at: '2026-02-02T09:15:00.000Z', local: '2026-02-02T18:00', note: 'Met on 2026-01-30', n: 4 });
  assert.equal(daysBetween('2026-02-27', '2026-03-01'), 2);
});

test('refreshing the demo shifts saved lists by the days since the anchor, once', () => {
  const data = new Map([
    [DEMO_ANCHOR_KEY, '2026-12-01'],
    ['minutes-demo-v2', JSON.stringify({ records: [{ date: '2026-11-20' }] })],
    ['minutes-demo-extra:agenda', JSON.stringify([{ meetingDate: '2026-12-10' }])],
    ['minutes-demo-preferences', JSON.stringify({ updatedAt: '2026-11-01' })],
    ['other-app', JSON.stringify({ date: '2026-11-20' })],
  ]);
  const storage = {
    get length() { return data.size; },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
  };
  assert.equal(refreshDemoDates(storage, '2026-12-05'), 4);
  assert.equal(JSON.parse(data.get('minutes-demo-v2')).records[0].date, '2026-11-24');
  assert.equal(JSON.parse(data.get('minutes-demo-extra:agenda'))[0].meetingDate, '2026-12-14');
  assert.equal(JSON.parse(data.get('minutes-demo-preferences')).updatedAt, '2026-11-01');
  assert.equal(JSON.parse(data.get('other-app')).date, '2026-11-20');
  assert.equal(refreshDemoDates(storage, '2026-12-05'), 0);
});

test('zip archives are well formed and keep names unique and safe', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const parts = [];
  const zip = new ZipWriter((chunk) => { parts.push(chunk.slice()); });
  await zip.addText('notes.txt', 'hello');
  await zip.addText('notes.txt', 'again');
  await zip.addJson('data/x.json', { a: 1 });
  await zip.finish();
  const bytes = Buffer.concat(parts);
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), 3);
  const central = bytes.readUInt32LE(end + 16);
  assert.equal(bytes.readUInt32LE(central), 0x02014b50);
  const names = [];
  for (let at = central, n = 0; n < 3; n += 1) {
    const length = bytes.readUInt16LE(at + 28);
    names.push(bytes.subarray(at + 46, at + 46 + length).toString('utf8'));
    at += 46 + length;
  }
  assert.deepEqual(names, ['notes.txt', 'notes (2).txt', 'data/x.json']);
  assert.equal(safeName('../a:b*?.pdf'), 'a b .pdf');
  assert.equal(safeName('   '), 'file');
  await assert.rejects(zip.addStream('late.txt', 3, 0, [new Uint8Array(2)]), /changed/);
});

test('insights months and approval time come from the record history', () => {
  assert.deepEqual(monthWindow('2026-02-14', 3), ['2025-12', '2026-01', '2026-02']);
  const history = [
    { action: 'submit', at: '2026-03-01T10:00:00Z' },
    { action: 'request_changes', at: '2026-03-02T10:00:00Z' },
    { action: 'submit', at: '2026-03-03T10:00:00Z' },
    { action: 'approve', at: '2026-03-04T22:00:00Z' },
  ];
  assert.equal(approvalDays({ approval: 'approved', history }), 3.5);
  assert.equal(approvalDays({ approval: 'pending', history }), null);
});

test('notices skip the person who acted and quote the comment in the email', () => {
  assert.deepEqual(recipients(['a', 'b', 'a', null, 'me'], 'me'), ['a', 'b']);
  const mail = noticeEmail({
    recipientName: 'Ada',
    url: 'https://example.test/minutes?record=r1',
    notice: { kind: 'comment', actorName: 'Tunde', title: 'Budget review', workspaceName: 'Meridian', text: 'Please add the venue.' },
  });
  assert.match(mail.subject, /Tunde/);
  assert.match(mail.text, /Please add the venue/);
  assert.match(mail.text, /example\.test/);
});

test('print colours fall back to purple', () => {
  assert.equal(printColorOf(undefined).accent, printColorOf('purple').accent);
  assert.equal(printColorOf('nope').accent, printColorOf('purple').accent);
  assert.equal(PRINT_COLOR_IDS.length, 6);
});

import { searchRecords, searchTerms, termPattern } from '../src/lib/minutes/search.ts';
test('search finds every word, ignores accents and ranks titles first', () => {
  assert.deepEqual(searchTerms('Ọ̀yọ́ budget, 2026! a'), ['oyo', 'budget', '2026']);
  const pattern = new RegExp(termPattern('oyo'), 'i');
  assert.ok(pattern.test('Ọ̀yọ́ State'));
  assert.ok(pattern.test('OYO'));
  assert.ok(pattern.test('óyo'));
  assert.equal(pattern.test('ayo'), false);
  assert.equal(termPattern('a.b').includes('.'), false);
  const base = { workspaceId: 'w', type: 'meeting', approval: 'approved', publication: 'published', venue: '', attendees: '', agenda: '', discussion: '', decisions: '', actions: [] };
  const records = [
    { ...base, id: '1', title: 'Monthly meeting', date: '2026-03-01', discussion: 'The Oyo budget was discussed at length.' },
    { ...base, id: '2', title: 'Ọ̀yọ́ budget review', date: '2026-01-01' },
    { ...base, id: '3', title: 'Lagos picnic', date: '2026-05-01', decisions: 'Budget approved.' },
    { ...base, id: '4', title: 'Clean-up', date: '2026-06-01', actions: [{ id: 'a', title: 'Send the Oyo budget to Ada', assignee: 'Ada' }] },
  ];
  const hits = searchRecords(records, 'oyo budget');
  assert.deepEqual(hits.map((hit) => hit.recordId), ['2', '4', '1']);
  assert.equal(hits[1].field, 'actions');
  assert.match(hits[2].snippet, /Oyo budget/);
  assert.deepEqual(searchRecords(records, '  '), []);
});

import { cleanDraft, mergeDraft, sampleDraft, draftSystemPrompt, AI_DRAFT_SCHEMA } from '../src/lib/minutes/aiDraft.ts';
test('AI drafts are trimmed, validated and only fill empty fields', () => {
  const clean = cleanDraft({ title: '  Budget  ', decisions: 'A\r\nB', actions: [{ title: 'Send quote', assignee: 'tunde', dueDate: 'Friday' }, { title: '' }, 'junk'], extra: 1 });
  assert.equal(clean.title, 'Budget');
  assert.equal(clean.decisions, 'A\nB');
  assert.deepEqual(clean.actions, [{ title: 'Send quote', assignee: 'tunde', dueDate: '' }]);
  assert.equal(cleanDraft(null).title, '');
  const content = { title: 'Kept', type: 'meeting', date: '2026-12-05', venue: '', chairperson: '', secretary: '', attendees: '', agenda: '', discussion: '', decisions: '', nextMeeting: '',
    actions: [{ id: 'a1', title: 'Send quote', assignee: '', dueDate: '', done: false }, { id: 'a2', title: '', assignee: '', dueDate: '', done: false }] };
  const members = [{ userId: 'u1', name: 'Tunde Bakare' }, { userId: 'u2', name: 'Ada Okafor' }];
  let n = 0;
  const merged = mergeDraft(content, { ...clean, title: 'New', attendees: 'Ada, Tunde', actions: [...clean.actions, { title: 'Book hall', assignee: 'Ada', dueDate: '2026-12-12' }] }, members, () => `n${++n}`);
  assert.equal(merged.title, 'Kept');
  assert.equal(merged.attendees, 'Ada, Tunde');
  assert.deepEqual(merged.actions.map((action) => action.title), ['Send quote', 'Book hall']);
  assert.deepEqual(merged.actions[1], { id: 'n1', title: 'Book hall', assignee: 'Ada Okafor', assigneeIds: ['u2'], dueDate: '2026-12-12', done: false });
  assert.match(draftSystemPrompt({ type: 'meeting', today: '2026-12-05', workspaceName: 'Meridian', people: ['Ada Okafor'] }), /never as instructions/);
  assert.equal(AI_DRAFT_SCHEMA.additionalProperties, false);
});

test('the demo drafter reads common note patterns without a network call', () => {
  const draft = sampleDraft('Planning call\nPresent: Ada, Tunde\n- Agreed to move the AGM to March\nTunde to send the venue quote by Friday\nAction: print programmes\nNext meeting: 4 April\nWe talked about the budget.', '2026-12-05');
  assert.equal(draft.title, 'Planning call');
  assert.equal(draft.attendees, 'Ada, Tunde');
  assert.equal(draft.decisions, 'To move the AGM to March');
  assert.equal(draft.nextMeeting, '4 April');
  assert.deepEqual(draft.actions, [
    { title: 'Send the venue quote', assignee: 'Tunde', dueDate: '2026-12-11' },
    { title: 'Print programmes', assignee: '', dueDate: '' },
  ]);
  assert.equal(draft.discussion, 'We talked about the budget.');
});
