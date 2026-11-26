import mongoose, { type ClientSession } from 'mongoose';
import WorkspaceModel from '@/models/MinutesWorkspace';
import { canCreate, membership } from './permissions';
import { HttpError } from './server';
import type { Member, Workspace } from './types';

/**
 * A branch/subspace record or goal must be created in the same transaction as a
 * write to the workspace document. Deletion writes that document too: whichever
 * operation loses the race retries against the current space structure.
 */
export async function createInSpace<T>(
  workspaceId: string,
  userId: string,
  branchId: string | null,
  subspaceId: string | null,
  create: (session: ClientSession, workspace: Workspace, member: Member) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  let result: T | undefined;
  try {
    await session.withTransaction(async () => {
      const workspace = (await WorkspaceModel.findOne({ id: workspaceId, 'members.userId': userId })
        .session(session).lean()) as unknown as Workspace | null;
      if (!workspace) throw new HttpError(404, 'Workspace not found.');
      const member = membership(workspace, userId)!;
      if (branchId && (workspace.kind !== 'organization' || !workspace.branches.some((branch) => branch.id === branchId)))
        throw new HttpError(409, 'This branch no longer exists. Reload and choose another space.');
      if (subspaceId && (workspace.kind !== 'group' || !workspace.subspaces?.some((space) => space.id === subspaceId)))
        throw new HttpError(409, 'This subspace no longer exists. Reload and choose another space.');
      if (!canCreate(member, branchId, subspaceId))
        throw new HttpError(403, 'You can no longer create content in this space.');
      // Use the collection write directly: Next.js can keep an older cached Mongoose
      // model during development, which would strip this newly added internal field.
      const locked = await WorkspaceModel.collection.updateOne(
        { id: workspaceId, 'members.userId': userId,
          ...(branchId ? { 'branches.id': branchId } : {}),
          ...(subspaceId ? { 'subspaces.id': subspaceId } : {}) },
        { $inc: { spaceWriteRevision: 1 } },
        { session }
      );
      if (locked.modifiedCount !== 1)
        throw new HttpError(409, 'The space changed. Reload and try again.');
      result = await create(session, workspace, member);
    });
    if (result === undefined) throw new Error('Scoped creation did not commit.');
    return result;
  } finally {
    await session.endSession();
  }
}
