import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Gauge, AlertTriangle, Clock, Search, SearchX } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useChartTheme } from '../components/useChartTheme.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { useUrlState } from '../hooks/useUrlState.js';
import { Avatar, Card, StatCard, PageHeader, LoadingBlock, ErrorState, EmptyState, ProgressBar } from '../components/ui.jsx';

export default function Team() {
  const c = useChartTheme();
  const { data, loading, error, reload } = useAsync(async () => (await api.get('/team')).data, []);
  const [f, setF] = useUrlState({ q: '' });
  const [search, setSearch] = useState(f.q);
  const dq = useDebounce(search, 300);
  useEffect(() => { if (dq !== f.q) setF({ q: dq }); }, [dq]); // eslint-disable-line
  useEffect(() => { if (f.q !== dq) setSearch(f.q); }, [f.q]); // eslint-disable-line
  const visible = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    if (!q || !data) return data?.members || [];
    return data.members.filter((m) => [m.name, m.designation, m.email, ...(m.skills || []), ...m.projects.map((p) => p.name)].filter(Boolean).some((v) => v.toLowerCase().includes(q)));
  }, [data, f.q]);
  if (loading) return <><PageHeader title="Team" /><div className="grid g-cards">{[0, 1, 2, 3].map((i) => <div className="card" key={i}><LoadingBlock rows={2} /></div>)}</div></>;
  if (error) return <ErrorState error={error} onRetry={reload} title="Could not load team analytics" />;
  const { members, summary } = data;

  return (
    <>
      <PageHeader title="Team" subtitle="Workload and delivery for everyone on your active projects." />
      {!members.length ? <Card><EmptyState icon={Users} title="No team members yet" text="Add members to a project and they will show up here with their workload and completion stats." action={<Link className="btn primary" to="/projects">Go to projects</Link>} /></Card> : (
        <>
          <div className="grid g-cards" style={{ marginBottom: 16 }}>
            <StatCard icon={Users} label="Team members" value={summary.totalMembers} />
            <StatCard icon={Gauge} label="Avg. completion" value={`${summary.avgCompletion}%`} tone="success" />
            <StatCard icon={Clock} label="Highest workload" value={summary.mostLoaded?.pending ?? 0} tone="warn" hint={summary.mostLoaded?.name || 'No pending work'} />
            <StatCard icon={AlertTriangle} label="Overdue tasks" value={summary.overdueTotal} tone="danger" />
          </div>
          <div className="grid g-main" style={{ marginBottom: 16 }}>
            <Card title="Workload by member" subtitle="Pending tasks assigned to each person">
              <div style={{ height: Math.max(200, members.length * 44) }} role="img" aria-label={`Workload: ${members.map((m) => `${m.name} ${m.pending}`).join(', ')}`}>
                <ResponsiveContainer>
                  <BarChart data={members} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <CartesianGrid stroke={c.grid} horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fill: c.text, fontSize: 11 }} stroke={c.grid} />
                    <YAxis type="category" dataKey="name" width={100} tick={{ fill: c.text, fontSize: 12 }} stroke={c.grid} />
                    <Tooltip cursor={{ fill: 'transparent' }} contentStyle={{ background: c.tooltipBg, border: `1px solid ${c.grid}`, borderRadius: 8 }} />
                    <Bar dataKey="pending" name="Pending tasks" fill={c.primary} radius={[0, 6, 6, 0]} barSize={18} />
                    <Bar dataKey="overdue" name="Overdue" fill={c.danger} radius={[0, 6, 6, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title="Most loaded">
              {members.slice(0, 3).map((m) => (
                <div key={m._id} className="list-item"><Avatar user={m} size={36} /><div className="grow"><div className="bold small">{m.name}</div><div className="xs muted">{m.pendingHours} estimated hours left</div></div><span className="badge b-warn">{m.pending} pending</span></div>))}
            </Card>
          </div>
          <div className="toolbar" role="search">
            <div className="search"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor="team-search">Search team members</label>
              <input id="team-search" className="input" type="search" placeholder="Search by name, role, skill or project..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          </div>
          <p className="muted small" style={{ marginBottom: 12 }} aria-live="polite">Showing {visible.length} of {members.length} member{members.length === 1 ? '' : 's'}</p>
          {!visible.length ? <Card><EmptyState icon={SearchX} title="No team members match your search" action={<button className="btn" onClick={() => { setSearch(''); setF({ q: '' }); }}>Clear search</button>} /></Card> : (
          <div className="grid g-projects">
            {visible.map((m) => (
              <Link key={m._id} to={`/team/${m._id}`} className="card card-link col" aria-label={`Open details for ${m.name}`}>
                <div className="row"><Avatar user={m} size={44} /><div className="grow"><h3>{m.name}</h3><p className="xs muted">{m.designation || m.email}</p></div></div>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, textAlign: 'center' }}>
                  {[['Assigned', m.assigned], ['Done', m.completed], ['Pending', m.pending], ['Overdue', m.overdue]].map(([l, v]) => (
                    <div key={l}><div className={`bold ${l === 'Overdue' && v ? 'late' : ''}`} style={{ fontSize: '1.2rem' }}>{v}</div><div className="xs muted">{l}</div></div>))}
                </div>
                <div><div className="row between xs" style={{ marginBottom: 4 }}><span>Completion</span><span className="bold">{m.completionRate}%</span></div><ProgressBar value={m.completionRate} label={`${m.name} completion`} /></div>
                <div className="row wrap gap-s">{m.skills?.slice(0, 4).map((s) => <span key={s} className="badge">{s}</span>)}</div>
                <div className="xs muted truncate">On: {m.projects.map((p) => p.name).join(', ')}</div>
              </Link>))}
          </div>)}
        </>)}
    </>
  );
}
