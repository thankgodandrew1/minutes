import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAlbums } from '../src/lib/minutes/albums.ts';
import { kindOf, RECORD_KINDS } from '../src/lib/minutes/recordKinds.ts';

const media = (id, recordId, createdAt, workspaceId = 'org') => ({
  id,
  workspaceId,
  workspaceName: workspaceId === 'org' ? 'Meridian' : 'Family',
  recordId,
  recordTitle: `Record ${recordId}`,
  recordDate: '2026-11-20',
  createdAt,
});
const doc = (id, recordId, createdAt, workspaceId = 'org') => ({ id, workspaceId, recordId, createdAt });

test('files attached to one record form one album, in the order they were attached', () => {
  const albums = buildAlbums([
    media('video', 'outreach', '2026-11-20T10:00:03Z'),
    media('photo-2', 'outreach', '2026-11-20T10:00:02Z'),
    media('agm-photo', 'agm', '2026-11-14T10:00:00Z'),
    media('photo-1', 'outreach', '2026-11-20T10:00:01Z'),
  ]);
  assert.deepEqual(albums.map((album) => album.key), ['org:outreach', 'org:agm']);
  assert.deepEqual(albums[0].media.map((item) => item.id), ['photo-1', 'photo-2', 'video']);
  assert.equal(albums[1].media.length, 1);
});
test('documents join their record album after its photos, and never form an album alone', () => {
  const albums = buildAlbums(
    [media('photo', 'outreach', '2026-11-20T10:00:01Z')],
    [
      doc('report', 'outreach', '2026-11-20T10:00:09Z'),
      doc('programme', 'outreach', '2026-11-20T10:00:05Z'),
      doc('orphan', 'no-shared-media', '2026-11-20T10:00:00Z'),
    ]
  );
  assert.equal(albums.length, 1);
  assert.deepEqual(albums[0].documents.map((item) => item.id), ['programme', 'report']);
  assert.equal(JSON.stringify(albums).includes('orphan'), false);
});
test('the same record id in two workspaces gives two albums', () => {
  const albums = buildAlbums(
    [media('a', 'r1', '1', 'org'), media('b', 'r1', '2', 'family')],
    [doc('d', 'r1', '3', 'family')]
  );
  assert.equal(albums.length, 2);
  assert.equal(albums.find((album) => album.workspaceId === 'org').documents.length, 0);
  assert.equal(albums.find((album) => album.workspaceId === 'family').documents.length, 1);
});
test('event records use their own words; anything else reads as meeting minutes', () => {
  assert.equal(kindOf('event').discussion, 'What happened');
  assert.equal(kindOf('event').nextMeeting, null);
  assert.equal(kindOf('meeting').nextMeeting, 'Next meeting');
  assert.equal(kindOf(undefined), RECORD_KINDS.meeting);
  for (const kind of Object.values(RECORD_KINDS))
    for (const [key, value] of Object.entries(kind))
      if (key !== 'nextMeeting') assert.ok(typeof value === 'string' && value.trim(), `${kind.noun}.${key} is empty`);
});

test('on this day finds albums from around today in earlier years, across the new year', async () => {
  const { onThisDay } = await import('../src/lib/minutes/albums.ts');
  const albums = [
    { key: 'exact', recordDate: '2025-11-26' },
    { key: 'two-years', recordDate: '2024-11-27' },
    { key: 'this-year', recordDate: '2026-11-26' },
    { key: 'far', recordDate: '2025-10-01' },
  ];
  const found = onThisDay(albums, '2026-11-26');
  assert.deepEqual(found.map((entry) => [entry.album.key, entry.distance, entry.yearsAgo]), [['exact', 0, 1], ['two-years', 1, 2]]);
  const wrap = onThisDay([{ key: 'nye', recordDate: '2025-12-30' }], '2027-01-01');
  assert.deepEqual(wrap.map((entry) => [entry.album.key, entry.distance, entry.yearsAgo]), [['nye', 2, 1]], '30 Dec 2025 is about a year before 1 Jan 2027');
});
