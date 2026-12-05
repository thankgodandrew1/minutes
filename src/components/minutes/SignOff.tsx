import { useCallback, useEffect, useState } from 'react';
import { FiCheckCircle, FiEdit3 } from 'react-icons/fi';
import { canSign, latestApprovalAt, type Signoff, type SignoffRole } from '@/lib/minutes/collaboration';
import { kindOf } from '@/lib/minutes/recordKinds';
import type { Member, MinutesRecord, Workspace } from '@/lib/minutes/types';
import type { Identity } from './context';
import { useDemoList } from './demoStore';
import { request, useConfirm } from './shared';

const EVENT = 'minutes-signoffs';
/** In the demo, "current" stands for the record's latest approval, whatever its date. */
const seed = (): Signoff[] => [
  { id: 'demo-signoff-1', workspaceId: 'demo-org', recordId: 'demo-record-5', approvalAt: 'current', role: 'secretary', userId: 'p-ada',
    name: 'Ada Okafor', at: new Date(Date.now() - 4 * 86400000).toISOString() },
];
const when = (value: string) =>
  new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Sign-offs for a record's current approval, kept in step between the record view and its printout. */
export function useSignoffs(record: MinutesRecord, demo: boolean) {
  const approvalAt = latestApprovalAt(record);
  const approved = record.approval === 'approved' && !!approvalAt;
  const [demoList, setDemoList] = useDemoList<Signoff>('signoffs', seed, demo && approved);
  const [loaded, setLoaded] = useState<Signoff[]>([]);
  const load = useCallback(() => {
    if (demo || !approved) return;
    request(`signoffs?workspaceId=${encodeURIComponent(record.workspaceId)}&recordId=${encodeURIComponent(record.id)}`)
      .then((data) => setLoaded(data.signoffs || []))
      .catch(() => {});
  }, [demo, approved, record.workspaceId, record.id]);
  useEffect(() => {
    load();
    const refresh = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === record.id) load();
    };
    window.addEventListener(EVENT, refresh);
    return () => window.removeEventListener(EVENT, refresh);
  }, [load, record.id]);
  const signoffs = !approved
    ? []
    : demo
      ? demoList.filter((entry) => entry.recordId === record.id && (entry.approvalAt === approvalAt || entry.approvalAt === 'current'))
      : loaded;
  async function sign(role: SignoffRole, identity: Identity) {
    if (demo) {
      if (signoffs.some((entry) => entry.role === role || entry.userId === identity.id)) throw new Error('You or someone else has already signed in that role.');
      setDemoList((all) => [...all, { id: `demo-signoff-${crypto.randomUUID()}`, workspaceId: record.workspaceId, recordId: record.id,
        approvalAt: approvalAt || 'current', role, userId: identity.id, name: identity.name, at: new Date().toISOString() }]);
    } else {
      const data = await request('signoffs', 'POST', { workspaceId: record.workspaceId, recordId: record.id, role });
      setLoaded(data.signoffs || []);
      window.dispatchEvent(new CustomEvent(EVENT, { detail: record.id }));
    }
  }
  return { signoffs, sign, approved };
}

/** Chairperson and secretary confirm approved minutes as a true record, with their name and the time. */
export default function SignOff({
  demo,
  record,
  workspace,
  member,
  identity,
  run,
}: {
  demo: boolean;
  record: MinutesRecord;
  workspace: Workspace;
  member: Member | undefined;
  identity: Identity;
  run: (operation: () => Promise<void>) => Promise<void>;
}) {
  const confirm = useConfirm();
  const { signoffs, sign, approved } = useSignoffs(record, demo);
  if (!approved || workspace.kind === 'personal') return null;
  const kind = kindOf(record.type);
  const allowed = canSign(record, member, workspace);
  const signedByMe = signoffs.some((entry) => entry.userId === identity.id);
  const slots: { role: SignoffRole; label: string; named: string }[] = [
    { role: 'chair', label: kind.chairperson, named: record.chairperson },
    { role: 'secretary', label: kind.secretary, named: record.secretary || record.authorName },
  ];
  async function signAs(role: SignoffRole, label: string) {
    const ok = await confirm({
      title: `Sign as ${label.toLowerCase()}?`,
      message: `You confirm that “${record.title}” is a true record. Your name (${identity.name}) and the time are kept with this approval and printed on copies. It cannot be undone.`,
      confirmLabel: 'Sign',
    });
    if (!ok) return;
    await run(async () => {
      await sign(role, identity);
    });
  }
  return (
    <section className="mn-detail-section mn-signoff" aria-label="Sign-off">
      <h3>
        <FiEdit3 /> Sign-off
      </h3>
      <p className="mn-signoff-note">Sign-off confirms the approved record as true. It belongs to this approval: if the record is re-approved, it is signed again.</p>
      <div className="mn-signoff-slots">
        {slots.map(({ role, label, named }) => {
          const done = signoffs.find((entry) => entry.role === role);
          return (
            <div key={role} className={`mn-signoff-slot ${done ? 'mn-signed' : ''}`}>
              <small>{label}</small>
              {done ? (
                <>
                  <strong>
                    <FiCheckCircle /> {done.name}
                  </strong>
                  <span>Signed {when(done.at)}</span>
                </>
              ) : (
                <>
                  <strong className="mn-signoff-pending">{named ? `${named} has not signed` : 'Not signed yet'}</strong>
                  {allowed && !signedByMe && (
                    <button className="mn-button mn-secondary" onClick={() => signAs(role, label)}>
                      Sign as {label.toLowerCase()}
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** The signature blocks on the printed record, showing electronic sign-offs where they exist. */
export function PrintSignatures({ record, demo, recorder }: { record: MinutesRecord; demo: boolean; recorder: string }) {
  const { signoffs } = useSignoffs(record, demo);
  const kind = kindOf(record.type);
  return (
    <div className="mn-print-signatures">
      {(
        [
          ['chair', kind.chairperson, record.chairperson],
          ['secretary', kind.secretary, recorder],
        ] as const
      ).map(([role, label, name]) => {
        const done = signoffs.find((entry) => entry.role === role);
        return (
          <div key={role}>
            {done ? <span className="mn-print-esign">Signed electronically in Minutes</span> : <span className="mn-print-line" />}
            <strong>{done ? done.name : name || ' '}</strong>
            <small>{label}</small>
            {done ? <span className="mn-print-esign-date">{when(done.at)}</span> : <span className="mn-print-line mn-print-date-line" />}
            <small>Date</small>
          </div>
        );
      })}
    </div>
  );
}
