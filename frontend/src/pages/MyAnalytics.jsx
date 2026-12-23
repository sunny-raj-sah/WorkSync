import { ClipboardList, CheckCircle2, Clock, AlertTriangle, Lock, Hourglass, Target, BarChart3 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LabelList, Legend } from 'recharts';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useUrlState } from '../hooks/useUrlState.js';
import { useChartTheme } from '../components/useChartTheme.js';
import { Card, StatCard, PageHeader, LoadingBlock, ErrorState, EmptyState, ProgressBar } from '../components/ui.jsx';
import { StatusDonut, TrendChart } from '../components/Charts.jsx';
import DateRangeFilter, { rangeParams } from '../components/DateRangeFilter.jsx';

const ChartBox = ({ h = 260, label, children }) => <div style={{ height: h }} role="img" aria-label={label}><ResponsiveContainer>{children}</ResponsiveContainer></div>;

/** Personal work analytics for team members. */
export default function MyAnalytics() {
  const c = useChartTheme();
  const [f, setF] = useUrlState({ range: '30', from: '', to: '' });
  const params = rangeParams(f);
  const { data, loading, error, reload } = useAsync(async () => (await api.get('/analytics/me', { params })).data, [JSON.stringify(params)]);
  const tip = { contentStyle: { background: c.tooltipBg, border: `1px solid ${c.grid}`, borderRadius: 8 }, cursor: { fill: 'transparent' } };
  const axis = { tick: { fill: c.text, fontSize: 11 }, stroke: c.grid };

  return (
    <>
      <PageHeader title="My analytics" subtitle="Your own workload and delivery across the projects you are on." />
      <div className="toolbar"><DateRangeFilter f={f} setF={setF} idPrefix="ma" /></div>
      <p className="xs muted" style={{ marginBottom: 14 }}>Task counts use task creation dates; the completed-over-time chart uses completion dates. Archived projects are excluded from pending and overdue counts.</p>
      {error ? <ErrorState error={error} onRetry={reload} title="Could not load your analytics" />
        : !data ? <div className="grid g-cards">{[0, 1, 2, 3].map((i) => <div className="card" key={i}><LoadingBlock rows={2} /></div>)}</div> : (
        <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }} aria-busy={loading}>
          <div className="grid g-cards" style={{ marginBottom: 16 }}>
            <StatCard icon={ClipboardList} label="Assigned" value={data.summary.assigned} />
            <StatCard icon={CheckCircle2} label="Completed" value={data.summary.completed} tone="success" hint={`${data.summary.completionRate}% completion rate`} />
            <StatCard icon={Clock} label="Pending" value={data.summary.pending} tone="warn" />
            <StatCard icon={AlertTriangle} label="Overdue" value={data.summary.overdue} tone="danger" />
            <StatCard icon={Lock} label="Blocked" value={data.summary.blocked} tone="purple" />
            <StatCard icon={Target} label="On-time rate" value={data.summary.onTimeRate == null ? '-' : `${data.summary.onTimeRate}%`} tone="success" hint="Completed by the due date" />
            <StatCard icon={Hourglass} label="Hours left" value={data.summary.pendingHours} hint="Estimated, pending tasks" />
          </div>
          {!data.summary.assigned && !data.completedOverTime.some((d) => d.count) ? (
            <Card><EmptyState icon={BarChart3} title="No data for this period" text="Try a wider date range." /></Card>
          ) : (
            <div className="grid g-3">
              <Card title="Task status" subtitle="Your tasks by status"><StatusDonut data={data.statusDistribution} centerLabel="Assigned" /></Card>
              <Card title="Completion by project" subtitle="Your completed share of the tasks assigned to you">
                {data.byProject.length ? (
                  <ChartBox label={`Completion per project: ${data.byProject.map((p) => `${p.name} ${p.percentage}%`).join(', ')}`}>
                    <BarChart data={data.byProject} margin={{ left: -10, right: 8, top: 18 }}>
                      <CartesianGrid stroke={c.grid} vertical={false} /><XAxis dataKey="name" {...axis} interval={0} tickFormatter={(v) => (v.length > 11 ? `${v.slice(0, 10)}…` : v)} />
                      <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} {...axis} />
                      <Tooltip {...tip} formatter={(v, n, p) => [`${v}% (${p.payload.completed} of ${p.payload.assigned} tasks)`, 'Completion']} />
                      <Bar dataKey="percentage" fill={c.primary} radius={[4, 4, 0, 0]}><LabelList dataKey="percentage" position="top" formatter={(v) => `${v}%`} fill={c.text} fontSize={11} /></Bar>
                    </BarChart>
                  </ChartBox>) : <EmptyState title="No projects" />}
              </Card>
              <Card title="Pending and overdue by project">
                {data.byProject.length ? (
                  <ChartBox label="Pending and overdue tasks per project">
                    <BarChart data={data.byProject} margin={{ left: -18, right: 8 }}>
                      <CartesianGrid stroke={c.grid} vertical={false} /><XAxis dataKey="name" {...axis} interval={0} tickFormatter={(v) => (v.length > 11 ? `${v.slice(0, 10)}…` : v)} /><YAxis allowDecimals={false} {...axis} />
                      <Tooltip {...tip} /><Legend /><Bar dataKey="pending" name="Pending" fill={c.primary} radius={[4, 4, 0, 0]} /><Bar dataKey="overdue" name="Overdue" fill={c.danger} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ChartBox>) : <EmptyState title="No projects" />}
              </Card>
              <Card title="Tasks I completed over time" subtitle="Daily completed tasks" style={{ gridColumn: '1 / -1' }}><TrendChart data={data.completedOverTime} height={260} label="Tasks completed" /></Card>
              <Card title="Project detail" style={{ gridColumn: '1 / -1' }}>
                <div className="table-wrap"><table><caption className="sr-only">Your tasks by project</caption>
                  <thead><tr><th scope="col">Project</th><th scope="col">Assigned</th><th scope="col">Completed</th><th scope="col">Pending</th><th scope="col">Overdue</th><th scope="col" style={{ minWidth: 160 }}>Completion</th></tr></thead>
                  <tbody>{data.byProject.map((p) => (
                    <tr key={p.projectId}><td>{p.name}{p.archived && <span className="badge" style={{ marginLeft: 8 }}>Archived</span>}</td><td>{p.assigned}</td><td>{p.completed}</td><td>{p.pending}</td><td className={p.overdue ? 'late bold' : ''}>{p.overdue}</td>
                      <td><div className="row gap-s"><div className="grow"><ProgressBar value={p.percentage} label={`${p.name} completion`} /></div><span className="xs">{p.percentage}%</span></div></td></tr>))}</tbody></table></div>
              </Card>
            </div>)}
        </div>)}
    </>
  );
}
