import { useState, type FormEvent } from 'react';
import {
  FiCalendar,
  FiCheck,
  FiEdit3,
  FiFlag,
  FiGlobe,
  FiLayers,
  FiLock,
  FiPause,
  FiPlay,
  FiPlus,
  FiTarget,
  FiTrash2,
  FiUsers,
} from 'react-icons/fi';
import { canEditGoal, type MinutesGoal } from '@/lib/minutes/goals';
import { canCreate, isHeadquarters } from '@/lib/minutes/permissions';
import type { Member, Visibility } from '@/lib/minutes/types';
import { Dialog, formatDate, request, useConfirm } from './shared';
import { AvatarFace } from './Avatar';
import type { ViewContext } from './context';

type Milestone = MinutesGoal['milestones'][number];
type Tab = MinutesGoal['status'] | 'all';
const visibilityText: Record<string, string> = {
  private: 'Private',
  branch: 'Branch',
  subspace: 'Subspace',
  workspace: 'Workspace',
  public: 'Public',
};
const visibilityIcon = {
  private: FiLock,
  branch: FiLayers,
  subspace: FiLayers,
  workspace: FiUsers,
  public: FiGlobe,
};

function daysUntil(date: string) {
  if (!date) return null;
  const today = new Date(
    new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })
  );
  return Math.round((new Date(date).getTime() - today.getTime()) / 86400000);
}
function dueText(goal: MinutesGoal) {
  const days = daysUntil(goal.targetDate);
  if (days === null) return 'No target date';
  if (goal.status === 'completed')
    return `Target ${formatDate(goal.targetDate, true)}`;
  if (days > 1) return `${days} days left · ${formatDate(goal.targetDate)}`;
  if (days === 1) return 'Due tomorrow';
  if (days === 0) return 'Due today';
  return `${-days} ${days === -1 ? 'day' : 'days'} overdue`;
}

export default function GoalsView({
  ctx,
  goals,
  setGoals,
}: {
  ctx: ViewContext;
  goals: MinutesGoal[];
  setGoals: (update: (all: MinutesGoal[]) => MinutesGoal[]) => void;
}) {
  const { workspace, member, demo, run, notify, busy, identity } = ctx;
  const confirm = useConfirm();
  const [tab, setTab] = useState<Tab>('active');
  const [editing, setEditing] = useState<MinutesGoal | 'new' | null>(null);
  const headquarters = !!member && isHeadquarters(member);
  const creatable =
    !!member &&
    (headquarters ||
      workspace.branches.some((branch) => canCreate(member, branch.id)) ||
      (workspace.subspaces || []).some((space) =>
        canCreate(member, null, space.id)
      ));
  const scopeName = (goal: Pick<MinutesGoal, 'branchId' | 'subspaceId'>) =>
    goal.branchId
      ? workspace.branches.find((branch) => branch.id === goal.branchId)
          ?.name || 'Branch'
      : goal.subspaceId
        ? workspace.subspaces?.find((space) => space.id === goal.subspaceId)
            ?.name || 'Subspace'
        : workspace.kind === 'personal'
          ? 'Personal'
          : 'Whole workspace';
  const personName = (id: string) =>
    workspace.members.find((person) => person.userId === id)?.name ||
    'Former member';
  const counts = { active: 0, paused: 0, completed: 0 };
  goals.forEach((goal) => counts[goal.status]++);
  const shown = goals.filter((goal) => tab === 'all' || goal.status === tab);

  async function update(
    goal: MinutesGoal,
    body: Record<string, unknown>,
    local: Partial<MinutesGoal>
  ) {
    const updated: MinutesGoal = demo
      ? {
          ...goal,
          ...local,
          revision: goal.revision + 1,
          updatedAt: new Date().toISOString(),
        }
      : (
          await request('goals', 'PATCH', {
            workspaceId: workspace.id,
            id: goal.id,
            revision: goal.revision,
            ...body,
          })
        ).goal;
    setGoals((all) =>
      all.map((entry) => (entry.id === goal.id ? updated : entry))
    );
    return updated;
  }
  async function toggle(goal: MinutesGoal, milestone: Milestone) {
    // Ticking a milestone is undone by ticking it again, so it does not ask first.
    const done = !milestone.done;
    run(async () => {
      await update(
        goal,
        { action: 'progress', milestoneId: milestone.id, done },
        {
          milestones: goal.milestones.map((item) =>
            item.id === milestone.id ? { ...item, done } : item
          ),
        }
      );
    });
  }
  async function setStatus(goal: MinutesGoal, status: MinutesGoal['status']) {
    const verb = status === 'completed' ? 'Complete' : status === 'paused' ? 'Pause' : goal.status === 'completed' ? 'Reopen' : 'Resume';
    if (!(await confirm({
      title: `${verb} “${goal.title}”?`,
      message: status === 'completed'
        ? 'It moves to Completed. You can reopen it later.'
        : status === 'paused' ? 'It moves to Paused until you resume it.' : 'It becomes active again.',
      confirmLabel: verb,
    }))) return;
    run(async () => {
      await update(goal, { action: 'status', status }, { status });
      notify(
        status === 'completed'
          ? `“${goal.title}” completed. Well done.`
          : status === 'paused'
            ? 'Goal paused.'
            : 'Goal resumed.'
      );
    });
  }

  return (
    <>
      <div className="mn-goal-toolbar">
        <div className="mn-tabs" role="tablist" aria-label="Goal status">
          {(['active', 'paused', 'completed', 'all'] as Tab[]).map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? 'mn-active' : ''}
              onClick={() => setTab(value)}
            >
              {value === 'all'
                ? 'All'
                : value[0].toUpperCase() + value.slice(1)}
              <span>{value === 'all' ? goals.length : counts[value]}</span>
            </button>
          ))}
        </div>
        {creatable && (
          <button
            className="mn-button mn-primary"
            onClick={() => setEditing('new')}
          >
            <FiPlus /> New goal
          </button>
        )}
      </div>
      {shown.length ? (
        <div className="mn-goal-grid">
          {shown.map((goal) => {
            const done = goal.milestones.filter((item) => item.done).length;
            const percent =
              goal.status === 'completed'
                ? 100
                : goal.milestones.length
                  ? Math.round((done / goal.milestones.length) * 100)
                  : 0;
            const editable = !!member && canEditGoal(goal, member);
            const days = daysUntil(goal.targetDate);
            const VisibilityIcon =
              visibilityIcon[goal.visibility as keyof typeof visibilityIcon] ||
              FiLock;
            return (
              <article
                className={`mn-goal-card mn-goal-${goal.status}`}
                key={goal.id}
              >
                <header>
                  <span className="mn-goal-scope">
                    <FiTarget /> {scopeName(goal)}
                  </span>
                  <span
                    className={`mn-goal-status mn-goal-status-${goal.status}`}
                  >
                    {goal.status}
                  </span>
                </header>
                <h3>{goal.title}</h3>
                {goal.description && (
                  <p className="mn-goal-description">{goal.description}</p>
                )}
                <div
                  className="mn-goal-progress"
                  aria-label={`${percent}% complete`}
                >
                  <div>
                    <span style={{ width: `${percent}%` }} />
                  </div>
                  <strong>{percent}%</strong>
                </div>
                <div className="mn-goal-meta">
                  <span
                    className={
                      days !== null && days < 0 && goal.status === 'active'
                        ? 'mn-overdue'
                        : ''
                    }
                  >
                    <FiCalendar /> {dueText(goal)}
                  </span>
                  <span>
                    <VisibilityIcon /> {visibilityText[goal.visibility]}
                  </span>
                </div>
                {!!goal.milestones.length && (
                  <ul className="mn-milestones">
                    {goal.milestones.map((item) => {
                      const allowed =
                        !!member &&
                        goal.status !== 'completed' &&
                        (editable || item.assigneeIds.includes(member.userId));
                      return (
                        <li
                          key={item.id}
                          className={item.done ? 'mn-done' : ''}
                        >
                          <button
                            className="mn-milestone-check"
                            disabled={!allowed || busy}
                            onClick={() => toggle(goal, item)}
                            aria-label={`${item.done ? 'Reopen' : 'Complete'} milestone: ${item.title}`}
                          >
                            {item.done && <FiCheck />}
                          </button>
                          <span>{item.title}</span>
                          {/* Everything in a personal space is yours, so names add nothing there. */}
                          {workspace.kind !== 'personal' && <span className="mn-avatar-stack mn-avatar-stack-small">
                            {item.assigneeIds.slice(0, 3).map((id) => (
                              <span
                                key={id}
                                className="mn-avatar"
                                title={personName(id)}
                              >
                                <AvatarFace userId={id} name={personName(id)} />
                              </span>
                            ))}
                          </span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {editable && (
                  <footer>
                    <button
                      className="mn-text-button"
                      onClick={() => setEditing(goal)}
                    >
                      <FiEdit3 /> Edit
                    </button>
                    {goal.status === 'active' && (
                      <button
                        className="mn-text-button"
                        disabled={busy}
                        onClick={() => setStatus(goal, 'paused')}
                      >
                        <FiPause /> Pause
                      </button>
                    )}
                    {goal.status !== 'active' && (
                      <button
                        className="mn-text-button"
                        disabled={busy}
                        onClick={() => setStatus(goal, 'active')}
                      >
                        <FiPlay />{' '}
                        {goal.status === 'completed' ? 'Reopen' : 'Resume'}
                      </button>
                    )}
                    {goal.status !== 'completed' && (
                      <button
                        className="mn-button mn-secondary"
                        disabled={busy}
                        onClick={() => setStatus(goal, 'completed')}
                      >
                        <FiFlag /> Complete
                      </button>
                    )}
                  </footer>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mn-panel mn-empty">
          <FiTarget />
          <h3>
            {tab === 'active'
              ? 'Set a direction'
              : `No ${tab === 'all' ? '' : tab} goals`}
          </h3>
          <p>
            Goals turn decisions into progress you can see: milestones, owners
            and a target date.
          </p>
          {creatable && tab === 'active' && (
            <button
              className="mn-button mn-primary"
              onClick={() => setEditing('new')}
            >
              <FiPlus /> New goal
            </button>
          )}
        </div>
      )}
      {editing && member && (
        <GoalDialog
          ctx={ctx}
          goal={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(goal, created) => {
            setGoals((all) =>
              created
                ? [goal, ...all]
                : all.map((entry) => (entry.id === goal.id ? goal : entry))
            );
            setEditing(null);
            if (created) setTab('active');
            notify(created ? 'Goal created.' : 'Goal saved.');
          }}
          identityId={identity.id}
        />
      )}
    </>
  );
}

function GoalDialog({
  ctx,
  goal,
  onClose,
  onSaved,
  identityId,
}: {
  ctx: ViewContext;
  goal: MinutesGoal | null;
  onClose: () => void;
  onSaved: (goal: MinutesGoal, created: boolean) => void;
  identityId: string;
}) {
  const { workspace, member, demo, run, busy } = ctx;
  const headquarters = !!member && isHeadquarters(member);
  const firstScope = () => {
    if (!member || headquarters) return '';
    const branch = workspace.branches.find((item) =>
      canCreate(member, item.id)
    );
    const space = (workspace.subspaces || []).find((item) =>
      canCreate(member, null, item.id)
    );
    return branch ? `b:${branch.id}` : space ? `s:${space.id}` : '';
  };
  const confirm = useConfirm();
  const [title, setTitle] = useState(goal?.title || '');
  const [description, setDescription] = useState(goal?.description || '');
  const [targetDate, setTargetDate] = useState(goal?.targetDate || '');
  const [scope, setScope] = useState(
    goal
      ? goal.branchId
        ? `b:${goal.branchId}`
        : goal.subspaceId
          ? `s:${goal.subspaceId}`
          : ''
      : firstScope()
  );
  const [visibility, setVisibility] = useState<Visibility>(
    goal?.visibility ||
      (scope.startsWith('b:')
        ? 'branch'
        : scope.startsWith('s:')
          ? 'subspace'
          : 'private')
  );
  const [milestones, setMilestones] = useState<Milestone[]>(
    goal
      ? goal.milestones.map((item) => ({
          ...item,
          assigneeIds: [...item.assigneeIds],
        }))
      : [{ id: crypto.randomUUID(), title: '', assigneeIds: [], done: false }]
  );
  const branchId = scope.startsWith('b:') ? scope.slice(2) : null;
  const subspaceId = scope.startsWith('s:') ? scope.slice(2) : null;
  const eligible: Member[] = workspace.members.filter(
    (person) =>
      (!branchId ||
        isHeadquarters(person) ||
        person.branchIds.includes(branchId) ||
        person.branchGrants?.some((grant) => grant.branchId === branchId)) &&
      (!subspaceId ||
        isHeadquarters(person) ||
        person.subspaceGrants?.some((grant) => grant.subspaceId === subspaceId))
  );
  const visibilities: Visibility[] = [
    'private',
    ...(branchId ? (['branch'] as Visibility[]) : []),
    ...(subspaceId ? (['subspace'] as Visibility[]) : []),
    ...(headquarters && !subspaceId && workspace.kind !== 'personal'
      ? (['workspace', 'public'] as Visibility[])
      : []),
  ];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!(await confirm({
      title: goal ? 'Save changes to this goal?' : `Create the goal “${title.trim()}”?`,
      message: `Visible to: ${visibilityText[visibility].toLowerCase()}.`,
      confirmLabel: goal ? 'Save goal' : 'Create goal',
    }))) return;
    run(async () => {
      const cleaned = milestones
        .filter((item) => item.title.trim())
        .map((item) => ({ ...item, title: item.title.trim() }));
      const now = new Date().toISOString();
      if (!goal) {
        if (!member || !canCreate(member, branchId, subspaceId))
          throw new Error('Choose a space where you can create goals.');
        const input = {
          workspaceId: workspace.id,
          branchId,
          subspaceId,
          title,
          description,
          targetDate,
          visibility,
          milestones: cleaned,
        };
        const created: MinutesGoal = demo
          ? {
              ...input,
              id: crypto.randomUUID(),
              creatorId: identityId,
              status: 'active',
              revision: 1,
              createdAt: now,
              updatedAt: now,
            }
          : (await request('goals', 'POST', input)).goal;
        onSaved(created, true);
        return;
      }
      let saved: MinutesGoal = demo
        ? {
            ...goal,
            title,
            description,
            targetDate,
            milestones: cleaned,
            revision: goal.revision + 1,
            updatedAt: now,
          }
        : (
            await request('goals', 'PATCH', {
              workspaceId: workspace.id,
              id: goal.id,
              revision: goal.revision,
              action: 'save',
              title,
              description,
              targetDate,
              milestones: cleaned,
            })
          ).goal;
      if (visibility !== goal.visibility)
        saved = demo
          ? { ...saved, visibility, revision: saved.revision + 1 }
          : (
              await request('goals', 'PATCH', {
                workspaceId: workspace.id,
                id: goal.id,
                revision: saved.revision,
                action: 'visibility',
                visibility,
              })
            ).goal;
      onSaved(saved, false);
    });
  }

  return (
    <Dialog title={goal ? 'Edit goal' : 'New goal'} onClose={onClose} wide>
      <form className="mn-editor mn-goal-form" onSubmit={submit}>
        <label>
          What do you want to achieve?
          <input
            required
            autoFocus
            maxLength={200}
            value={title}
            placeholder="e.g. Reach 500 families through outreach"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Why it matters <small>Optional</small>
          <textarea
            rows={3}
            maxLength={5000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <div className="mn-form-row">
          <label>
            Target date
            <input
              type="date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
            />
          </label>
          {/* A personal space has one place and one audience (you), so neither needs choosing. */}
          {workspace.kind !== 'personal' && <label>
            Space
            <select
              value={scope}
              disabled={!!goal}
              onChange={(event) => {
                const value = event.target.value;
                setScope(value);
                setVisibility(
                  value.startsWith('b:')
                    ? 'branch'
                    : value.startsWith('s:')
                      ? 'subspace'
                      : 'private'
                );
                setMilestones((all) =>
                  all.map((item) => ({ ...item, assigneeIds: [] }))
                );
              }}
            >
              {(headquarters || goal) && (
                <option value="">Whole workspace</option>
              )}
              {workspace.branches
                .filter(
                  (branch) => goal || (member && canCreate(member, branch.id))
                )
                .map((branch) => (
                  <option key={branch.id} value={`b:${branch.id}`}>
                    {branch.name}
                  </option>
                ))}
              {(workspace.subspaces || [])
                .filter(
                  (space) =>
                    goal || (member && canCreate(member, null, space.id))
                )
                .map((space) => (
                  <option key={space.id} value={`s:${space.id}`}>
                    {space.name}
                  </option>
                ))}
            </select>
          </label>}
          {workspace.kind !== 'personal' && <label>
            Who can see it
            <select
              value={visibility}
              onChange={(event) =>
                setVisibility(event.target.value as Visibility)
              }
            >
              {visibilities.map((value) => (
                <option key={value} value={value}>
                  {visibilityText[value]}
                </option>
              ))}
            </select>
          </label>}
        </div>
        <fieldset className="mn-milestone-editor">
          <legend>Milestones</legend>
          {milestones.map((item, index) => (
            <div className="mn-milestone-row" key={item.id}>
              <span className="mn-milestone-number">{index + 1}</span>
              <div>
                <input
                  aria-label={`Milestone ${index + 1}`}
                  value={item.title}
                  maxLength={200}
                  placeholder="Describe a step toward the goal"
                  onChange={(event) =>
                    setMilestones((all) =>
                      all.map((entry) =>
                        entry.id === item.id
                          ? { ...entry, title: event.target.value }
                          : entry
                      )
                    )
                  }
                />
                {workspace.kind !== 'personal' && <div
                  className="mn-assignee-chips"
                  aria-label={`People responsible for milestone ${index + 1}`}
                >
                  {eligible.map((person) => {
                    const selected = item.assigneeIds.includes(person.userId);
                    return (
                      <button
                        type="button"
                        key={person.userId}
                        className={selected ? 'mn-selected' : ''}
                        aria-pressed={selected}
                        onClick={() =>
                          setMilestones((all) =>
                            all.map((entry) =>
                              entry.id !== item.id
                                ? entry
                                : {
                                    ...entry,
                                    assigneeIds: selected
                                      ? entry.assigneeIds.filter(
                                          (id) => id !== person.userId
                                        )
                                      : [...entry.assigneeIds, person.userId],
                                  }
                            )
                          )
                        }
                      >
                        <span className="mn-avatar">
                          <AvatarFace userId={person.userId} name={person.name} />
                        </span>
                        {person.name.split(' ')[0]}
                        {selected && <FiCheck />}
                      </button>
                    );
                  })}
                </div>}
              </div>
              <button
                type="button"
                className="mn-icon-button"
                aria-label={`Remove milestone ${index + 1}`}
                onClick={() =>
                  setMilestones((all) =>
                    all.filter((entry) => entry.id !== item.id)
                  )
                }
              >
                <FiTrash2 />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="mn-text-button"
            onClick={() =>
              setMilestones((all) => [
                ...all,
                {
                  id: crypto.randomUUID(),
                  title: '',
                  assigneeIds: [],
                  done: false,
                },
              ])
            }
          >
            <FiPlus /> Add milestone
          </button>
        </fieldset>
        <div className="mn-dialog-footer">
          <button
            type="button"
            className="mn-button mn-secondary"
            onClick={onClose}
          >
            Cancel
          </button>
          <button className="mn-button mn-primary" disabled={busy}>
            {goal ? 'Save goal' : 'Create goal'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
