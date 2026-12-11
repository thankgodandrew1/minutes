import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  FiArrowLeft,
  FiMessageCircle,
  FiPlus,
  FiSearch,
  FiX,
} from 'react-icons/fi';

type OperatorRole = 'owner' | 'operations' | 'support' | 'auditor';
type CaseRow = {
  id: string;
  title: string;
  source?: string;
  category?: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  workspaceId?: string | null;
  workspaceName?: string | null;
  reporter?: { id: string; name: string; email: string } | null;
  assigneeId?: string | null;
  assigneeEmail?: string | null;
  notes?: {
    at: string;
    authorId: string;
    authorType?: string;
    visibility?: string;
    text: string;
  }[];
};
type IncidentRow = {
  id: string;
  title: string;
  severity: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  updates?: { at: string; authorId: string; text: string }[];
};
type Agent = { userId: string; email: string };
type Context = {
  account: { id: string; name: string; email: string };
  workspaces: { id: string; name: string }[];
};

async function api(path: string, method = 'GET', body?: object) {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

const when = (value: string) => new Date(value).toLocaleString();
const label = (value: string) => value.replace(/_/g, ' ');

export function CaseDesk({
  role,
  refreshKey = 0,
  initialCaseId,
}: {
  role: OperatorRole;
  refreshKey?: number;
  initialCaseId?: string;
}) {
  const [rows, setRows] = useState<CaseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('active');
  const [priority, setPriority] = useState('all');
  const [assignee, setAssignee] = useState('all');
  const [queue, setQueue] = useState('all');
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [overdueCount, setOverdueCount] = useState(0);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selected, setSelected] = useState<CaseRow | null>(null);
  const selectedRef = useRef<CaseRow | null>(null);
  const [editVersion, setEditVersion] = useState('');
  const [incoming, setIncoming] = useState(false);
  const [create, setCreate] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('other');
  const [createPriority, setCreatePriority] = useState('normal');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerContext, setCustomerContext] = useState<Context | null>(null);
  const [workspaceId, setWorkspaceId] = useState('');
  const [updateStatus, setUpdateStatus] = useState('open');
  const [updatePriority, setUpdatePriority] = useState('normal');
  const [updateAssignee, setUpdateAssignee] = useState('');
  const [updateNote, setUpdateNote] = useState('');
  const [visibility, setVisibility] = useState('internal');

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams({
          section: 'cases',
          page: String(page),
        });
        if (q.trim()) params.set('q', q.trim());
        if (status !== 'all') params.set('status', status);
        if (priority !== 'all') params.set('priority', priority);
        if (assignee !== 'all') params.set('assignee', assignee);
        if (queue !== 'all') params.set('queue', queue);
        const result = await api(`/api/operator/console?${params}`);
        const list = (result.rows || []) as CaseRow[];
        setRows(list);
        setTotal(result.total || 0);
        setUnassignedCount(result.unassignedCount || 0);
        setOverdueCount(result.overdueCount || 0);
        if (!silent) setError('');
      } catch (cause) {
        if (!silent)
          setError(
            cause instanceof Error ? cause.message : 'Unable to load cases.'
          );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, q, status, priority, assignee, queue]
  );

  useEffect(() => {
    if (refreshKey >= 0) load();
  }, [load, refreshKey]);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [load]);
  useEffect(() => {
    api('/api/operator/console?section=case_agents')
      .then((result) => setAgents(result.rows || []))
      .catch(() => setAgents([]));
  }, []);

  const selectedId = selected?.id;
  useEffect(() => {
    if (!selectedId || create) return;
    let active = true;
    let inFlight = false;
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      try {
        const since =
          selectedRef.current?.id === selectedId
            ? selectedRef.current.updatedAt
            : '';
        const result = await api(
          `/api/operator/console?section=cases&id=${encodeURIComponent(selectedId)}&since=${encodeURIComponent(since)}`
        );
        if (!active || result.unchanged) return;
        const next = result.case as CaseRow;
        const previous = selectedRef.current;
        if (
          previous?.id === selectedId &&
          (next.notes?.length || 0) > (previous.notes?.length || 0) &&
          next.notes?.at(-1)?.authorType === 'customer'
        )
          setIncoming(true);
        setSelected((current) =>
          current?.id === selectedId &&
          new Date(current.updatedAt).getTime() <=
            new Date(next.updatedAt).getTime()
            ? next
            : current
        );
      } catch {
        /* Keep the case visible during a transient connection error. */
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(refresh, 5000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [selectedId, create, refreshKey]);

  const openCase = useCallback(async (id: string) => {
    try {
      const result = await api(
        `/api/operator/console?section=cases&id=${encodeURIComponent(id)}`
      );
      const row = result.case as CaseRow;
      setSelected(row);
      setIncoming(false);
      setEditVersion(row.updatedAt);
      setUpdateStatus(row.status);
      setUpdatePriority(row.priority);
      setUpdateAssignee(row.assigneeId || '');
      setUpdateNote('');
      setVisibility(row.reporter ? 'customer' : 'internal');
      setCustomerEmail('');
      setCustomerContext(null);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to open case.');
    }
  }, []);
  useEffect(() => {
    if (initialCaseId) openCase(initialCaseId);
  }, [initialCaseId, openCase]);

  async function lookupCustomer() {
    setBusy(true);
    setError('');
    try {
      const result = await api(
        `/api/operator/console?section=case_context&email=${encodeURIComponent(customerEmail.trim())}`
      );
      setCustomerContext(result as Context);
      setWorkspaceId('');
    } catch (cause) {
      setCustomerContext(null);
      setError(cause instanceof Error ? cause.message : 'Customer not found.');
    } finally {
      setBusy(false);
    }
  }

  async function createCase(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/api/operator/console?section=cases', 'POST', {
        title,
        note,
        category,
        priority: createPriority,
        accountEmail: customerEmail.trim() || null,
        workspaceId: workspaceId || null,
        customerVisible: !!customerEmail.trim(),
      });
      setCreate(false);
      setTitle('');
      setNote('');
      setCustomerEmail('');
      setCustomerContext(null);
      setWorkspaceId('');
      setNotice('Case created.');
      await load();
      await openCase(result.id);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to create case.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateCase(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await api('/api/operator/console?section=cases', 'PATCH', {
        id: selected.id,
        expectedUpdatedAt: editVersion,
        status: updateStatus,
        priority: updatePriority,
        assigneeId: updateAssignee || null,
        ...(updateNote.trim()
          ? {
              note: updateNote,
              visibility:
                selected.reporter &&
                updateStatus !== selected.status &&
                ['waiting', 'resolved'].includes(updateStatus)
                  ? 'customer'
                  : visibility,
            }
          : {}),
      });
      setNotice('Case updated.');
      await openCase(selected.id);
      await load();
    } catch (cause) {
      if (
        cause instanceof Error &&
        cause.message.startsWith('This case changed')
      ) {
        const latest = await api(
          `/api/operator/console?section=cases&id=${encodeURIComponent(selected.id)}`
        ).catch(() => null);
        if (latest?.case) {
          const row = latest.case as CaseRow;
          setSelected(row);
          setUpdateStatus(row.status);
          setUpdatePriority(row.priority);
          setUpdateAssignee(row.assigneeId || '');
          setEditVersion(row.updatedAt);
        }
        setError(
          'New activity arrived while you were editing. Review the latest case and save again. Your note is still here.'
        );
      } else {
        setError(
          cause instanceof Error ? cause.message : 'Unable to update case.'
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function linkCustomer() {
    if (!selected || !customerContext) return;
    setBusy(true);
    setError('');
    try {
      await api('/api/operator/console?section=cases', 'PATCH', {
        id: selected.id,
        accountEmail: customerContext.account.email,
        workspaceId: workspaceId || null,
      });
      setNotice(
        'Customer linked to case. Earlier internal notes remain private.'
      );
      await openCase(selected.id);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to link customer.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="op-queue">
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
      <div className="op-queue-toolbar">
        <div>
          <h2>{role === 'support' ? 'Support desk' : 'Customer cases'}</h2>
          <p>
            Find a customer, follow the conversation, and keep ownership clear.
          </p>
        </div>
        <button
          className="op-primary"
          onClick={() => {
            setCreate(true);
            setSelected(null);
            setError('');
          }}
        >
          <FiPlus /> New case
        </button>
      </div>
      <div className="op-queue-filters">
        <label className="op-queue-search">
          <FiSearch />
          <input
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
            placeholder="Search title, customer or case ID"
            aria-label="Search cases"
          />
        </label>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="active">Active</option>
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="waiting">Waiting</option>
          <option value="resolved">Resolved</option>
        </select>
        <select
          value={priority}
          onChange={(event) => {
            setPriority(event.target.value);
            setPage(1);
          }}
          aria-label="Filter by priority"
        >
          <option value="all">All priorities</option>
          <option value="urgent">Urgent</option>
          <option value="normal">Normal</option>
        </select>
        <select
          value={assignee}
          onChange={(event) => {
            setAssignee(event.target.value);
            setPage(1);
          }}
          aria-label="Filter by assignee"
        >
          <option value="all">All assignees</option>
          <option value="unassigned">Unassigned</option>
          {agents.map((item) => (
            <option key={item.userId} value={item.userId}>
              {item.email}
            </option>
          ))}
        </select>
      </div>
      <div className="op-queue-focus" aria-label="Case queues">
        <button
          type="button"
          className={queue === 'all' ? 'op-queue-focus-active' : ''}
          onClick={() => {
            setQueue('all');
            setPage(1);
          }}
        >
          All cases
        </button>
        <button
          type="button"
          className={queue === 'unassigned' ? 'op-queue-focus-active' : ''}
          onClick={() => {
            setQueue('unassigned');
            setPage(1);
          }}
        >
          Unassigned <strong>{unassignedCount}</strong>
        </button>
        <button
          type="button"
          className={queue === 'overdue' ? 'op-queue-focus-active' : ''}
          onClick={() => {
            setQueue('overdue');
            setPage(1);
          }}
        >
          Awaiting first reply <strong>{overdueCount}</strong>
        </button>
      </div>
      <p className="op-queue-guidance">
        First reply target: urgent within 1 hour, normal within 4 hours. The
        clock starts when a customer opens a case.
      </p>
      <div className="op-queue-summary">
        {loading ? 'Loading cases…' : `${total} cases`} · Page {page} of{' '}
        {Math.max(1, Math.ceil(total / 25))}
      </div>
      <div className="op-queue-list">
        {rows.map((row) => (
          <button
            key={row.id}
            className="op-queue-row"
            onClick={() => openCase(row.id)}
          >
            <span>
              <span className={`op-queue-pill op-queue-${row.status}`}>
                {label(row.status)}
              </span>
              <strong>{row.title}</strong>
              <small>
                {row.reporter
                  ? `${row.reporter.name} · ${row.reporter.email}`
                  : 'Unlinked internal case'}
              </small>
            </span>
            <span>
              <small>{row.workspaceName || 'Account-wide'}</small>
              <small>
                {label(row.category || 'other')} · {row.priority}
              </small>
            </span>
            <span>
              <small>{row.assigneeEmail || 'Unassigned'}</small>
              <small>
                {queue === 'overdue' ? 'Opened' : 'Updated'}{' '}
                {when(queue === 'overdue' ? row.createdAt : row.updatedAt)}
              </small>
            </span>
          </button>
        ))}
        {!loading && !rows.length && (
          <div className="op-empty">
            No matching cases. Change the filters or create a case.
          </div>
        )}
      </div>
      <div className="op-queue-pager">
        <button
          className="op-secondary"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <span>
          {page} / {Math.max(1, Math.ceil(total / 25))}
        </span>
        <button
          className="op-secondary"
          disabled={page * 25 >= total}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
      {(selected || create) && (
        <div
          className="op-drawer-backdrop"
          onClick={() => {
            setSelected(null);
            setCreate(false);
          }}
          role="presentation"
        >
          <div
            className="op-drawer"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={create ? 'New case' : selected?.title}
          >
            <div className="op-drawer-head">
              <button
                className="op-text-button"
                onClick={() => {
                  setSelected(null);
                  setCreate(false);
                }}
              >
                <FiArrowLeft /> Back to cases
              </button>
              {selected && incoming && (
                <button
                  type="button"
                  className="op-live-arrival"
                  onClick={() => {
                    document
                      .getElementById('op-case-timeline')
                      ?.scrollIntoView({ block: 'start' });
                    setIncoming(false);
                  }}
                >
                  New customer reply ↓
                </button>
              )}
              <button
                className="op-icon-button"
                aria-label="Close"
                onClick={() => {
                  setSelected(null);
                  setCreate(false);
                }}
              >
                <FiX />
              </button>
            </div>
            {create ? (
              <form className="op-drawer-body op-form" onSubmit={createCase}>
                <span className="op-eyebrow">NEW CASE</span>
                <h2>Create a support case</h2>
                <p className="op-hint">
                  For a customer who contacted you elsewhere, find their account
                  by email. No account or workspace ID is needed.
                </p>
                <label>
                  Customer email (optional)
                  <div className="op-lookup">
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(event) => {
                        setCustomerEmail(event.target.value);
                        setCustomerContext(null);
                      }}
                      placeholder="customer@example.com"
                    />
                    <button
                      type="button"
                      className="op-secondary"
                      disabled={busy || !customerEmail}
                      onClick={lookupCustomer}
                    >
                      Find
                    </button>
                  </div>
                </label>
                {customerContext && (
                  <p className="op-context">
                    {customerContext.account.name} ·{' '}
                    {customerContext.account.email}
                  </p>
                )}
                {customerContext && (
                  <label>
                    Workspace (optional)
                    <select
                      value={workspaceId}
                      onChange={(event) => setWorkspaceId(event.target.value)}
                    >
                      <option value="">Account-wide</option>
                      {customerContext.workspaces.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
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
                  Category
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                  >
                    <option value="bug">Bug</option>
                    <option value="account">Account</option>
                    <option value="billing">Billing</option>
                    <option value="idea">Idea</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label>
                  Priority
                  <select
                    value={createPriority}
                    onChange={(event) => setCreatePriority(event.target.value)}
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
                <label>
                  Initial message
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={2000}
                    rows={5}
                    required
                  />
                </label>
                <p className="op-hint">
                  The initial message is visible to the linked customer. Without
                  a linked customer, it stays internal.
                </p>
                <button disabled={busy}>Create case</button>
              </form>
            ) : (
              selected && (
                <div className="op-drawer-body">
                  <span className="op-eyebrow">
                    {selected.priority} · {selected.status} ·{' '}
                    {label(selected.category || 'other')}
                  </span>
                  <h2>{selected.title}</h2>
                  <p className="op-hint">
                    Opened {when(selected.createdAt)} · Case {selected.id}
                  </p>
                  <div className="op-case-context">
                    <strong>
                      {selected.reporter?.name || 'No customer linked'}
                    </strong>
                    {selected.reporter?.email && (
                      <span>{selected.reporter.email}</span>
                    )}
                    <span>
                      {selected.workspaceName || 'No workspace selected'}
                    </span>
                    <span>
                      Assigned to {selected.assigneeEmail || 'nobody yet'}
                    </span>
                  </div>
                  {selected.status === 'resolved' ? (
                    <p className="op-context">
                      Resolved
                      {selected.resolvedAt
                        ? ` on ${when(selected.resolvedAt)}`
                        : ''}
                      . A customer reply reopens this case.
                    </p>
                  ) : (
                    <button
                      className="op-primary op-resolve-shortcut"
                      type="button"
                      onClick={() => {
                        setUpdateStatus('resolved');
                        setVisibility(
                          selected.reporter ? 'customer' : 'internal'
                        );
                        document.getElementById('op-case-note')?.focus();
                      }}
                    >
                      Resolve case
                    </button>
                  )}
                  {!selected.reporter && (
                    <div className="op-link-customer">
                      <h3>Link the customer</h3>
                      <p className="op-hint">
                        Earlier internal notes remain hidden from the customer.
                      </p>
                      <div className="op-lookup">
                        <input
                          type="email"
                          value={customerEmail}
                          onChange={(event) => {
                            setCustomerEmail(event.target.value);
                            setCustomerContext(null);
                          }}
                          placeholder="Customer email"
                        />
                        <button
                          className="op-secondary"
                          disabled={busy || !customerEmail}
                          onClick={lookupCustomer}
                        >
                          Find
                        </button>
                      </div>
                      {customerContext && (
                        <>
                          <p className="op-context">
                            {customerContext.account.name} ·{' '}
                            {customerContext.account.email}
                          </p>
                          <select
                            value={workspaceId}
                            onChange={(event) =>
                              setWorkspaceId(event.target.value)
                            }
                          >
                            <option value="">Account-wide</option>
                            {customerContext.workspaces.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                          </select>
                          <button disabled={busy} onClick={linkCustomer}>
                            Link customer
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <div className="op-timeline" id="op-case-timeline">
                    <h3>Conversation and internal notes</h3>
                    {(selected.notes || []).map((item, index) => (
                      <article
                        key={`${item.at}-${index}`}
                        className={
                          item.visibility === 'customer'
                            ? 'op-public-note'
                            : 'op-internal-note'
                        }
                      >
                        <small>
                          {item.authorType === 'customer'
                            ? 'Customer'
                            : 'Operator'}{' '}
                          ·{' '}
                          {item.visibility === 'customer'
                            ? 'Visible to customer'
                            : 'Internal'}{' '}
                          · {when(item.at)}
                        </small>
                        <p>{item.text}</p>
                      </article>
                    ))}
                    {!(selected.notes || []).length && (
                      <p className="op-hint">No messages yet.</p>
                    )}
                  </div>
                  <form
                    className="op-form op-drawer-update"
                    onSubmit={updateCase}
                  >
                    <h3>Update case</h3>
                    <div className="op-form-grid">
                      <label>
                        Status
                        <select
                          value={updateStatus}
                          onChange={(event) => {
                            setUpdateStatus(event.target.value);
                            if (
                              selected.reporter &&
                              ['waiting', 'resolved'].includes(
                                event.target.value
                              )
                            )
                              setVisibility('customer');
                          }}
                        >
                          <option value="open">Open</option>
                          <option value="waiting">Waiting on customer</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </label>
                      <label>
                        Priority
                        <select
                          value={updatePriority}
                          onChange={(event) =>
                            setUpdatePriority(event.target.value)
                          }
                        >
                          <option value="normal">Normal</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </label>
                    </div>
                    <label>
                      Assignee
                      <select
                        value={updateAssignee}
                        onChange={(event) =>
                          setUpdateAssignee(event.target.value)
                        }
                      >
                        <option value="">Unassigned</option>
                        {agents.map((item) => (
                          <option key={item.userId} value={item.userId}>
                            {item.email}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {updateStatus === 'resolved' &&
                      selected.status !== 'resolved'
                        ? 'Resolution summary'
                        : updateStatus === 'waiting' &&
                            selected.status !== 'waiting'
                          ? 'Question for the customer'
                          : 'Message or internal note'}
                      <textarea
                        id="op-case-note"
                        value={updateNote}
                        onChange={(event) => setUpdateNote(event.target.value)}
                        maxLength={2000}
                        rows={4}
                        placeholder="What changed?"
                        required={
                          (updateStatus === 'resolved' &&
                            selected.status !== 'resolved') ||
                          (updateStatus === 'waiting' &&
                            selected.status !== 'waiting' &&
                            !!selected.reporter)
                        }
                      />
                    </label>
                    {selected.reporter &&
                    ['waiting', 'resolved'].includes(updateStatus) &&
                    updateStatus !== selected.status ? (
                      <p className="op-hint">
                        This message will be visible to the customer. They can
                        reply to reopen a resolved case.
                      </p>
                    ) : (
                      <label>
                        Visibility
                        <select
                          value={visibility}
                          onChange={(event) =>
                            setVisibility(event.target.value)
                          }
                          disabled={!selected.reporter}
                        >
                          <option value="customer">Reply to customer</option>
                          <option value="internal">Internal note</option>
                        </select>
                      </label>
                    )}
                    <button disabled={busy}>
                      {updateStatus === 'resolved' &&
                      selected.status !== 'resolved'
                        ? 'Send resolution and close'
                        : 'Save update'}
                    </button>
                  </form>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function IncidentDesk({
  role,
  refreshKey = 0,
}: {
  role: OperatorRole;
  refreshKey?: number;
}) {
  const editable = role === 'owner' || role === 'operations';
  const [rows, setRows] = useState<IncidentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('active');
  const [severity, setSeverity] = useState('all');
  const [selected, setSelected] = useState<IncidentRow | null>(null);
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [newSeverity, setNewSeverity] = useState('minor');
  const [updateStatus, setUpdateStatus] = useState('investigating');
  const [updateSeverity, setUpdateSeverity] = useState('minor');
  const [updateNote, setUpdateNote] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        section: 'incidents',
        page: String(page),
      });
      if (q.trim()) params.set('q', q.trim());
      if (status !== 'all') params.set('status', status);
      if (severity !== 'all') params.set('severity', severity);
      const result = await api(`/api/operator/console?${params}`);
      const list = (result.rows || []) as IncidentRow[];
      setRows(list);
      setTotal(result.total || 0);
      setError('');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to load incidents.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, q, status, severity]);
  useEffect(() => {
    if (refreshKey >= 0) load();
  }, [load, refreshKey]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 60000);
    return () => window.clearInterval(timer);
  }, [load]);
  async function openIncident(id: string) {
    try {
      const result = await api(
        `/api/operator/console?section=incidents&id=${encodeURIComponent(id)}`
      );
      const row = result.incident as IncidentRow;
      setSelected(row);
      setUpdateStatus(row.status);
      setUpdateSeverity(row.severity);
      setUpdateNote('');
      setError('');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to open incident.'
      );
    }
  }
  async function createIncident(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api(
        '/api/operator/console?section=incidents',
        'POST',
        { title, note, severity: newSeverity }
      );
      setCreate(false);
      setTitle('');
      setNote('');
      setNotice('Incident opened.');
      await load();
      await openIncident(result.id);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to create incident.'
      );
    } finally {
      setBusy(false);
    }
  }
  async function updateIncident(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await api('/api/operator/console?section=incidents', 'PATCH', {
        id: selected.id,
        status: updateStatus,
        severity: updateSeverity,
        ...(updateNote.trim() ? { note: updateNote } : {}),
      });
      setNotice('Incident updated.');
      await openIncident(selected.id);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to update incident.'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="op-queue">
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
      <div className="op-queue-toolbar">
        <div>
          <h2>Incident response</h2>
          <p>
            Track what happened, who is responding, and each change in status.
          </p>
        </div>
        {editable && (
          <button
            className="op-primary"
            onClick={() => {
              setCreate(true);
              setSelected(null);
            }}
          >
            <FiPlus /> New incident
          </button>
        )}
      </div>
      <div className="op-queue-filters">
        <label className="op-queue-search">
          <FiSearch />
          <input
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
            placeholder="Search incidents"
            aria-label="Search incidents"
          />
        </label>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="active">Active</option>
          <option value="all">All statuses</option>
          <option value="investigating">Investigating</option>
          <option value="monitoring">Monitoring</option>
          <option value="resolved">Resolved</option>
        </select>
        <select
          value={severity}
          onChange={(event) => {
            setSeverity(event.target.value);
            setPage(1);
          }}
          aria-label="Filter by severity"
        >
          <option value="all">All severities</option>
          <option value="critical">Critical</option>
          <option value="major">Major</option>
          <option value="minor">Minor</option>
        </select>
      </div>
      <div className="op-queue-summary">
        {loading ? 'Loading incidents…' : `${total} incidents`} · Page {page} of{' '}
        {Math.max(1, Math.ceil(total / 25))}
      </div>
      <div className="op-queue-list">
        {rows.map((row) => (
          <button
            key={row.id}
            className="op-queue-row"
            onClick={() => openIncident(row.id)}
          >
            <span>
              <span className={`op-queue-pill op-queue-${row.status}`}>
                {label(row.status)}
              </span>
              <strong>{row.title}</strong>
              <small>Incident {row.id}</small>
            </span>
            <span>
              <small>{row.severity} severity</small>
              <small>Opened {when(row.createdAt)}</small>
            </span>
            <span>
              <small>Updated {when(row.updatedAt)}</small>
            </span>
          </button>
        ))}
        {!loading && !rows.length && (
          <div className="op-empty">No matching incidents.</div>
        )}
      </div>
      <div className="op-queue-pager">
        <button
          className="op-secondary"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <span>
          {page} / {Math.max(1, Math.ceil(total / 25))}
        </span>
        <button
          className="op-secondary"
          disabled={page * 25 >= total}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
      {(selected || create) && (
        <div
          className="op-drawer-backdrop"
          onClick={() => {
            setSelected(null);
            setCreate(false);
          }}
          role="presentation"
        >
          <div
            className="op-drawer"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={create ? 'New incident' : selected?.title}
          >
            <div className="op-drawer-head">
              <button
                className="op-text-button"
                onClick={() => {
                  setSelected(null);
                  setCreate(false);
                }}
              >
                <FiArrowLeft /> Back to incidents
              </button>
              <button
                className="op-icon-button"
                aria-label="Close"
                onClick={() => {
                  setSelected(null);
                  setCreate(false);
                }}
              >
                <FiX />
              </button>
            </div>
            {create ? (
              <form
                className="op-drawer-body op-form"
                onSubmit={createIncident}
              >
                <span className="op-eyebrow">NEW INCIDENT</span>
                <h2>Open an incident</h2>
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
                  Severity
                  <select
                    value={newSeverity}
                    onChange={(event) => setNewSeverity(event.target.value)}
                  >
                    <option value="minor">Minor</option>
                    <option value="major">Major</option>
                    <option value="critical">Critical</option>
                  </select>
                </label>
                <label>
                  Initial timeline update
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={5}
                    maxLength={2000}
                    required
                  />
                </label>
                <button disabled={busy}>Open incident</button>
              </form>
            ) : (
              selected && (
                <div className="op-drawer-body">
                  <span className="op-eyebrow">
                    {selected.severity} · {selected.status}
                  </span>
                  <h2>{selected.title}</h2>
                  <p className="op-hint">
                    Opened {when(selected.createdAt)} · Incident {selected.id}
                  </p>
                  <div className="op-timeline">
                    <h3>Timeline</h3>
                    {(selected.updates || []).map((item, index) => (
                      <article key={`${item.at}-${index}`}>
                        <small>
                          {when(item.at)} · Operator {item.authorId}
                        </small>
                        <p>{item.text}</p>
                      </article>
                    ))}
                  </div>
                  {editable && (
                    <form
                      className="op-form op-drawer-update"
                      onSubmit={updateIncident}
                    >
                      <h3>Update incident</h3>
                      <div className="op-form-grid">
                        <label>
                          Status
                          <select
                            value={updateStatus}
                            onChange={(event) =>
                              setUpdateStatus(event.target.value)
                            }
                          >
                            <option value="investigating">Investigating</option>
                            <option value="monitoring">Monitoring</option>
                            <option value="resolved">Resolved</option>
                          </select>
                        </label>
                        <label>
                          Severity
                          <select
                            value={updateSeverity}
                            onChange={(event) =>
                              setUpdateSeverity(event.target.value)
                            }
                          >
                            <option value="minor">Minor</option>
                            <option value="major">Major</option>
                            <option value="critical">Critical</option>
                          </select>
                        </label>
                      </div>
                      <label>
                        {updateStatus === 'resolved' &&
                        selected.status !== 'resolved'
                          ? 'Resolution and follow-up'
                          : 'Timeline update'}
                        <textarea
                          value={updateNote}
                          onChange={(event) =>
                            setUpdateNote(event.target.value)
                          }
                          rows={4}
                          maxLength={2000}
                          placeholder="What changed?"
                          required={
                            updateStatus === 'resolved' &&
                            selected.status !== 'resolved'
                          }
                        />
                      </label>
                      <button disabled={busy}>
                        {updateStatus === 'resolved' &&
                        selected.status !== 'resolved'
                          ? 'Resolve incident'
                          : 'Save update'}
                      </button>
                    </form>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
