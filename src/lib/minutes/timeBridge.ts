export type BridgeKind = 'tripwire' | 'alternative' | 'letter';
export type BridgeStatus =
  'open' | 'triggered' | 'dismissed' | 'revisited' | 'retired';

export interface TimeBridgeArtifact {
  id: string;
  workspaceId: string;
  sourceRecordId: string;
  kind: BridgeKind;
  heading: string;
  body: string;
  reviewAt: string;
  createdAt: string;
  createdById: string;
  createdByName: string;
  status: BridgeStatus;
  evidenceRecordId: string | null;
  resolutionNote: string;
  resolvedAt: string | null;
  resolvedById: string | null;
  resolvedByName: string | null;
}

export class BridgeError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
  }
}

const kinds: BridgeKind[] = ['tripwire', 'alternative', 'letter'];
export function parseBridge(input: Record<string, unknown>, now: Date) {
  const kind = input.kind as BridgeKind;
  const heading = typeof input.heading === 'string' ? input.heading.trim() : '';
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  const reviewAt = typeof input.reviewAt === 'string' ? input.reviewAt : '';
  const due = new Date(`${reviewAt}T23:59:59.999Z`);
  if (!kinds.includes(kind))
    throw new BridgeError(400, 'Choose a Time Bridge type.');
  if (heading.length < 12 || heading.length > 300)
    throw new BridgeError(
      400,
      'Write a specific heading of 12–300 characters.'
    );
  if (body.length < 20 || body.length > 3000)
    throw new BridgeError(400, 'Explain the intent in 20–3000 characters.');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(reviewAt) ||
    Number.isNaN(due.getTime()) ||
    due.toISOString().slice(0, 10) !== reviewAt ||
    due.getTime() < now.getTime() + 86400000 ||
    due.getTime() > now.getTime() + 20 * 366 * 86400000
  )
    throw new BridgeError(
      400,
      'Choose a date at least one day away and within twenty years.'
    );
  return { kind, heading, body, reviewAt };
}

export function bridgeVisible(
  artifact: Pick<TimeBridgeArtifact, 'kind' | 'reviewAt' | 'createdById'>,
  userId: string,
  today: string,
  headquartersOversight = false
) {
  return (
    artifact.kind !== 'letter' ||
    artifact.createdById === userId ||
    headquartersOversight ||
    artifact.reviewAt <= today
  );
}

export function bridgeResultAllowed(
  kind: BridgeKind,
  result: string
): result is BridgeStatus {
  return kind === 'tripwire'
    ? ['triggered', 'dismissed'].includes(result)
    : kind === 'alternative'
      ? ['revisited', 'retired'].includes(result)
      : false;
}
