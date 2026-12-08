/** A prospective, falsifiable claim attached to a source record. The claim never changes after creation. */
export type FutureOutcome = 'yes' | 'no' | 'indeterminate';
export interface FutureWitness {
  id: string;
  workspaceId: string;
  sourceRecordId: string;
  question: string;
  probability: number;
  reviewAt: string;
  successCriteria: string;
  reasoning: string;
  alternative: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  status: 'open' | 'resolved' | 'indeterminate';
  outcome: FutureOutcome | null;
  evidenceRecordId: string | null;
  resolutionNote: string;
  resolvedById: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
}
export class WitnessError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
  }
}
export function parseWitness(input: Record<string, unknown>, now: Date) {
  const question =
    typeof input.question === 'string' ? input.question.trim() : '';
  const successCriteria =
    typeof input.successCriteria === 'string'
      ? input.successCriteria.trim()
      : '';
  const reasoning =
    typeof input.reasoning === 'string' ? input.reasoning.trim() : '';
  const alternative =
    typeof input.alternative === 'string' ? input.alternative.trim() : '';
  const probability = Number(input.probability);
  const reviewAt = typeof input.reviewAt === 'string' ? input.reviewAt : '';
  const due = new Date(`${reviewAt}T23:59:59.999Z`);
  if (question.length < 12 || question.length > 300 || !question.endsWith('?'))
    throw new WitnessError(
      400,
      'Write a clear yes-or-no question ending with a question mark (12–300 characters).'
    );
  if (successCriteria.length < 12 || successCriteria.length > 1200)
    throw new WitnessError(
      400,
      'Say exactly what evidence would count as yes (12–1200 characters).'
    );
  if (reasoning.length > 2000 || alternative.length > 1200)
    throw new WitnessError(400, 'Reasoning or alternative is too long.');
  if (!Number.isInteger(probability) || probability < 1 || probability > 99)
    throw new WitnessError(400, 'Choose a probability from 1% to 99%.');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(reviewAt) ||
    Number.isNaN(due.getTime()) ||
    due.toISOString().slice(0, 10) !== reviewAt ||
    due.getTime() < now.getTime() + 86400000 ||
    due.getTime() > now.getTime() + 10 * 366 * 86400000
  )
    throw new WitnessError(
      400,
      'Review date must be at least one day away and within ten years.'
    );
  return {
    question,
    successCriteria,
    reasoning,
    alternative,
    probability,
    reviewAt,
  };
}
/** Binary Brier score: 0 is best. Indeterminate claims are not scored. */
export function brierScore(probability: number, outcome: FutureOutcome | null) {
  if (outcome !== 'yes' && outcome !== 'no') return null;
  const p = probability / 100;
  return Math.round((p - (outcome === 'yes' ? 1 : 0)) ** 2 * 10000) / 10000;
}
export function calibration(
  witnesses: Pick<FutureWitness, 'probability' | 'outcome'>[]
) {
  const scores = witnesses
    .map((item) => brierScore(item.probability, item.outcome))
    .filter((value): value is number => value !== null);
  return {
    count: scores.length,
    meanBrier: scores.length
      ? Math.round(
          (scores.reduce((sum, value) => sum + value, 0) / scores.length) *
            10000
        ) / 10000
      : null,
  };
}
