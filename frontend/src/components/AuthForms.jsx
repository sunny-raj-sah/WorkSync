import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { login, register, clearAuthError } from '../features/auth/authSlice.js';
import { Field, Spinner } from './ui.jsx';

const DEMOS = [['manager', 'manager@worksync.dev'], ['team member', 'rahul@worksync.dev']];
const Required = () => <span className="form-note">Fields marked <span className="req">*</span> are required.</span>;

/** Shown as a text link on the pages, or as a button when used inside the landing-page dialog. */
function SwitchLink({ to, onSwitch, mode, children }) {
  return onSwitch
    ? <button type="button" className="btn ghost sm" style={{ display: 'inline', padding: 0, minHeight: 0, color: 'var(--primary)' }} onClick={() => onSwitch(mode)}>{children}</button>
    : <Link to={to}>{children}</Link>;
}

export function LoginForm({ onSuccess, onSwitch, embedded }) {
  const dispatch = useDispatch();
  const { loading, error } = useSelector((s) => s.auth);
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});

  const submit = async (e) => {
    e.preventDefault();
    const v = {};
    if (!/^\S+@\S+\.\S+$/.test(form.email)) v.email = 'Enter a valid email';
    if (!form.password) v.password = 'Password is required';
    setErrors(v);
    if (Object.keys(v).length) return;
    const res = await dispatch(login(form));
    if (login.fulfilled.match(res)) onSuccess(res.payload.user);
  };

  return (
    <>
      <form className={`col ${embedded ? '' : 'card'}`} onSubmit={submit} noValidate>
        {!embedded && <div><h1 style={{ fontSize: '1.5rem' }}>Welcome back</h1></div>}
        <p className="muted small">Log in to continue to your workspace. <Required /></p>
        {error && <div className="banner danger" role="alert">{error.message}</div>}
        <Field id="email" label="Email" required error={errors.email || error?.fieldErrors?.email}>
          <input id="email" type="email" autoComplete="email" className="input" data-autofocus value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); dispatch(clearAuthError()); }} />
        </Field>
        <Field id="password" label="Password" required error={errors.password}>
          <input id="password" type="password" autoComplete="current-password" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <button className="btn primary" disabled={loading}>{loading && <Spinner />}Log in</button>
        <p className="small muted" style={{ textAlign: 'center' }}>New to WorkSync? <SwitchLink to="/register" mode="register" onSwitch={onSwitch}>Create an account</SwitchLink></p>
      </form>
      <div className={`col gap-s ${embedded ? '' : 'card'}`} style={embedded ? { marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' } : undefined}>
        <p className="small bold">Demo accounts (password: Password@123)</p>
        <div className="row wrap">{DEMOS.map(([l, email]) => <button key={email} type="button" className="btn sm" onClick={() => { setForm({ email, password: 'Password@123' }); setErrors({}); }}>Fill {l}</button>)}</div>
      </div>
    </>
  );
}

export function RegisterForm({ onSuccess, onSwitch, embedded }) {
  const dispatch = useDispatch();
  const { loading, error } = useSelector((s) => s.auth);
  const [form, setForm] = useState({ role: 'member', name: '', email: '', password: '', confirm: '', designation: '' });
  const [errors, setErrors] = useState({});
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); dispatch(clearAuthError()); };
  const fe = error?.fieldErrors || {};

  const submit = async (e) => {
    e.preventDefault();
    const v = {};
    if (!form.name.trim()) v.name = 'Name is required';
    else if (form.name.trim().length < 2) v.name = 'Name must be at least 2 characters';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) v.email = 'Enter a valid email';
    if (form.password.length < 8) v.password = 'Password must be at least 8 characters';
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) v.password = 'Password must include a letter and a number';
    if (form.confirm !== form.password) v.confirm = 'Passwords do not match';
    setErrors(v);
    if (Object.keys(v).length) return;
    const { confirm: _confirm, ...body } = form;
    const res = await dispatch(register(body));
    if (register.fulfilled.match(res)) onSuccess(res.payload.user);
  };

  return (
    <form className={`col ${embedded ? '' : 'card'}`} onSubmit={submit} noValidate>
      {!embedded && <div><h1 style={{ fontSize: '1.5rem' }}>Create your account</h1></div>}
      <p className="muted small">Choose how you will use WorkSync. <Required /></p>
      <div className="seg" role="group" aria-label="Account type" style={{ alignSelf: 'stretch' }}>
        {[['member', 'Team Member'], ['manager', 'Project Manager']].map(([v, l]) => (
          <button key={v} type="button" aria-pressed={form.role === v} onClick={() => set('role', v)} style={{ flex: 1, justifyContent: 'center' }}>{l}</button>
        ))}
      </div>
      {error && !Object.keys(fe).length && <div className="banner danger" role="alert">{error.message}</div>}
      <Field id="name" label="Full name" required error={errors.name || fe.name}><input id="name" className="input" autoComplete="name" data-autofocus value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <Field id="email" label="Email" required error={errors.email || fe.email}><input id="email" type="email" autoComplete="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>
      <Field id="designation" label="Designation (optional)"><input id="designation" className="input" value={form.designation} onChange={(e) => set('designation', e.target.value)} placeholder={form.role === 'manager' ? 'Engineering Manager' : 'Frontend Developer'} /></Field>
      <Field id="password" label="Password" required error={errors.password || fe.password} hint="At least 8 characters, with a letter and a number"><input id="password" type="password" autoComplete="new-password" className="input" value={form.password} onChange={(e) => set('password', e.target.value)} /></Field>
      <Field id="confirm" label="Confirm password" required error={errors.confirm}><input id="confirm" type="password" autoComplete="new-password" className="input" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} /></Field>
      <button className="btn primary" disabled={loading}>{loading && <Spinner />}Create account</button>
      <p className="small muted" style={{ textAlign: 'center' }}>Already registered? <SwitchLink to="/login" mode="login" onSwitch={onSwitch}>Log in</SwitchLink></p>
    </form>
  );
}
