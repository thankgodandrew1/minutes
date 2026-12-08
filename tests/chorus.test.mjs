import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseChorus,
  chorusRevealed,
  summarizeChorus,
} from '../src/lib/minutes/chorus.ts';

test('blind chorus accepts bounded independent and expected-group estimates', () => {
  assert.deepEqual(
    parseChorus({
      probability: 70,
      expectedGroupProbability: 40,
      signal: '  Funding may change.  ',
    }),
    {
      probability: 70,
      expectedGroupProbability: 40,
      signal: 'Funding may change.',
    }
  );
  for (const bad of [0, 100, 50.5, NaN])
    assert.throws(
      () => parseChorus({ probability: bad, expectedGroupProbability: 50 }),
      /own chance/
    );
  assert.throws(
    () => parseChorus({ probability: 50, expectedGroupProbability: 101 }),
    /group average/
  );
  assert.throws(
    () =>
      parseChorus({
        probability: 50,
        expectedGroupProbability: 50,
        signal: 'x'.repeat(501),
      }),
    /500/
  );
});

test('chorus stays blind until review or settlement', () => {
  assert.equal(chorusRevealed('2027-01-01', 'open', '2026-11-27'), false);
  assert.equal(chorusRevealed('2026-11-27', 'open', '2026-11-27'), true);
  assert.equal(chorusRevealed('2027-01-01', 'resolved', '2026-11-27'), true);
});

test('chorus reports private belief, expected consensus gap and group score', () => {
  const entries = [
    { probability: 70, expectedGroupProbability: 50, signal: 'Capacity' },
    { probability: 30, expectedGroupProbability: 60, signal: '' },
  ];
  const summary = summarizeChorus(entries, 'yes');
  assert.equal(summary.count, 2);
  assert.equal(summary.mean, 50);
  assert.equal(summary.expectedMean, 55);
  assert.equal(summary.gap, -5);
  assert.equal(summary.median, 50);
  assert.equal(summary.groupBrier, 0.25);
  assert.deepEqual(
    summary.voices.map((voice) => voice.probability),
    [30, 70]
  );
  assert.equal(summarizeChorus([], 'yes'), null);
});
