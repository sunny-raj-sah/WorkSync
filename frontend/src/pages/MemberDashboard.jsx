import { Link } from 'react-router-dom';
import { ClipboardList, CheckCircle2, Clock, AlertTriangle, Lock, CalendarClock } from 'lucide-react';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { Card, StatCard, PageHeader, LoadingBlock, ErrorState, EmptyState, StatusBadge, PriorityBadge, ProgressBar } from '../components/ui.jsx';
import { StatusDonut, TrendChart } from '../components/Charts.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { formatDate } from '../utils/format.js';

export default function MemberDashboard() {
  const { data, loading, error, reload } = useAsync(async () => (await api.get('/dashboard')).data, []);
  if (loading) return <><PageHeader title="Dashboard" /><div className="grid g-cards">{[0, 1, 2, 3, 4].map((i) => <div className="card" key={i}><LoadingBlock rows={2} /></div>)}</div></>;
  if (error) return <ErrorState error={error} onRetry={reload} title="Could not load your dashboard" />;
  const { cards, upcomingDeadlines, tasksByProject, statusDistribution, completionTrend, completionRate, recentActivity } = data;

  return (
    <>
      <PageHeader title="My dashboard" subtitle="Your tasks, deadlines and progress across active projects." />
      <div className="grid g-cards" style={{ marginBottom: 16 }}>
        <StatCard icon={ClipboardList} label="Assigned" value={cards.assigned} />
        <StatCard icon={CheckCircle2} label="Completed" value={cards.completed} tone="success" />
        <StatCard icon={Clock} label="Pending" value={cards.pending} tone="warn" />
        <StatCard icon={AlertTriangle} label="Overdue" value={cards.overdue} tone="danger" />
        <StatCard icon={Lock} label="Blocked" value={cards.blocked} tone="purple" />
      </div>
      <div className="grid g-2 top" style={{ marginBottom: 16 }}>
        <Card title="Upcoming deadlines">
          {upcomingDeadlines.length ? upcomingDeadlines.map((t) => (
            <div key={t._id} className="list-item">
              <span className="pcard-icon"><CalendarClock size={18} aria-hidden="true" /></span>
              <div className="grow"><Link to={`/tasks/${t._id}`} className="bold">{t.title}</Link><div className="xs muted">{t.projectName}</div></div>
              {t.blocked && <span className="badge b-danger">Blocked</span>}<span className="small">{formatDate(t.dueDate)}</span>
            </div>
          )) : <EmptyState title="No upcoming deadlines" text="You are all caught up." />}
        </Card>
        <Card title="My completion" subtitle={`${completionRate}% of assigned tasks completed`}>
          <ProgressBar value={completionRate} label="Personal completion rate" />
          <div style={{ marginTop: 18 }}><StatusDonut data={statusDistribution} centerLabel="Assigned" /></div>
        </Card>
      </div>
      <div className="grid g-2 top">
        <Card title="Tasks by project">
          {tasksByProject.length ? tasksByProject.map((g) => (
            <div key={g.project._id} style={{ marginBottom: 14 }}>
              <Link to={`/projects/${g.project._id}`} className="bold">{g.project.name}</Link>
              {g.tasks.map((t) => (
                <div key={t._id} className="list-item" style={{ padding: '8px 0' }}>
                  <Link to={`/tasks/${t._id}`} className="grow truncate" style={{ color: 'inherit' }}>{t.title}</Link>
                  {t.blocked && <Lock size={14} color="var(--danger)" aria-label="Blocked" />}<PriorityBadge priority={t.priority} /><StatusBadge status={t.status} />
                </div>
              ))}
            </div>
          )) : <EmptyState title="No tasks assigned" text="Tasks your manager assigns to you will appear here." />}
        </Card>
        <div className="col">
          <Card title="Completed in the last 14 days"><TrendChart data={completionTrend} height={180} /></Card>
          <Card title="Recent activity" subtitle="Latest 10 events" actions={<Link to="/activity" className="btn sm">View all</Link>}>{recentActivity.length ? <ActivityFeed items={recentActivity} showProject compact /> : <EmptyState title="No activity yet" />}</Card>
        </div>
      </div>
    </>
  );
}
