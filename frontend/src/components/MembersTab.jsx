import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { UserPlus, UserMinus, Search, Users, Gauge, AlertTriangle } from 'lucide-react';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { toastOk, toastError } from '../features/ui/uiSlice.js';
import { Avatar, Card, StatCard, ProgressBar, LoadingBlock, ErrorState, EmptyState, Spinner, StatusBadge } from './ui.jsx';
import { Modal, ConfirmDialog } from './Modal.jsx';

function AddMembersModal({ projectId, existingIds, onClose, onAdded }) {
  const dispatch = useDispatch();
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data, loading, error: loadError } = useAsync(async () => (await api.get('/users/members', { params: { q: dq } })).data.users, [dq]);
  const available = (data || []).filter((u) => !existingIds.has(u._id));

  const submit = async () => {
    if (!picked.length) return setError('Select at least one member');
    setBusy(true);
    try {
      await api.post(`/projects/${projectId}/members`, { userIds: picked });
      dispatch(toastOk(`Added ${picked.length} member${picked.length > 1 ? 's' : ''}`));
      onAdded();
    } catch (e) { setError(e.fieldErrors?.userIds || e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Add team members" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={submit} disabled={busy || !picked.length}>{busy && <Spinner />}Add {picked.length || ''} selected</button></>}>
      <div className="col">
        {error && <div className="banner danger" role="alert">{error}</div>}
        <div className="search"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor="add-search">Search registered members</label>
          <input id="add-search" className="input" placeholder="Search registered members..." value={q} onChange={(e) => setQ(e.target.value)} data-autofocus /></div>
        <div className="picker" role="group" aria-label="Registered team members available to add" aria-busy={loading}>
          {loading && !data ? <div style={{ padding: 12 }}><Spinner /></div> : loadError ? <p className="err-text" style={{ padding: 12 }}>{loadError.message}</p>
            : available.length ? available.map((u) => (
              <label key={u._id} className={picked.includes(u._id) ? 'on' : ''}>
                <input type="checkbox" checked={picked.includes(u._id)} onChange={() => { setError(''); setPicked((p) => (p.includes(u._id) ? p.filter((x) => x !== u._id) : [...p, u._id])); }} />
                <Avatar user={u} size={32} /><span className="grow"><span className="bold small">{u.name}</span><span className="xs muted" style={{ display: 'block' }}>{u.designation || 'Team member'}</span></span>
              </label>))
              : <p className="muted small" style={{ padding: 12 }}>{q ? 'No matching members.' : 'Everyone registered is already on this project.'}</p>}
        </div>
      </div>
    </Modal>
  );
}

export default function MembersTab({ projectId, canManage, onChanged }) {
  const dispatch = useDispatch();
  const { data, loading, error, reload } = useAsync(async () => (await api.get(`/projects/${projectId}/members`)).data.members, [projectId]);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [blocked, setBlocked] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => { reload(true); onChanged?.(); };
  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/projects/${projectId}/members/${removing._id}`);
      dispatch(toastOk(`${removing.name} removed from the project`));
      setRemoving(null); refresh();
    } catch (e) {
      if (e.code === 'MEMBER_HAS_TASKS') { setBlocked({ member: removing, message: e.message, tasks: e.details?.tasks || [] }); setRemoving(null); }
      else { dispatch(toastError(e.message)); setRemoving(null); }
    } finally { setBusy(false); }
  };

  if (loading && !data) return <LoadingBlock rows={4} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const withWork = data.filter((m) => m.assigned > 0);
  const avg = withWork.length ? Math.round(withWork.reduce((s, m) => s + m.completionRate, 0) / withWork.length) : 0;
  const busiest = [...data].sort((a, b) => b.pending - a.pending)[0];

  return (
    <div className="col gap-l">
      <div className="grid g-cards">
        <StatCard icon={Users} label="Team members" value={data.length} />
        <StatCard icon={Gauge} label="Average completion" value={`${avg}%`} tone="success" />
        <StatCard icon={AlertTriangle} label="Highest workload" value={busiest && busiest.pending ? busiest.pending : 0} tone="warn" hint={busiest && busiest.pending ? busiest.name : 'No pending work'} />
      </div>
      <Card title="Team" subtitle="Assigned, completed and pending tasks per member in this project"
        actions={canManage && <button className="btn primary" onClick={() => setAdding(true)}><UserPlus size={16} />Add members</button>}>
        {!data.length ? <EmptyState icon={Users} title="No team members yet" text={canManage ? 'Add registered team members so you can assign tasks to them.' : 'Your manager has not added members yet.'}
          action={canManage && <button className="btn primary" onClick={() => setAdding(true)}>Add members</button>} /> : (
          <div className="table-wrap">
            <table><caption className="sr-only">Team members and their task counts</caption>
              <thead><tr><th scope="col">Member</th><th scope="col">Assigned</th><th scope="col">Completed</th><th scope="col">Pending</th><th scope="col">Overdue</th><th scope="col" style={{ minWidth: 140 }}>Completion</th>{canManage && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
              <tbody>{data.map((m) => (
                <tr key={m._id}>
                  <td><span className="row"><Avatar user={m} size={34} /><span className="col" style={{ gap: 0 }}><span className="bold">{m.name}</span><span className="xs muted">{m.designation || m.email}</span></span></span></td>
                  <td>{m.assigned}</td><td>{m.completed}</td><td>{m.pending}</td><td className={m.overdue ? 'late bold' : ''}>{m.overdue}</td>
                  <td><div className="row gap-s"><div className="grow"><ProgressBar value={m.completionRate} label={`${m.name} completion`} /></div><span className="xs">{m.completionRate}%</span></div></td>
                  {canManage && <td><button className="btn sm danger" onClick={() => setRemoving(m)} aria-label={`Remove ${m.name} from project`}><UserMinus size={14} />Remove</button></td>}
                </tr>))}</tbody>
            </table>
          </div>)}
      </Card>
      {adding && <AddMembersModal projectId={projectId} existingIds={new Set(data.map((m) => m._id))} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); refresh(); }} />}
      {removing && <ConfirmDialog title="Remove member?" danger busy={busy} confirmLabel="Remove" message={`${removing.name} will no longer have access to this project.`} onConfirm={remove} onClose={() => setRemoving(null)} />}
      {blocked && (
        <Modal title="Can't remove this member yet" onClose={() => setBlocked(null)} footer={<>
          <button className="btn" onClick={() => setBlocked(null)}>Close</button>
          <Link className="btn primary" to={`/projects/${projectId}?tab=tasks&assignee=${blocked.member._id}`} onClick={() => setBlocked(null)}>View their tasks</Link></>}>
          <p>{blocked.message}</p>
          <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
            {blocked.tasks.map((t) => <li key={t._id} className="list-item" style={{ padding: '8px 0' }}><Link to={`/tasks/${t._id}`} className="grow">{t.title}</Link><StatusBadge status={t.status} /></li>)}
          </ul>
          <p className="hint" style={{ marginTop: 10 }}>Open each task, choose Edit task and pick a new assignee. Then try removing again.</p>
        </Modal>)}
    </div>
  );
}
