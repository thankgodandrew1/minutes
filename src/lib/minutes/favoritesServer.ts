// Server only: like counts for memories and quotes, named only within what the viewer can see.
import FavoriteModel from '@/models/MinutesFavorite';
import {
  summarizeLikes,
  type FavoriteKind,
  type LikeSummary,
} from './favorites';
import { workspaceForMember } from './spaces';
import type { Workspace } from './types';

export async function likeSummaries(
  kind: FavoriteKind,
  items: { id: string; workspaceId: string }[],
  viewerId: string,
  workspaces: Map<string, Workspace>
): Promise<Map<string, LikeSummary>> {
  const result = new Map<string, LikeSummary>();
  if (!items.length) return result;
  const rows = (await FavoriteModel.find({
    kind,
    itemId: { $in: items.map((item) => item.id) },
  })
    .select('itemId userId -_id')
    .lean()) as unknown as { itemId: string; userId: string }[];
  const visibleBySpace = new Map<
    string,
    ReturnType<typeof workspaceForMember>['members']
  >();
  for (const item of items) {
    const space = workspaces.get(item.workspaceId);
    if (!space) continue;
    if (!visibleBySpace.has(space.id))
      visibleBySpace.set(space.id, workspaceForMember(space, viewerId).members);
    result.set(
      item.id,
      summarizeLikes(
        rows.filter((row) => row.itemId === item.id),
        viewerId,
        visibleBySpace.get(space.id)!
      )
    );
  }
  return result;
}
