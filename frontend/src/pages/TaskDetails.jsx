import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft, Pencil, Trash2, Check, X, Lock, Calendar, Clock, Sparkles, Send, GitBranch, Plus, RefreshCw } from 'lucide-react';
import api from '../services/api.js';
import { fetchTask, addSubtask, patchSubtask, deleteSubtask as removeSubtask, addSubtasksBulk, taskUpserted, deleteTask } from '../features/tasks/tasksSlice.js';
import { useMoveTask } from '../features/tasks/useMoveTask.jsx';
import { toastError, toastOk } from '../features/ui/uiSlice.js';
import { useAsync } from '../hooks/useAsync.js';
import { Avatar, Card, StatusBadge, PriorityBadge, ProgressBar, Spinner, LoadingBlock, ErrorState, EmptyState } from '../components/ui.jsx';
import TaskFormModal from '../components/TaskFormModal.jsx';
import SearchSelect from '../components/SearchSelect.jsx';
import { ConfirmDialog } from '../components/Modal.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { formatDate, formatDateTime, timeAgo, STATUS_META } from '../utils/format.js';

const ACTION_LABEL = { 'todo>in_progress': 'Start work', 'in_progress>in_review': 'Submit for review', 'in_review>completed': 'Approve and complete', 'in_review>in_progress': 'Send back to In Progress', 'in_review>todo': 'Move back to To Do', 'in_progress>todo': 'Move back to To Do' };

function Subtasks({ task }) {
  const dispatch = useDispatch();
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const can = task.permissions.canManageSubtasks;
  const run = async (action) => { try { await dispatch(action).unwrap(); return true; } catch (e) { dispatch(toastError(e.message)); return false; } };

  const add = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    if (await run(addSubtask({ taskId: task._id, title: title.trim() }))) setTitle('');
    setBusy(false);
  };
  const saveEdit = async () => {
    if (editing.title.trim() && (await run(patchSubtask({ taskId: task._id, subtaskId: editing.id, title: editing.title.trim() })))) setEditing(null);
  };

  return (
    <Card title="Subtasks" subtitle={`${task.subtaskProgress}% complete`}>
      <ProgressBar value={task.subtaskProgress} label="Subtask completion" />
      <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
        {task.subtasks.map((s) => (
          <li key={s._id} className="list-item" style={{ padding: '8px 0' }}>
            <input type="checkbox" checked={s.completed} disabled={!can} aria-label={`Mark "${s.title}" as completed`}
              onChange={(e) => run(patchSubtask({ taskId: task._id, subtaskId: s._id, completed: e.target.checked }))} style={{ width: 18, height: 18 }} />
            {editing?.id === s._id ? (
              <>
                <input className="input grow" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditing(null); }} aria-label="Edit subtask title" autoFocus maxLength={200} />
                <button className="icon-btn" onClick={saveEdit} aria-label="Save subtask"><Check size={18} /></button>
                <button className="icon-btn" onClick={() => setEditing(null)} aria-label="Cancel editing"><X size={18} /></button>
              </>
            ) : (
              <>
                <span className="grow" style={{ textDecoration: s.completed ? 'line-through' : 'none', color: s.completed ? 'var(--muted)' : undefined }}>{s.title}</span>
                {can && <><button className="icon-btn" onClick={() => setEditing({ id: s._id, title: s.title })} aria-label={`Edit "${s.title}"`}><Pencil size={16} /></button>
                  <button className="icon-btn" onClick={() => run(removeSubtask({ taskId: task._id, subtaskId: s._id }))} aria-label={`Delete "${s.title}"`}><Trash2 size={16} /></button></>}
              </>
            )}
          </li>
        ))}
      </ul>
      {!task.subtasks.length && <p className="muted small" style={{ margin: '10px 0' }}>No subtasks yet.</p>}
      {can ? (
        <form className="row" onSubmit={add} style={{ marginTop: 12 }}>
          <label className="sr-only" htmlFor="new-sub">New subtask</label>
          <input id="new-sub" className="input" placeholder="Add a subtask..." value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          <button className="btn" disabled={busy || !title.trim()}>{busy ? <Spinner /> : <Plus size={16} />}Add</button>
        </form>
      ) : <p className="xs muted" style={{ marginTop: 10 }}>{task.status === 'in_review' ? 'Subtasks are locked while the task is in review.' : task.status === 'completed' ? 'This task is completed and read-only.' : 'Subtasks can be managed by the assignee or project manager.'}</p>}
    </Card>
  );
}

function AiPlan({ task }) {
  const dispatch = useDispatch();
  const [state, setState] = useState({ loading: false, error: null, data: null });
  const [picks, setPicks] = useState([]);
  const [saving, setSaving] = useState(false);

  const generate = async () => {
    setState({ loading: true, error: null, data: state.data });
    try {
      const { data } = await api.post(`/tasks/${task._id}/ai-plan`);
      setState({ loading: false, error: null, data: data.suggestions });
      setPicks(data.suggestions.subtasks.map((text, i) => ({ id: i, text, selected: true })));
    } catch (e) { setState({ loading: false, error: e, data: state.data }); }
  };
  const selected = picks.filter((p) => p.selected && p.text.trim());
  const save = async () => {
    setSaving(true);
    try {
      const res = await dispatch(addSubtasksBulk({ taskId: task._id, titles: selected.map((p) => p.text.trim()) })).unwrap();
      const dup = res.skipped.length ? ` ${res.skipped.length} duplicate${res.skipped.length > 1 ? 's were' : ' was'} skipped.` : '';
      dispatch(toastOk(`Added ${res.added.length} subtask${res.added.length === 1 ? '' : 's'}.${dup}`));
      setPicks((list) => list.filter((p) => !selected.includes(p)));
    } catch (e) { dispatch(toastError(e.message)); } finally { setSaving(false); }
  };
  const { data } = state;

  return (
    <Card className="ai-panel" title="AI task assistant" subtitle="Suggestions are drafts. Nothing is saved until you confirm."
      actions={<button className="btn primary" onClick={generate} disabled={state.loading}>{state.loading ? <Spinner /> : data ? <RefreshCw size={16} /> : <Sparkles size={16} />}{data ? 'Regenerate plan' : 'Generate task plan'}</button>}>
      <div aria-live="polite">
        {state.loading && <p className="muted small row"><Spinner />Planning from the task description...</p>}
        {state.error && <div className="banner danger" role="alert"><div><strong>{state.error.code === 'AI_RATE_LIMITED' ? 'AI is busy' : 'AI assistant unavailable'}.</strong> {state.error.message} The rest of the task still works normally.</div></div>}
      </div>
      {data && (
        <div className="col gap-l">
          <section><h3>Implementation plan</h3><ol style={{ paddingLeft: 20, margin: '6px 0' }}>{data.plan.map((s, i) => <li key={i}>{s}</li>)}</ol></section>
          <section>
            <h3>Suggested subtasks</h3>
            {picks.length ? (
              <>
                <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0' }}>
                  {picks.map((p) => (
                    <li key={p.id} className="row" style={{ marginBottom: 6 }}>
                      <input type="checkbox" checked={p.selected} style={{ width: 18, height: 18 }} aria-label={`Include suggestion: ${p.text}`} onChange={(e) => setPicks(picks.map((x) => (x.id === p.id ? { ...x, selected: e.target.checked } : x)))} />
                      <input className="input" value={p.text} maxLength={200} aria-label="Edit suggested subtask" onChange={(e) => setPicks(picks.map((x) => (x.id === p.id ? { ...x, text: e.target.value } : x)))} />
                    </li>))}
                </ul>
                <button className="btn primary" onClick={save} disabled={saving || !selected.length}>{saving && <Spinner />}Save {selected.length} selected subtask{selected.length === 1 ? '' : 's'}</button>
              </>
            ) : <p className="muted small">No new subtasks to suggest. They may already exist on this task.</p>}
          </section>
          {data.challenges.length > 0 && <section><h3>Potential challenges</h3><ul style={{ paddingLeft: 20, margin: '6px 0' }}>{data.challenges.map((s, i) => <li key={i}>{s}</li>)}</ul></section>}
          {data.testing.length > 0 && <section><h3>Testing and verification</h3><ul style={{ paddingLeft: 20, margin: '6px 0' }}>{data.testing.map((s, i) => <li key={i}>{s}</li>)}</ul></section>}
        </div>
      )}
    </Card>
  );
}

function Dependencies({ task, projectId, dependents, onChanged }) {
  const dispatch = useDispatch();
  const canEdit = task.permissions.canEdit;
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  // Reload the choices whenever dependencies (or their statuses) change, so the list never goes stale.
  const sig = task.dependencies.map((d) => `${d._id}:${d.status}`).join(',');
  const options = useAsync(async () => (canEdit ? (await api.get(`/projects/${projectId}/tasks`)).data.tasks : []), [projectId, canEdit, sig]);
  const have = new Set(task.dependencies.map((d) => d._id));
  const choices = (options.data || []).filter((t) => t._id !== task._id && !have.has(t._id));
  const open = task.dependencies.filter((d) => d.status !== 'completed');

  const save = async (ids) => {
    setBusy(true);
    try {
      const { data } = await api.put(`/tasks/${task._id}`, { dependencies: ids });
      dispatch(taskUpserted(data.task)); setPick(''); onChanged?.();
      dispatch(toastOk(data.task.blocked ? 'Dependency saved. This task is now blocked.' : 'Dependencies updated'));
    } catch (e) { dispatch(toastError(e.fieldErrors?.dependencies || e.message)); } finally { setBusy(false); }
  };

  return (
    <Card title="Dependencies" subtitle="A task is blocked until everything it depends on is completed">
      {task.status !== 'completed' && (open.length > 0
        ? <div className="banner danger" role="status" style={{ marginBottom: 12 }}><Lock size={16} /><span>Blocked: waiting on {open.length} task{open.length > 1 ? 's' : ''}.</span></div>
        : task.dependencies.length > 0 && <div className="banner info" role="status" style={{ marginBottom: 12 }}><Check size={16} /><span>All dependencies are completed. This task can start.</span></div>)}
      <h3 className="small" style={{ marginBottom: 4 }}>Depends on</h3>
      {task.dependencies.length ? task.dependencies.map((d) => (
        <div key={d._id} className="list-item"><GitBranch size={16} aria-hidden="true" color="var(--muted)" /><Link to={`/tasks/${d._id}`} className="grow">{d.title}</Link><StatusBadge status={d.status} />
          {canEdit && <button className="icon-btn" disabled={busy} onClick={() => save(task.dependencies.filter((x) => x._id !== d._id).map((x) => x._id))} aria-label={`Remove dependency on ${d.title}`}><X size={16} /></button>}</div>
      )) : <p className="muted small">Nothing. This task can start any time.</p>}
      {canEdit && (
        <div className="row" style={{ marginTop: 12 }}>
          <div className="grow"><SearchSelect id="dep-add" label="Task this one depends on" value={pick} onChange={setPick} disabled={busy || (options.loading && !options.data)} loading={options.loading && !options.data}
            placeholder={choices.length ? 'Block until this task is done...' : 'No other tasks available'} emptyText="No tasks match"
            options={choices.map((t) => ({ value: t._id, label: t.title, hint: STATUS_META[t.status].label }))} /></div>
          <button className="btn" disabled={!pick || busy} onClick={() => save([...task.dependencies.map((d) => d._id), pick])}>{busy ? <Spinner /> : <Plus size={16} />}Add</button>
        </div>)}
      {canEdit && <p className="hint" style={{ marginTop: 8 }}>Circular chains and tasks from other projects are rejected.</p>}
      <h3 className="small" style={{ margin: '16px 0 4px' }}>Blocking these tasks</h3>
      {dependents?.length ? dependents.map((d) => (
        <div key={d._id} className="list-item"><Lock size={16} aria-hidden="true" color="var(--muted)" /><Link to={`/tasks/${d._id}`} className="grow">{d.title}</Link><StatusBadge status={d.status} /></div>
      )) : <p className="muted small">No other task is waiting on this one.</p>}
    </Card>
  );
}

function Comments({ task, archived }) {
  const me = useSelector((s) => s.auth.user);
  const dispatch = useDispatch();
  const { data, loading, error, reload, setData } = useAsync(async () => (await api.get(`/tasks/${task._id}/comments`)).data.comments, [task._id]);
  const tick = useSelector((s) => s.notifications.tick);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(null);
  const bottom = useRef(null);

  // Comments appear for everyone without a manual refresh (polling).
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) reload(true); }, 5000);
    return () => clearInterval(t);
  }, [reload]);

  useEffect(() => { if (tick) reload(true); }, [tick]); // eslint-disable-line

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const temp = { _id: `tmp-${Date.now()}`, text: text.trim(), user: me, createdAt: new Date().toISOString(), pending: true };
    setData([...(data || []), temp]); setText(''); setSending(true);
    try {
      await api.post(`/tasks/${task._id}/comments`, { text: temp.text });
      reload(true);
    } catch (err) {
      dispatch(toastError(err.message)); setData((data || []).filter((c) => c._id !== temp._id)); setText(temp.text);
    } finally { setSending(false); }
  };
  const saveEdit = async () => {
    try { await api.put(`/comments/${editing.id}`, { text: editing.text }); setEditing(null); reload(true); } catch (e) { dispatch(toastError(e.message)); }
  };
  const remove = async (c) => {
    const before = data; setData(data.filter((x) => x._id !== c._id));
    try { await api.delete(`/comments/${c._id}`); } catch (e) { setData(before); dispatch(toastError(e.message)); }
  };

  return (
    <Card title="Comments" subtitle="Visible to everyone on this project">
      {loading ? <LoadingBlock rows={3} /> : error ? <ErrorState error={error} onRetry={reload} title="Could not load comments" /> : (
        <div aria-live="polite">
          {!data.length && <EmptyState title="No comments yet" text="Start the discussion about this task." />}
          {data.map((c) => (
            <div key={c._id} className={`comment ${c.type === 'review' ? 'review' : ''}`} style={{ opacity: c.pending ? 0.6 : 1 }}>
              <Avatar user={c.user} size={36} />
              <div className="grow">
                <div className="row wrap gap-s"><strong className="small">{c.user.name}</strong>{c.type === 'review' && <span className="badge b-warn">Review feedback</span>}
                  <time className="xs muted" dateTime={c.createdAt} title={formatDateTime(c.createdAt)}>{timeAgo(c.createdAt)}{c.editedAt && ' (edited)'}</time></div>
                {editing?.id === c._id ? (
                  <div className="col gap-s" style={{ marginTop: 6 }}>
                    <label className="sr-only" htmlFor="edit-c">Edit comment</label>
                    <textarea id="edit-c" className="textarea" value={editing.text} maxLength={1000} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
                    <div className="row"><button className="btn sm primary" onClick={saveEdit} disabled={!editing.text.trim()}>Save</button><button className="btn sm" onClick={() => setEditing(null)}>Cancel</button></div>
                  </div>
                ) : <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 2 }}>{c.text}</p>}
              </div>
              {c.user._id === me._id && !archived && editing?.id !== c._id && !c.pending && c.type !== 'review' && (
                <div className="row gap-s"><button className="icon-btn" onClick={() => setEditing({ id: c._id, text: c.text })} aria-label="Edit your comment"><Pencil size={16} /></button>
                  <button className="icon-btn" onClick={() => remove(c)} aria-label="Delete your comment"><Trash2 size={16} /></button></div>
              )}
            </div>
          ))}
          <div ref={bottom} />
        </div>
      )}
      {archived ? <p className="muted small" style={{ marginTop: 10 }}>Comments are read-only in archived projects.</p> : (
        <form onSubmit={send} className="col gap-s" style={{ marginTop: 14 }}>
          <label className="sr-only" htmlFor="new-comment">Add a comment</label>
          <textarea id="new-comment" className="textarea" placeholder="Write a comment..." value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} style={{ minHeight: 70 }} />
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn primary" disabled={sending || !text.trim()}>{sending ? <Spinner /> : <Send size={16} />}Comment</button></div>
        </form>
      )}
    </Card>
  );
}

export default function TaskDetails() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { detail, detailStatus, detailError } = useSelector((s) => s.tasks);
  const user = useSelector((s) => s.auth.user);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const navigate = useNavigate();
  const tick = useSelector((s) => s.notifications.tick);
  const activity = useAsync(async () => (await api.get(`/tasks/${id}/activity`)).data.activity, [id]);
  const { requestMove, modal, announce } = useMoveTask(() => activity.reload(true));

  useEffect(() => { dispatch(fetchTask(id)); }, [dispatch, id]);
  // Someone else changed something (live notification): pull the latest task, dependencies and history.
  useEffect(() => { if (tick) { dispatch(fetchTask(id)); activity.reload(true); } }, [tick]); // eslint-disable-line
  // Keep activity fresh after subtask changes.
  const subtaskSig = detail?.task?.subtasks?.map((s) => `${s._id}${s.completed}${s.title}`).join('|');
  useEffect(() => { if (subtaskSig !== undefined) activity.reload(true); }, [subtaskSig]); // eslint-disable-line

  if (detailStatus === 'error') return <ErrorState error={detailError} onRetry={() => dispatch(fetchTask(id))} title="Could not open this task" />;
  if (!detail || detail.task._id !== id) return <LoadingBlock rows={8} label="Loading task" />;
  const { task, project, dependents } = detail;
  const confirmDelete = async () => {
    setDelBusy(true);
    try { await dispatch(deleteTask(task._id)).unwrap(); dispatch(toastOk('Task deleted')); navigate(`/projects/${project._id}?tab=tasks`, { replace: true }); }
    catch (e) { dispatch(toastError(e.message)); setDeleting(false); } finally { setDelBusy(false); }
  };
  const open = task.dependencies.filter((d) => d.status !== 'completed');
  const transitions = task.permissions.allowedTransitions;

  return (
    <>
      <Link to={`/projects/${project._id}?tab=tasks`} className="row small" style={{ marginBottom: 10 }}><ArrowLeft size={16} aria-hidden="true" />{project.name}</Link>
      <div className="page-head">
        <div>
          <div className="row wrap"><h1>{task.title}</h1><StatusBadge status={task.status} /><PriorityBadge priority={task.priority} />{task.overdue && <span className="badge b-danger">Overdue</span>}</div>
        </div>
        {task.permissions.canEdit && <div className="row wrap"><button className="btn" onClick={() => setEditing(true)}><Pencil size={16} />Edit task</button><button className="btn danger" onClick={() => setDeleting(true)}><Trash2 size={16} />Delete</button></div>}
      </div>
      <div className="sr-only" role="status" aria-live="polite">{announce}</div>
      {project.archived && <div className="banner warn" role="status">This project is archived. Everything here is read-only.</div>}
      {task.status === 'completed' && <div className="banner info" role="status"><Check size={18} />Completed {task.completedAt ? formatDateTime(task.completedAt) : ''}. Completed tasks are read-only.</div>}
      {task.blocked && <div className="banner danger" role="status"><Lock size={18} /><div><strong>Blocked.</strong> This task cannot start until these are completed: {open.map((d) => d.title).join(', ')}.</div></div>}

      <div className="grid g-main">
        <div className="col gap-l">
          <Card title="Details">
            <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} className={task.description ? '' : 'muted'}>{task.description || 'No description provided.'}</p>
            <div className="grid g-cards" style={{ marginTop: 18 }}>
              <div><div className="xs muted">Assignee</div><div className="row" style={{ marginTop: 4 }}><Avatar user={task.assignee} size={28} /><span className="bold small">{task.assignee?.name}</span></div></div>
              <div><div className="xs muted">Due date</div><div className={`row gap-s bold small ${task.overdue ? 'late' : ''}`} style={{ marginTop: 6 }}><Calendar size={16} />{formatDate(task.dueDate)}</div></div>
              <div><div className="xs muted">Estimated</div><div className="row gap-s bold small" style={{ marginTop: 6 }}><Clock size={16} />{task.estimatedHours} h</div></div>
            </div>
            {transitions.length > 0 && (
              <div className="row wrap" style={{ marginTop: 20 }}>
                {transitions.map((to) => (
                  <button key={to} className={`btn ${to === 'completed' || to === 'in_progress' && task.status === 'todo' ? 'primary' : ''}`} onClick={() => requestMove(task, to)}>
                    {ACTION_LABEL[`${task.status}>${to}`] || STATUS_META[to].label}</button>))}
              </div>
            )}
            {user.role === 'member' && task.status === 'in_review' && <p className="small muted" style={{ marginTop: 14 }}>Waiting for the project manager to review this task.</p>}
          </Card>
          <Subtasks task={task} />
          {task.permissions.canGeneratePlan && <AiPlan task={task} />}
          <Comments task={task} archived={project.archived} />
        </div>
        <div className="col gap-l">
          <Dependencies task={task} projectId={project._id} dependents={dependents} onChanged={() => activity.reload(true)} />
          <Card title="Activity history">
            {activity.loading && !activity.data ? <LoadingBlock rows={3} /> : activity.error ? <ErrorState error={activity.error} onRetry={activity.reload} /> : activity.data.length ? <ActivityFeed items={activity.data} /> : <p className="muted small">No activity recorded yet.</p>}
          </Card>
        </div>
      </div>
      {modal}
      {deleting && <ConfirmDialog title="Delete this task?" danger busy={delBusy} confirmLabel="Delete task" message="This permanently deletes the task and its comments. Tasks that depend on it will no longer be blocked by it." onConfirm={confirmDelete} onClose={() => setDeleting(false)} />}
      {editing && <TaskFormModal projectId={project._id} project={project} task={task} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); dispatch(fetchTask(id)); activity.reload(true); }} />}
    </>
  );
}
