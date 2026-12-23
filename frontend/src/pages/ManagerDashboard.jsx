import { Link } from 'react-router-dom';
import { FolderKanban, Users, Clock, AlertTriangle, Plus, CalendarClock } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useChartTheme } from '../components/useChartTheme.js';
import { Card, StatCard, PageHeader, LoadingBlock, ErrorState, EmptyState, ProgressBar } from '../components/ui.jsx';
import { StatusDonut, TrendChart } from '../components/Charts.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { formatDate } from '../utils/format.js';

export default function ManagerDashboard() {
  const { data, loading, error, reload } = useAsync(async () => (await api.get('/dashboard')).data, []);
  const c = useChartTheme();
  if (loading) return <><PageHeader title="Dashboard" /><div className="grid g-cards">{[0, 1, 2, 3].map((i) => <div className="card" key={i}><LoadingBlock rows={2} /></div>)}</div></>;
  if (error) return <ErrorState error={error} onRetry={reload} title="Could not load your dashboard" />;
  const { cards, projectProgress, workload, statusDistribution, completionTrend, upcomingDeadlines, recentActivity } = data;

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Your projects, team and delivery health at a glance." actions={<Link to="/projects/new" className="btn primary"><Plus size={18} />New project</Link>} />
      <div className="grid g-cards" style={{ marginBottom: 16 }}>
        <StatCard icon={FolderKanban} label="Active projects" value={cards.activeProjects} />
        <StatCard icon={Users} label="Team members" value={cards.totalMembers} tone="purple" />
        <StatCard icon={Clock} label="Pending tasks" value={cards.pendingTasks} tone="warn" />
        <StatCard icon={AlertTriangle} label="Overdue tasks" value={cards.overdueTasks} tone="danger" />
      </div>
      <div className="grid g-2" style={{ marginBottom: 16 }}>
        <Card title="Project progress" subtitle="Completed tasks divided by total tasks">
          {projectProgress.length ? projectProgress.map((p) => (
            <Link key={p._id} to={`/projects/${p._id}`} className="col gap-s" style={{ color: 'inherit', padding: '8px 0' }}>
              <div className="row between small"><span className="bold">{p.name}</span><span>{p.progress}% <span className="muted xs">({p.completed}/{p.total})</span></span></div>
              <ProgressBar value={p.progress} label={`${p.name} progress`} />
            </Link>
          )) : <EmptyState title="No projects yet" text="Create your first project to start tracking progress." action={<Link to="/projects/new" className="btn primary">Create project</Link>} />}
        </Card>
        <Card title="Team workload" subtitle="Pending tasks assigned to each member">
          {workload.length ? (
            <div style={{ height: Math.max(180, workload.length * 44) }} role="img" aria-label={`Workload: ${workload.map((w) => `${w.name} ${w.pending}`).join(', ')}`}>
              <ResponsiveContainer>
                <BarChart data={workload} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid stroke={c.grid} horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: c.text, fontSize: 11 }} stroke={c.grid} />
                  <YAxis type="category" dataKey="name" width={100} tick={{ fill: c.text, fontSize: 12 }} stroke={c.grid} />
                  <Tooltip cursor={{ fill: 'transparent' }} contentStyle={{ background: c.tooltipBg, border: `1px solid ${c.grid}`, borderRadius: 8 }} />
                  <Bar dataKey="pending" name="Pending tasks" fill={c.primary} radius={[0, 6, 6, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyState title="No pending work" text="Assigned tasks will appear here." />}
        </Card>
      </div>
      <div className="grid g-2" style={{ marginBottom: 16 }}>
        <Card title="Task completion" subtitle="Status of all tasks in active projects"><StatusDonut data={statusDistribution} /></Card>
        <Card title="Completed in the last 14 days"><TrendChart data={completionTrend} /></Card>
      </div>
      <div className="grid g-2 top">
        <Card title="Upcoming deadlines" subtitle="Next tasks and project deadlines">
          {upcomingDeadlines.length ? upcomingDeadlines.map((d) => (
            <div key={`${d.kind}-${d.id}`} className="list-item">
              <span className="pcard-icon"><CalendarClock size={18} aria-hidden="true" /></span>
              <div className="grow"><Link to={d.kind === 'task' ? `/tasks/${d.id}` : `/projects/${d.id}`} className="bold">{d.title}</Link><div className="xs muted">{d.kind === 'task' ? `Task in ${d.projectName}` : 'Project deadline'}</div></div>
              <span className="small">{formatDate(d.dueDate)}</span>
            </div>
          )) : <EmptyState title="Nothing due soon" />}
        </Card>
        <Card title="Recent activity" subtitle="Latest 10 events" actions={<Link to="/activity" className="btn sm">View all</Link>}>
          {recentActivity.length ? <ActivityFeed items={recentActivity} showProject compact /> : <EmptyState title="No activity yet" text="Actions on your projects will show up here." />}
        </Card>
      </div>
    </>
  );
}
