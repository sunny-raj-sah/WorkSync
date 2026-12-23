import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Camera, X, FolderKanban, ClipboardList, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { saveProfile, saveAvatar } from '../features/auth/authSlice.js';
import { toastOk, toastError } from '../features/ui/uiSlice.js';
import { Avatar, Card, StatCard, PageHeader, Field, Spinner, LoadingBlock, ErrorState, EmptyState, ProgressBar, ProjectStatusBadge } from '../components/ui.jsx';
import { Modal } from '../components/Modal.jsx';
import { formatDate } from '../utils/format.js';

const URL_RX = /^https?:\/\/[^\s]+$/i;

function PhotoModal({ user, onClose }) {
  const dispatch = useDispatch();
  const [url, setUrl] = useState(user.avatar || '');
  const [state, setState] = useState(user.avatar ? 'ok' : 'idle'); // idle | loading | ok | broken
  const [busy, setBusy] = useState(false);
  const trimmed = url.trim();
  const valid = URL_RX.test(trimmed);
  const error = trimmed && !valid ? 'Enter a valid link starting with http:// or https://' : state === 'broken' ? 'We could not load an image from this link. Check it opens in a browser tab.' : '';

  const persist = async (value) => {
    setBusy(true);
    try { await dispatch(saveAvatar(value)).unwrap(); dispatch(toastOk(value ? 'Profile photo updated' : 'Profile photo removed')); onClose(); }
    catch (e) { dispatch(toastError(e.fieldErrors?.avatar || e.message)); } finally { setBusy(false); }
  };

  return (
    <Modal title="Change profile photo" onClose={onClose} size="sm"
      footer={<>
        {user.avatar && <button className="btn danger" onClick={() => persist('')} disabled={busy} style={{ marginRight: 'auto' }}>Remove photo</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => persist(trimmed)} disabled={busy || !valid || state !== 'ok'}>{busy && <Spinner />}Save photo</button></>}>
      <div className="col">
        <div className="row" style={{ justifyContent: 'center' }}>
          {valid ? <img src={trimmed} alt="Preview of the new profile photo" width={110} height={110} referrerPolicy="no-referrer" className="avatar" style={{ width: 110, height: 110, display: state === 'ok' ? 'block' : 'none' }}
            onLoad={() => setState('ok')} onError={() => setState('broken')} key={trimmed} />
            : null}
          {(!valid || state !== 'ok') && <Avatar user={{ name: user.name }} size={110} />}
        </div>
        <Field id="photo-url" label="Image URL" required error={error} hint="Paste a direct link to an image (for example from a public site or an image host).">
          <input id="photo-url" type="url" className="input" placeholder="https://example.com/me.jpg" value={url} maxLength={500} data-autofocus
            onChange={(e) => { setUrl(e.target.value); setState(URL_RX.test(e.target.value.trim()) ? 'loading' : 'idle'); }} />
        </Field>
        {state === 'loading' && <p className="hint row"><Spinner size={14} />Checking image...</p>}
      </div>
    </Modal>
  );
}

export default function Profile() {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  const { data, loading, error, reload } = useAsync(async () => (await api.get('/profile')).data, [user._id]);
  const [form, setForm] = useState(null);
  const [skill, setSkill] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(false);

  useEffect(() => { setForm({ name: user.name, bio: user.bio || '', designation: user.designation || '', skills: user.skills || [] }); }, [user._id]); // eslint-disable-line
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const addSkill = () => {
    const s = skill.trim();
    if (s && !form.skills.some((x) => x.toLowerCase() === s.toLowerCase())) set('skills', [...form.skills, s].slice(0, 20));
    setSkill('');
  };
  const submit = async (e) => {
    e.preventDefault();
    const v = {};
    if (!form.name.trim()) v.name = 'Name is required'; else if (form.name.trim().length < 2) v.name = 'Name must be at least 2 characters';
    if (form.bio.length > 500) v.bio = 'Bio is too long (max 500)';
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    const res = await dispatch(saveProfile({ ...form, name: form.name.trim() }));
    setBusy(false);
    if (saveProfile.fulfilled.match(res)) dispatch(toastOk('Profile saved')); else setErrors({ ...res.payload?.fieldErrors, _form: res.payload?.message });
  };
  if (!form) return null;
  const stats = data?.stats;
  const isManager = user.role === 'manager';

  return (
    <>
      <PageHeader title="Profile" subtitle="Manage how you appear to your team." />
      <div className="grid g-main">
        <Card title="Your details" subtitle="Fields marked * are required">
          <form className="col" onSubmit={submit} noValidate>
            {errors._form && <div className="banner danger" role="alert">{errors._form}</div>}
            <div className="row">
              <Avatar user={user} size={80} />
              <div className="col gap-s"><button type="button" className="btn sm" onClick={() => setPhoto(true)}><Camera size={16} />Change photo</button>
                <span className="xs muted">Saved to your account straight away</span></div>
            </div>
            <Field id="p-name" label="Name" required error={errors.name}><input id="p-name" className="input" value={form.name} maxLength={80} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field id="p-email" label="Email" hint="Email cannot be changed"><input id="p-email" className="input" value={user.email} readOnly /></Field>
            <Field id="p-des" label="Designation"><input id="p-des" className="input" value={form.designation} maxLength={80} onChange={(e) => set('designation', e.target.value)} /></Field>
            <Field id="p-bio" label="Bio" error={errors.bio} hint={`${form.bio.length}/500`}><textarea id="p-bio" className="textarea" value={form.bio} maxLength={500} onChange={(e) => set('bio', e.target.value)} /></Field>
            <div className="field"><label htmlFor="p-skill">Skills</label>
              <div className="row wrap gap-s">{form.skills.map((s) => <span key={s} className="chip">{s}<button type="button" aria-label={`Remove ${s}`} onClick={() => set('skills', form.skills.filter((x) => x !== s))}><X size={14} /></button></span>)}</div>
              <div className="row"><input id="p-skill" className="input" placeholder="Add a skill and press Enter" value={skill} maxLength={30} onChange={(e) => setSkill(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill(); } }} />
                <button type="button" className="btn" onClick={addSkill}>Add</button></div></div>
            <div><button className="btn primary" disabled={busy}>{busy && <Spinner />}Save profile</button></div>
          </form>
        </Card>
        <div className="col">
          {loading ? <Card><LoadingBlock rows={4} /></Card> : error ? <Card><ErrorState error={error} onRetry={reload} /></Card> : (
            <>
              <div className="grid g-cards">
                <StatCard icon={FolderKanban} label="Projects" value={stats.projects} />
                {isManager ? <StatCard icon={ClipboardList} label="Tasks" value={stats.tasks} tone="purple" /> : <StatCard icon={ClipboardList} label="Assigned" value={stats.assigned} tone="purple" />}
                <StatCard icon={CheckCircle2} label="Completed" value={stats.completed} tone="success" />
                {!isManager && <StatCard icon={Clock} label="Pending" value={stats.pending} tone="warn" />}
                <StatCard icon={AlertTriangle} label="Overdue" value={stats.overdue} tone="danger" />
              </div>
              <Card title={isManager ? 'Projects you manage' : 'Your projects'}>
                {data.projects.length ? data.projects.map((p) => (
                  <Link key={p._id} to={`/projects/${p._id}`} className="col gap-s" style={{ color: 'inherit', padding: '8px 0' }}>
                    <div className="row between"><span className="bold small">{p.name}</span><ProjectStatusBadge status={p.status} /></div>
                    <ProgressBar value={p.progress} label={`${p.name} progress`} /><span className="xs muted">{isManager ? '' : `Managed by ${p.owner.name} · `}Due {formatDate(p.deadline)}</span>
                  </Link>)) : <EmptyState title="No projects yet" />}
              </Card>
            </>
          )}
        </div>
      </div>
      {photo && <PhotoModal user={user} onClose={() => setPhoto(false)} />}
    </>
  );
}
