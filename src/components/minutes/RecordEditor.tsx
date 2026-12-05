import { useEffect, useMemo, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import AiDraftPanel from './AiDraftPanel';
import { FiCalendar, FiCheck, FiCornerDownRight, FiFileText, FiLock, FiPaperclip, FiPlus, FiRotateCcw, FiWifiOff, FiX } from 'react-icons/fi';
import { canCreate, isHeadquarters } from '@/lib/minutes/permissions';
import { kindOf } from '@/lib/minutes/recordKinds';
import { agendaLines, appendToAgenda, hasWork, mattersArising, spaceHistory } from '@/lib/minutes/continuity';
import { clearDraft, keptAgo, readDraft, writeDraft, type SavedDraft } from '@/lib/minutes/drafts';
import { applyTemplate, RECORD_TEMPLATES } from '@/lib/minutes/templates';
import { confirmationLine, proposalLine, type AgendaItem } from '@/lib/minutes/collaboration';
import { useDemoAgenda } from './AgendaView';
import type { ActionItem, Member, MinutesRecord, RecordContent, Workspace } from '@/lib/minutes/types';
import { fileSize, formatDate } from './shared';

type Progress = { recordId: string; actionId: string; userId: string; done: boolean };
// Stable defaults, so effects that depend on them do not re-run on every render.
const NO_RECORDS: MinutesRecord[] = [];
const NO_PROGRESS: Progress[] = [];

const ACCEPTED =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,.mov,video/webm,application/pdf,text/plain,.docx';

/** The form for a new or edited record. Meetings and events share storage but not their form. */
export default function RecordEditor({
  content,
  setContent,
  editing,
  workspace,
  member,
  recordBranch,
  setRecordBranch,
  recordSubspace,
  setRecordSubspace,
  branchLabel,
  queuedFiles,
  setQueuedFiles,
  queuedCaption,
  setQueuedCaption,
  busy,
  onSubmit,
  onCancel,
  demo = false,
  draftKey,
  records = NO_RECORDS,
  progress = NO_PROGRESS,
}: {
  content: RecordContent;
  setContent: (content: RecordContent) => void;
  editing: boolean;
  workspace: Workspace | undefined;
  member: Member | undefined;
  recordBranch: string;
  setRecordBranch: (id: string) => void;
  recordSubspace: string;
  setRecordSubspace: (id: string) => void;
  branchLabel: (id: string) => string;
  queuedFiles: File[];
  setQueuedFiles: Dispatch<SetStateAction<File[]>>;
  queuedCaption: string;
  setQueuedCaption: (caption: string) => void;
  busy: boolean;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
  demo?: boolean;
  /** Where unsaved work is kept on this device. */
  draftKey?: string;
  /** Records the writer can read, for carrying open action items forward. */
  records?: MinutesRecord[];
  /** Demo task progress (real workspaces load it from the server). */
  progress?: Progress[];
}) {
  const event = content.type === 'event';
  // Unsaved work is kept on this device and offered back when the editor opens again.
  const initial = useRef(JSON.stringify(content));
  const [offer, setOffer] = useState<SavedDraft | null>(null);
  const [checked, setChecked] = useState(false);
  const [keptAt, setKeptAt] = useState<string | null>(null);
  useEffect(() => {
    const saved = draftKey ? readDraft(draftKey) : null;
    if (saved && hasWork(saved.content) && JSON.stringify(saved.content) !== initial.current) setOffer(saved);
    setChecked(true);
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || !checked || offer || !hasWork(content) || JSON.stringify(content) === initial.current) return;
    const timer = setTimeout(() => {
      const savedAt = new Date().toISOString();
      if (writeDraft(draftKey, { content, branchId: recordBranch, subspaceId: recordSubspace, savedAt })) setKeptAt(savedAt);
    }, 700);
    return () => clearTimeout(timer);
  }, [draftKey, checked, offer, content, recordBranch, recordSubspace]);
  function restore() {
    if (!offer) return;
    setContent(offer.content);
    if (!editing && member && canCreate(member, offer.branchId || null, offer.subspaceId || null)) {
      setRecordBranch(offer.branchId);
      setRecordSubspace(offer.subspaceId);
    }
    setOffer(null);
  }
  function discard() {
    if (draftKey) clearDraft(draftKey);
    setOffer(null);
  }
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // Matters arising: open action items from this space's approved records.
  const place = useMemo(
    () => ({ workspaceId: workspace?.id || '', branchId: recordBranch || null, subspaceId: recordSubspace || null }),
    [workspace?.id, recordBranch, recordSubspace]
  );
  const showArising = !editing && content.type === 'meeting' && !!workspace;
  const [remoteProgress, setRemoteProgress] = useState<Progress[]>([]);
  useEffect(() => {
    if (demo || !showArising || !workspace) return;
    const candidates = spaceHistory(records, place)
      .filter((record) => record.actions.some((action) => !action.done && action.assigneeIds?.length))
      .slice(0, 6);
    let active = true;
    Promise.all(
      candidates.map((record) =>
        fetch(`/api/minutes/tasks?workspaceId=${encodeURIComponent(workspace.id)}&recordId=${encodeURIComponent(record.id)}`)
          .then((response) => (response.ok ? response.json() : { progress: [] }))
          .then((data) => (data.progress || []).map((entry: Omit<Progress, 'recordId'>) => ({ ...entry, recordId: record.id })))
          .catch(() => [])
      )
    ).then((lists) => active && setRemoteProgress(lists.flat()));
    return () => {
      active = false;
    };
  }, [demo, showArising, workspace, records, place]);
  const known = demo ? progress : remoteProgress;
  const arising = useMemo(() => {
    const isDone = (record: MinutesRecord, action: ActionItem) =>
      action.done ||
      (!!action.assigneeIds?.length &&
        action.assigneeIds.every((id) =>
          known.some((entry) => entry.recordId === record.id && entry.actionId === action.id && entry.userId === id && entry.done)
        ));
    return showArising ? mattersArising(records, place, isDone) : { previous: null, items: [] };
  }, [showArising, records, place, known]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [carried, setCarried] = useState(false);
  const chosen = arising.items.filter((item) => !skipped.includes(`${item.recordId}:${item.actionId}`));
  // Items members proposed for this space's next meeting, and the customary first line confirming the last minutes.
  const shared = !!workspace && workspace.kind !== 'personal';
  const [demoAgenda, setDemoAgenda] = useDemoAgenda(demo && showArising && shared);
  const [remoteAgenda, setRemoteAgenda] = useState<AgendaItem[]>([]);
  useEffect(() => {
    if (demo || !showArising || !shared || !workspace) return;
    let active = true;
    fetch(`/api/minutes/agenda?workspaceId=${encodeURIComponent(workspace.id)}`)
      .then((response) => (response.ok ? response.json() : { items: [] }))
      .then((data) => active && setRemoteAgenda(data.items || []))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [demo, showArising, shared, workspace]);
  const proposals = (demo ? demoAgenda.filter((item) => item.workspaceId === workspace?.id) : remoteAgenda).filter(
    (item) => item.status === 'proposed' && (item.branchId || null) === place.branchId && (item.subspaceId || null) === place.subspaceId
  );
  const [skippedProposals, setSkippedProposals] = useState<string[]>([]);
  const chosenProposals = proposals.filter((item) => !skippedProposals.includes(item.id));
  const [confirmLast, setConfirmLast] = useState(true);
  const confirmPrevious = shared && confirmLast && arising.previous ? arising.previous : null;
  const lineCount = (confirmPrevious ? 1 : 0) + chosen.length + chosenProposals.length;
  function carryOver() {
    const lines = [
      ...(confirmPrevious ? [confirmationLine(confirmPrevious)] : []),
      ...agendaLines(chosen),
      ...chosenProposals.map(proposalLine),
    ];
    setContent({ ...content, agenda: appendToAgenda(content.agenda, lines) });
    setCarried(true);
    if (!chosenProposals.length || !workspace) return;
    // Proposals used here are marked as added; writers can reopen them from the Agenda page.
    const ids = chosenProposals.map((item) => item.id);
    if (demo)
      setDemoAgenda((all) =>
        all.map((item) => (ids.includes(item.id) ? { ...item, status: 'scheduled', decidedByName: member?.name || 'You', decidedAt: new Date().toISOString() } : item))
      );
    else
      for (const id of ids)
        fetch('/api/minutes/agenda', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspaceId: workspace.id, id, action: 'schedule' }),
        }).catch(() => {});
  }
  const placeName = recordSubspace
    ? workspace?.subspaces?.find((space) => space.id === recordSubspace)?.name || 'this space'
    : recordBranch
      ? branchLabel(recordBranch)
      : workspace?.kind === 'group'
        ? 'the whole group'
        : workspace?.kind === 'personal'
          ? 'your personal space'
          : 'headquarters';
  const templates = RECORD_TEMPLATES.filter((template) => template.type === content.type);
  const kind = kindOf(content.type);
  const set = (patch: Partial<RecordContent>) => setContent({ ...content, ...patch });
  // Inside a collapsible section the summary already names the field.
  const textField = (field: 'agenda' | 'discussion' | 'decisions', rows: number, hideLabel = false) => (
    <label className="mn-span-2">
      {hideLabel ? <span className="mn-sr-only">{kind[field]}</span> : kind[field]}
      <textarea
        rows={rows}
        maxLength={field === 'discussion' ? 50000 : 12000}
        value={content[field]}
        onChange={(e) => set({ [field]: e.target.value })}
        placeholder={kind[`${field}Placeholder` as const]}
      />
    </label>
  );
  const assignable = (workspace?.members || [])
    .filter((person) => !recordBranch || isHeadquarters(person) || person.branchIds.includes(recordBranch))
    .filter((person) => !recordSubspace || isHeadquarters(person) || person.subspaceGrants?.some((grant) => grant.subspaceId === recordSubspace));
  const updateAction = (index: number, patch: Partial<RecordContent['actions'][number]>) =>
    set({ actions: content.actions.map((item, i) => (i === index ? { ...item, ...patch } : item)) });

  const actionsSection = (
    <div className="mn-form-section">
      <div className="mn-section-title">
        <h3>{kind.actions}</h3>
        <button
          type="button"
          className="mn-text-button"
          onClick={() => set({ actions: [...content.actions, { id: crypto.randomUUID(), title: '', assignee: '', dueDate: '', done: false }] })}
        >
          <FiPlus />
          Add {event ? 'follow-up' : 'item'}
        </button>
      </div>
      {event && !content.actions.length && <p className="mn-form-hint">Anything to do after the event, with who will do it.</p>}
      {content.actions.map((a, index) => (
        <div className="mn-action-input" key={a.id}>
          <input
            required
            aria-label={`${kind.actions} ${index + 1}`}
            placeholder="What needs to happen?"
            value={a.title}
            onChange={(e) => updateAction(index, { title: e.target.value })}
          />
          <label>
            Assignees
            <select
              multiple
              aria-label={`Assignees ${index + 1}`}
              value={a.assigneeIds || []}
              onChange={(e) => {
                const ids = Array.from(e.target.selectedOptions, (option) => option.value);
                updateAction(index, {
                  assigneeIds: ids,
                  assignee: assignable.filter((person) => ids.includes(person.userId)).map((person) => person.name).join(', ') || '',
                });
              }}
            >
              {assignable.map((person) => (
                <option key={person.userId} value={person.userId}>
                  {person.name}
                </option>
              ))}
            </select>
            {a.assignee && !a.assigneeIds?.length && <small>Earlier assignment: {a.assignee}</small>}
          </label>
          <input aria-label={`Due date ${index + 1}`} type="date" value={a.dueDate} onChange={(e) => updateAction(index, { dueDate: e.target.value })} />
          <button
            type="button"
            aria-label={`Remove ${event ? 'follow-up' : 'action item'}`}
            className="mn-icon-button"
            onClick={() => set({ actions: content.actions.filter((_, i) => i !== index) })}
          >
            <FiX />
          </button>
          <label className="mn-action-complete">
            <input type="checkbox" checked={a.done} onChange={(e) => updateAction(index, { done: e.target.checked })} />
            Completed
          </label>
        </div>
      ))}
    </div>
  );

  const filesSection = (
    <fieldset className={`mn-editor-files ${event ? 'mn-editor-files-featured' : ''}`}>
      <legend>
        <FiPaperclip /> {event ? 'Photos, videos & documents' : 'Attachments'}
      </legend>
      <p>
        {event
          ? 'Add the pictures and videos from the day, and any programme or report. Photos and videos also appear in Memories as one album.'
          : 'Photos, videos, PDFs, text or Word files. They are attached when you save; photos and videos are also shared to Memories.'}
      </p>
      <label className="mn-file-picker">
        <input
          type="file"
          multiple
          accept={ACCEPTED}
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            setQueuedFiles((all) => [...all, ...files]);
          }}
        />
        <span>
          <FiPaperclip /> Choose files
        </span>
      </label>
      {!!queuedFiles.length && (
        <>
          <ul>
            {queuedFiles.map((file, index) => (
              <li key={`${file.name}-${index}`}>
                <span>
                  {file.name}
                  <small>{fileSize(file.size)}</small>
                </span>
                <button
                  type="button"
                  className="mn-icon-button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setQueuedFiles((all) => all.filter((_, position) => position !== index))}
                >
                  <FiX />
                </button>
              </li>
            ))}
          </ul>
          <label className="mn-caption-input">
            Caption <small>Optional, for the photos and videos</small>
            <input maxLength={200} value={queuedCaption} placeholder="e.g. Volunteers at the outreach" onChange={(e) => setQueuedCaption(e.target.value)} />
          </label>
        </>
      )}
    </fieldset>
  );

  const spacePicker = !editing && (workspace?.kind === 'organization' || workspace?.kind === 'group');
  const spaceFields = (
    <>
      {!editing && workspace?.kind === 'organization' && (
        <label>
          Branch
          <select value={recordBranch} onChange={(e) => setRecordBranch(e.target.value)}>
            {member && isHeadquarters(member) && <option value="">Headquarters</option>}
            {workspace.branches
              .filter((b) => member && !isHeadquarters(member) && canCreate(member, b.id))
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {branchLabel(b.id)}
                </option>
              ))}
          </select>
        </label>
      )}
      {!editing && workspace?.kind === 'group' && (
        <label>
          Record space
          <select value={recordSubspace} onChange={(e) => setRecordSubspace(e.target.value)}>
            {member && isHeadquarters(member) && <option value="">Whole group</option>}
            {(workspace.subspaces || [])
              .filter((space) => member && canCreate(member, null, space.id))
              .map((space) => (
                <option key={space.id} value={space.id}>
                  {space.name}
                </option>
              ))}
          </select>
        </label>
      )}
    </>
  );

  return (
    <form onSubmit={onSubmit} className={`mn-editor ${event ? 'mn-editor-event' : ''}`}>
      {offer && (
        <div className="mn-editor-notice mn-editor-restore" role="status">
          <FiRotateCcw />
          <span>
            <strong>Unsaved work from {keptAgo(offer.savedAt)} was kept on this device.</strong>
            <small>“{offer.content.title || 'Untitled'}” — restore it to carry on where you left off.</small>
          </span>
          <button type="button" className="mn-button mn-primary" onClick={restore}>
            Restore
          </button>
          <button type="button" className="mn-button mn-secondary" onClick={discard}>
            Discard
          </button>
        </div>
      )}
      {!online && !demo && (
        <div className="mn-editor-notice mn-editor-offline" role="status">
          <FiWifiOff />
          <span>
            <strong>You are offline.</strong>
            <small>Keep writing: this draft is kept on this device. Save to queue it for automatic replay when you reconnect.</small>
          </span>
        </div>
      )}
      <div className="mn-kind-switch" role="radiogroup" aria-label="What are you recording?">
        {(['meeting', 'event'] as const).map((type) => (
          <label key={type} className={content.type === type ? 'mn-selected' : ''}>
            <input type="radio" name="record-kind" checked={content.type === type} onChange={() => set({ type })} />
            {type === 'meeting' ? <FiFileText /> : <FiCalendar />}
            <span>
              <strong>{type === 'meeting' ? 'Meeting minutes' : 'Event or historical record'}</strong>
              <small>
                {type === 'meeting'
                  ? 'Agenda, discussion, decisions and action items'
                  : 'What happened, who was there, highlights and photos'}
              </small>
            </span>
          </label>
        ))}
      </div>
      {!editing && workspace?.aiDrafting && <AiDraftPanel workspace={workspace} content={content} setContent={setContent} demo={demo} />}
      {!editing && (
        <div className="mn-template-row" aria-label="Start from a template">
          <span>Start from</span>
          {templates.map((template) => (
            <button key={template.id} type="button" onClick={() => setContent(applyTemplate(content, template))}>
              {template.label}
            </button>
          ))}
          <small>Templates only fill empty fields.</small>
        </div>
      )}
      {showArising && (arising.items.length > 0 || proposals.length > 0 || (shared && !!arising.previous)) && (
        <section className="mn-arising" aria-label="Matters arising">
          <header>
            <FiCornerDownRight />
            <span>
              <strong>Start the agenda</strong>
              <small>
                {[
                  arising.items.length ? `${arising.items.length} open action ${arising.items.length === 1 ? 'item' : 'items'}` : '',
                  proposals.length ? `${proposals.length} ${proposals.length === 1 ? 'proposal' : 'proposals'} from members` : '',
                ]
                  .filter(Boolean)
                  .join(' and ') || 'Nothing carried over'}{' '}
                for {placeName}
                {arising.previous ? ` · last meeting ${formatDate(arising.previous.date, true)}` : ''}
              </small>
            </span>
            {carried ? (
              <span className="mn-arising-done">
                <FiCheck /> Added to the agenda
              </span>
            ) : (
              <button
                type="button"
                className="mn-button mn-secondary"
                disabled={!lineCount}
                onClick={carryOver}
              >
                Add {lineCount} to the agenda
              </button>
            )}
          </header>
          {!carried && (
            <ul>
              {shared && arising.previous && (
                <li>
                  <label>
                    <input type="checkbox" checked={confirmLast} onChange={(e) => setConfirmLast(e.target.checked)} />
                    <span>
                      {confirmationLine(arising.previous)}
                      <small>The customary first item: the meeting confirms the last minutes as a true record</small>
                    </span>
                  </label>
                </li>
              )}
              {proposals.map((item) => (
                <li key={item.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!skippedProposals.includes(item.id)}
                      onChange={(e) => setSkippedProposals((all) => (e.target.checked ? all.filter((entry) => entry !== item.id) : [...all, item.id]))}
                    />
                    <span>
                      {item.title}
                      <small>Proposed by {item.proposerName}{item.note ? ` · ${item.note}` : ''}</small>
                    </span>
                  </label>
                </li>
              ))}
              {arising.items.map((item) => {
                const key = `${item.recordId}:${item.actionId}`;
                return (
                  <li key={key}>
                    <label>
                      <input
                        type="checkbox"
                        checked={!skipped.includes(key)}
                        onChange={(e) => setSkipped((all) => (e.target.checked ? all.filter((entry) => entry !== key) : [...all, key]))}
                      />
                      <span>
                        {item.title}
                        <small>
                          {[item.assignee, item.dueDate && `due ${formatDate(item.dueDate)}`, `from “${item.recordTitle}”`].filter(Boolean).join(' · ')}
                        </small>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
      <div className="mn-form-grid">
        <label className="mn-span-2">
          {event ? 'What are you recording?' : 'Record title'}
          <input required maxLength={200} autoFocus value={content.title} onChange={(e) => set({ title: e.target.value })} placeholder={kind.titlePlaceholder} />
        </label>
        <label>
          {event ? 'When' : 'Date'}
          <input type="date" required value={content.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        {spaceFields}
        <label>
          {kind.venue}
          <input value={content.venue} maxLength={300} onChange={(e) => set({ venue: e.target.value })} placeholder={kind.venuePlaceholder} />
        </label>
        <label>
          {kind.chairperson}
          <input value={content.chairperson} maxLength={200} onChange={(e) => set({ chairperson: e.target.value })} />
        </label>
        <label>
          {kind.secretary}
          <input value={content.secretary} maxLength={200} onChange={(e) => set({ secretary: e.target.value })} />
        </label>
        {/* With a branch or space picker there is an odd number of half-width fields, so attendees fills the gap. */}
        <label className={spacePicker ? '' : 'mn-span-2'}>
          {kind.attendees}
          <input value={content.attendees} maxLength={4000} onChange={(e) => set({ attendees: e.target.value })} placeholder={kind.attendeesPlaceholder} />
        </label>
        {event ? (
          <>
            {textField('discussion', 7)}
            {textField('decisions', 4)}
          </>
        ) : (
          <>
            {textField('agenda', 3)}
            {textField('discussion', 6)}
            {textField('decisions', 3)}
          </>
        )}
      </div>
      {event ? (
        <>
          {filesSection}
          <details className="mn-optional-section" open={!!content.agenda}>
            <summary>{kind.agenda} <small>Optional</small></summary>
            {textField('agenda', 4, true)}
          </details>
          <details className="mn-optional-section" open={content.actions.length > 0}>
            <summary>{kind.actions} <small>Optional</small></summary>
            {actionsSection}
          </details>
        </>
      ) : (
        <>
          {actionsSection}
          <label>
            {kind.nextMeeting}
            <input type="date" value={content.nextMeeting} onChange={(e) => set({ nextMeeting: e.target.value })} />
          </label>
          {filesSection}
        </>
      )}
      <div className="mn-dialog-footer">
        <p>
          <FiLock />
          Saved as a restricted draft
          {keptAt && <span className="mn-kept"> · Kept on this device {keptAgo(keptAt)}</span>}
        </p>
        <button type="button" className="mn-button mn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button className="mn-button mn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save draft'}
        </button>
      </div>
    </form>
  );
}
