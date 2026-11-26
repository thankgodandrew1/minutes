import { canCreate, canRead } from './permissions';
import { contentOf } from './types';
import type { Member, MinutesRecord } from './types';

/** A correction is a new record in the same space, never an edit to the approved source. */
export function canProposeCorrection(source: MinutesRecord, member: Member) {
  return source.approval === 'approved' && source.publication === 'published' &&
    canRead(source, member) && canCreate(member, source.branchId, source.subspaceId);
}

/** A reason alone cannot turn an unchanged copy into a purported correction. */
export function hasSubstantiveCorrection(source: MinutesRecord, revision: MinutesRecord) {
  const before = contentOf(source);
  const after = contentOf(revision);
  return (Object.keys(before) as (keyof typeof before)[])
    .filter((key) => key !== 'actions')
    .some((key) => before[key] !== after[key]);
}

/** Publishing to the same audience keeps the original and correction mutually discoverable. */
export function hasMatchingCorrectionAudience(source: MinutesRecord, revision: MinutesRecord) {
  return source.workspaceId === revision.workspaceId &&
    source.branchId === revision.branchId &&
    (source.subspaceId || null) === (revision.subspaceId || null) &&
    source.visibility === revision.visibility;
}

export interface CorrectionLink {
  id: string;
  title: string;
  createdAt: string;
  isCorrection: boolean;
  approval: MinutesRecord['approval'];
  publication: MinutesRecord['publication'];
  visibility: MinutesRecord['visibility'];
  correctionReason: string;
}

export function correctionLink(record: MinutesRecord): CorrectionLink {
  return {
    id: record.id,
    title: record.title,
    createdAt: record.createdAt,
    isCorrection: !!record.correctionOfId,
    approval: record.approval,
    publication: record.publication,
    visibility: record.visibility,
    correctionReason: record.correctionReason || '',
  };
}
