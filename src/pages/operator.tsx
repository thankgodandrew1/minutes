/* eslint-disable @next/next/no-css-tags -- The operator stylesheet loads only on this route. */
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  FiActivity,
  FiAlertTriangle,
  FiArrowLeft,
  FiBookOpen,
  FiBriefcase,
  FiDatabase,
  FiFileText,
  FiGrid,
  FiKey,
  FiLock,
  FiRefreshCw,
  FiSearch,
  FiSettings,
  FiShield,
  FiUsers,
} from 'react-icons/fi';

type Role = 'owner' | 'operations' | 'support' | 'auditor';
type Access =
  { authenticated: false } | { authenticated: true; role: Role; email: string };
type Section =
  | 'overview'
  | 'workspaces'
  | 'accounts'
  | 'cases'
  | 'incidents'
  | 'backup'
  | 'audit'
  | 'operators'
  | 'flags'
  | 'system';
type Row = Record<string, any>;
type Listing = {
  rows?: Row[];
  total?: number;
  page?: number;
  summary?: Row;
  configuration?: Row;
};
const pageSize = 25;

const sections: {
  id: Section;
  label: string;
  icon: typeof FiGrid;
  roles?: Role[];
}[] = [
  { id: 'overview', label: 'Command centre', icon: FiGrid },
  { id: 'workspaces', label: 'Workspaces', icon: FiBriefcase },
  { id: 'accounts', label: 'Accounts', icon: FiUsers },
  { id: 'cases', label: 'Support cases', icon: FiFileText },
  { id: 'incidents', label: 'Incidents', icon: FiAlertTriangle },
  { id: 'backup', label: 'Recovery', icon: FiDatabase },
  { id: 'flags', label: 'Feature controls', icon: FiKey },
  { id: 'audit', label: 'Platform audit', icon: FiActivity },
  { id: 'operators', label: 'Operators', icon: FiShield, roles: ['owner'] },
  { id: 'system', label: 'Configuration', icon: FiSettings },
];

async function call(path: string, method = 'GET', body?: object) {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new RequestError(
      data.error || `Request failed (${response.status}).`,
      response.status
    );
  return data;
}
class RequestError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}
const when = (value: unknown) =>
  value ? new Date(String(value)).toLocaleString() : '—';
const number = (value: unknown) => Number(value || 0).toLocaleString();

export default function OperatorPage() {
  const [access, setAccess] = useState<Access | null>(null);
  const [accessError, setAccessError] = useState('');
  const [accessMode, setAccessMode] = useState<'login' | 'setup'>('login');
  const [operatorEmail, setOperatorEmail] = useState('');
  const [operatorPassword, setOperatorPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [section, setSection] = useState<Section>('overview');
  const [data, setData] = useState<Listing>({});
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [setupCode, setSetupCode] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpUri, setTotpUri] = useState('');
  const [code, setCode] = useState('');
  const [selectedAccount, setSelectedAccount] = useState<Row | null>(null);
  const [reason, setReason] = useState('');
  const [editing, setEditing] = useState<Row | null>(null);
  const [updateNote, setUpdateNote] = useState('');
  const [updateStatus, setUpdateStatus] = useState('');
  const [oneTimeCode, setOneTimeCode] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantRole, setGrantRole] = useState<Role>('support');
  const [roleTarget, setRoleTarget] = useState<Row | null>(null);
  const [newRole, setNewRole] = useState<Role>('support');
  const [roleAction, setRoleAction] = useState<'role' | 'disable'>('role');
  const [roleReason, setRoleReason] = useState('');
  const [flagTarget, setFlagTarget] = useState<Row | null>(null);
  const [flagReason, setFlagReason] = useState('');

  const refreshAccess = useCallback(async () => {
    try {
      setAccess(await call('/api/operator/access'));
      setAccessError('');
    } catch (cause) {
      setAccessError(
        cause instanceof Error ? cause.message : 'Operator access unavailable.'
      );
    }
  }, []);
  useEffect(() => {
    refreshAccess();
  }, [refreshAccess]);

  const refresh = useCallback(async () => {
    if (!access?.authenticated) return;
    setLoading(true);
    setError('');
    try {
      setData(
        await call(
          `/api/operator/console?section=${section}&page=${page}&q=${encodeURIComponent(q)}`
        )
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to load the console.'
      );
    } finally {
      setLoading(false);
    }
  }, [access?.authenticated, section, page, q]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  function choose(next: Section) {
    setSection(next);
    setPage(1);
    setQ('');
    setEditing(null);
    setSelectedAccount(null);
    setNotice('');
  }
  async function mutate(
    target: Section,
    method: 'POST' | 'PATCH',
    body: object,
    success: string
  ) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await call(
        `/api/operator/console?section=${target}`,
        method,
        body
      );
      setNotice(success);
      await refresh();
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save.');
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function accessAction(
    event: FormEvent,
    action: 'begin' | 'complete' | 'login'
  ) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (action === 'complete' && operatorPassword !== confirmPassword)
        throw new Error('Operator passwords do not match.');
      const result = await call(
        '/api/operator/access',
        'POST',
        action === 'begin'
          ? { action, email: operatorEmail, setupCode }
          : action === 'complete'
            ? {
                action,
                email: operatorEmail,
                setupCode,
                password: operatorPassword,
                code,
              }
            : { action, email: operatorEmail, password: operatorPassword, code }
      );
      if (action === 'begin') {
        setTotpSecret(result.secret);
        setTotpUri(result.uri);
      } else {
        setCode('');
        setOperatorPassword('');
        setConfirmPassword('');
        setSetupCode('');
        setTotpSecret('');
        setTotpUri('');
        await refreshAccess();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }

  if (accessError || !access)
    return (
      <div className="op-entry">
        <Head>
          <title>Minutes operator</title>
          <link rel="stylesheet" href="/operator.css" />
          <meta name="robots" content="noindex,nofollow" />
        </Head>
        <div className="op-access-card">
          <FiLock size={28} />
          <h1>Minutes operator</h1>
          <p>{accessError || 'Checking your access…'}</p>
          {accessError && <button onClick={refreshAccess}>Try again</button>}
          {accessError && <Link href="/">Return to Minutes</Link>}
        </div>
      </div>
    );
  if (!access.authenticated)
    return (
      <div className="op-entry">
        <Head>
          <title>Operator sign in · Minutes</title>
          <link rel="stylesheet" href="/operator.css" />
          <meta name="robots" content="noindex,nofollow" />
        </Head>
        <div className="op-access-card">
          <FiShield size={30} />
          <h1>
            {accessMode === 'setup'
              ? 'Set up operator access'
              : 'Operator sign in'}
          </h1>
          <p>
            Use your operator credentials. This sign-in is separate from your
            Minutes account.
          </p>
          <div className="op-auth-switch">
            <button
              type="button"
              aria-pressed={accessMode === 'login'}
              onClick={() => {
                setAccessMode('login');
                setError('');
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={accessMode === 'setup'}
              onClick={() => {
                setAccessMode('setup');
                setError('');
              }}
            >
              First-time setup
            </button>
          </div>
          <form
            onSubmit={(event) =>
              accessAction(
                event,
                accessMode === 'login'
                  ? 'login'
                  : totpSecret
                    ? 'complete'
                    : 'begin'
              )
            }
          >
            <label>
              Operator email
              <input
                type="email"
                value={operatorEmail}
                onChange={(event) => setOperatorEmail(event.target.value)}
                autoComplete="username"
                required
              />
            </label>
            {accessMode === 'setup' && (
              <label>
                One-time setup code
                <input
                  value={setupCode}
                  onChange={(event) => setSetupCode(event.target.value)}
                  autoComplete="off"
                  required
                />
              </label>
            )}
            {totpSecret && accessMode === 'setup' && (
              <div className="op-setup">
                <p>Add this private key to your authenticator app.</p>
                <code>{totpSecret}</code>
                <a href={totpUri}>Open authenticator app</a>
              </div>
            )}
            {(accessMode === 'login' || !!totpSecret) && (
              <>
                <label>
                  Operator password
                  <input
                    type="password"
                    value={operatorPassword}
                    onChange={(event) =>
                      setOperatorPassword(event.target.value)
                    }
                    autoComplete={
                      accessMode === 'login'
                        ? 'current-password'
                        : 'new-password'
                    }
                    minLength={accessMode === 'setup' ? 14 : undefined}
                    required
                  />
                </label>
                {accessMode === 'setup' && (
                  <label>
                    Confirm operator password
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      autoComplete="new-password"
                      minLength={14}
                      required
                    />
                  </label>
                )}
                <label>
                  Six-digit authenticator code
                  <input
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    autoComplete="one-time-code"
                    required
                  />
                </label>
              </>
            )}
            <button disabled={busy}>
              {accessMode === 'login'
                ? 'Sign in to operator console'
                : totpSecret
                  ? 'Complete operator setup'
                  : 'Start setup'}
            </button>
          </form>
          {error && (
            <p className="op-error" role="alert">
              {error}
            </p>
          )}
          <Link href="/">Return to Minutes</Link>
        </div>
      </div>
    );

  const canSupport = access.role !== 'auditor';
  const canOperate = access.role === 'owner' || access.role === 'operations';

  return (
    <div className="op-shell">
      <Head>
        <title>
          {sections.find((item) => item.id === section)?.label} · Minutes
          operator
        </title>
        <meta name="robots" content="noindex,nofollow" />
        <link rel="stylesheet" href="/operator.css" />
      </Head>
      <aside className="op-sidebar">
        <div className="op-brand">
          <FiBookOpen />
          <span>
            minutes<span className="op-brand-dot">.</span>
            <small>Operator console</small>
          </span>
        </div>
        <div className="op-nav-label">PLATFORM</div>
        <nav aria-label="Operator navigation">
          {sections
            .filter((item) => !item.roles || item.roles.includes(access.role))
            .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={section === id ? 'op-active' : ''}
                onClick={() => choose(id)}
              >
                <Icon />
                <span>{label}</span>
              </button>
            ))}
        </nav>
        <div className="op-sidebar-foot">
          <span className="op-role">{access.role}</span>
          <button
            onClick={async () => {
              await call('/api/operator/access', 'POST', { action: 'logout' });
              setAccess({ authenticated: false });
            }}
          >
            <FiLock /> Sign out of operator console
          </button>
          <Link href="/">
            <FiArrowLeft /> Back to Minutes
          </Link>
        </div>
      </aside>
      <main className="op-main">
        <header className="op-header">
          <div>
            <span className="op-eyebrow">MINUTES PLATFORM</span>
            <h1>{sections.find((item) => item.id === section)?.label}</h1>
          </div>
          <button
            className="op-icon-button"
            title="Refresh"
            aria-label="Refresh"
            onClick={refresh}
          >
            <FiRefreshCw />
          </button>
        </header>
        {notice && (
          <div className="op-notice" role="status">
            {notice}
          </div>
        )}
        {error && (
          <div className="op-error" role="alert">
            {error}
          </div>
        )}
        {section === 'overview' && (
          <Overview value={data.summary} onOpen={choose} />
        )}
        {section === 'system' && <System value={data.configuration} />}
        {section !== 'overview' && section !== 'system' && (
          <>
            <div className="op-toolbar">
              <div className="op-search">
                <FiSearch />
                <input
                  value={q}
                  onChange={(event) => {
                    setQ(event.target.value);
                    setPage(1);
                  }}
                  placeholder={`Search ${section}`}
                  aria-label={`Search ${section}`}
                />
              </div>
              <span>
                {loading ? 'Loading…' : `${number(data.total)} results`}
              </span>
            </div>
            {section === 'workspaces' && (
              <div className="op-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Workspace</th>
                      <th>Type</th>
                      <th>Members</th>
                      <th>Records</th>
                      <th>File storage</th>
                      <th>Last record</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.rows || []).map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.name}</strong>
                          <small>{row.id}</small>
                        </td>
                        <td>{row.kind}</td>
                        <td>{number(row.memberCount)}</td>
                        <td>{number(row.recordCount)}</td>
                        <td>
                          {(Number(row.fileBytes || 0) / 1024 / 1024).toFixed(
                            1
                          )}{' '}
                          MB
                        </td>
                        <td>{when(row.lastRecordAt)}</td>
                        <td>{when(row.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {section === 'accounts' && (
              <>
                <div className="op-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Verified</th>
                        <th>Created</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.rows || []).map((row) => (
                        <tr key={row.id}>
                          <td>
                            <strong>{row.name || 'Unnamed'}</strong>
                            <small>{row.email}</small>
                            <small>{row.id}</small>
                          </td>
                          <td>{row.emailVerified ? 'Yes' : 'No'}</td>
                          <td>{when(row.createdAt)}</td>
                          <td>
                            {canOperate && (
                              <button
                                className="op-text-button"
                                onClick={() => {
                                  setSelectedAccount(row);
                                  setReason('');
                                }}
                              >
                                Revoke sessions
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {selectedAccount && (
                  <form
                    className="op-form op-inline-form"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const result = await mutate(
                        'accounts',
                        'POST',
                        {
                          action: 'revoke_sessions',
                          id: selectedAccount.id,
                          reason,
                        },
                        'Sessions revoked.'
                      );
                      if (result) {
                        setSelectedAccount(null);
                        setReason('');
                      }
                    }}
                  >
                    <h3>Revoke sessions for {selectedAccount.email}</h3>
                    <p>
                      This signs the person out of Minutes and the operator
                      console. Record the reason for the audit trail.
                    </p>
                    <label>
                      Reason
                      <input
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        maxLength={300}
                        required
                      />
                    </label>
                    <div className="op-form-actions">
                      <button disabled={busy}>Revoke sessions</button>
                      <button
                        type="button"
                        className="op-secondary"
                        onClick={() => setSelectedAccount(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
            {section === 'cases' && (
              <>
                <CollectionRows
                  rows={data.rows || []}
                  kind="cases"
                  editable={!!canSupport}
                  onEdit={(row) => {
                    setEditing(row);
                    setUpdateStatus(row.status);
                    setUpdateNote('');
                  }}
                />
                {canSupport && (
                  <CaseForm
                    busy={busy}
                    onSubmit={async (form) => {
                      const result = await mutate(
                        'cases',
                        'POST',
                        form,
                        'Support case opened.'
                      );
                      return !!result;
                    }}
                  />
                )}
                {editing && (
                  <UpdateForm
                    kind="cases"
                    row={editing}
                    status={updateStatus}
                    setStatus={setUpdateStatus}
                    note={updateNote}
                    setNote={setUpdateNote}
                    busy={busy}
                    onCancel={() => setEditing(null)}
                    onSubmit={async () => {
                      const result = await mutate(
                        'cases',
                        'PATCH',
                        {
                          id: editing.id,
                          status: updateStatus,
                          note: updateNote,
                        },
                        'Case updated.'
                      );
                      if (result) setEditing(null);
                    }}
                  />
                )}
              </>
            )}
            {section === 'incidents' && (
              <>
                <CollectionRows
                  rows={data.rows || []}
                  kind="incidents"
                  editable={!!canOperate}
                  onEdit={(row) => {
                    setEditing(row);
                    setUpdateStatus(row.status);
                    setUpdateNote('');
                  }}
                />
                {canOperate && (
                  <IncidentForm
                    busy={busy}
                    onSubmit={async (form) => {
                      const result = await mutate(
                        'incidents',
                        'POST',
                        form,
                        'Incident opened.'
                      );
                      return !!result;
                    }}
                  />
                )}
                {editing && (
                  <UpdateForm
                    kind="incidents"
                    row={editing}
                    status={updateStatus}
                    setStatus={setUpdateStatus}
                    note={updateNote}
                    setNote={setUpdateNote}
                    busy={busy}
                    onCancel={() => setEditing(null)}
                    onSubmit={async () => {
                      const result = await mutate(
                        'incidents',
                        'PATCH',
                        {
                          id: editing.id,
                          status: updateStatus,
                          note: updateNote,
                        },
                        'Incident updated.'
                      );
                      if (result) setEditing(null);
                    }}
                  />
                )}
              </>
            )}
            {section === 'backup' && (
              <>
                <p className="op-hint">
                  These are operator attestations. A passed entry requires a
                  real test restore in an isolated database and a reference to
                  its evidence.
                </p>
                <div className="op-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Result</th>
                        <th>Backup</th>
                        <th>Test restore</th>
                        <th>Environment</th>
                        <th>Evidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.rows || []).map((row) => (
                        <tr key={row.id}>
                          <td>
                            <span className={`op-badge op-${row.result}`}>
                              {row.result}
                            </span>
                          </td>
                          <td>{when(row.backupAt)}</td>
                          <td>{when(row.restoredAt)}</td>
                          <td>{row.environment}</td>
                          <td>{row.evidence}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {canOperate && (
                  <BackupForm
                    busy={busy}
                    onSubmit={async (form) => {
                      const result = await mutate(
                        'backup',
                        'POST',
                        form,
                        'Recovery check recorded.'
                      );
                      return !!result;
                    }}
                  />
                )}
              </>
            )}
            {section === 'audit' && (
              <div className="op-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Action</th>
                      <th>Outcome</th>
                      <th>Actor / target</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.rows || []).map((row) => (
                      <tr key={row.id}>
                        <td>{when(row.at)}</td>
                        <td>
                          <strong>{row.action}</strong>
                        </td>
                        <td>
                          <span className={`op-badge op-${row.outcome}`}>
                            {row.outcome}
                          </span>
                        </td>
                        <td>
                          <small>{row.actorId}</small>
                          <small>
                            {row.targetType} {row.targetId}
                          </small>
                        </td>
                        <td>{row.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {section === 'flags' && (
              <>
                <p className="op-hint">
                  These switches affect new workspace creation, new uploads, and
                  AI draft requests. Existing records and downloads remain
                  available. Every change needs a reason and enters the platform
                  audit.
                </p>
                <div className="op-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Feature</th>
                        <th>State</th>
                        <th>Changed</th>
                        <th>Reason</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.rows || []).map((row) => (
                        <tr key={row.key}>
                          <td>
                            <strong>
                              {String(row.key).replaceAll('_', ' ')}
                            </strong>
                          </td>
                          <td>
                            <span
                              className={`op-badge op-${row.enabled ? 'active' : 'disabled'}`}
                            >
                              {row.enabled ? 'Enabled' : 'Paused'}
                            </span>
                          </td>
                          <td>{when(row.changedAt)}</td>
                          <td>{row.reason}</td>
                          <td>
                            {canOperate && (
                              <button
                                className="op-text-button"
                                onClick={() => {
                                  setFlagTarget(row);
                                  setFlagReason('');
                                }}
                              >
                                {row.enabled ? 'Pause' : 'Enable'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {flagTarget && (
                  <form
                    className="op-form op-inline-form"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const result = await mutate(
                        'flags',
                        'PATCH',
                        {
                          key: flagTarget.key,
                          enabled: !flagTarget.enabled,
                          reason: flagReason,
                        },
                        'Feature control updated.'
                      );
                      if (result) setFlagTarget(null);
                    }}
                  >
                    <h3>
                      {flagTarget.enabled ? 'Pause' : 'Enable'}{' '}
                      {String(flagTarget.key).replaceAll('_', ' ')}
                    </h3>
                    <label>
                      Reason
                      <input
                        value={flagReason}
                        onChange={(event) => setFlagReason(event.target.value)}
                        maxLength={300}
                        required
                      />
                    </label>
                    <div className="op-form-actions">
                      <button disabled={busy}>Save change</button>
                      <button
                        type="button"
                        className="op-secondary"
                        onClick={() => setFlagTarget(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
            {section === 'operators' && (
              <>
                <div className="op-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Operator</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Granted by</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.rows || []).map((row) => (
                        <tr key={row.userId}>
                          <td>
                            <strong>{row.email}</strong>
                            <small>{row.userId}</small>
                          </td>
                          <td>{row.role}</td>
                          <td>
                            <span className={`op-badge op-${row.status}`}>
                              {row.status}
                            </span>
                          </td>
                          <td>{row.grantedBy}</td>
                          <td>
                            {row.status === 'active' && (
                              <button
                                className="op-text-button"
                                onClick={() => {
                                  setRoleTarget(row);
                                  setNewRole(row.role);
                                  setRoleAction('role');
                                  setRoleReason('');
                                }}
                              >
                                Change role
                              </button>
                            )}
                            {row.status !== 'disabled' && (
                              <button
                                className="op-text-button"
                                style={{ marginLeft: 12 }}
                                onClick={() => {
                                  setRoleTarget(row);
                                  setRoleAction('disable');
                                  setRoleReason('');
                                }}
                              >
                                Disable
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {roleTarget && (
                  <form
                    className="op-form op-inline-form"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const result = await mutate(
                        'operators',
                        'PATCH',
                        {
                          id: roleTarget.userId,
                          action: roleAction,
                          role: newRole,
                          reason: roleReason,
                        },
                        roleAction === 'disable'
                          ? 'Operator disabled.'
                          : 'Operator role changed.'
                      );
                      if (result) setRoleTarget(null);
                    }}
                  >
                    <h3>
                      {roleAction === 'disable'
                        ? 'Disable access for'
                        : 'Change role for'}{' '}
                      {roleTarget.email}
                    </h3>
                    {roleAction === 'role' && (
                      <label>
                        New role
                        <select
                          value={newRole}
                          onChange={(event) =>
                            setNewRole(event.target.value as Role)
                          }
                        >
                          <option value="support">Support</option>
                          <option value="operations">Operations</option>
                          <option value="auditor">Auditor</option>
                          <option value="owner">Platform owner</option>
                        </select>
                      </label>
                    )}
                    <label>
                      Reason
                      <input
                        value={roleReason}
                        onChange={(event) => setRoleReason(event.target.value)}
                        maxLength={300}
                        required
                      />
                    </label>
                    <div className="op-form-actions">
                      <button disabled={busy}>
                        {roleAction === 'disable'
                          ? 'Disable operator'
                          : 'Save role'}
                      </button>
                      <button
                        className="op-secondary"
                        type="button"
                        onClick={() => setRoleTarget(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
                <form
                  className="op-form"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const result = await mutate(
                      'operators',
                      'POST',
                      { action: 'grant', email: grantEmail, role: grantRole },
                      'Operator invitation prepared.'
                    );
                    if (result) {
                      setOneTimeCode(result.setupCode);
                      setGrantEmail('');
                    }
                  }}
                >
                  <h3>Grant operator access</h3>
                  <p>
                    The person must already have a verified Minutes account.
                    Share the one-time code through a trusted channel; it
                    expires after 24 hours.
                  </p>
                  <label>
                    Account email
                    <input
                      type="email"
                      value={grantEmail}
                      onChange={(event) => setGrantEmail(event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Role
                    <select
                      value={grantRole}
                      onChange={(event) =>
                        setGrantRole(event.target.value as Role)
                      }
                    >
                      <option value="support">Support</option>
                      <option value="operations">Operations</option>
                      <option value="auditor">Auditor</option>
                      <option value="owner">Platform owner</option>
                    </select>
                  </label>
                  <button disabled={busy}>Prepare access</button>
                  {oneTimeCode && (
                    <div className="op-setup">
                      <strong>One-time setup code</strong>
                      <code>{oneTimeCode}</code>
                      <p>Copy it now. It will not appear again.</p>
                    </div>
                  )}
                </form>
              </>
            )}
            {(data.total || 0) > pageSize && (
              <div className="op-pager">
                <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </button>
                <span>
                  Page {page} of {Math.ceil((data.total || 0) / pageSize)}
                </span>
                <button
                  disabled={page * pageSize >= (data.total || 0)}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Overview({
  value,
  onOpen,
}: {
  value?: Row;
  onOpen: (section: Section) => void;
}) {
  if (!value) return <p className="op-hint">Loading platform health…</p>;
  const cards = [
    ['Workspaces', value.workspaces, 'workspaces'],
    ['Accounts', value.accounts, 'accounts'],
    ['Records', value.records, 'workspaces'],
    ['Files', value.files?.count, 'workspaces'],
    ['Open cases', value.openCases, 'cases'],
    ['Active incidents', value.activeIncidents, 'incidents'],
  ] as const;
  return (
    <>
      <div className="op-hero">
        <div>
          <span className="op-eyebrow">SERVICE STATUS</span>
          <h2>Minutes is connected</h2>
          <p>
            Database responded in {number(value.databaseMs)} ms. Release{' '}
            {value.version}.
          </p>
        </div>
        <FiActivity />
      </div>
      <div className="op-cards">
        {cards.map(([label, count, target]) => (
          <button key={label} onClick={() => onOpen(target)}>
            <span>{label}</span>
            <strong>{number(count)}</strong>
          </button>
        ))}
      </div>
      <div className="op-two-col">
        <section className="op-panel">
          <h3>Operations</h3>
          <p>
            <strong>Storage:</strong>{' '}
            {(Number(value.files?.bytes || 0) / 1024 / 1024).toFixed(1)} MB of
            files
          </p>
          <p>
            <strong>Email:</strong>{' '}
            {value.emailConfigured
              ? 'Delivery configured'
              : 'Delivery not configured'}
          </p>
          <p>
            <strong>AI drafting:</strong>{' '}
            {value.aiConfigured
              ? 'Provider configured'
              : 'Provider not configured'}
          </p>
          <p>
            <strong>Last recorded recovery check:</strong>{' '}
            {value.lastBackup
              ? `${value.lastBackup.result} · ${when(value.lastBackup.at)}`
              : 'None'}
          </p>
        </section>
        <section className="op-panel">
          <h3>Recent operator activity</h3>
          {(value.recentAudit || []).length ? (
            (value.recentAudit || []).map((entry: Row) => (
              <div className="op-mini-row" key={entry.id}>
                <span>
                  {entry.action}
                  <small>
                    {entry.outcome} · {when(entry.at)}
                  </small>
                </span>
              </div>
            ))
          ) : (
            <p>No operator actions yet.</p>
          )}
        </section>
      </div>
    </>
  );
}

function System({ value }: { value?: Row }) {
  return (
    <div className="op-panel op-system">
      <h2>Runtime configuration</h2>
      <p>
        This view reports what the current process knows. Secrets and connection
        strings are never returned.
      </p>
      {Object.entries(value || {}).map(([key, item]) => (
        <div key={key}>
          <span>{key.replace(/([A-Z])/g, ' $1')}</span>
          <strong>{String(item)}</strong>
        </div>
      ))}
      <p className="op-hint">
        Billing and backup automation need provider configuration before they
        can be activated. A recorded recovery check is an attestation, not an
        automatic restore.
      </p>
    </div>
  );
}

function CollectionRows({
  rows,
  kind,
  editable,
  onEdit,
}: {
  rows: Row[];
  kind: 'cases' | 'incidents';
  editable: boolean;
  onEdit: (row: Row) => void;
}) {
  return (
    <div className="op-collection">
      {rows.map((row) => (
        <article key={row.id} className="op-panel">
          <div className="op-collection-head">
            <div>
              <span className="op-eyebrow">
                {kind === 'cases' ? row.priority : row.severity} · {row.status}
              </span>
              <h3>{row.title}</h3>
            </div>
            {editable && (
              <button className="op-secondary" onClick={() => onEdit(row)}>
                Update
              </button>
            )}
          </div>
          <small>
            {row.id} · Updated {when(row.updatedAt)}
          </small>
          {row.workspaceId && <p>Workspace: {row.workspaceId}</p>}
          {row.accountId && <p>Account: {row.accountId}</p>}
          {(row.notes || row.updates || [])
            .slice(-2)
            .map((note: Row, index: number) => (
              <p className="op-collection-note" key={index}>
                {note.text}
                <small>{when(note.at)}</small>
              </p>
            ))}
        </article>
      ))}
      {!rows.length && <div className="op-empty">No entries found.</div>}
    </div>
  );
}

function CaseForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (form: object) => Promise<boolean>;
}) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [workspaceId, setWorkspaceId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [priority, setPriority] = useState('normal');
  return (
    <form
      className="op-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await onSubmit({ title, note, workspaceId, accountId, priority })) {
          setTitle('');
          setNote('');
          setWorkspaceId('');
          setAccountId('');
        }
      }}
    >
      <h3>Open support case</h3>
      <label>
        Title
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={160}
          required
        />
      </label>
      <label>
        What happened
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={2000}
          required
        />
      </label>
      <div className="op-form-grid">
        <label>
          Workspace ID (optional)
          <input
            value={workspaceId}
            onChange={(event) => setWorkspaceId(event.target.value)}
          />
        </label>
        <label>
          Account ID (optional)
          <input
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
          />
        </label>
      </div>
      <label>
        Priority
        <select
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
        >
          <option value="normal">Normal</option>
          <option value="urgent">Urgent</option>
        </select>
      </label>
      <button disabled={busy}>Open case</button>
    </form>
  );
}

function IncidentForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (form: object) => Promise<boolean>;
}) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [severity, setSeverity] = useState('minor');
  return (
    <form
      className="op-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await onSubmit({ title, note, severity })) {
          setTitle('');
          setNote('');
        }
      }}
    >
      <h3>Open incident</h3>
      <label>
        Title
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={160}
          required
        />
      </label>
      <label>
        Initial update
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={2000}
          required
        />
      </label>
      <label>
        Severity
        <select
          value={severity}
          onChange={(event) => setSeverity(event.target.value)}
        >
          <option value="minor">Minor</option>
          <option value="major">Major</option>
          <option value="critical">Critical</option>
        </select>
      </label>
      <button disabled={busy}>Open incident</button>
    </form>
  );
}

function UpdateForm({
  kind,
  row,
  status,
  setStatus,
  note,
  setNote,
  busy,
  onSubmit,
  onCancel,
}: {
  kind: 'cases' | 'incidents';
  row: Row;
  status: string;
  setStatus: (value: string) => void;
  note: string;
  setNote: (value: string) => void;
  busy: boolean;
  onSubmit: () => Promise<void>;
  onCancel: () => void;
}) {
  return (
    <form
      className="op-form op-inline-form"
      onSubmit={async (event) => {
        event.preventDefault();
        await onSubmit();
      }}
    >
      <h3>Update {row.title}</h3>
      <label>
        Status
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {(kind === 'cases'
            ? ['open', 'waiting', 'resolved']
            : ['investigating', 'monitoring', 'resolved']
          ).map((choice) => (
            <option key={choice}>{choice}</option>
          ))}
        </select>
      </label>
      <label>
        Update note
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={2000}
          placeholder="What changed?"
        />
      </label>
      <div className="op-form-actions">
        <button disabled={busy}>Save update</button>
        <button className="op-secondary" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function BackupForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (form: object) => Promise<boolean>;
}) {
  const [backupAt, setBackupAt] = useState('');
  const [restoredAt, setRestoredAt] = useState('');
  const [environment, setEnvironment] = useState('');
  const [result, setResult] = useState('not_tested');
  const [evidence, setEvidence] = useState('');
  return (
    <form
      className="op-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (
          await onSubmit({
            backupAt,
            restoredAt: restoredAt || null,
            environment,
            result,
            evidence,
          })
        ) {
          setBackupAt('');
          setRestoredAt('');
          setEnvironment('');
          setEvidence('');
        }
      }}
    >
      <h3>Record a recovery check</h3>
      <div className="op-form-grid">
        <label>
          Backup taken
          <input
            type="datetime-local"
            value={backupAt}
            onChange={(event) => setBackupAt(event.target.value)}
            required
          />
        </label>
        <label>
          Test restore completed
          <input
            type="datetime-local"
            value={restoredAt}
            onChange={(event) => setRestoredAt(event.target.value)}
            required={result === 'passed'}
          />
        </label>
      </div>
      <label>
        Isolated test environment
        <input
          value={environment}
          onChange={(event) => setEnvironment(event.target.value)}
          maxLength={100}
          required
        />
      </label>
      <label>
        Result
        <select
          value={result}
          onChange={(event) => setResult(event.target.value)}
        >
          <option value="not_tested">Not tested</option>
          <option value="passed">Passed</option>
          <option value="failed">Failed</option>
        </select>
      </label>
      <label>
        Evidence reference or summary
        <input
          value={evidence}
          onChange={(event) => setEvidence(event.target.value)}
          maxLength={500}
          required
        />
      </label>
      <button disabled={busy}>Record check</button>
    </form>
  );
}
