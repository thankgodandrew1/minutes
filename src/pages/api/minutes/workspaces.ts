import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import WorkspaceModel from '@/models/MinutesWorkspace';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
} from '@/lib/minutes/server';
import { stringField } from '@/lib/minutes/validation';
import { isHeadquarters, membership } from '@/lib/minutes/permissions';
import type { Workspace } from '@/lib/minutes/types';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (req.method === 'GET') {
      const workspaces = await WorkspaceModel.find({
        'members.userId': user.id,
      }).lean() as unknown as Workspace[];
      return res.json({ workspaces: workspaces.map((space) => {
        const actor = membership(space, user.id)!;
        if (space.kind !== 'group' || isHeadquarters(actor)) return space;
        const allowed = new Set((actor.subspaceGrants || []).map((grant) => grant.subspaceId));
        return { ...space, subspaces: (space.subspaces || []).filter((item) => allowed.has(item.id)),
          members: space.members.map((person) => ({ ...person,
            subspaceGrants: (person.subspaceGrants || []).filter((grant) => allowed.has(grant.subspaceId)) })) };
      }) });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
    const name = stringField(req.body.name, 'workspace name', 100, true);
    if (!['organization', 'group', 'personal'].includes(req.body.kind))
      throw new HttpError(400, 'Invalid workspace type.');
    const workspace = await WorkspaceModel.create({
      id: randomUUID(),
      name,
      kind: req.body.kind,
      members: [
        {
          userId: user.id,
          name: user.name,
          email: user.email,
          role: 'owner',
          branchIds: [],
          subspaceGrants: [],
        },
      ],
      branches: [],
      subspaces: [],
      subspaceRevision: 0,
      createdAt: new Date().toISOString(),
    });
    return res.status(201).json({ workspace });
  } catch (error) {
    return apiError(res, error);
  }
}
