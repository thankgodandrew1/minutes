import type { NextApiRequest, NextApiResponse } from 'next';
import AvatarModel from '@/models/MinutesAvatar';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { workspaceForMember } from '@/lib/minutes/spaces';
import { parseAvatar, safeAvatar, type Avatar } from '@/lib/minutes/avatars';

type Stored = { userId: string; kind: string; image?: string; icon?: string; color?: string };
const toMap = (rows: Stored[]) =>
  Object.fromEntries(rows.flatMap((row) => {
    const avatar = safeAvatar(row);
    return avatar ? [[row.userId, avatar]] : [];
  })) as Record<string, Avatar>;

/**
 * GET: the pictures of the people you can see in a workspace (only yours without a workspace).
 * PUT: set your own picture or icon. DELETE: go back to initials.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method === 'GET') {
      let ids = [user.id];
      if (req.query.workspaceId !== undefined) {
        const { workspace } = await scopedWorkspace(req.query.workspaceId, user.id);
        // A branch member sees only the people their branch can see, so only their pictures are sent.
        ids = Array.from(new Set([user.id, ...workspaceForMember(workspace, user.id).members.map((member) => member.userId)]));
      }
      const rows = (await AvatarModel.find({ userId: { $in: ids } }).select('userId kind image icon color -_id').lean()) as unknown as Stored[];
      res.setHeader('Cache-Control', 'private, max-age=120');
      return res.json({ avatars: toMap(rows) });
    }
    if (req.method === 'PUT') {
      let avatar: Avatar;
      try {
        avatar = parseAvatar(req.body?.avatar);
      } catch (error) {
        throw new HttpError(400, error instanceof Error ? error.message : 'Choose a picture or an icon.');
      }
      const fields = avatar.kind === 'image' ? { kind: 'image', image: avatar.image } : { kind: 'icon', icon: avatar.icon, color: avatar.color };
      const unset = avatar.kind === 'image' ? { icon: 1, color: 1 } : { image: 1 };
      await AvatarModel.updateOne(
        { userId: user.id },
        { $set: { ...fields, updatedAt: new Date().toISOString() }, $unset: unset },
        { upsert: true, runValidators: true }
      );
      return res.json({ avatar });
    }
    if (req.method === 'DELETE') {
      await AvatarModel.deleteOne({ userId: user.id });
      return res.json({ ok: true });
    }
    return methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
  } catch (error) {
    return apiError(res, error);
  }
}
