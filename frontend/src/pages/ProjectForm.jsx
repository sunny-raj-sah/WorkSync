import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { X, Search } from 'lucide-react';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { toastOk } from '../features/ui/uiSlice.js';
import { PageHeader, Field, Spinner, Avatar, LoadingBlock, ErrorState, Card } from '../components/ui.jsx';
import { PRIORITIES, PRIORITY_META, toInputDate, todayISO } from '../utils/format.js';

export default function ProjectForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const existing = useAsync(async () => (editing ? (await api.get(`/projects/${id}`)).data : null), [id]);
  const [form, setForm] = useState({ name: '', description: '', startDate: '', deadline: '', priority: 'medium' });
  const [members, setMembers] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const candidates = useAsync(async () => (await api.get('/users/members', { params: { q: dq } })).data.users, [dq]);
  const today = todayISO();
  const original = existing.data?.project;

  useEffect(() => {
    if (original) {
      setForm({ name: original.name, description: original.description, startDate: toInputDate(original.startDate), deadline: toInputDate(original.deadline), priority: original.priority });
      setMembers(original.members);
    }
  }, [original]);

  // Dates that were not touched keep their stored value, so old projects stay editable.
  const startChanged = !editing || form.startDate !== toInputDate(original?.startDate);
  const deadlineChanged = !editing || form.deadline !== toInputDate(original?.deadline);

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Project name is required';
    else if (form.name.trim().length < 3) e.name = 'Project name must be at least 3 characters';
    if (!form.description.trim()) e.description = 'Description is required';
    else if (form.description.trim().length < 10) e.description = 'Description must be at least 10 characters';
    if (!form.startDate) e.startDate = 'Start date is required';
    else if (startChanged && form.startDate < today) e.startDate = 'Start date cannot be in the past';
    if (!form.deadline) e.deadline = 'Deadline is required';
    else if (form.startDate && form.deadline < form.startDate) e.deadline = 'Deadline cannot be earlier than the start date';
    else if (deadlineChanged && form.deadline < today) e.deadline = 'Deadline cannot be in the past';
    if (!PRIORITIES.includes(form.priority)) e.priority = 'Choose a priority';
    return e;
  };
  // After the first submit attempt, re-validate live so errors clear as the user fixes them.
  useEffect(() => { if (submitted) setErrors((prev) => ({ ...validate(), members: prev.members, _form: prev._form })); }, [form, submitted]); // eslint-disable-line

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const selected = new Set(members.map((m) => m._id));
  const toggle = (u) => {
    setErrors((e) => ({ ...e, members: undefined }));
    setMembers((list) => (list.some((m) => m._id === u._id) ? list.filter((m) => m._id !== u._id) : [...list, u]));
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setSubmitted(true);
    const v = validate();
    setErrors(v);
    if (Object.keys(v).length) { document.querySelector('.field.err input, .field.err textarea, .field.err select')?.focus(); return; }
    setBusy(true);
    try {
      const body = { ...form, name: form.name.trim(), description: form.description.trim(), members: members.map((m) => m._id) };
      const res = editing ? await api.put(`/projects/${id}`, body) : await api.post('/projects', body);
      dispatch(toastOk(editing ? 'Project updated' : 'Project created'));
      navigate(`/projects/${res.data.project._id}`);
    } catch (e) {
      setErrors({ ...e.fieldErrors, _form: Object.keys(e.fieldErrors).length ? undefined : e.message });
    } finally { setBusy(false); }
  };

  if (editing && existing.loading) return <LoadingBlock rows={6} label="Loading project" />;
  if (editing && existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (editing && original.status === 'Archived') return <ErrorState title="Archived projects are read-only" error={{ message: 'Restore the project from its page before editing it.' }} />;

  return (
    <>
      <PageHeader title={editing ? 'Edit project' : 'Create project'} subtitle="Set the schedule and choose who is on the team." />
      <form onSubmit={submit} noValidate className="grid g-main">
        <Card title="Project details" subtitle="Fields marked * are required">
          <div className="col">
            {errors._form && <div className="banner danger" role="alert">{errors._form}</div>}
            <Field id="name" label="Project name" required error={errors.name}><input id="name" className="input" value={form.name} maxLength={100} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field id="description" label="Description" required error={errors.description} hint={`${form.description.length}/1000`}><textarea id="description" className="textarea" value={form.description} maxLength={1000} onChange={(e) => set('description', e.target.value)} /></Field>
            <div className="grid g-2">
              <Field id="start" label="Start date" required error={errors.startDate}><input id="start" type="date" className="input" min={startChanged ? today : undefined} value={form.startDate} onChange={(e) => set('startDate', e.target.value)} /></Field>
              <Field id="deadline" label="Deadline" required error={errors.deadline}><input id="deadline" type="date" className="input" min={form.startDate && form.startDate > today ? form.startDate : deadlineChanged ? today : form.startDate || undefined} value={form.deadline} onChange={(e) => set('deadline', e.target.value)} /></Field>
            </div>
            <Field id="priority" label="Priority" required error={errors.priority}><select id="priority" className="select" value={form.priority} onChange={(e) => set('priority', e.target.value)}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}</select></Field>
          </div>
        </Card>
        <Card title="Team members" subtitle={`${members.length} selected`}>
          <div className="col">
            {errors.members && <div className="banner danger" role="alert">{errors.members}</div>}
            {members.length > 0 && <div className="row wrap gap-s" aria-label="Selected members">{members.map((m) => (
              <span key={m._id} className="chip">{m.name}<button type="button" onClick={() => toggle(m)} aria-label={`Remove ${m.name}`}><X size={14} /></button></span>))}</div>}
            <div className="search"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor="m-search">Search team members</label>
              <input id="m-search" className="input" placeholder="Search registered members..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="picker" role="group" aria-label="Registered team members" aria-busy={candidates.loading}>
              {candidates.loading && !candidates.data ? <div style={{ padding: 12 }}><Spinner /></div>
                : candidates.error ? <p className="err-text" style={{ padding: 12 }}>{candidates.error.message}</p>
                : candidates.data?.length ? candidates.data.map((u) => (
                  <label key={u._id} className={selected.has(u._id) ? 'on' : ''}><input type="checkbox" checked={selected.has(u._id)} onChange={() => toggle(u)} /><Avatar user={u} size={32} />
                    <span className="grow"><span className="bold small">{u.name}</span><span className="xs muted" style={{ display: 'block' }}>{u.designation || 'Team member'}</span></span></label>))
                : <p className="muted small" style={{ padding: 12 }}>No members found.</p>}
            </div>
            <p className="hint">You can also add or remove members later from the project's Members tab. Members with open tasks cannot be removed until those tasks are reassigned.</p>
          </div>
        </Card>
        <div className="row" style={{ gridColumn: '1 / -1', justifyContent: 'flex-end' }}>
          <Link to={editing ? `/projects/${id}` : '/projects'} className="btn">Cancel</Link>
          <button className="btn primary" disabled={busy}>{busy && <Spinner />}{editing ? 'Save changes' : 'Create project'}</button>
        </div>
      </form>
    </>
  );
}
