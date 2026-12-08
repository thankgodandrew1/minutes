import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { FiBookOpen, FiGlobe } from 'react-icons/fi';
import RecordModel from '@/models/MinutesRecord';
import { connectToDatabase } from '@/utils/db';
import type { RecordContent } from '@/lib/minutes/types';
import { kindOf } from '@/lib/minutes/recordKinds';
import {
  PUBLIC_RECORD_FIELDS,
  publicRecordCriteria,
} from '@/lib/minutes/permissions';
type PublicCorrection = { href: string; title: string; reason?: string; direction: 'newer' | 'earlier' };
export default function PublicRecord({ record, correction }: { record: RecordContent; correction?: PublicCorrection }) {
  return (
    <div className="mn-app mn-public-page">
      <Head>
        <title>{record.title + ' — Minutes'}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <header>
        <Link href="/" className="mn-brand">
          <span className="mn-logo">
            <FiBookOpen />
          </span>
          minutes.
        </Link>
        <span>
          <FiGlobe />
          Public record
        </span>
      </header>
      <article className="mn-public-document">
        <span className="mn-eyebrow">{kindOf(record.type).noun.toUpperCase()} · PUBLISHED & APPROVED</span>
        <h1>{record.title}</h1>
        {correction && <aside className="mn-public-correction">
          <strong>{correction.direction === 'newer' ? 'A correction was published later' : 'This record corrects an earlier record'}</strong>
          {correction.reason && <p>Reason: {correction.reason}</p>}
          <Link href={correction.href}>{correction.direction === 'newer' ? 'Read the correction' : 'Read the original'}: {correction.title}</Link>
        </aside>}
        <p className="mn-public-date">
          {new Date(`${record.date}T12:00:00`).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
          {record.venue ? ` · ${record.venue}` : ''}
        </p>
        {(record.type === 'event'
          ? (['chairperson', 'secretary', 'attendees', 'discussion', 'decisions', 'agenda'] as const)
          : (['chairperson', 'secretary', 'attendees', 'agenda', 'discussion', 'decisions'] as const)
        ).map(
          (field) =>
            record[field] && (
              <section key={field}>
                <h2>{kindOf(record.type)[field]}</h2>
                <p>{record[field]}</p>
              </section>
            )
        )}
        {!!record.actions.length && (
          <section>
            <h2>{kindOf(record.type).actions}</h2>
            <ul>
              {record.actions.map((a, i) => (
                <li key={i}>
                  {a.title} — {a.assignee}
                  {a.dueDate ? ` · Due ${a.dueDate}` : ''}
                </li>
              ))}
            </ul>
          </section>
        )}
        {record.nextMeeting && kindOf(record.type).nextMeeting && (
          <section>
            <h2>{kindOf(record.type).nextMeeting}</h2>
            <p>{record.nextMeeting}</p>
          </section>
        )}
      </article>
      <footer>Preserved with Minutes.</footer>
    </div>
  );
}
export const getServerSideProps: GetServerSideProps = async ({
  params,
  res,
}) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!process.env.MONGODB_URI || typeof params?.id !== 'string')
    return { notFound: true };
  if (params.id.length > 100) return { notFound: true };
  await connectToDatabase();
  // Re-queried on every request (never cached), so unpublishing removes access immediately.
  const record = await RecordModel.findOne({
    id: params.id,
    ...publicRecordCriteria,
  })
    .select(`${PUBLIC_RECORD_FIELDS} id workspaceId correctionOfId correctionReason`)
    .lean();
  if (!record) return { notFound: true };
  const raw = JSON.parse(JSON.stringify(record));
  const { id, workspaceId, correctionOfId, correctionReason, ...safe } = raw;
  safe.actions = (safe.actions || []).map(({ assigneeIds, ...action }: { assigneeIds?: string[]; [key: string]: unknown }) => action);
  const related = (correctionOfId
    ? await RecordModel.findOne({ id: correctionOfId, workspaceId, ...publicRecordCriteria }).select('id title -_id').lean()
    : await RecordModel.findOne({ correctionOfId: id, workspaceId, ...publicRecordCriteria }).select('id title correctionReason -_id').lean()) as
      { id: string; title: string; correctionReason?: string } | null;
  const correction = related ? {
    href: `/public/${related.id}`,
    title: related.title,
    ...(correctionOfId ? { reason: correctionReason } : { reason: related.correctionReason }),
    direction: correctionOfId ? 'earlier' : 'newer',
  } : null;
  return { props: { record: safe, ...(correction ? { correction } : {}) } };
};
