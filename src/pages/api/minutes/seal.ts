import type { NextApiRequest, NextApiResponse } from 'next';
import RecordModel from '@/models/MinutesRecord';
import { appOrigin } from '@/lib/auth/config';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { canRead } from '@/lib/minutes/permissions';
import { fingerprint, latestApproval, sealSigningKey, signedSealCode } from '@/lib/minutes/seal';
import type { MinutesRecord } from '@/lib/minutes/types';

/** The seal printed on an approved record: its fingerprint and a link anyone can use to verify a copy. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const { workspace, member } = await scopedWorkspace(req.query.workspaceId, user.id);
    if (typeof req.query.recordId !== 'string' || req.query.recordId.length > 100) throw new HttpError(400, 'Invalid record.');
    const record = (await RecordModel.findOne({ id: req.query.recordId, workspaceId: workspace.id }).lean()) as unknown as MinutesRecord | null;
    if (!record || !canRead(record, member)) throw new HttpError(404, 'Record not found.');
    const approval = latestApproval(record);
    if (record.approval !== 'approved' || !approval) throw new HttpError(409, 'Only approved records carry a seal.');
    const key = sealSigningKey();
    if (!key) throw new HttpError(503, 'Record seals are not configured on this server.');
    // The fingerprint covers the content as approved, which is what an approved print shows.
    const digest = fingerprint({ ...approval.content, id: record.id, workspaceId: record.workspaceId }, approval.at);
    const code = signedSealCode(key, record.id, approval.at, digest);
    return res.json({ code, fingerprint: digest, url: `${appOrigin()}/verify/${code}`, approvedAt: approval.at });
  } catch (error) {
    return apiError(res, error);
  }
}
