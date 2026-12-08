import { useEffect, useState, type FormEvent } from 'react';
import { FiCheck, FiCornerDownRight, FiMessageSquare, FiRotateCcw } from 'react-icons/fi';
import {
  canResolveComment,
  canSeeComments,
  COMMENT_SECTIONS,
  parseComment,
  sectionLabels,
  type CommentSection,
  type ReviewComment,
} from '@/lib/minutes/collaboration';
import type { Member, MinutesRecord, Workspace } from '@/lib/minutes/types';
import type { Identity } from './context';
import { useDemoList } from './demoStore';
import { request } from './shared';

const ago = (hours: number) => new Date(Date.now() - hours * 3600000).toISOString();
/** A short sample exchange on the demo record that is waiting for review. */
export const seedComments = (): ReviewComment[] => [
  { id: 'demo-comment-1', workspaceId: 'demo-org', recordId: 'demo-record-2', parentId: null, section: 'decisions', quote: 'Approve the generator purchase',
    text: 'Please add the amount and the supplier we agreed, so this decision can be checked later.', authorId: 'p-ada', authorName: 'Ada Okafor',
    createdAt: ago(30), resolvedAt: null, resolvedByName: null },
  { id: 'demo-comment-2', workspaceId: 'demo-org', recordId: 'demo-record-2', parentId: 'demo-comment-1', section: 'decisions', quote: '',
    text: 'The amount is ₦850,000. I will add the supplier once the quote is signed.', authorId: 'p-chiamaka', authorName: 'Chiamaka Eze',
    createdAt: ago(26), resolvedAt: null, resolvedByName: null },
  { id: 'demo-comment-3', workspaceId: 'demo-org', recordId: 'demo-record-2', parentId: null, section: 'attendees', quote: '',
    text: 'Two names from the sign-in sheet are missing from the attendees.', authorId: 'p-ada', authorName: 'Ada Okafor',
    createdAt: ago(29), resolvedAt: ago(20), resolvedByName: 'Chiamaka Eze' },
];
const when = (value: string) =>
  new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Working notes between a record's writers and reviewers, pinned to the part of the record they concern. */
export default function ReviewComments({
  demo,
  record,
  workspace,
  member,
  identity,
}: {
  demo: boolean;
  record: MinutesRecord;
  workspace: Workspace;
  member: Member | undefined;
  identity: Identity;
}) {
  const visible = canSeeComments(record, member, workspace);
  const [demoComments, setDemoComments] = useDemoList<ReviewComment>('comments', seedComments, demo && visible);
  const [loaded, setLoaded] = useState<ReviewComment[]>([]);
  const [show, setShow] = useState<'open' | 'all'>('open');
  const [section, setSection] = useState<CommentSection>('general');
  const [quote, setQuote] = useState('');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (demo || !visible) return;
    let active = true;
    request(`comments?workspaceId=${encodeURIComponent(record.workspaceId)}&recordId=${encodeURIComponent(record.id)}`)
      .then((data) => active && setLoaded(data.comments || []))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [demo, visible, record.id, record.workspaceId]);
  if (!visible || !member) return null;
  const comments = demo ? demoComments.filter((comment) => comment.recordId === record.id) : loaded;
  const threads = comments.filter((comment) => !comment.parentId);
  const open = threads.filter((comment) => !comment.resolvedAt).length;
  const shown = threads.filter((comment) => show === 'all' || !comment.resolvedAt);

  async function add(input: { section: CommentSection; quote: string; text: string; parentId: string | null }) {
    setBusy(true);
    setError('');
    try {
      const fields = parseComment(input);
      if (demo) {
        const comment: ReviewComment = { id: `demo-comment-${crypto.randomUUID()}`, workspaceId: record.workspaceId, recordId: record.id, ...fields,
          authorId: identity.id, authorName: identity.name, createdAt: new Date().toISOString(), resolvedAt: null, resolvedByName: null };
        setDemoComments((all) => [...all, comment]);
      } else {
        const data = await request('comments', 'POST', { workspaceId: record.workspaceId, recordId: record.id, ...fields });
        setLoaded((all) => [...all, data.comment]);
      }
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the comment.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await add({ section, quote, text, parentId: null })) {
      setText('');
      setQuote('');
    }
  }
  async function toggle(comment: ReviewComment) {
    // Resolving can be undone with Reopen, so it does not ask first.
    const action = comment.resolvedAt ? 'reopen' : 'resolve';
    setError('');
    try {
      if (demo) {
        setDemoComments((all) =>
          all.map((entry) =>
            entry.id === comment.id
              ? { ...entry, resolvedAt: action === 'resolve' ? new Date().toISOString() : null, resolvedByName: action === 'resolve' ? identity.name : null }
              : entry
          )
        );
      } else {
        const data = await request('comments', 'PATCH', { workspaceId: record.workspaceId, recordId: record.id, id: comment.id, action });
        setLoaded((all) => all.map((entry) => (entry.id === comment.id ? data.comment : entry)));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the comment.');
    }
  }

  return (
    <section className="mn-detail-section mn-review-comments" aria-labelledby={`comments-${record.id}`}>
      <div className="mn-review-comments-head">
        <h3 id={`comments-${record.id}`}>
          <FiMessageSquare /> Review comments {open > 0 && <span className="mn-count">{open} open</span>}
        </h3>
        <div className="mn-chip-row" aria-label="Which comments">
          <button className={show === 'open' ? 'mn-selected' : ''} onClick={() => setShow('open')}>
            Open
          </button>
          <button className={show === 'all' ? 'mn-selected' : ''} onClick={() => setShow('all')}>
            All ({threads.length})
          </button>
        </div>
      </div>
      <p className="mn-review-comments-note">Only writers and reviewers of this record see these comments. They are not part of the record.</p>
      {shown.length ? (
        <ul className="mn-comment-list">
          {shown.map((comment) => (
            <li key={comment.id} className={comment.resolvedAt ? 'mn-comment-resolved' : ''}>
              <div className="mn-comment-meta">
                <span className="mn-comment-section">{sectionLabels[comment.section]}</span>
                <strong>{comment.authorName}</strong>
                <small>{when(comment.createdAt)}</small>
                {comment.resolvedAt && <small className="mn-comment-done">Resolved by {comment.resolvedByName}</small>}
              </div>
              {comment.quote && <blockquote>“{comment.quote}”</blockquote>}
              <p>{comment.text}</p>
              {comments
                .filter((entry) => entry.parentId === comment.id)
                .map((entry) => (
                  <div key={entry.id} className="mn-comment-reply">
                    <FiCornerDownRight />
                    <div>
                      <div className="mn-comment-meta">
                        <strong>{entry.authorName}</strong>
                        <small>{when(entry.createdAt)}</small>
                      </div>
                      <p>{entry.text}</p>
                    </div>
                  </div>
                ))}
              <div className="mn-comment-actions">
                <button className="mn-text-button" onClick={() => { setReplyTo(replyTo === comment.id ? null : comment.id); setReply(''); }}>
                  Reply
                </button>
                {canResolveComment(comment, record, member) && (
                  <button className="mn-text-button" onClick={() => toggle(comment)}>
                    {comment.resolvedAt ? <><FiRotateCcw /> Reopen</> : <><FiCheck /> Resolve</>}
                  </button>
                )}
              </div>
              {replyTo === comment.id && (
                <form
                  className="mn-comment-reply-form"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (await add({ section: comment.section, quote: '', text: reply, parentId: comment.id })) {
                      setReplyTo(null);
                      setReply('');
                    }
                  }}
                >
                  <textarea rows={2} maxLength={2000} value={reply} autoFocus placeholder="Write a reply" onChange={(e) => setReply(e.target.value)} />
                  <button className="mn-button mn-secondary" disabled={busy || !reply.trim()}>
                    Reply
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mn-review-comments-note">{threads.length ? 'All comments are resolved.' : 'No comments yet.'}</p>
      )}
      <form className="mn-comment-form" onSubmit={submit}>
        <label>
          About
          <select value={section} onChange={(e) => setSection(e.target.value as CommentSection)}>
            {COMMENT_SECTIONS.map((value) => (
              <option key={value} value={value}>
                {sectionLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quote <small>Optional: the words you mean</small>
          <input maxLength={300} value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="e.g. Approve the generator purchase" />
        </label>
        <label className="mn-span-2">
          Comment
          <textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="What should change, and why?" />
        </label>
        <button className="mn-button mn-primary" disabled={busy || !text.trim()}>
          Add comment
        </button>
      </form>
      {error && <p className="mn-review-comments-note mn-alerts-error">{error}</p>}
    </section>
  );
}
