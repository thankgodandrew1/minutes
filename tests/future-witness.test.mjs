import test from 'node:test';
import assert from 'node:assert/strict';
import {
  brierScore,
  calibration,
  parseWitness,
  WitnessError,
} from '../src/lib/minutes/futureWitness.ts';

const now = new Date('2026-11-27T10:00:00.000Z');
const valid = {
  question: 'Will the archive be catalogued by June?',
  probability: 70,
  reviewAt: '2027-06-01',
  successCriteria:
    'A later approved record confirms the catalogue is complete.',
  reasoning: 'The team has budget and volunteers.',
  alternative: 'The volunteers may be unavailable.',
};

test('a future test requires a testable dated question and explicit success evidence', () => {
  assert.equal(parseWitness(valid, now).probability, 70);
  assert.throws(
    () => parseWitness({ ...valid, question: 'It will happen' }, now),
    WitnessError
  );
  assert.throws(
    () => parseWitness({ ...valid, successCriteria: 'yes' }, now),
    WitnessError
  );
  assert.throws(
    () => parseWitness({ ...valid, probability: 100 }, now),
    WitnessError
  );
  assert.throws(
    () => parseWitness({ ...valid, probability: 70.5 }, now),
    WitnessError
  );
  assert.throws(
    () => parseWitness({ ...valid, reviewAt: '2026-11-27' }, now),
    WitnessError
  );
  assert.throws(
    () => parseWitness({ ...valid, reviewAt: '2027-02-30' }, now),
    WitnessError
  );
});

test('binary outcomes have Brier scores; indeterminate outcomes are excluded from calibration', () => {
  assert.equal(brierScore(70, 'yes'), 0.09);
  assert.equal(brierScore(70, 'no'), 0.49);
  assert.equal(brierScore(70, 'indeterminate'), null);
  assert.deepEqual(
    calibration([
      { probability: 70, outcome: 'yes' },
      { probability: 70, outcome: 'no' },
      { probability: 40, outcome: 'indeterminate' },
    ]),
    { count: 2, meanBrier: 0.29 }
  );
});
