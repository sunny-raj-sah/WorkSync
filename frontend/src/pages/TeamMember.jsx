import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ClipboardList, CheckCircle2, Clock, AlertTriangle, Lock, Mail, Hourglass } from 'lucide-react';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { Avatar, Card, StatCard, LoadingBlock, ErrorState, EmptyState, ProgressBar, StatusBadge, PriorityBadge } from '../components/ui.jsx';
import { StatusDonut, TrendChart } from '../components/Charts.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { STATUS_META, formatDate } from '../utils/format.js';

export default function TeamMember() {
  const { id } = useParams();
  const { data, loading, error, reload } = useAsync(async () => (await api.get(`/team/${id}`)).data, [id]);
  const [status, setStatus] = useState('');
  const tasks = useMemo(() => (data ? data.tasks.filter((t) => !status || t.status === status) : []), [data, status]);

  if (loading) return <LoadingBlock rows={8} label="Loading team member" />;
  if (error) return <><Link to="/team" className="row small" style={{ marginBottom: 10 }}><ArrowLeft size={16} />Team</Link><ErrorState error={error} onRetry={reload} title="Could not open this team member" /></>;
  const { user, stats, projects, activity } = data;

  return (
    <>
      <Link to="/team" className="row small" style={{ marginBottom: 10 }}><ArrowLeft size={16} aria-hidden="true" />All team members</Link>
      <Card>
        <div className="row wrap" style={{ gap: 18, alignItems: 'flex-start' }}>
          <Avatar user={user} size={84} />
          <div className="grow" style={{ minWidth: 220 }}>
            <h1>{user.name}</h1>
            <p className="muted">{user.designation || 'Team member'}</p>
            <p className="small row gap-s" style={{ marginTop: 6 }}><Mail size={14} aria-hidden="true" /><a href={`mailto:${user.email}`}>{user.email}</a></p>
            {user.bio && <p style={{ marginTop: 10, overflowWrap: 'anywhere' }}>{user.bio}</p>}
            {user.skills?.length > 0 && <div className="row wrap gap-s" style={{ marginTop: 10 }}>{user.skills.map((s) => <span key={s} className="badge b-info">{s}</span>)}</div>}
            <p className="xs muted" style={{ marginTop: 10 }}>Joined WorkSync {formatDate(user.createdAt)}</p>
          </div>
        </div>
      </Card>

      <div className="grid g-cards" style={{ margin: '16px 0' }}>
        <StatCard icon={ClipboardList} label="Assigned" value={stats.assigned} />
        <StatCard icon={CheckCircle2} label="Completed" value={stats.completed} tone="success" />
        <StatCard icon={Clock} label="Pending" value={stats.pending} tone="warn" />
        <StatCard icon={AlertTriangle} label="Overdue" value={stats.overdue} tone="danger" />
        <StatCard icon={Lock} label="Blocked" value={stats.blocked} tone="purple" />
        <StatCard icon={Hourglass} label="Hours left" value={stats.pendingHours} hint="Estimated, pending tasks" />
      </div>

      <div className="grid g-2" style={{ marginBottom: 16 }}>
        <Card title="Completion" subtitle={`${stats.completionRate}% of assigned tasks completed`}>
          <ProgressBar value={stats.completionRate} label="Completion rate" />
          <div style={{ marginTop: 18 }}><StatusDonut data={data.statusDistribution} centerLabel="Assigned" /></div>
        </Card>
        <Card title="Completed in the last 14 days"><TrendChart data={data.completionTrend} /></Card>
      </div>

      <Card title="Projects" subtitle="Their share of work in each project you manage" style={{ marginBottom: 16 }}>
        <div className="table-wrap"><table><caption className="sr-only">Projects and task counts</caption>
          <thead><tr><th scope="col">Project</th><th scope="col">Assigned</th><th scope="col">Completed</th><th scope="col">Pending</th><th scope="col">Deadline</th></tr></thead>
          <tbody>{projects.map((p) => (
            <tr key={p._id}><td><Link to={`/projects/${p._id}`} className="bold">{p.name}</Link>{p.archived && <span className="badge" style={{ marginLeft: 8 }}>Archived</span>}</td>
              <td>{p.assigned}</td><td>{p.completed}</td><td>{p.pending}</td><td>{formatDate(p.deadline)}</td></tr>))}</tbody></table></div>
      </Card>

      <div className="grid g-main">
        <Card title="Tasks" subtitle={`${tasks.length} shown`}
          actions={<><label className="sr-only" htmlFor="tm-status">Filter by status</label>
            <select id="tm-status" className="select" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{Object.keys(STATUS_META).map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}</select></>}>
          {tasks.length ? tasks.map((t) => (
            <div key={t._id} className="list-item" style={{ flexWrap: 'wrap' }}>
              <div className="grow" style={{ minWidth: 180 }}><Link to={`/tasks/${t._id}`} className="bold">{t.title}</Link><div className="xs muted">{t.project.name} &middot; Due <span className={t.overdue ? 'late' : ''}>{formatDate(t.dueDate)}</span></div></div>
              {t.blocked && <span className="badge b-danger"><Lock size={12} aria-hidden="true" /> Blocked</span>}<PriorityBadge priority={t.priority} /><StatusBadge status={t.status} />
            </div>)) : <EmptyState title="No tasks to show" />}
        </Card>
        <Card title="Recent activity">{activity.length ? <ActivityFeed items={activity} showProject /> : <EmptyState title="No activity yet" />}</Card>
      </div>
    </>
  );
}
