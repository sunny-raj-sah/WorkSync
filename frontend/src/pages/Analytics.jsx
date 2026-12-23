import { ClipboardList, CheckCircle2, Clock, AlertTriangle, ArrowUp, ArrowDown, BarChart3 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LabelList } from 'recharts';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useUrlState } from '../hooks/useUrlState.js';
import { useChartTheme } from '../components/useChartTheme.js';
import { Card, PageHeader, LoadingBlock, ErrorState, EmptyState, Avatar, ProgressBar } from '../components/ui.jsx';
import { StatusDonut, TrendChart } from '../components/Charts.jsx';
import SearchSelect from '../components/SearchSelect.jsx';
import DateRangeFilter, { rangeParams } from '../components/DateRangeFilter.jsx';

function KPI({ icon: Icon, label, value, delta, tone, goodWhenUp = true }) {
  const bg = { info: 'var(--info-soft)', success: 'var(--success-soft)', warn: 'var(--warning-soft)', danger: 'var(--danger-soft)' }[tone];
  const fg = { info: 'var(--primary)', success: 'var(--success)', warn: 'var(--warning)', danger: 'var(--danger)' }[tone];
  const good = delta == null ? null : (delta >= 0) === goodWhenUp;
  return (
    <div className="card stat">
      <span className="stat-icon" style={{ background: bg, color: fg }}><Icon size={22} aria-hidden="true" /></span>
      <div><div className="muted small">{label}</div>
        <div className="row"><span className="stat-value">{value}</span>
          {delta != null && <span className={`badge ${good ? 'b-success' : 'b-danger'}`}>{delta >= 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{Math.abs(delta)}%</span>}</div>
        {delta != null && <div className="xs muted">vs. previous period</div>}</div>
    </div>
  );
}

const ChartBox = ({ h = 260, label, children }) => <div style={{ height: h }} role="img" aria-label={label}><ResponsiveContainer>{children}</ResponsiveContainer></div>;

export default function Analytics() {
  const c = useChartTheme();
  const [f, setF] = useUrlState({ project: '', range: '30', from: '', to: '' });
  const params = { ...(f.project ? { project: f.project } : {}), ...rangeParams(f) };
  const key = JSON.stringify(params);
  const { data, loading, error, reload } = useAsync(async () => (await api.get('/analytics', { params })).data, [key]);

  const tip = { contentStyle: { background: c.tooltipBg, border: `1px solid ${c.grid}`, borderRadius: 8 }, cursor: { fill: 'transparent' } };
  const axis = { tick: { fill: c.text, fontSize: 11 }, stroke: c.grid };

  return (
    <>
      <PageHeader title="Project analytics" subtitle="Track project progress, team performance and delivery health." />
      <div className="toolbar">
        <div className="field"><label htmlFor="a-proj" className="xs">Project</label>
          <SearchSelect id="a-proj" label="Project" value={f.project} onChange={(v) => setF({ project: v })} allLabel="All projects" options={(data?.projects || []).map((p) => ({ value: p._id, label: p.name }))} /></div>
        <DateRangeFilter f={f} setF={setF} idPrefix="a" />
      </div>
      <p className="xs muted" style={{ marginBottom: 14 }}>Task counts use task creation dates; the completed-over-time chart uses completion timestamps.</p>

      {error ? <ErrorState error={error} onRetry={reload} title="Could not load analytics" />
        : !data ? <div className="grid g-cards">{[0, 1, 2, 3].map((i) => <div className="card" key={i}><LoadingBlock rows={2} /></div>)}</div> : (
        <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }} aria-busy={loading}>
          <div className="grid g-cards" style={{ marginBottom: 16 }}>
            <KPI icon={ClipboardList} label="Total tasks" value={data.summary.total} delta={data.summary.deltas?.total} tone="info" />
            <KPI icon={CheckCircle2} label="Completed" value={data.summary.completed} delta={data.summary.deltas?.completed} tone="success" />
            <KPI icon={Clock} label="In progress" value={data.summary.inProgress} delta={data.summary.deltas?.inProgress} tone="warn" />
            <KPI icon={AlertTriangle} label="Overdue" value={data.summary.overdue} delta={data.summary.deltas?.overdue} tone="danger" goodWhenUp={false} />
          </div>
          {!data.summary.total && !data.completedOverTime.some((d) => d.count) ? (
            <Card><EmptyState icon={BarChart3} title="No data for these filters" text="Try a wider date range or a different project." /></Card>
          ) : (
            <div className="grid g-3">
              <Card title="Project-wise completion" subtitle="Completed tasks as a percentage of each project's tasks">
                {data.projectCompletion.length ? (
                  <ChartBox label={`Completion percentage per project: ${data.projectCompletion.map((p) => `${p.name} ${p.percentage}%`).join(', ')}`}>
                    <BarChart data={data.projectCompletion} margin={{ left: -10, right: 8, top: 18 }}>
                      <CartesianGrid stroke={c.grid} vertical={false} /><XAxis dataKey="name" {...axis} interval={0} tickFormatter={(v) => (v.length > 11 ? `${v.slice(0, 10)}…` : v)} />
                      <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} {...axis} />
                      <Tooltip {...tip} formatter={(v, n, p) => [`${v}% (${p.payload.completed} of ${p.payload.completed + p.payload.pending} tasks)`, 'Completion']} />
                      <Bar dataKey="percentage" name="Completion" fill={c.primary} radius={[4, 4, 0, 0]}><LabelList dataKey="percentage" position="top" formatter={(v) => `${v}%`} fill={c.text} fontSize={11} /></Bar>
                    </BarChart>
                  </ChartBox>) : <EmptyState title="No projects" />}
              </Card>
              <Card title="Team workload" subtitle="Pending tasks assigned to each member">
                {data.workload.length ? (
                  <ChartBox h={Math.max(200, data.workload.length * 46)} label={`Workload: ${data.workload.map((w) => `${w.name} ${w.pending}`).join(', ')}`}>
                    <BarChart data={data.workload} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <CartesianGrid stroke={c.grid} horizontal={false} /><XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="name" width={96} {...axis} />
                      <Tooltip {...tip} /><Bar dataKey="pending" name="Pending tasks" fill={c.primary} radius={[0, 6, 6, 0]} barSize={18} />
                    </BarChart>
                  </ChartBox>) : <EmptyState title="No pending work" />}
              </Card>
              <Card title="Task distribution by status"><StatusDonut data={data.statusDistribution} /></Card>
              <Card title="Overdue tasks by project" subtitle="Pending tasks past their due date">
                {data.overdueByProject.length ? (
                  <ChartBox label="Overdue tasks per project">
                    <BarChart data={data.overdueByProject} margin={{ left: -18, right: 8 }}>
                      <CartesianGrid stroke={c.grid} vertical={false} /><XAxis dataKey="name" {...axis} interval={0} tickFormatter={(v) => (v.length > 11 ? `${v.slice(0, 10)}…` : v)} /><YAxis allowDecimals={false} {...axis} />
                      <Tooltip {...tip} /><Bar dataKey="count" name="Overdue" fill={c.danger} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ChartBox>) : <EmptyState title="No active projects" />}
              </Card>
              <Card title="Tasks completed over time" subtitle="Daily completed tasks" className="" style={{ gridColumn: '1 / -1' }}><TrendChart data={data.completedOverTime} height={260} /></Card>
              <Card title="Team performance" subtitle="Per-member delivery for the selected filters" style={{ gridColumn: '1 / -1' }}>
                {data.teamPerformance.length ? (
                  <div className="table-wrap"><table><caption className="sr-only">Team performance</caption>
                    <thead><tr><th scope="col">Member</th><th scope="col">Assigned</th><th scope="col">Completed</th><th scope="col">Pending</th><th scope="col">Overdue</th><th scope="col" style={{ minWidth: 160 }}>Completion</th></tr></thead>
                    <tbody>{data.teamPerformance.map((m) => (
                      <tr key={m.userId}><td><span className="row gap-s"><Avatar user={m} size={28} />{m.name}</span></td><td>{m.assigned}</td><td>{m.completed}</td><td>{m.pending}</td>
                        <td className={m.overdue ? 'late bold' : ''}>{m.overdue}</td>
                        <td><div className="row gap-s"><div className="grow"><ProgressBar value={m.completionRate} label={`${m.name} completion`} /></div><span className="xs">{m.completionRate}%</span></div></td></tr>))}</tbody></table></div>
                ) : <EmptyState title="No assigned tasks in this period" />}
              </Card>
            </div>
          )}
        </div>
      )}
    </>
  );
}
