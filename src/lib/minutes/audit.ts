import { randomUUID } from 'crypto';
import AuditModel from '@/models/MinutesAudit';
import type { ActivityEntry } from './activity';

/**
 * Writes one entry to the activity log. Logging never blocks or undoes the action it describes:
 * a failed write is reported to the server log by type only.
 */
export async function recordAudit(
  workspace: { id: string },
  actor: { id: string; name: string },
  entry: Pick<ActivityEntry, 'action' | 'summary' | 'targetType'> & Partial<Pick<ActivityEntry, 'targetId' | 'branchId' | 'subspaceId'>>
) {
  try {
    await AuditModel.create({
      id: randomUUID(),
      workspaceId: workspace.id,
      at: new Date().toISOString(),
      actorId: actor.id,
      actorName: actor.name,
      targetId: null,
      branchId: null,
      subspaceId: null,
      ...entry,
    });
  } catch (error) {
    console.error('Minutes audit write failed:', error instanceof Error ? error.name : 'Unknown error');
  }
}
