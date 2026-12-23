import { memo, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Search, Plus, Monitor, Calendar, CheckSquare, LayoutGrid, List, FolderPlus, SearchX } from 'lucide-react';
import { fetchProjects } from '../features/projects/projectsSlice.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { useUrlState } from '../hooks/useUrlState.js';
import { PageHeader, Avatar, AvatarStack, ProjectStatusBadge, PriorityBadge, ProgressBar, EmptyState, ErrorState, CardGridSkeleton } from '../components/ui.jsx';
import { formatDate, isPast } from '../utils/format.js';

const DEFAULTS = { q: '', status: '', manager: '', deadline: '', sort: 'deadline_asc', view: 'grid' };
const SORTS = [['deadline_asc', 'Deadline (nearest)'], ['deadline_desc', 'Deadline (furthest)'], ['name_asc', 'Name (A-Z)'], ['progress_desc', 'Progress (high)'], ['progress_asc', 'Progress (low)'], ['newest', 'Newest']];

const ProjectCard = memo(function ProjectCard({ p, list }) {
  const late = p.status === 'Active' && isPast(p.deadline);
  return (
    <Link to={`/projects/${p._id}`} className="card pcard" style={list ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' } : undefined}>
      <div className="row" style={{ alignItems: 'flex-start', flex: list ? '1 1 280px' : undefined }}>
        <span className="pcard-icon"><Monitor size={20} aria-hidden="true" /></span>
        <div className="grow"><div className="row between wrap gap-s"><h3>{p.name}</h3><div className="row gap-s"><PriorityBadge priority={p.priority} /><ProjectStatusBadge status={p.status} /></div></div>
          <p className="muted small clamp-2" style={{ marginTop: 6 }}>{p.description}</p></div>
      </div>
      <div className="row between" style={{ flex: list ? '1 1 220px' : undefined }}>
        <span className="row gap-s"><Avatar user={p.owner} size={30} /><span className="col" style={{ gap: 0 }}><span className="small bold">{p.owner.name}</span><span className="xs muted">Project Manager</span></span></span>
        <AvatarStack users={p.members} />
      </div>
      <div className="meta-line" style={{ flex: list ? '1 1 220px' : undefined }}>
        <span><Calendar size={14} aria-hidden="true" />Start: {formatDate(p.startDate)}</span>
        <span className={late ? 'late' : ''}><Calendar size={14} aria-hidden="true" />Deadline: {formatDate(p.deadline)}</span>
      </div>
      <div className="col gap-s" style={{ flex: list ? '1 1 220px' : undefined }}>
        <div className="row between small"><span className="bold">Progress</span><span className="bold">{p.progress}%</span></div>
        <ProgressBar value={p.progress} label={`${p.name} progress`} />
        <span className="xs muted row gap-s"><CheckSquare size={14} aria-hidden="true" />{p.completedTasks} / {p.totalTasks} tasks completed</span>
      </div>
    </Link>
  );
});

export default function Projects() {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  const { list, total, managers, status, error } = useSelector((s) => s.projects);
  const [f, setF] = useUrlState(DEFAULTS);
  const [search, setSearch] = useState(f.q);
  const debounced = useDebounce(search, 400);
  const isManager = user.role === 'manager';

  useEffect(() => { if (debounced !== f.q) setF({ q: debounced }); }, [debounced]); // eslint-disable-line
  useEffect(() => { if (f.q !== debounced) setSearch(f.q); }, [f.q]); // eslint-disable-line
  useEffect(() => {
    const params = { sort: f.sort }; if (f.q) params.q = f.q; if (f.status) params.status = f.status; if (f.manager) params.manager = f.manager; if (f.deadline) params.deadline = f.deadline;
    dispatch(fetchProjects(params));
  }, [dispatch, f.q, f.status, f.manager, f.deadline, f.sort]);

  const filtered = Boolean(f.q || f.status || f.manager || f.deadline);
  const list_ = f.view === 'list';

  return (
    <>
      <PageHeader title="Projects" subtitle={isManager ? 'Manage your projects, track progress and collaborate with your team.' : 'Projects you are a member of.'}
        actions={isManager && <Link to="/projects/new" className="btn primary"><Plus size={18} />Create project</Link>} />
      <div className="toolbar" role="search">
        <div className="search"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor="p-search">Search projects</label>
          <input id="p-search" className="input" type="search" placeholder="Search projects..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <label className="sr-only" htmlFor="p-status">Filter by status</label>
        <select id="p-status" className="select" value={f.status} onChange={(e) => setF({ status: e.target.value })}>
          <option value="">Status: All</option>{['Active', 'Completed', 'Archived'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="sr-only" htmlFor="p-dl">Filter by deadline</label>
        <select id="p-dl" className="select" value={f.deadline} onChange={(e) => setF({ deadline: e.target.value })}>
          <option value="">Deadline: Any</option><option value="overdue">Overdue</option><option value="week">Next 7 days</option><option value="month">Next 30 days</option></select>
        <label className="sr-only" htmlFor="p-mgr">Filter by project manager</label>
        <select id="p-mgr" className="select" value={f.manager} onChange={(e) => setF({ manager: e.target.value })}>
          <option value="">Manager: All</option>{managers.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</select>
        <label className="sr-only" htmlFor="p-sort">Sort projects</label>
        <select id="p-sort" className="select" value={f.sort} onChange={(e) => setF({ sort: e.target.value })}>{SORTS.map(([v, l]) => <option key={v} value={v}>Sort: {l}</option>)}</select>
        <div className="seg" role="group" aria-label="Layout">
          <button aria-pressed={!list_} onClick={() => setF({ view: 'grid' })} aria-label="Grid view"><LayoutGrid size={18} /></button>
          <button aria-pressed={list_} onClick={() => setF({ view: 'list' })} aria-label="List view"><List size={18} /></button>
        </div>
      </div>
      {status === 'ready' && <p className="muted small" style={{ marginBottom: 12 }} aria-live="polite">Showing {list.length} of {total} project{total === 1 ? '' : 's'}</p>}

      {status === 'error' ? <ErrorState error={error} onRetry={() => dispatch(fetchProjects({ sort: f.sort }))} title="Could not load projects" />
        : status !== 'ready' && !list.length ? <CardGridSkeleton />
        : !list.length ? (filtered
          ? <EmptyState icon={SearchX} title="No projects match your filters" text="Try a different search or clear the filters." action={<button className="btn" onClick={() => { setSearch(''); setF({ q: '', status: '', manager: '', deadline: '' }); }}>Clear filters</button>} />
          : <EmptyState icon={FolderPlus} title="No projects yet" text={isManager ? 'Create a project, add your team and start assigning tasks.' : 'You have not been added to a project yet. Your manager can add you.'} action={isManager && <Link to="/projects/new" className="btn primary">Create project</Link>} />)
        : <div className={list_ ? 'col' : 'grid g-projects'} style={{ opacity: status === 'loading' ? 0.6 : 1, transition: 'opacity .15s' }}>{list.map((p) => <ProjectCard key={p._id} p={p} list={list_} />)}</div>}
    </>
  );
}
