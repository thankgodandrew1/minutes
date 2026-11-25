import { createPortal } from 'react-dom';
import {
  approvalLabels,
  publicationLabels,
  visibilityLabels,
} from '@/lib/minutes/states';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';
import { formatDate, initials } from './shared';

/** Splits "1. Item" / "- Item" lines into clean list entries. */
function items(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim().replace(/^(\d+[.)]|[-•*])\s*/, ''))
    .filter(Boolean);
}
function paragraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}
const stamp = (value: string) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * A formal, print-ready minutes document. Rendered outside the app so print styles can show only this page.
 * Present whenever a record is open, so the browser's own Print command produces it too.
 */
export default function PrintDocument({
  record,
  workspace,
  scopeLabel,
  memberName,
}: {
  record: MinutesRecord;
  workspace: Workspace;
  scopeLabel: string;
  memberName: (id: string) => string;
}) {
  if (typeof document === 'undefined') return null;
  const approved = record.approval === 'approved';
  const approval = [...record.history]
    .reverse()
    .find((event) => event.action === 'approve');
  const published = [...record.history]
    .reverse()
    .find((event) => event.action === 'publish');
  const reference = `${initials(workspace.name)}-${record.date.replaceAll('-', '')}-${record.id
    .replace(/[^a-z0-9]/gi, '')
    .slice(-4)
    .toUpperCase()}`;
  const agenda = items(record.agenda);
  const resolutions = items(record.decisions);
  const discussion = paragraphs(record.discussion);
  const recorder = record.secretary || record.authorName;
  const printedOn = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  let section = 0;
  const heading = (text: string) => (
    <h2>
      <span>{++section}.</span> {text}
    </h2>
  );

  return createPortal(
    <article className="mn-print-document" aria-hidden="true">
      {!approved && <div className="mn-print-watermark">DRAFT</div>}
      <header className="mn-print-letterhead">
        <div className="mn-print-org">
          <span className="mn-print-mark">{initials(workspace.name)}</span>
          <div>
            <strong>{workspace.name}</strong>
            <span>{scopeLabel}</span>
          </div>
        </div>
        <div className="mn-print-ref">
          <strong>
            {record.type === 'event' ? 'Event record' : 'Minutes of meeting'}
          </strong>
          <span>Ref. {reference}</span>
        </div>
      </header>
      <h1>{record.title}</h1>
      <table className="mn-print-meta">
        <tbody>
          <tr>
            <th>Date</th>
            <td>{formatDate(record.date, true)}</td>
            <th>Venue</th>
            <td>{record.venue || '—'}</td>
          </tr>
          <tr>
            <th>Chairperson</th>
            <td>{record.chairperson || '—'}</td>
            <th>Recorded by</th>
            <td>{recorder}</td>
          </tr>
          <tr>
            <th>Status</th>
            <td>
              {approvalLabels[record.approval]} ·{' '}
              {publicationLabels[record.publication]}
            </td>
            <th>Audience</th>
            <td>{visibilityLabels[record.visibility]}</td>
          </tr>
        </tbody>
      </table>

      {record.attendees && (
        <section>
          {heading('Attendance')}
          <p>{record.attendees}</p>
        </section>
      )}
      {!!agenda.length && (
        <section>
          {heading('Agenda')}
          <ol>
            {agenda.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ol>
        </section>
      )}
      {!!discussion.length && (
        <section>
          {heading(record.type === 'event' ? 'Summary' : 'Discussion')}
          {discussion.map((text, index) => (
            <p key={index}>{text}</p>
          ))}
        </section>
      )}
      {!!resolutions.length && (
        <section>
          {heading('Resolutions')}
          <ol className="mn-print-resolutions">
            {resolutions.map((item, index) => (
              <li key={index}>
                <span>R{index + 1}</span>
                {item}
              </li>
            ))}
          </ol>
        </section>
      )}
      {!!record.actions.length && (
        <section>
          {heading('Action items')}
          <table className="mn-print-actions">
            <thead>
              <tr>
                <th>#</th>
                <th>Action</th>
                <th>Responsible</th>
                <th>Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {record.actions.map((action, index) => (
                <tr key={action.id}>
                  <td>{index + 1}</td>
                  <td>{action.title}</td>
                  <td>
                    {action.assigneeIds?.length
                      ? action.assigneeIds.map(memberName).join(', ')
                      : action.assignee || '—'}
                  </td>
                  <td>
                    {action.dueDate ? formatDate(action.dueDate, true) : '—'}
                  </td>
                  <td>{action.done ? 'Done' : 'Open'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {record.nextMeeting && (
        <section>
          {heading('Next meeting')}
          <p>{formatDate(record.nextMeeting, true)}</p>
        </section>
      )}

      <section className="mn-print-approval">
        <p>
          {approval
            ? `Approved by ${approval.by} on ${stamp(approval.at)}${published && record.publication === 'published' ? `; published ${stamp(published.at)}` : ''}.`
            : record.approval === 'pending'
              ? 'Submitted for review — not yet approved.'
              : 'This is a draft and has not been approved.'}
        </p>
        <div className="mn-print-signatures">
          {[
            ['Chairperson', record.chairperson],
            ['Secretary', recorder],
          ].map(([role, name]) => (
            <div key={role}>
              <span className="mn-print-line" />
              <strong>{name || ' '}</strong>
              <small>{role}</small>
              <span className="mn-print-line mn-print-date-line" />
              <small>Date</small>
            </div>
          ))}
        </div>
      </section>
      <footer className="mn-print-footer">
        <span>
          {workspace.name} · Ref. {reference} · Revision {record.revision}
        </span>
        <span>Printed {printedOn} from Minutes</span>
      </footer>
    </article>,
    document.body
  );
}
