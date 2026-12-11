import { useEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { FiAlertCircle, FiBarChart2, FiCalendar, FiCheckCircle, FiClock, FiGrid, FiList, FiMoon } from 'react-icons/fi';
import { computeInsights, monthLabel, QUIET_DAYS, type InsightProgress, type WorkspaceInsights } from '@/lib/minutes/insights';
import type { MinutesRecord } from '@/lib/minutes/types';
import type { ViewContext } from './context';
import { formatDate, request } from './shared';

const lagosToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
/** Meetings in a month: none, then four steps of one purple, light to dark (validated as an ordinal ramp). */
const heatClass = (count: number) => `mn-heat-${Math.min(count, 4)}`;
const meetings = (count: number) => `${count} ${count === 1 ? 'meeting' : 'meetings'}`;

type Tip = { text: string; x: number; y: number } | null;

/** How often each space meets and whether what it agrees gets done, for headquarters and space administrators. */
export default function InsightsView({ ctx, records, demoProgress }: { ctx: ViewContext; records: MinutesRecord[]; demoProgress: InsightProgress[] }) {
  const { workspace, member, demo, notify } = ctx;
  const [loaded, setLoaded] = useState<WorkspaceInsights | null>(null);
  const [loading, setLoading] = useState(!demo);
  const [asTable, setAsTable] = useState(false);
  const [tip, setTip] = useState<Tip>(null);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (demo) return;
    let active = true;
    setLoading(true);
    request(`insights?workspaceId=${encodeURIComponent(workspace.id)}`)
      .then((data) => active && setLoaded(data.insights))
      .catch((e) => active && notify(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [demo, workspace.id, notify]);
  const demoInsights = useMemo(
    () => (demo && member ? computeInsights({ workspace, member, records, progress: demoProgress, today: lagosToday() }) : null),
    [demo, member, workspace, records, demoProgress]
  );
  const data = demo ? demoInsights : loaded;
  const group = workspace.kind === 'group';

  // One tooltip for every mark, placed above whatever is hovered or focused.
  const show = (text: string) => (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    const box = frame.current?.getBoundingClientRect();
    const mark = event.currentTarget.getBoundingClientRect();
    if (box) setTip({ text, x: mark.left - box.left + mark.width / 2, y: mark.top - box.top });
  };
  const hide = () => setTip(null);
  const hover = (text: string) => ({ onMouseEnter: show(text), onMouseLeave: hide, onFocus: show(text), onBlur: hide, tabIndex: 0, 'aria-label': text });

  if (loading)
    return (
      <div className="mn-empty mn-loading">
        <span className="mn-loading-spinner" />
        <p>Counting meetings and actions…</p>
      </div>
    );
  if (!data || !data.spaces.length)
    return (
      <div className="mn-panel mn-empty">
        <FiBarChart2 />
        <h3>No spaces to show</h3>
        <p>Insights cover the spaces you administer.</p>
      </div>
    );
  const { totals, months, spaces, trend } = data;
  const range = `${monthLabel(months[0], true)} – ${monthLabel(months[months.length - 1], true)}`;
  const tiles = [
    { label: 'Meetings recorded', value: String(totals.meetings), note: range, Icon: FiCalendar },
    {
      label: 'Follow-through',
      value: totals.followThrough === null ? '—' : `${totals.followThrough}%`,
      note: totals.due ? `${totals.done} of ${totals.due} due actions done` : 'No actions due yet',
      Icon: FiCheckCircle,
    },
    { label: 'Overdue actions', value: String(totals.overdue), note: 'Due, and not marked done', Icon: FiAlertCircle, alert: totals.overdue > 0 },
    {
      label: 'Days to approval',
      value: totals.approvalDays === null ? '—' : String(totals.approvalDays),
      note: 'Median, from submission',
      Icon: FiClock,
    },
    {
      label: group ? 'Quiet circles' : 'Quiet spaces',
      value: String(totals.quiet),
      note: `No meeting in ${QUIET_DAYS} days`,
      Icon: FiMoon,
      alert: totals.quiet > 0,
    },
  ];
  const trendMax = 100;
  return (
    <div className="mn-insights" ref={frame}>
      <section className="mn-votes-hero">
        <div>
          <span className="mn-eyebrow">
            <FiBarChart2 /> {range}
          </span>
          <h2>Are we meeting, and following through?</h2>
          <p>
            How often each {group ? 'circle' : 'branch'} records a meeting, and how much of what it agrees is done by the due date. Counted from
            records, so a meeting without minutes does not appear here.
          </p>
        </div>
      </section>

      <div className="mn-kpi-row">
        {tiles.map(({ label, value, note, Icon, alert }) => (
          <div key={label} className={`mn-kpi ${alert ? 'mn-kpi-alert' : ''}`}>
            <span>
              <Icon /> {label}
            </span>
            <strong>{value}</strong>
            <small>{note}</small>
          </div>
        ))}
      </div>

      <section className="mn-panel mn-insight-chart" aria-labelledby="meetings-per-month">
        <header className="mn-insight-chart-head">
          <div>
            <h3 id="meetings-per-month">Meetings per month</h3>
            <small>Each square is one month. The stronger the purple, the more meetings were recorded.</small>
          </div>
          <div className="mn-tabs" role="tablist" aria-label="Show as">
            <button role="tab" aria-selected={!asTable} className={!asTable ? 'mn-active' : ''} onClick={() => setAsTable(false)}>
              <FiGrid /> Chart
            </button>
            <button role="tab" aria-selected={asTable} className={asTable ? 'mn-active' : ''} onClick={() => setAsTable(true)}>
              <FiList /> Table
            </button>
          </div>
        </header>
        {asTable ? (
          <div className="mn-insight-table-wrap">
            <table className="mn-insight-table">
              <thead>
                <tr>
                  <th scope="col">{group ? 'Space' : 'Branch'}</th>
                  {months.map((month) => (
                    <th scope="col" key={month}>
                      {monthLabel(month)}
                    </th>
                  ))}
                  <th scope="col">Total</th>
                  <th scope="col">Last meeting</th>
                  <th scope="col">Follow-through</th>
                  <th scope="col">Overdue</th>
                  <th scope="col">Days to approval</th>
                </tr>
              </thead>
              <tbody>
                {spaces.map((space) => (
                  <tr key={space.key}>
                    <th scope="row">{space.name}</th>
                    {space.months.map((count, index) => (
                      <td key={months[index]}>{count}</td>
                    ))}
                    <td>{space.meetings}</td>
                    <td>{space.lastMeeting ? formatDate(space.lastMeeting) : 'None yet'}</td>
                    <td>{space.followThrough === null ? '—' : `${space.followThrough}% (${space.done}/${space.due})`}</td>
                    <td>{space.overdue}</td>
                    <td>{space.approvalDays === null ? '—' : space.approvalDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <div className="mn-heatmap" style={{ gridTemplateColumns: `minmax(120px, 1.4fr) repeat(${months.length}, minmax(28px, 1fr)) minmax(72px, auto)` }}>
              <span />
              {months.map((month) => (
                <span key={month} className="mn-heatmap-month">
                  {monthLabel(month)}
                </span>
              ))}
              <span className="mn-heatmap-month">Last meeting</span>
              {spaces.map((space) => (
                <div key={space.key} className="mn-heatmap-row">
                  <strong>{space.name}</strong>
                  {space.months.map((count, index) => (
                    <span key={months[index]} className={`mn-heat ${heatClass(count)}`} role="img" {...hover(`${space.name}, ${monthLabel(months[index], true)}: ${meetings(count)}`)} tabIndex={-1} />
                  ))}
                  <small className={!space.lastMeeting || space.lastMeeting < new Date(Date.now() - QUIET_DAYS * 86400000).toISOString().slice(0, 10) ? 'mn-heatmap-quiet' : ''}>
                    {space.lastMeeting ? formatDate(space.lastMeeting) : 'None yet'}
                  </small>
                </div>
              ))}
            </div>
            <div className="mn-heat-legend" aria-hidden="true">
              <span>Meetings</span>
              {[0, 1, 2, 3, 4].map((count) => (
                <span key={count}>
                  <i className={`mn-heat ${heatClass(count)}`} />
                  {count === 4 ? '4+' : count}
                </span>
              ))}
            </div>
          </>
        )}
      </section>

      <div className="mn-insights-grid">
        <section className="mn-panel mn-insight-chart" aria-labelledby="follow-by-space">
          <header className="mn-insight-chart-head">
            <div>
              <h3 id="follow-by-space">Follow-through by {group ? 'space' : 'branch'}</h3>
              <small>Actions from approved records, counted once they are due</small>
            </div>
          </header>
          <ul className="mn-meter-list">
            {spaces.map((space) => (
              <li key={space.key}>
                <span className="mn-meter-name">{space.name}</span>
                {space.followThrough === null ? (
                  <span className="mn-meter-none">Nothing due yet</span>
                ) : (
                  <span className="mn-meter" role="img" {...hover(`${space.name}: ${space.done} of ${space.due} due actions done`)}>
                    <span style={{ width: `${space.followThrough}%` }} />
                  </span>
                )}
                <span className="mn-meter-figure">
                  {space.followThrough === null ? '' : `${space.followThrough}%`}
                  {space.overdue > 0 && (
                    <small>
                      <FiAlertCircle /> {space.overdue} overdue
                    </small>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="mn-panel mn-insight-chart" aria-labelledby="follow-over-time">
          <header className="mn-insight-chart-head">
            <div>
              <h3 id="follow-over-time">Follow-through over time</h3>
              <small>Share of actions due each month that are done</small>
            </div>
          </header>
          <div className="mn-columns" role="group" aria-label="Follow-through by month">
            <div className="mn-columns-axis" aria-hidden="true">
              <span>100%</span>
              <span>50%</span>
              <span>0%</span>
            </div>
            <div className="mn-columns-plot">
              {trend.map((point) => (
                <div
                  key={point.month}
                  className="mn-column"
                  role="img"
                  {...hover(
                    point.followThrough === null
                      ? `${monthLabel(point.month, true)}: no actions were due`
                      : `${monthLabel(point.month, true)}: ${point.done} of ${point.due} done (${point.followThrough}%)`
                  )}
                >
                  {point.followThrough === null ? (
                    <i className="mn-column-empty" />
                  ) : (
                    <span style={{ height: `${Math.max(2, (point.followThrough / trendMax) * 100)}%` }} />
                  )}
                  <small>{monthLabel(point.month)}</small>
                </div>
              ))}
            </div>
          </div>
          {(() => {
            const latest = [...trend].reverse().find((point) => point.followThrough !== null);
            return latest ? (
              <p className="mn-columns-note">
                Latest: <b>{latest.followThrough}%</b> of actions due in {monthLabel(latest.month, true)} are done.
              </p>
            ) : (
              <p className="mn-columns-note">No actions have come due in this period.</p>
            );
          })()}
        </section>
      </div>
      {tip && (
        <div className="mn-chart-tip" role="status" style={{ left: tip.x, top: tip.y }}>
          {tip.text}
        </div>
      )}
    </div>
  );
}
