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
export default function PublicRecord({ record }: { record: RecordContent }) {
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
    .select(PUBLIC_RECORD_FIELDS)
    .lean();
  if (!record) return { notFound: true };
  const safe = JSON.parse(JSON.stringify(record));
  safe.actions = (safe.actions || []).map(({ assigneeIds, ...action }: { assigneeIds?: string[]; [key: string]: unknown }) => action);
  return { props: { record: safe } };
};
