import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Pencil, Archive, Plus, Search, LayoutGrid, List, Calendar, ListChecks, ClipboardList, CheckCircle2, AlertTriangle, Lock, Clock, ArrowLeft } from 'lucide-react';
import { fetchProject, archiveProject, unarchiveProject } from '../features/projects/projectsSlice.js';
import { fetchBoard, refreshTasks, deleteTask } from '../features/tasks/tasksSlice.js';
import { useMoveTask } from '../features/tasks/useMoveTask.jsx';
import { toastOk, toastError } from '../features/ui/uiSlice.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { useUrlState } from '../hooks/useUrlState.js';
import { useAsync } from '../hooks/useAsync.js';
import api from '../services/api.js';
import { Avatar, Card, StatCard, ProgressBar, ProjectStatusBadge, PriorityBadge, LoadingBlock, ErrorState, EmptyState, StatusBadge, Spinner } from '../components/ui.jsx';
import { ConfirmDialog } from '../components/Modal.jsx';
import KanbanBoard from '../components/KanbanBoard.jsx';
import TaskTable from '../components/TaskTable.jsx';
import TaskFormModal from '../components/TaskFormModal.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import MembersTab from '../components/MembersTab.jsx';
import SearchSelect from '../components/SearchSelect.jsx';
import { StatusDonut } from '../components/Charts.jsx';
import { STATUS_META, PRIORITIES, PRIORITY_META, formatDate, isPast } from '../utils/format.js';

const TABS = [['overview', 'Overview'], ['tasks', 'Tasks'], ['members', 'Members'], ['activity', 'Activity']];

function Overview({ data }) {
  const { project: p, stats, upcoming } = data;
  const donut = Object.keys(STATUS_META).map((s) => ({ status: s, label: STATUS_META[s].label, count: stats.byStatus[s] }));
  return (
    <div className="col gap-l">
      <div className="grid g-cards">
        <StatCard icon={ClipboardList} label="Total tasks" value={stats.total} />
        <StatCard icon={CheckCircle2} label="Completed" value={stats.completed} tone="success" />
        <StatCard icon={Clock} label="In progress" value={stats.byStatus.in_progress} tone="warn" />
        <StatCard icon={AlertTriangle} label="Overdue" value={stats.overdue} tone="danger" />
        <StatCard icon={Lock} label="Blocked" value={stats.blocked} tone="purple" />
      </div>
      <div className="grid g-2">
        <Card title="Project information">
          <p className="muted" style={{ marginBottom: 14 }}>{p.description}</p>
          <div className="meta-line" style={{ marginBottom: 14 }}><span><Calendar size={14} />Start: {formatDate(p.startDate)}</span><span className={p.status === 'Active' && isPast(p.deadline) ? 'late' : ''}><Calendar size={14} />Deadline: {formatDate(p.deadline)}</span></div>
          <div className="row between small" style={{ marginBottom: 6 }}><span className="bold">Progress</span><span className="bold">{p.progress}%</span></div>
          <ProgressBar value={p.progress} label="Project progress" />
          <p className="xs muted" style={{ marginTop: 6 }}>{p.completedTasks} of {p.totalTasks} tasks completed</p>
        </Card>
        <Card title="Task statistics"><StatusDonut data={donut} /></Card>
      </div>
      <Card title="Upcoming deadlines">
        {upcoming.length ? upcoming.map((t) => (
          <div key={t._id} className="list-item"><Link to={`/tasks/${t._id}`} className="grow bold">{t.title}</Link><PriorityBadge priority={t.priority} /><StatusBadge status={t.status} /><span className="small">{formatDate(t.dueDate)}</span></div>
        )) : <EmptyState title="No upcoming deadlines" text="Pending tasks with future due dates appear here." />}
      </Card>
    </div>
  );
}

function Tasks({ project, isOwner, readOnly }) {
  const dispatch = useDispatch();
  const { items, status, error } = useSelector((s) => s.tasks);
  const [f, setF] = useUrlState({ tab: 'overview', tq: '', priority: '', assignee: '', due: '', blocked: '', layout: 'board' });
  const [search, setSearch] = useState(f.tq);
  const dq = useDebounce(search, 350);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [delBusy, setDelBusy] = useState(false);
  const tick = useSelector((s) => s.notifications.tick);
  const members = useAsync(async () => (await api.get(`/projects/${project._id}/members`)).data.members, [project._id]);
  const { requestMove, modal, announce } = useMoveTask(() => dispatch(fetchProject(project._id)));

  useEffect(() => { if (dq !== f.tq) setF({ tq: dq }); }, [dq]); // eslint-disable-line
  const load = useCallback(() => {
    const params = {}; if (f.tq) params.q = f.tq; if (f.priority) params.priority = f.priority; if (f.assignee) params.assignee = f.assignee; if (f.due) params.due = f.due; if (f.blocked) params.blocked = 'true';
    return dispatch(fetchBoard({ projectId: project._id, params }));
  }, [dispatch, project._id, f.tq, f.priority, f.assignee, f.due, f.blocked]);
  useEffect(() => { load(); }, [load]);
  // A live notification means something changed (assignment, status, comment...). Refresh quietly.
  useEffect(() => { if (tick) { dispatch(refreshTasks()); dispatch(fetchProject(project._id)); members.reload(true); } }, [tick]); // eslint-disable-line
  const afterChange = () => { dispatch(refreshTasks()); dispatch(fetchProject(project._id)); members.reload(true); };
  const confirmDelete = async () => {
    setDelBusy(true);
    try { await dispatch(deleteTask(deleting._id)).unwrap(); dispatch(toastOk(`Deleted "${deleting.title}"`)); setDeleting(null); afterChange(); }
    catch (e) { dispatch(toastError(e.message)); setDeleting(null); } finally { setDelBusy(false); }
  };
  const canEditTasks = isOwner && !readOnly;
  const filtered = Boolean(f.tq || f.priority || f.assignee || f.due || f.blocked);

  return (
    <>
      <div className="toolbar" role="search">
        <div className="search"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor="t-search">Search tasks</label>
          <input id="t-search" className="input" type="search" placeholder="Search tasks..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <label className="sr-only" htmlFor="f-pri">Priority</label>
        <select id="f-pri" className="select" value={f.priority} onChange={(e) => setF({ priority: e.target.value })}><option value="">Priority: All</option>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}</select>
        <SearchSelect id="f-asg" label="Assignee" value={f.assignee} onChange={(v) => setF({ assignee: v })} allLabel="Assignee: All" loading={members.loading && !members.data} options={(members.data || []).map((m) => ({ value: m._id, label: m.name, hint: m.designation }))} />
        <label className="sr-only" htmlFor="f-due">Due date</label>
        <select id="f-due" className="select" value={f.due} onChange={(e) => setF({ due: e.target.value })}><option value="">Due: Any</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="week">Due this week</option></select>
        <label className="sr-only" htmlFor="f-blk">Blocked tasks</label>
        <select id="f-blk" className="select" value={f.blocked} onChange={(e) => setF({ blocked: e.target.value })}><option value="">Show: All tasks</option><option value="true">Blocked only</option></select>
        <div className="seg" role="group" aria-label="Task layout">
          <button aria-pressed={f.layout === 'board'} onClick={() => setF({ layout: 'board' })}><LayoutGrid size={16} />Board</button>
          <button aria-pressed={f.layout === 'list'} onClick={() => setF({ layout: 'list' })}><List size={16} />List</button>
        </div>
        {isOwner && !readOnly && <button className="btn primary" onClick={() => setShowForm(true)}><Plus size={18} />New task</button>}
      </div>
      <div className="sr-only" aria-live="polite" role="status">{announce}</div>
      {status === 'error' ? <ErrorState error={error} onRetry={load} title="Could not load tasks" />
        : status !== 'ready' && !items.length ? <LoadingBlock rows={5} label="Loading tasks" />
        : !items.length ? (filtered ? <EmptyState icon={ListChecks} title="No tasks match these filters" action={<button className="btn" onClick={() => { setSearch(''); setF({ tq: '', priority: '', assignee: '', due: '', blocked: '' }); }}>Clear filters</button>} />
          : <EmptyState icon={ListChecks} title="No tasks yet" text={isOwner ? 'Create the first task to get the board moving.' : 'Your manager has not added tasks yet.'} action={isOwner && !readOnly && <button className="btn primary" onClick={() => setShowForm(true)}>New task</button>} />)
        : f.layout === 'board' ? <KanbanBoard tasks={items} onMove={requestMove} onEdit={canEditTasks ? setEditing : undefined} onDelete={canEditTasks ? setDeleting : undefined} />
          : <TaskTable tasks={items} onMove={requestMove} onEdit={canEditTasks ? setEditing : undefined} onDelete={canEditTasks ? setDeleting : undefined} />}
      {status === 'ready' && items.length > 0 && <p className="muted small" style={{ marginTop: 10 }} aria-live="polite">{items.length} task{items.length === 1 ? '' : 's'}{filtered ? ' match your filters' : ''}</p>}
      {modal}
      {showForm && <TaskFormModal projectId={project._id} project={project} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); load(); dispatch(fetchProject(project._id)); }} />}
      {editing && <TaskFormModal projectId={project._id} project={project} task={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); afterChange(); }} />}
      {deleting && <ConfirmDialog title="Delete this task?" danger busy={delBusy} confirmLabel="Delete task"
        message={`"${deleting.title}" will be permanently deleted along with its comments. Tasks that depend on it will no longer be blocked by it.`} onConfirm={confirmDelete} onClose={() => setDeleting(null)} />}
    </>
  );
}

function ActivityTab({ projectId }) {
  const [limit, setLimit] = useState(30);
  const { data, loading, error, reload } = useAsync(async () => (await api.get(`/projects/${projectId}/activity`, { params: { limit } })).data, [projectId, limit]);
  if (loading && !data) return <LoadingBlock rows={5} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <Card>
      {data.activity.length ? <ActivityFeed items={data.activity} /> : <EmptyState title="No activity yet" />}
      {data.hasMore && <button className="btn" style={{ marginTop: 12 }} onClick={() => setLimit(limit + 30)}>Load more</button>}
    </Card>
  );
}

export default function ProjectDetails() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { current, currentStatus, currentError } = useSelector((s) => s.projects);
  const user = useSelector((s) => s.auth.user);
  const [f, setF] = useUrlState({ tab: 'overview' });
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { dispatch(fetchProject(id)); }, [dispatch, id]);

  if (currentStatus === 'error') return <ErrorState error={currentError} onRetry={() => dispatch(fetchProject(id))} title="Could not open this project" />;
  if (!current || current.project._id !== id) return <LoadingBlock rows={6} label="Loading project" />;
  const { project: p, isOwner } = current;
  const archived = p.status === 'Archived';
  const tab = TABS.some(([k]) => k === f.tab) ? f.tab : 'overview';

  const doArchive = async () => {
    setBusy(true);
    try { await dispatch(archiveProject(id)).unwrap(); dispatch(toastOk('Project archived')); setConfirm(false); dispatch(fetchProject(id)); }
    catch (e) { dispatch(toastError(e.message)); } finally { setBusy(false); }
  };

  const doRestore = async () => {
    setBusy(true);
    try { await dispatch(unarchiveProject(id)).unwrap(); dispatch(toastOk('Project restored and active again')); dispatch(fetchProject(id)); }
    catch (e) { dispatch(toastError(e.message)); } finally { setBusy(false); }
  };

  return (
    <>
      <Link to="/projects" className="row small" style={{ marginBottom: 10 }}><ArrowLeft size={16} aria-hidden="true" />All projects</Link>
      <div className="page-head">
        <div>
          <div className="row wrap"><h1>{p.name}</h1><ProjectStatusBadge status={p.status} /><PriorityBadge priority={p.priority} /></div>
          <div className="row small muted" style={{ marginTop: 8 }}><Avatar user={p.owner} size={24} />Managed by {p.owner.name}</div>
        </div>
        {isOwner && !archived && (
          <div className="row wrap"><Link className="btn" to={`/projects/${id}/edit`}><Pencil size={16} />Edit</Link><button className="btn danger" onClick={() => setConfirm(true)}><Archive size={16} />Archive</button></div>
        )}
      </div>
      {archived && (
        <div className="banner warn" role="status"><Archive size={18} /><div className="grow">This project is archived. Tasks, subtasks, members and comments are read-only.</div>
          {isOwner && <button className="btn sm" onClick={doRestore} disabled={busy}>{busy && <Spinner />}Restore project</button>}</div>)}
      <div className="tabs" role="tablist" aria-label="Project sections">
        {TABS.map(([k, l]) => <button key={k} role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls={`panel-${k}`} tabIndex={tab === k ? 0 : -1} className="tab" onClick={() => setF({ tab: k })}
          onKeyDown={(e) => { const i = TABS.findIndex(([x]) => x === tab); if (e.key === 'ArrowRight') setF({ tab: TABS[(i + 1) % 4][0] }); if (e.key === 'ArrowLeft') setF({ tab: TABS[(i + 3) % 4][0] }); }}>{l}</button>)}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && <Overview data={current} />}
        {tab === 'tasks' && <Tasks project={p} isOwner={isOwner && user.role === 'manager'} readOnly={archived} />}
        {tab === 'members' && <MembersTab projectId={id} canManage={isOwner && user.role === 'manager' && !archived} onChanged={() => dispatch(fetchProject(id))} />}
        {tab === 'activity' && <ActivityTab projectId={id} />}
      </div>
      {confirm && <ConfirmDialog title="Archive project?" danger busy={busy} confirmLabel="Archive project" message="Archived projects become read-only, including their tasks, subtasks and comments. This cannot be undone." onConfirm={doArchive} onClose={() => setConfirm(false)} />}
    </>
  );
}
