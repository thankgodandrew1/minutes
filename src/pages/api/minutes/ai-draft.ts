import type { NextApiRequest, NextApiResponse } from 'next';
import Anthropic from '@anthropic-ai/sdk';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { canCreate } from '@/lib/minutes/permissions';
import { workspaceForMember } from '@/lib/minutes/spaces';
import { recordAudit } from '@/lib/minutes/audit';
import { AI_DRAFT_SCHEMA, AI_DRAFTS_PER_HOUR, AI_NOTES_LIMIT, aiDraftingConfigured, cleanDraft, draftSystemPrompt } from '@/lib/minutes/aiDraft';
import type { Member } from '@/lib/minutes/types';
import { featureEnabled } from '@/lib/operator/flags';

const MODEL = 'claude-opus-5-5';
let client: Anthropic | null = null;
/** Created on first use, so a server without AI credentials still starts and only this route reports it. */
const anthropic = () => (client ||= new Anthropic());

/** Drafts per person per hour, kept in memory: enough to stop runaway use on a small deployment. */
const recent = new Map<string, number[]>();
function allow(userId: string) {
  const now = Date.now();
  const kept = (recent.get(userId) || []).filter((at) => now - at < 3600000);
  if (kept.length >= AI_DRAFTS_PER_HOUR) return false;
  recent.set(userId, [...kept, now]);
  return true;
}
const canWriteSomewhere = (member: Member) =>
  canCreate(member, null) ||
  member.branchIds.some((id) => canCreate(member, id)) ||
  (member.subspaceGrants || []).some((grant) => canCreate(member, null, grant.subspaceId));

/**
 * POST { workspaceId, notes, type } → { draft }. Sends the notes to Claude only when the workspace owner
 * has turned AI drafting on. Nothing is stored: the draft goes back to the editor for a person to check.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
    if (!await featureEnabled('ai_drafting')) throw new HttpError(503, 'AI drafting is temporarily paused. Your notes remain in the editor.');
    const { workspace, member } = await scopedWorkspace(req.body?.workspaceId, user.id);
    if (!workspace.aiDrafting) throw new HttpError(403, 'AI drafting is turned off for this workspace. The owner can turn it on in Workspace settings.');
    if (!canWriteSomewhere(member)) throw new HttpError(403, 'Only people who can write records can draft them.');
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    if (notes.length < 20) throw new HttpError(400, 'Paste a few lines of notes first.');
    if (notes.length > AI_NOTES_LIMIT) throw new HttpError(400, `Notes must be ${AI_NOTES_LIMIT.toLocaleString('en-GB')} characters or fewer.`);
    const type = req.body?.type === 'event' ? 'event' : 'meeting';
    if (!aiDraftingConfigured()) throw new HttpError(503, 'AI drafting is not set up on this server yet.');
    if (!allow(user.id)) throw new HttpError(429, `You have drafted ${AI_DRAFTS_PER_HOUR} records in the last hour. Try again later.`);

    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
    const people = workspaceForMember(workspace, user.id).members.map((person) => person.name).filter(Boolean);
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await anthropic().beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // If a safety check declines, the API retries on a suitable fallback model within the same call.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: AI_DRAFT_SCHEMA as unknown as Record<string, unknown> } },
        system: draftSystemPrompt({ type, today, workspaceName: workspace.name, people }),
        messages: [{ role: 'user', content: `<notes>\n${notes}\n</notes>` }],
      });
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) throw new HttpError(429, 'AI drafting is busy right now. Try again in a minute.');
      if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError)
        throw new HttpError(503, 'AI drafting is not set up correctly on this server.');
      if (error instanceof Anthropic.APIError) throw new HttpError(502, 'AI drafting is unavailable right now. Your notes are still in the box.');
      throw error;
    }
    if (response.stop_reason === 'refusal') throw new HttpError(422, 'These notes could not be drafted automatically. Write the record by hand instead.');
    if (response.stop_reason === 'max_tokens') throw new HttpError(422, 'The notes are too long to draft in one go. Try a shorter section.');
    const body = response.content.find((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')?.text || '';
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      throw new HttpError(502, 'The draft came back incomplete. Try again.');
    }
    const draft = cleanDraft(parsed);
    // Logged without the notes or the draft: only that drafting happened.
    await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
      action: 'record.ai_drafted', summary: 'drafted a record from notes with AI', targetType: 'workspace', targetId: workspace.id,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ draft });
  } catch (error) {
    return apiError(res, error);
  }
}
