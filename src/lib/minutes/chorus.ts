import { brierScore, type FutureOutcome } from './futureWitness';

/** One independent, locked estimate for a Future Witness. */
export interface ChorusEntry {
  id: string;
  workspaceId: string;
  witnessId: string;
  userId: string;
  probability: number;
  expectedGroupProbability: number;
  signal: string;
  createdAt: string;
}

export class ChorusError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
  }
}

export function parseChorus(input: Record<string, unknown>) {
  const probability = Number(input.probability);
  const expectedGroupProbability = Number(input.expectedGroupProbability);
  const signal = typeof input.signal === 'string' ? input.signal.trim() : '';
  if (!Number.isInteger(probability) || probability < 1 || probability > 99)
    throw new ChorusError(400, 'Choose your own chance from 1% to 99%.');
  if (
    !Number.isInteger(expectedGroupProbability) ||
    expectedGroupProbability < 1 ||
    expectedGroupProbability > 99
  )
    throw new ChorusError(400, 'Estimate the group average from 1% to 99%.');
  if (signal.length > 500)
    throw new ChorusError(400, 'The signal must be 500 characters or fewer.');
  return { probability, expectedGroupProbability, signal };
}

export function chorusRevealed(
  reviewAt: string,
  status: string,
  today: string
) {
  return status !== 'open' || reviewAt <= today;
}

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** Descriptive measures; the gap is private belief minus expected group belief. */
export function summarizeChorus(
  entries: Pick<
    ChorusEntry,
    'probability' | 'expectedGroupProbability' | 'signal'
  >[],
  outcome: FutureOutcome | null
) {
  if (!entries.length) return null;
  const probabilities = entries
    .map((entry) => entry.probability)
    .sort((a, b) => a - b);
  const count = probabilities.length;
  const mean = oneDecimal(
    probabilities.reduce((sum, value) => sum + value, 0) / count
  );
  const expectedMean = oneDecimal(
    entries.reduce((sum, entry) => sum + entry.expectedGroupProbability, 0) /
      count
  );
  const middle = Math.floor(count / 2);
  const median =
    count % 2
      ? probabilities[middle]
      : oneDecimal((probabilities[middle - 1] + probabilities[middle]) / 2);
  return {
    count,
    mean,
    expectedMean,
    gap: oneDecimal(mean - expectedMean),
    median,
    low: probabilities[0],
    high: probabilities[count - 1],
    groupBrier: brierScore(mean, outcome),
    // No user IDs or submission times leave the API.
    voices: entries
      .map(({ probability, expectedGroupProbability, signal }) => ({
        probability,
        expectedGroupProbability,
        signal,
      }))
      .sort((a, b) => a.probability - b.probability),
  };
}
