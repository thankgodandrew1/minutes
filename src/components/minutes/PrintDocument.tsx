import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { kindOf } from '@/lib/minutes/recordKinds';
import {
  approvalLabels,
  publicationLabels,
  visibilityLabels,
} from '@/lib/minutes/states';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';
import type { CorrectionLink } from '@/lib/minutes/corrections';
import { formatDate, initials } from './shared';
import RecordSeal from './RecordSeal';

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
  laterCorrection,
  demo = false,
}: {
  record: MinutesRecord;
  workspace: Workspace;
  scopeLabel: string;
  memberName: (id: string) => string;
  laterCorrection?: CorrectionLink | null;
  demo?: boolean;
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
  const kind = kindOf(record.type);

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
      {record.correctionOfId && <p className="mn-print-correction">
        Correction of record {record.correctionOfId}. Reason: {record.correctionReason || 'See linked source record.'}
      </p>}
      {laterCorrection?.approval === 'approved' && laterCorrection.publication === 'published' &&
        <p className="mn-print-correction">A later published correction exists: {laterCorrection.title} (record {laterCorrection.id}).</p>}
      <table className="mn-print-meta">
        <tbody>
          <tr>
            <th>Date</th>
            <td>{formatDate(record.date, true)}</td>
            <th>{kind.venue}</th>
            <td>{record.venue || '—'}</td>
          </tr>
          <tr>
            <th>{kind.chairperson}</th>
            <td>{record.chairperson || '—'}</td>
            <th>{record.type === 'event' ? kind.secretary : 'Recorded by'}</th>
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

      {(() => {
        const event = record.type === 'event';
        const parts: { key: string; title: string; body: ReactNode }[] = [];
        if (record.attendees) parts.push({ key: 'attendees', title: kind.attendees, body: <p>{record.attendees}</p> });
        const agendaPart = agenda.length
          ? { key: 'agenda', title: kind.agenda, body: <ol>{agenda.map((item, index) => <li key={index}>{item}</li>)}</ol> }
          : null;
        if (!event && agendaPart) parts.push(agendaPart);
        if (discussion.length)
          parts.push({ key: 'discussion', title: kind.discussion, body: <>{discussion.map((text, index) => <p key={index}>{text}</p>)}</> });
        if (resolutions.length)
          parts.push({
            key: 'decisions',
            title: event ? kind.decisions : 'Resolutions',
            // Meetings number their resolutions (R1, R2…); event highlights are a plain list.
            body: event ? (
              <ul className="mn-print-highlights">{resolutions.map((item, index) => <li key={index}>{item}</li>)}</ul>
            ) : (
              <ol className="mn-print-resolutions">
                {resolutions.map((item, index) => (
                  <li key={index}>
                    <span>R{index + 1}</span>
                    {item}
                  </li>
                ))}
              </ol>
            ),
          });
        if (event && agendaPart) parts.push(agendaPart);
        if (record.actions.length)
          parts.push({
            key: 'actions',
            title: kind.actions,
            body: (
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
                      <td>{action.assigneeIds?.length ? action.assigneeIds.map(memberName).join(', ') : action.assignee || '—'}</td>
                      <td>{action.dueDate ? formatDate(action.dueDate, true) : '—'}</td>
                      <td>{action.done ? 'Done' : 'Open'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ),
          });
        if (kind.nextMeeting && record.nextMeeting)
          parts.push({ key: 'next', title: kind.nextMeeting, body: <p>{formatDate(record.nextMeeting, true)}</p> });
        return parts.map((part, index) => (
          <section key={part.key}>
            <h2>
              <span>{index + 1}.</span> {part.title}
            </h2>
            {part.body}
          </section>
        ));
      })()}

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
            [kind.chairperson, record.chairperson],
            [kind.secretary, recorder],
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
        {approved && <RecordSeal record={record} demo={demo} />}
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
