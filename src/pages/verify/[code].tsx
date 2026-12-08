import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { FiAlertTriangle, FiBookOpen, FiCheckCircle, FiShield } from 'react-icons/fi';
import RecordModel from '@/models/MinutesRecord';
import WorkspaceModel from '@/models/MinutesWorkspace';
import { SignoffModel } from '@/models/MinutesCollaboration';
import { connectToDatabase } from '@/utils/db';
import { getSession } from '@/lib/auth/server';
import { authConfigured } from '@/lib/minutes/server';
import { canRead, membership } from '@/lib/minutes/permissions';
import { kindOf } from '@/lib/minutes/recordKinds';
import { formatFingerprint } from '@/lib/minutes/sealCanonical';
import { sealKey, sealSigningKey, verifySeal, verifySignedSeal } from '@/lib/minutes/seal';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

interface Verified {
  title: string;
  kind: string;
  date: string;
  workspace: string;
  approvedAt: string;
  approvedBy: string;
  fingerprint: string;
  status: 'current' | 'archived' | 'superseded' | 'withdrawn';
  laterApprovalAt: string | null;
  /** When a published correction of this record was approved, if one exists. */
  correctedAt: string | null;
  /** This record is itself a correction of an earlier one. */
  isCorrection: boolean;
  /** Chairperson and secretary who confirmed this approval in Minutes. */
  signoffs: { label: string; name: string; at: string }[];
  /** Links to the full text only for people who may already read it. */
  openUrl: string | null;
  publicUrl: string | null;
}
type Props = { result: 'verified'; record: Verified } | { result: 'demo' } | { result: 'unknown' };

const day = (value: string) =>
  new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const moment = (value: string) =>
  new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });
const statusText: Record<Verified['status'], string> = {
  current: 'This is the current approved version.',
  archived: 'This version is still the approved one; the record has since been archived.',
  superseded: 'A newer approved version of this record exists. Your copy shows an earlier approved version.',
  withdrawn: 'This record’s approval was later withdrawn. Your copy shows what was approved at the time.',
};

export default function VerifyPage(props: Props) {
  return (
    <div className="mn-app mn-public-page mn-verify-page">
      <Head>
        <title>Verify a record — Minutes</title>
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
          <FiShield />
          Record verification
        </span>
      </header>
      <article className="mn-public-document mn-verify-card">
        {props.result === 'verified' ? (
          <>
            <span className={`mn-verify-badge ${props.record.status === 'current' || props.record.status === 'archived' ? 'mn-verify-ok' : 'mn-verify-warn'}`}>
              {props.record.status === 'current' || props.record.status === 'archived' ? <FiCheckCircle /> : <FiAlertTriangle />}
              Authentic record
            </span>
            <h1>{props.record.title}</h1>
            <p className="mn-verify-lead">
              Minutes issued this seal. The record below was approved in {props.record.workspace}. {statusText[props.record.status]}
            </p>
            {props.record.correctedAt && (
              <p className="mn-verify-correction">
                <FiAlertTriangle /> A published correction to this record was approved on {moment(props.record.correctedAt)}. Check the
                correction before relying on this copy.
              </p>
            )}
            <dl className="mn-verify-facts">
              <div>
                <dt>Record</dt>
                <dd>
                  {props.record.kind} · {day(props.record.date)}
                  {props.record.isCorrection ? ' · a correction of an earlier record' : ''}
                </dd>
              </div>
              <div>
                <dt>Workspace</dt>
                <dd>{props.record.workspace}</dd>
              </div>
              <div>
                <dt>Approved</dt>
                <dd>
                  {moment(props.record.approvedAt)} by {props.record.approvedBy}
                </dd>
              </div>
              {props.record.signoffs.map((signoff) => (
                <div key={signoff.label}>
                  <dt>Signed by {signoff.label.toLowerCase()}</dt>
                  <dd>
                    {signoff.name} · {moment(signoff.at)}
                  </dd>
                </div>
              ))}
              {props.record.laterApprovalAt && (
                <div>
                  <dt>Newer approval</dt>
                  <dd>{moment(props.record.laterApprovalAt)}</dd>
                </div>
              )}
              <div className="mn-verify-fingerprint">
                <dt>Fingerprint</dt>
                <dd>{formatFingerprint(props.record.fingerprint)}</dd>
              </div>
            </dl>
            <section className="mn-verify-how">
              <h2>How to check your copy</h2>
              <ol>
                <li>The fingerprint printed beside the QR code on your copy should match the one above exactly.</li>
                <li>The title, date and approval line on your copy should match this page.</li>
                <li>
                  The fingerprint is computed from the approved text. To check the wording itself, compare your copy with the record in
                  Minutes
                  {props.record.publicUrl ? ' or its public page' : ', which people with access to it can open'}.
                </li>
              </ol>
              <div className="mn-verify-links">
                <Link className="mn-button mn-secondary" href="/seal-key">Verify the signature offline</Link>
                {props.record.openUrl && (
                  <Link className="mn-button mn-primary" href={props.record.openUrl}>
                    Open the record
                  </Link>
                )}
                {props.record.publicUrl && (
                  <Link className="mn-button mn-secondary" href={props.record.publicUrl}>
                    Read the public record
                  </Link>
                )}
              </div>
            </section>
          </>
        ) : props.result === 'demo' ? (
          <>
            <span className="mn-verify-badge mn-verify-demo">
              <FiShield /> Demo seal
            </span>
            <h1>This seal comes from the Minutes demo</h1>
            <p className="mn-verify-lead">
              In a real workspace, every approved record prints with a fingerprint and a QR code that opens this page. The page confirms the
              record was approved in Minutes, by whom and when, and whether a newer version has replaced it. Demo records live only in the
              visitor’s browser, so there is nothing on the server to check.
            </p>
            <div className="mn-verify-links">
              <Link className="mn-button mn-primary" href="/">
                Back to the demo
              </Link>
            </div>
          </>
        ) : (
          <>
            <span className="mn-verify-badge mn-verify-bad">
              <FiAlertTriangle /> Not verified
            </span>
            <h1>We could not verify this code</h1>
            <p className="mn-verify-lead">
              The code may have been copied incorrectly, or the record it belongs to is no longer available. If you are checking a printed
              copy, scan the QR code again or type the address exactly as printed. Treat the copy as unverified until it checks out.
            </p>
          </>
        )}
      </article>
      <footer>Verification by Minutes. This page never shows the record’s text.</footer>
    </div>
  );
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, req, res }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  const code = typeof params?.code === 'string' ? params.code : '';
  if (code === 'demo') return { props: { result: 'demo' } };
  const signed = code.startsWith('v2.');
  const key = signed ? sealSigningKey() : sealKey();
  const recordId = code.split('.')[signed ? 1 : 0];
  if (!key || !process.env.MONGODB_URI || !recordId || recordId.length > 100) return { props: { result: 'unknown' } };
  await connectToDatabase();
  const record = (await RecordModel.findOne({ id: recordId }).lean()) as unknown as MinutesRecord | null;
  const verified = signed ? verifySignedSeal(key as NonNullable<ReturnType<typeof sealSigningKey>>, code, record)
    : verifySeal(key as Buffer, code, record);
  if (!record || !verified) return { props: { result: 'unknown' } };
  const workspace = (await WorkspaceModel.findOne({ id: record.workspaceId }).lean()) as unknown as Workspace | null;
  // Signed-in readers who can already open the record get a link to it.
  let openUrl: string | null = null;
  if (authConfigured()) {
    const session = await getSession(req, res).catch(() => null);
    const userId = session?.user?.sub ? String(session.user.sub) : '';
    const member = workspace && userId ? membership(workspace, userId) : undefined;
    if (member && canRead(record, member))
      openUrl = `/?workspaceId=${encodeURIComponent(record.workspaceId)}&recordId=${encodeURIComponent(record.id)}`;
  }
  const isPublic = record.approval === 'approved' && record.publication === 'published' && record.visibility === 'public' && !record.subspaceId;
  // Corrections are new records in the same space; a published one changes how this copy should be read.
  const correction = (await RecordModel.findOne({
    workspaceId: record.workspaceId,
    correctionOfId: record.id,
    approval: 'approved',
    publication: 'published',
  })
    .select('history updatedAt -_id')
    .lean()) as unknown as Pick<MinutesRecord, 'history' | 'updatedAt'> | null;
  // Sign-offs belong to one approval, so only those made for the approval on this copy are shown.
  const kind = kindOf(verified.approval.content.type);
  const signoffs = ((await SignoffModel.find({ recordId: record.id, approvalAt: verified.approval.at })
    .select('role name at -_id')
    .lean()) as unknown as { role: 'chair' | 'secretary'; name: string; at: string }[])
    .sort((a, b) => (a.role === b.role ? 0 : a.role === 'chair' ? -1 : 1))
    .map((entry) => ({ label: entry.role === 'chair' ? kind.chairperson : kind.secretary, name: entry.name, at: new Date(entry.at).toISOString() }));
  const correctedAt = correction ? [...(correction.history || [])].reverse().find((event) => event.action === 'approve')?.at || correction.updatedAt : null;
  return {
    props: {
      result: 'verified',
      record: {
        title: verified.approval.content.title,
        kind: kind.noun,
        date: verified.approval.content.date,
        workspace: workspace?.name || 'a Minutes workspace',
        approvedAt: verified.approval.at,
        approvedBy: verified.approval.by,
        fingerprint: verified.digest,
        status: verified.status,
        laterApprovalAt: verified.status === 'superseded' && verified.latest ? verified.latest.at : null,
        correctedAt,
        isCorrection: !!record.correctionOfId,
        signoffs,
        openUrl,
        publicUrl: isPublic && verified.status === 'current' ? `/public/${encodeURIComponent(record.id)}` : null,
      },
    },
  };
};
