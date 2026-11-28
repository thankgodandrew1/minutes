import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBridge,
  bridgeVisible,
  bridgeResultAllowed,
} from '../src/lib/minutes/timeBridge.ts';

const date = '2027-05-01';
const now = new Date('2026-11-28T12:00:00Z');
const input = {
  kind: 'tripwire',
  heading: 'If the archive misses its first review',
  body: 'Bring the delay to the next meeting and assign a new owner.',
  reviewAt: date,
};

test('Time Bridge locks a specific future-dated statement', () => {
  assert.deepEqual(parseBridge(input, now), input);
  assert.throws(() => parseBridge({ ...input, kind: 'unknown' }, now), /type/);
  assert.throws(
    () => parseBridge({ ...input, heading: 'Too short' }, now),
    /heading/
  );
  assert.throws(
    () => parseBridge({ ...input, body: 'Too short' }, now),
    /intent/
  );
  assert.throws(
    () => parseBridge({ ...input, reviewAt: '2026-02-31' }, now),
    /date/
  );
  assert.throws(
    () => parseBridge({ ...input, reviewAt: '2026-11-28' }, now),
    /date/
  );
});

test('letters unlock for future source readers; the writer can read early', () => {
  const letter = { kind: 'letter', reviewAt: date, createdById: 'writer' };
  assert.equal(bridgeVisible(letter, 'reader', '2026-11-28'), false);
  assert.equal(bridgeVisible(letter, 'writer', '2026-11-28'), true);
  assert.equal(bridgeVisible(letter, 'headquarters', '2026-11-28', true), true);
  assert.equal(bridgeVisible(letter, 'reader', date), true);
  assert.equal(
    bridgeVisible({ ...letter, kind: 'tripwire' }, 'reader', '2026-11-28'),
    true
  );
});

test('tripwires and alternatives have distinct evidence outcomes', () => {
  assert.equal(bridgeResultAllowed('tripwire', 'triggered'), true);
  assert.equal(bridgeResultAllowed('tripwire', 'dismissed'), true);
  assert.equal(bridgeResultAllowed('tripwire', 'revisited'), false);
  assert.equal(bridgeResultAllowed('alternative', 'revisited'), true);
  assert.equal(bridgeResultAllowed('alternative', 'retired'), true);
  assert.equal(bridgeResultAllowed('alternative', 'triggered'), false);
  assert.equal(bridgeResultAllowed('letter', 'triggered'), false);
});
