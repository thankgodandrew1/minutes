import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { FiCalendar, FiFileText, FiLock, FiPaperclip, FiPlus, FiX } from 'react-icons/fi';
import { canCreate, isHeadquarters } from '@/lib/minutes/permissions';
import { kindOf } from '@/lib/minutes/recordKinds';
import type { Member, RecordContent, Workspace } from '@/lib/minutes/types';
import { fileSize } from './shared';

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
}) {
  const event = content.type === 'event';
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
