import { useState } from 'react';
import { FiChevronDown, FiZap } from 'react-icons/fi';
import { AI_NOTES_LIMIT, mergeDraft, sampleDraft, type AiDraft } from '@/lib/minutes/aiDraft';
import type { RecordContent, Workspace } from '@/lib/minutes/types';
import { request } from './shared';

/**
 * "Draft from notes" in the record editor. Shown only when the workspace owner has turned AI drafting on.
 * The draft fills empty fields only; nothing is saved until the writer reviews it and saves as usual.
 */
export default function AiDraftPanel({
  workspace,
  content,
  setContent,
  demo,
}: {
  workspace: Workspace;
  content: RecordContent;
  setContent: (content: RecordContent) => void;
  demo: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function draft() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
      const result: AiDraft = demo
        ? sampleDraft(notes, today)
        : (await request('ai-draft', 'POST', { workspaceId: workspace.id, notes, type: content.type })).draft;
      const merged = mergeDraft(content, result, workspace.members, () => crypto.randomUUID());
      const filled = (['title', 'venue', 'attendees', 'agenda', 'discussion', 'decisions', 'nextMeeting'] as const).filter(
        (field) => merged[field] !== content[field]
      ).length;
      const added = merged.actions.length - content.actions.filter((action) => action.title.trim()).length;
      setContent(merged);
      setMessage(
        filled || added
          ? `Filled ${filled} ${filled === 1 ? 'field' : 'fields'}${added ? ` and added ${added} action ${added === 1 ? 'item' : 'items'}` : ''}. Check names, dates and decisions before you save.`
          : 'Nothing new to fill: the fields the draft covers already have text.'
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The draft could not be made.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`mn-ai-draft ${open ? 'mn-open' : ''}`} aria-label="Draft from notes">
      <button type="button" className="mn-ai-draft-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <FiZap aria-hidden="true" />
        <span>
          <strong>Draft from rough notes</strong>
          <small>{demo ? 'Demo: a simple offline reading of your notes, no AI involved' : 'Paste notes and let AI suggest the record. You check it before saving.'}</small>
        </span>
        <FiChevronDown className="mn-ai-draft-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="mn-ai-draft-body">
          <label>
            <span className="mn-sr-only">Your notes</span>
            <textarea
              rows={7}
              maxLength={AI_NOTES_LIMIT}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={'Present: Ada, Tunde, Ifeoma\nAgreed to move the AGM to March\nTunde to send the venue quote by Friday\nNext meeting: 4 April'}
            />
          </label>
          <div className="mn-ai-draft-actions">
            <small>
              {demo
                ? 'In a real workspace this sends the notes to Claude, an AI model by Anthropic, only when you press the button.'
                : 'Your notes are sent to Claude, an AI model by Anthropic, only when you press the button. Only empty fields are filled.'}
            </small>
            <button type="button" className="mn-button mn-secondary" disabled={busy || notes.trim().length < 20} onClick={draft}>
              <FiZap /> {busy ? 'Drafting…' : 'Draft the record'}
            </button>
          </div>
          {message && (
            <p className="mn-ai-draft-message" role="status">
              {message}
            </p>
          )}
          {error && (
            <p className="mn-ai-draft-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
