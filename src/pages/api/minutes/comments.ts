import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import RecordModel from '@/models/MinutesRecord';
import { CommentModel } from '@/models/MinutesCollaboration';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { canResolveComment, canSeeComments, CollaborationError, parseComment, type ReviewComment } from '@/lib/minutes/collaboration';
import { recordAudit } from '@/lib/minutes/audit';
import { sendNotices } from '@/lib/minutes/noticeServer';
import { membership } from '@/lib/minutes/permissions';
import type { MinutesRecord } from '@/lib/minutes/types';

/** Review comments on a record: GET to list, POST to add, PATCH to resolve or reopen. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'PATCH'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    const input = req.method === 'GET' ? req.query : req.body;
    const { workspace, member } = await scopedWorkspace(input.workspaceId, user.id);
    if (typeof input.recordId !== 'string' || input.recordId.length > 100) throw new HttpError(400, 'Choose a record.');
    const record = (await RecordModel.findOne({ id: input.recordId, workspaceId: workspace.id }).lean()) as unknown as MinutesRecord | null;
    // Readers without access to the record's working history cannot tell whether comments exist.
    if (!record || !canSeeComments(record, member, workspace)) throw new HttpError(404, 'Record not found.');
    if (req.method === 'GET') {
      const comments = await CommentModel.find({ workspaceId: workspace.id, recordId: record.id }).select('-_id').sort({ createdAt: 1 }).lean();
      return res.json({ comments });
    }
    const now = new Date().toISOString();
    if (req.method === 'POST') {
      const fields = parseComment(req.body);
      if (fields.parentId && !(await CommentModel.exists({ id: fields.parentId, recordId: record.id }))) throw new HttpError(400, 'That comment no longer exists.');
      const comment: ReviewComment = { id: randomUUID(), workspaceId: workspace.id, recordId: record.id, ...fields,
        authorId: user.id, authorName: member.name || user.name, createdAt: now, resolvedAt: null, resolvedByName: null };
      await CommentModel.create(comment);
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: 'comment.added', summary: `commented on “${record.title}”`, targetType: 'record', targetId: record.id, branchId: record.branchId, subspaceId: record.subspaceId || null,
      });
      // The record's author hears about comments; a reply also reaches the person it answers.
      const parentAuthor = fields.parentId
        ? ((await CommentModel.findOne({ id: fields.parentId }).select('authorId -_id').lean()) as unknown as { authorId: string } | null)?.authorId
        : null;
      const told = [record.authorId, parentAuthor].filter((id) => {
        const person = id ? membership(workspace, id) : undefined;
        return !!person && canSeeComments(record, person, workspace);
      });
      await sendNotices(workspace, told, {
        actorId: user.id, actorName: member.name || user.name, recordId: record.id, title: record.title,
        kind: fields.parentId ? 'reply' : 'comment', text: fields.text,
      });
      return res.status(201).json({ comment });
    }
    if (typeof req.body.id !== 'string' || !['resolve', 'reopen'].includes(req.body.action)) throw new HttpError(400, 'Resolve or reopen a comment.');
    const comment = (await CommentModel.findOne({ id: req.body.id, recordId: record.id }).lean()) as unknown as ReviewComment | null;
    if (!comment) throw new HttpError(404, 'Comment not found.');
    if (!canResolveComment(comment, record, member)) throw new HttpError(403, 'Only the commenter, the author or a reviewer can do that.');
    const changes = req.body.action === 'resolve' ? { resolvedAt: now, resolvedByName: member.name || user.name } : { resolvedAt: null, resolvedByName: null };
    const updated = await CommentModel.findOneAndUpdate({ id: comment.id }, { $set: changes }, { new: true }).select('-_id').lean();
    return res.json({ comment: updated });
  } catch (error) {
    if (error instanceof CollaborationError) return res.status(error.status).json({ error: error.message });
    return apiError(res, error);
  }
}
