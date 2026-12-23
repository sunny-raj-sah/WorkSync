import { useState } from 'react';
import { useDispatch } from 'react-redux';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { Modal } from './Modal.jsx';
import { Field, Spinner, LoadingBlock, ErrorState } from './ui.jsx';
import SearchSelect from './SearchSelect.jsx';
import { useDebounce } from '../hooks/useDebounce.js';
import { PRIORITIES, PRIORITY_META, STATUS_META, toInputDate, todayISO } from '../utils/format.js';
import { toastOk } from '../features/ui/uiSlice.js';

export default function TaskFormModal({ projectId, project, task, onClose, onSaved }) {
  const dispatch = useDispatch();
  const editing = Boolean(task);
  const { data, loading, error, reload } = useAsync(async () => {
    const [m, t] = await Promise.all([api.get(`/projects/${projectId}/members`), api.get(`/projects/${projectId}/tasks`)]);
    return { members: m.data.members, tasks: t.data.tasks };
  }, [projectId]);

  const [form, setForm] = useState({
    title: task?.title || '', description: task?.description || '', assignee: task?.assignee?._id || '', priority: task?.priority || 'medium',
    dueDate: toInputDate(task?.dueDate), estimatedHours: task?.estimatedHours ?? 0, dependencies: (task?.dependencies || []).map((d) => d._id),
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const today = todayISO();
  const pStart = project?.startDate ? toInputDate(project.startDate) : '';
  const pEnd = project?.deadline ? toInputDate(project.deadline) : '';
  const minDue = pStart > today ? pStart : today;
  const dueChanged = !editing || form.dueDate !== toInputDate(task.dueDate);
  const validate = () => {
    const e = {};
    if (!form.title.trim()) e.title = 'Title is required';
    else if (form.title.trim().length < 3) e.title = 'Title must be at least 3 characters';
    if (!form.assignee) e.assignee = 'Choose a team member';
    if (!form.dueDate) e.dueDate = 'Due date is required';
    else if (dueChanged) {
      if (form.dueDate < today) e.dueDate = 'Due date cannot be in the past';
      else if (pStart && form.dueDate < pStart) e.dueDate = 'Due date cannot be before the project start date';
      else if (pEnd && form.dueDate > pEnd) e.dueDate = 'Due date cannot be after the project deadline';
    }
    const h = Number(form.estimatedHours);
    if (form.estimatedHours === '' || Number.isNaN(h) || h < 0) e.estimatedHours = 'Enter hours as a number, 0 or more';
    else if (h > 1000) e.estimatedHours = 'Estimated hours cannot exceed 1000';
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const v = validate();
    if (Object.keys(v).length) return setErrors(v);
    setBusy(true);
    try {
      const body = { ...form, estimatedHours: Number(form.estimatedHours) };
      const res = editing ? await api.put(`/tasks/${task._id}`, body) : await api.post(`/projects/${projectId}/tasks`, body);
      dispatch(toastOk(editing ? 'Task updated' : 'Task created'));
      onSaved(res.data.task);
    } catch (e) {
      setErrors({ ...e.fieldErrors, _form: Object.keys(e.fieldErrors).length ? undefined : e.message });
    } finally { setBusy(false); }
  };

  const toggleDep = (id) => set('dependencies', form.dependencies.includes(id) ? form.dependencies.filter((d) => d !== id) : [...form.dependencies, id]);
  const [depQuery, setDepQuery] = useState('');
  const dq = useDebounce(depQuery, 250);
  const allOptions = (data?.tasks || []).filter((t) => t._id !== task?._id);
  const options = dq.trim() ? allOptions.filter((t) => t.title.toLowerCase().includes(dq.trim().toLowerCase())) : allOptions;

  return (
    <Modal title={editing ? 'Edit task' : 'New task'} onClose={onClose}>
      {loading ? <LoadingBlock rows={5} /> : error ? <ErrorState error={error} onRetry={reload} /> : (
        <form className="col" onSubmit={submit} noValidate>
          <p className="form-note">Fields marked <span className="req">*</span> are required.</p>
          {errors._form && <div className="banner danger" role="alert">{errors._form}</div>}
          <Field id="t-title" label="Title" required error={errors.title}><input id="t-title" className="input" value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={150} data-autofocus aria-invalid={!!errors.title} /></Field>
          <Field id="t-desc" label="Description" error={errors.description}><textarea id="t-desc" className="textarea" value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={3000} /></Field>
          <div className="grid g-2">
            <Field id="t-assignee" label="Assigned to" required error={errors.assignee}>
              <SearchSelect id="t-assignee" label="Assigned to" value={form.assignee} onChange={(v) => set('assignee', v)} placeholder="Select a member" emptyText="No members match"
                options={data.members.map((m) => ({ value: m._id, label: m.name, hint: m.designation }))} />
            </Field>
            <Field id="t-priority" label="Priority" required><select id="t-priority" className="select" value={form.priority} onChange={(e) => set('priority', e.target.value)}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}</select></Field>
            <Field id="t-due" label="Due date" required error={errors.dueDate} hint={pEnd ? `Between ${minDue} and ${pEnd}` : undefined}><input id="t-due" type="date" className="input" min={dueChanged ? minDue : undefined} max={pEnd || undefined} value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} aria-invalid={!!errors.dueDate} /></Field>
            <Field id="t-hours" label="Estimated hours" required error={errors.estimatedHours}><input id="t-hours" type="number" min="0" step="0.5" className="input" value={form.estimatedHours} onChange={(e) => set('estimatedHours', e.target.value)} /></Field>
          </div>
          {editing && <p className="small muted">Status: <strong>{STATUS_META[task.status].label}</strong>. Change it from the board or task page.</p>}
          <fieldset style={{ border: 0, padding: 0, margin: 0 }} className={errors.dependencies ? 'field err' : ''}>
            <legend className="label" style={{ marginBottom: 6 }}>Depends on</legend>
            {allOptions.length > 6 && <input type="search" className="input" style={{ marginBottom: 8 }} placeholder="Search tasks..." aria-label="Search tasks to depend on" value={depQuery} onChange={(e) => setDepQuery(e.target.value)} />}
            {options.length ? (
              <div className="picker" role="group">
                {options.map((t) => (
                  <label key={t._id}><input type="checkbox" checked={form.dependencies.includes(t._id)} onChange={() => toggleDep(t._id)} /><span className="grow truncate">{t.title}</span><span className="xs muted">{STATUS_META[t.status].label}</span></label>
                ))}
              </div>
            ) : <p className="hint">{allOptions.length ? 'No tasks match your search.' : 'No other tasks in this project yet.'}</p>}
            {errors.dependencies && <span className="err-text" role="alert">{errors.dependencies}</span>}
            <span className="hint">A task stays blocked until everything it depends on is completed.</span>
          </fieldset>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={busy}>{busy && <Spinner />}{editing ? 'Save changes' : 'Create task'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
