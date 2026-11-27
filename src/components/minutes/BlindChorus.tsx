import { useEffect, useState, type FormEvent } from 'react';
import { FiEye, FiEyeOff, FiLock, FiUsers } from 'react-icons/fi';
import {
  chorusRevealed,
  parseChorus,
  summarizeChorus,
  type ChorusEntry,
} from '@/lib/minutes/chorus';
import type { FutureOutcome } from '@/lib/minutes/futureWitness';
import { request } from './shared';

interface MyEstimate {
  probability: number;
  expectedGroupProbability: number;
  signal: string;
  createdAt: string;
}
interface Summary {
  count: number;
  mean: number;
  expectedMean: number;
  gap: number;
  median: number;
  low: number;
  high: number;
  groupBrier: number | null;
  voices: Pick<
    ChorusEntry,
    'probability' | 'expectedGroupProbability' | 'signal'
  >[];
}
interface ChorusData {
  phase: 'collecting' | 'revealed';
  count: number;
  canContribute: boolean;
  mine: MyEstimate | null;
  summary: Summary | null;
}
const demoKey = (identityId: string, witnessId: string) =>
  `minutes-demo-chorus-v1:${identityId}:${witnessId}`;
const today = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });

/** Opens on demand so a large Future Witness page does not make a request for every card. */
export default function BlindChorus({
  demo,
  identityId,
  workspaceId,
  witnessId,
  reviewAt,
  status,
  outcome,
}: {
  demo: boolean;
  identityId: string;
  workspaceId: string;
  witnessId: string;
  reviewAt: string;
  status: string;
  outcome: FutureOutcome | null;
}) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<ChorusData | null>(null);
  const [probability, setProbability] = useState(50);
  const [expectedGroupProbability, setExpectedGroupProbability] = useState(50);
  const [signal, setSignal] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    if (demo) {
      let entries: ChorusEntry[] = [];
      try {
        const stored = JSON.parse(
          localStorage.getItem(demoKey(identityId, witnessId)) || '[]'
        );
        entries = Array.isArray(stored) ? stored : [];
      } catch {
        entries = [];
      }
      const revealed = chorusRevealed(reviewAt, status, today());
      const mine = entries.find((entry) => entry.userId === identityId) || null;
      if (active) {
        setData({
          phase: revealed ? 'revealed' : 'collecting',
          count: entries.length,
          canContribute: !revealed,
          mine,
          summary: revealed ? summarizeChorus(entries, outcome) : null,
        });
        setLoading(false);
      }
      return () => {
        active = false;
      };
    }
    request(
      `chorus?workspaceId=${encodeURIComponent(workspaceId)}&witnessId=${encodeURIComponent(witnessId)}`
    )
      .then((result) => {
        if (active) setData(result);
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    open,
    version,
    demo,
    identityId,
    workspaceId,
    witnessId,
    reviewAt,
    status,
    outcome,
  ]);
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(
      () => setVersion((current) => current + 1),
      60000
    );
    return () => window.clearInterval(timer);
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const values = parseChorus({
        probability,
        expectedGroupProbability,
        signal,
      });
      if (demo) {
        const key = demoKey(identityId, witnessId);
        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
        const stored = Array.isArray(parsed) ? (parsed as ChorusEntry[]) : [];
        if (stored.some((entry) => entry.userId === identityId))
          throw new Error('You have already locked an estimate.');
        localStorage.setItem(
          key,
          JSON.stringify([
            ...stored,
            {
              id: crypto.randomUUID(),
              workspaceId,
              witnessId,
              userId: identityId,
              ...values,
              createdAt: new Date().toISOString(),
            },
          ])
        );
      } else {
        await request('chorus', 'POST', { workspaceId, witnessId, ...values });
      }
      setVersion((current) => current + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not lock your estimate.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mn-chorus">
      <button
        type="button"
        className="mn-chorus-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <FiUsers /> Blind Chorus{' '}
        <span>
          {open ? 'Hide' : 'Open'} <FiEye />
        </span>
      </button>
      {open && (
        <div className="mn-chorus-body">
          <p>
            Make an independent estimate before the review date. Others cannot
            see it while the chorus is collecting.
          </p>
          {loading && <p role="status">Loading chorus…</p>}
          {error && (
            <p className="mn-alert" role="alert">
              {error}
            </p>
          )}
          {data && !loading && (
            <>
              <div className="mn-chorus-status">
                <span>
                  {data.phase === 'collecting' ? <FiEyeOff /> : <FiEye />}
                  {data.phase === 'collecting'
                    ? 'Estimates hidden until review'
                    : 'Independent estimates revealed'}
                </span>
                <strong>
                  {data.count} locked{' '}
                  {data.count === 1 ? 'estimate' : 'estimates'}
                </strong>
              </div>
              {data.mine && (
                <p className="mn-chorus-mine">
                  <FiLock /> Your locked view:{' '}
                  <strong>{data.mine.probability}%</strong> chance of yes. You
                  thought the group average would be{' '}
                  <strong>{data.mine.expectedGroupProbability}%</strong>.
                </p>
              )}
              {data.phase === 'collecting' &&
                data.canContribute &&
                !data.mine && (
                  <form onSubmit={submit} className="mn-chorus-form">
                    <label>
                      Your own chance of yes <strong>{probability}%</strong>
                      <input
                        type="range"
                        min="1"
                        max="99"
                        value={probability}
                        onChange={(event) =>
                          setProbability(Number(event.target.value))
                        }
                      />
                    </label>
                    <label>
                      What average chance do you expect the group to give?{' '}
                      <strong>{expectedGroupProbability}%</strong>
                      <input
                        type="range"
                        min="1"
                        max="99"
                        value={expectedGroupProbability}
                        onChange={(event) =>
                          setExpectedGroupProbability(
                            Number(event.target.value)
                          )
                        }
                      />
                    </label>
                    <label>
                      A signal you are watching (optional)
                      <textarea
                        maxLength={500}
                        value={signal}
                        onChange={(event) => setSignal(event.target.value)}
                        placeholder="What evidence might change your mind?"
                        rows={2}
                      />
                    </label>
                    <small>
                      Your estimate cannot be edited. After review, all source
                      readers can see the distribution and written signals
                      without names; wording may still identify you.
                    </small>
                    <button className="mn-button mn-primary" disabled={busy}>
                      <FiLock /> Lock independent estimate
                    </button>
                  </form>
                )}
              {data.phase === 'revealed' && data.summary && (
                <>
                  <div className="mn-chorus-stats">
                    <div>
                      <strong>{data.summary.mean}%</strong>
                      <span>average private estimate</span>
                    </div>
                    <div>
                      <strong>{data.summary.expectedMean}%</strong>
                      <span>average expected group view</span>
                    </div>
                    <div>
                      <strong>
                        {data.summary.gap > 0 ? '+' : ''}
                        {data.summary.gap} pts
                      </strong>
                      <span>expectation gap</span>
                    </div>
                  </div>
                  <p className="mn-chorus-range">
                    Private estimates ranged from {data.summary.low}% to{' '}
                    {data.summary.high}%; median {data.summary.median}%.
                    {data.summary.groupBrier !== null &&
                      ` Group Brier score: ${data.summary.groupBrier.toFixed(2)} (lower is better).`}
                  </p>
                  {data.summary.voices.some((voice) => voice.signal) && (
                    <details>
                      <summary>Signals people watched</summary>
                      <ul>
                        {data.summary.voices
                          .filter((voice) => voice.signal)
                          .map((voice, index) => (
                            <li key={`${voice.probability}:${index}`}>
                              <strong>{voice.probability}%:</strong>{' '}
                              {voice.signal}
                            </li>
                          ))}
                      </ul>
                    </details>
                  )}
                </>
              )}
              {data.phase === 'revealed' && !data.summary && (
                <p>No estimates were locked before the review.</p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
