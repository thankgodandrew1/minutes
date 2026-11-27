// Server only: relocate a space's content and remove the space in one MongoDB transaction.
import mongoose from 'mongoose';
import RecordModel from '@/models/MinutesRecord';
import GoalModel from '@/models/MinutesGoal';
import ResolutionModel from '@/models/MinutesResolution';
import WorkspaceModel from '@/models/MinutesWorkspace';
import { HttpError } from './server';
import { isHeadquarters, membership } from './permissions';
import { historyEvent } from './workflow';
import { planSpaceDeletion, relocatedVisibility, SpaceError, withoutSpace, type SpaceKind } from './spaces';
import type { MinutesRecord, Workspace } from './types';

type DeleteSpaceOptions = {
  /** Internal test hook: a thrown error here must roll back all earlier writes. */
  afterContentMove?: () => void | Promise<void>;
};

export async function deleteSpace(
  workspace: Workspace,
  user: { id: string; name: string },
  kind: SpaceKind,
  body: Record<string, unknown>,
  options: DeleteSpaceOptions = {}
) {
  const session = await mongoose.startSession();
  let outcome: { deleted: string; moved: number; branchRevision?: number; subspaceRevision?: number } | undefined;
  try {
    await session.withTransaction(async () => {
      // Re-read in the transaction: access or structure may have changed since the
      // API loaded the workspace. Writing this document conflicts with concurrent edits.
      const current = (await WorkspaceModel.findOne({ id: workspace.id, 'members.userId': user.id })
        .session(session).lean()) as unknown as Workspace | null;
      if (!current) throw new HttpError(404, 'Workspace not found.');
      const actor = membership(current, user.id);
      if (!actor || !isHeadquarters(actor) ||
        (kind === 'branch' ? current.kind !== 'organization' : current.kind !== 'group'))
        throw new HttpError(403, 'Only headquarters can delete this space.');

      let plan: ReturnType<typeof planSpaceDeletion>;
      try {
        plan = planSpaceDeletion(current, kind, body.id, body.moveTo, body.confirmName);
      } catch (error) {
        if (error instanceof SpaceError) throw new HttpError(error.status, error.message);
        throw error;
      }
      const { space, destination } = plan;
      const revisionField = kind === 'branch' ? 'branchRevision' : 'subspaceRevision';
      const revision = (kind === 'branch' ? current.branchRevision : current.subspaceRevision) || 0;
      if (body[revisionField] !== undefined && body[revisionField] !== revision)
        throw new HttpError(409, 'The structure changed. Reload and try again.');
      const field = kind === 'branch' ? 'branchId' : 'subspaceId';
      const spaces = kind === 'branch' ? current.branches : current.subspaces || [];
      const destinationName = destination
        ? spaces.find((item) => item.id === destination)!.name
        : kind === 'branch' ? 'headquarters' : 'the whole group';
      const now = new Date().toISOString();

      // Lock and remove the structure first. Any later failure rolls it back together
      // with every record, goal, membership grant and invitation change.
      const changed = await WorkspaceModel.updateOne(
        {
          id: current.id,
          members: { $elemMatch: { userId: actor.userId, role: actor.role } },
          [kind === 'branch' ? 'branches.id' : 'subspaces.id']: space.id,
          ...(revision === 0
            ? { $or: [{ [revisionField]: 0 }, { [revisionField]: { $exists: false } }] }
            : { [revisionField]: revision }),
        },
        {
          $set: { members: current.members.map((person) => withoutSpace(person, kind, space.id)) },
          $pull: {
            [kind === 'branch' ? 'branches' : 'subspaces']: { id: space.id },
            invitations: kind === 'branch'
              ? { branchIds: space.id }
              : { 'subspaceGrants.subspaceId': space.id },
          },
          $inc: { [revisionField]: 1 },
        },
        { session, runValidators: true }
      );
      if (changed.modifiedCount !== 1)
        throw new HttpError(409, 'The structure changed. Reload and try again.');

      const records = (await RecordModel.find({ workspaceId: current.id, [field]: space.id })
        .session(session).lean()) as unknown as MinutesRecord[];
      for (const record of records) {
        const visibility = relocatedVisibility(record.visibility, kind, destination);
        const next = { ...record, [field]: destination, visibility };
        const moved = await RecordModel.updateOne(
          { id: record.id, workspaceId: current.id, [field]: space.id, revision: record.revision },
          {
            $set: { [field]: destination, visibility, updatedAt: now },
            $inc: { revision: 1 },
            $push: { history: historyEvent(next, user, `Moved to ${destinationName} when ${space.name} was deleted`, now) },
          },
          { session }
        );
        if (moved.modifiedCount !== 1)
          throw new HttpError(409, 'A record changed during deletion. Reload and try again.');
      }

      if (kind === 'branch') {
        await GoalModel.updateMany(
          { workspaceId: current.id, branchId: space.id },
          { $set: { branchId: destination, visibility: 'private', updatedAt: now }, $inc: { revision: 1 } },
          { session }
        );
      } else {
        await GoalModel.updateMany(
          { workspaceId: current.id, subspaceId: space.id, visibility: 'subspace' },
          { $set: { subspaceId: destination, visibility: 'private', updatedAt: now }, $inc: { revision: 1 } },
          { session }
        );
        await GoalModel.updateMany(
          { workspaceId: current.id, subspaceId: space.id },
          { $set: { subspaceId: destination, updatedAt: now }, $inc: { revision: 1 } },
          { session }
        );
      }

      // A deleted space no longer has an electorate. Preserve its votes for headquarters,
      // close any open motion without quorum, and keep the old space name for context.
      await ResolutionModel.updateMany(
        { workspaceId: current.id, [field]: space.id },
        [{ $set: { restrictedToHeadquarters: true, deletedSpaceName: space.name,
          status: { $cond: [{ $eq: ['$status', 'open'] }, 'closed', '$status'] },
          outcome: { $cond: [{ $eq: ['$status', 'open'] }, 'no_quorum', '$outcome'] },
          closedAt: { $cond: [{ $eq: ['$status', 'open'] }, now, '$closedAt'] },
          updatedAt: now, revision: { $add: ['$revision', 1] } } }],
        { session }
      );

      await options.afterContentMove?.();
      outcome = { deleted: space.id, moved: records.length, [revisionField]: revision + 1 };
    });
    if (!outcome) throw new Error('Space deletion did not commit.');
    return outcome;
  } finally {
    await session.endSession();
  }
}
