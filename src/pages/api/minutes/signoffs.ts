import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import RecordModel from '@/models/MinutesRecord';
import { SignoffModel } from '@/models/MinutesCollaboration';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { canRead } from '@/lib/minutes/permissions';
import { canSign, checkSignoff, CollaborationError, latestApprovalAt, type Signoff } from '@/lib/minutes/collaboration';
import { recordAudit } from '@/lib/minutes/audit';
import type { MinutesRecord } from '@/lib/minutes/types';

/** Chairperson and secretary sign-off of a record's current approval. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST']);
    const input = req.method === 'GET' ? req.query : req.body;
    const { workspace, member } = await scopedWorkspace(input.workspaceId, user.id);
    if (typeof input.recordId !== 'string' || input.recordId.length > 100) throw new HttpError(400, 'Choose a record.');
    const record = (await RecordModel.findOne({ id: input.recordId, workspaceId: workspace.id }).lean()) as unknown as MinutesRecord | null;
    if (!record || !canRead(record, member)) throw new HttpError(404, 'Record not found.');
    const approvalAt = latestApprovalAt(record);
    const current = () =>
      approvalAt
        ? (SignoffModel.find({ recordId: record.id, approvalAt }).select('-_id').sort({ at: 1 }).lean() as unknown as Promise<Signoff[]>)
        : Promise.resolve([] as Signoff[]);
    if (req.method === 'GET') return res.json({ signoffs: await current(), canSign: canSign(record, member, workspace) });
    if (!canSign(record, member, workspace) || !approvalAt) throw new HttpError(403, 'Only writers of this space can sign its approved minutes.');
    const role = checkSignoff(await current(), req.body.role, user.id);
    const signoff: Signoff = { id: randomUUID(), workspaceId: workspace.id, recordId: record.id, approvalAt, role, userId: user.id, name: member.name || user.name, at: new Date().toISOString() };
    try {
      await SignoffModel.create(signoff);
    } catch {
      // The unique index settles a race between two people signing at once.
      throw new HttpError(409, 'Someone signed at the same moment. Reload to see who.');
    }
    await recordAudit(workspace, { id: user.id, name: signoff.name }, {
      action: 'signoff.signed', summary: `signed “${record.title}” as ${role === 'chair' ? 'chairperson' : 'secretary'}`,
      targetType: 'record', targetId: record.id, branchId: record.branchId, subspaceId: record.subspaceId || null,
    });
    return res.status(201).json({ signoffs: await current(), canSign: true });
  } catch (error) {
    if (error instanceof CollaborationError) return res.status(error.status).json({ error: error.message });
    return apiError(res, error);
  }
}
