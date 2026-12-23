import { memo, useState, isValidElement, cloneElement } from 'react';
import { Loader2, AlertTriangle, Inbox } from 'lucide-react';
import { STATUS_META, PRIORITY_META, PROJECT_STATUS_BADGE } from '../utils/format.js';

const COLORS = ['#2563eb', '#7c3aed', '#0d9488', '#db2777', '#d97706', '#0891b2', '#4f46e5', '#16a34a'];
const colorFor = (s = '') => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

export const Avatar = memo(function Avatar({ user, size = 32 }) {
  const name = user?.name || '?';
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const [broken, setBroken] = useState(false);
  if (user?.avatar && !broken) return <img className="avatar" src={user.avatar} alt={name} width={size} height={size} style={{ width: size, height: size }} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return (
    <span className="avatar" role="img" aria-label={name} title={name} style={{ width: size, height: size, background: colorFor(name), fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
});

export const AvatarStack = memo(function AvatarStack({ users = [], max = 3, size = 28 }) {
  return (
    <div className="avatar-stack" aria-label={`${users.length} team members`}>
      {users.slice(0, max).map((u) => <Avatar key={u._id} user={u} size={size} />)}
      {users.length > max && <span className="avatar-more">+{users.length - max}</span>}
    </div>
  );
});

export const StatusBadge = ({ status }) => <span className={`badge ${STATUS_META[status]?.badge}`}>{STATUS_META[status]?.label}</span>;
export const PriorityBadge = ({ priority }) => <span className={`badge ${PRIORITY_META[priority]?.badge}`}>{PRIORITY_META[priority]?.label}</span>;
export const ProjectStatusBadge = ({ status }) => <span className={`badge ${PROJECT_STATUS_BADGE[status]}`}>{status}</span>;

export const ProgressBar = ({ value, label }) => (
  <div className={`progress ${value === 100 ? 'ok' : ''}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label || 'Progress'}>
    <span style={{ width: `${value}%` }} />
  </div>
);

export const Spinner = ({ size = 18 }) => <Loader2 size={size} className="spin" aria-hidden="true" />;
export const Skeleton = ({ h = 16, w = '100%', style }) => <div className="skeleton" style={{ height: h, width: w, ...style }} aria-hidden="true" />;

export function LoadingBlock({ rows = 3, label = 'Loading' }) {
  return (
    <div className="col" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}...</span>
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} h={i === 0 ? 22 : 14} w={i === 0 ? '55%' : `${90 - i * 8}%`} />)}
    </div>
  );
}

export function CardGridSkeleton({ count = 6, h = 200 }) {
  return (
    <div className="grid g-projects" role="status" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => <div key={i} className="card"><Skeleton h={h} /></div>)}
    </div>
  );
}

export const EmptyState = ({ icon: Icon = Inbox, title, text, action }) => (
  <div className="empty">
    <span className="ico"><Icon size={24} aria-hidden="true" /></span>
    <h3 style={{ color: 'var(--text)' }}>{title}</h3>
    {text && <p style={{ maxWidth: 380 }}>{text}</p>}
    {action}
  </div>
);

export const ErrorState = ({ error, onRetry, title = 'Could not load this' }) => (
  <div className="empty" role="alert">
    <span className="ico" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}><AlertTriangle size={24} aria-hidden="true" /></span>
    <h3 style={{ color: 'var(--text)' }}>{title}</h3>
    <p>{error?.message || 'Something went wrong.'}</p>
    {onRetry && <button className="btn" onClick={() => onRetry()}>Try again</button>}
  </div>
);

export const Card = ({ title, subtitle, actions, children, className = '', ...rest }) => (
  <section className={`card ${className}`} {...rest}>
    {(title || actions) && (
      <div className="card-head">
        <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

export const StatCard = memo(function StatCard({ icon: Icon, label, value, tone = 'info', hint }) {
  const tones = { info: ['var(--info-soft)', 'var(--primary)'], success: ['var(--success-soft)', 'var(--success)'], warn: ['var(--warning-soft)', 'var(--warning)'], danger: ['var(--danger-soft)', 'var(--danger)'], purple: ['var(--purple-soft)', 'var(--purple)'] };
  const [bg, fg] = tones[tone];
  return (
    <div className="card stat">
      <span className="stat-icon" style={{ background: bg, color: fg }}><Icon size={22} aria-hidden="true" /></span>
      <div><div className="muted small">{label}</div><div className="stat-value">{value}</div>{hint && <div className="xs muted">{hint}</div>}</div>
    </div>
  );
});

export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="page-head"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="row wrap">{actions}</div>}</div>
);

export function Field({ label, error, hint, id, required, children }) {
  const control = isValidElement(children)
    ? cloneElement(children, { 'aria-required': required || undefined, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-err` : undefined })
    : children;
  return (
    <div className={`field ${error ? 'err' : ''}`}>
      <label htmlFor={id}>{label}{required && <span className="req" aria-hidden="true"> *</span>}{required && <span className="sr-only"> (required)</span>}</label>
      {control}
      {error ? <span className="err-text" role="alert" id={`${id}-err`}>{error}</span> : hint && <span className="hint">{hint}</span>}
    </div>
  );
}

/** Minimal, safe markdown: bullets and **bold** only (no HTML injection). */
export function SimpleMarkdown({ text }) {
  const bold = (s) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
  const blocks = []; let list = [];
  const flush = () => { if (list.length) { blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{bold(l)}</li>)}</ul>); list = []; } };
  text.split('\n').forEach((line) => {
    const m = line.match(/^\s*[-*•]\s+(.*)/) || line.match(/^\s*\d+[.)]\s+(.*)/);
    if (m) list.push(m[1]); else { flush(); if (line.trim()) blocks.push(<p key={blocks.length}>{bold(line.replace(/^#+\s*/, ''))}</p>); }
  });
  flush();
  return <div className="md">{blocks}</div>;
}
