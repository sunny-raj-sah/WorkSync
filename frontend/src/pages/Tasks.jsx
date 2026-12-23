import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Search, ListChecks, ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchAllTasks } from '../features/tasks/tasksSlice.js';
import { useMoveTask } from '../features/tasks/useMoveTask.jsx';
import { useDebounce } from '../hooks/useDebounce.js';
import { useUrlState } from '../hooks/useUrlState.js';
import { PageHeader, EmptyState, ErrorState, LoadingBlock } from '../components/ui.jsx';
import TaskTable from '../components/TaskTable.jsx';
import SearchSelect from '../components/SearchSelect.jsx';
import { STATUS_META, STATUSES, PRIORITIES, PRIORITY_META } from '../utils/format.js';

const DEFAULTS = { q: '', status: '', priority: '', project: '', assignee: '', due: '', blocked: '', sort: 'due_asc', page: '1' };

export default function Tasks() {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  const { items, status, error, listMeta } = useSelector((s) => s.tasks);
  const [f, setF] = useUrlState(DEFAULTS);
  const [search, setSearch] = useState(f.q);
  const dq = useDebounce(search, 400);
  const isManager = user.role === 'manager';
  const { requestMove, modal, announce } = useMoveTask();

  useEffect(() => { if (dq !== f.q) setF({ q: dq, page: '' }); }, [dq]); // eslint-disable-line
  useEffect(() => { if (f.q !== dq) setSearch(f.q); }, [f.q]); // eslint-disable-line
  useEffect(() => {
    const params = {};
    Object.keys(DEFAULTS).forEach((k) => { if (f[k] && f[k] !== DEFAULTS[k]) params[k] = f[k]; });
    params.sort = f.sort; params.page = f.page;
    dispatch(fetchAllTasks({ params }));
  }, [dispatch, f.q, f.status, f.priority, f.project, f.assignee, f.due, f.blocked, f.sort, f.page]);

  const filtered = Boolean(f.q || f.status || f.priority || f.project || f.assignee || f.due || f.blocked);
  const change = (patch) => setF({ ...patch, page: '' }); // any filter change returns to page 1
  const page = Number(f.page) || 1;
  const clear = () => { setSearch(''); setF({ q: '', status: '', priority: '', project: '', assignee: '', due: '', blocked: '', page: '' }); };

  return (
    <>
      <PageHeader title={isManager ? 'Tasks' : 'My tasks'} subtitle={isManager ? 'Every task across the projects you manage.' : 'Everything assigned to you across your projects.'} />
      <div className="toolbar" role="search">
        <div className="search"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor="tk-search">Search tasks</label>
          <input id="tk-search" className="input" type="search" placeholder="Search tasks..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <label className="sr-only" htmlFor="tk-status">Status</label>
        <select id="tk-status" className="select" value={f.status} onChange={(e) => change({ status: e.target.value })}><option value="">Status: All</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}</select>
        <label className="sr-only" htmlFor="tk-pri">Priority</label>
        <select id="tk-pri" className="select" value={f.priority} onChange={(e) => change({ priority: e.target.value })}><option value="">Priority: All</option>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}</select>
        <SearchSelect id="tk-proj" label="Project" value={f.project} onChange={(v) => change({ project: v })} allLabel="Project: All" options={listMeta.projects.map((p) => ({ value: p._id, label: p.name }))} />
        {isManager && <SearchSelect id="tk-asg" label="Assignee" value={f.assignee} onChange={(v) => change({ assignee: v })} allLabel="Assignee: All" options={listMeta.members.map((m) => ({ value: m._id, label: m.name }))} />}
        <label className="sr-only" htmlFor="tk-due">Due date</label>
        <select id="tk-due" className="select" value={f.due} onChange={(e) => change({ due: e.target.value })}><option value="">Due: Any</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="week">Due this week</option></select>
        <label className="sr-only" htmlFor="tk-blk">Blocked</label>
        <select id="tk-blk" className="select" value={f.blocked} onChange={(e) => change({ blocked: e.target.value })}><option value="">Show: All</option><option value="true">Blocked only</option></select>
        <label className="sr-only" htmlFor="tk-sort">Sort</label>
        <select id="tk-sort" className="select" value={f.sort} onChange={(e) => change({ sort: e.target.value })}><option value="due_asc">Sort: Due (soonest)</option><option value="due_desc">Sort: Due (latest)</option><option value="newest">Sort: Newest</option><option value="title">Sort: Title</option></select>
      </div>
      {status === 'ready' && <p className="muted small" style={{ marginBottom: 12 }} aria-live="polite">{listMeta.total} task{listMeta.total === 1 ? '' : 's'}</p>}
      <div className="sr-only" role="status" aria-live="polite">{announce}</div>
      {status === 'error' ? <ErrorState error={error} onRetry={() => dispatch(fetchAllTasks({ params: { sort: f.sort, page: f.page } }))} title="Could not load tasks" />
        : status !== 'ready' && !items.length ? <LoadingBlock rows={6} label="Loading tasks" />
        : !items.length ? (filtered ? <EmptyState icon={ListChecks} title="No tasks match these filters" action={<button className="btn" onClick={clear}>Clear filters</button>} />
          : <EmptyState icon={ListChecks} title={isManager ? 'No tasks yet' : 'No tasks assigned to you'} text={isManager ? 'Open a project and create tasks to see them here.' : 'Tasks your manager assigns to you will appear here.'} />)
        : <div style={{ opacity: status === 'loading' ? 0.6 : 1, transition: 'opacity .15s' }}><TaskTable tasks={items} onMove={requestMove} showProject /></div>}
      {listMeta.pages > 1 && (
        <nav className="pager" aria-label="Pagination">
          <span className="small muted">Page {page} of {listMeta.pages}</span>
          <div className="row"><button className="btn" disabled={page <= 1} onClick={() => setF({ page: String(page - 1) })}><ChevronLeft size={16} />Previous</button>
            <button className="btn" disabled={page >= listMeta.pages} onClick={() => setF({ page: String(page + 1) })}>Next<ChevronRight size={16} /></button></div>
        </nav>)}
      {modal}
    </>
  );
}
