import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { KanbanSquare, GitBranch, ShieldCheck, BarChart3, Sparkles, MessagesSquare, History, Moon } from 'lucide-react';
import { Brand, ThemeToggle } from '../components/Layout.jsx';
import { Modal } from '../components/Modal.jsx';
import { LoginForm, RegisterForm } from '../components/AuthForms.jsx';
import { clearAuthError } from '../features/auth/authSlice.js';
import { roleHome } from '../utils/format.js';

const FEATURES = [
  [KanbanSquare, 'Kanban boards', 'Drag tasks between stages with instant updates, or use the keyboard-friendly move menu.'],
  [GitBranch, 'Task dependencies', 'Chain work together. Blocked tasks are flagged and cannot start early.'],
  [ShieldCheck, 'Role-based access', 'Managers own projects; members focus on their tasks. Enforced on the server.'],
  [BarChart3, 'Team analytics', 'Completion, workload, overdue work and velocity, calculated from live data.'],
  [Sparkles, 'AI assistance', 'Project insights for managers and step-by-step task plans for members.'],
  [MessagesSquare, 'Task discussions', 'Comment threads with edits, deletes and review feedback.'],
  [History, 'Activity history', 'Every creation, assignment and status change with who and when.'],
  [Moon, 'Light and dark', 'A comfortable theme for day and night, remembered between visits.'],
];

function BoardPreview() {
  const cols = [['To Do', '#ef6b73', ['Write API docs', 'Cross-browser tests']], ['In Progress', '#3b82f6', ['Offline sync engine']], ['In Review', '#f5b83d', ['Home page']], ['Done', '#22b35a', ['Design tokens', 'Audit site']]];
  return (
    <div className="card" aria-hidden="true" style={{ padding: 14 }}>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
        {cols.map(([name, color, items]) => (
          <div key={name} className="column" style={{ minHeight: 0, padding: 8 }}>
            <div className="col-head small"><span className="row gap-s"><span className="dot" style={{ background: color }} />{name}</span></div>
            {items.map((i) => <div key={i} className="tcard small" style={{ padding: 10 }}>{i}</div>)}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Landing() {
  const user = useSelector((s) => s.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // The dialog state lives in the URL (?auth=login|register) so a refresh keeps it open and Back closes it.
  const mode = !user && ['login', 'register'].includes(params.get('auth')) ? params.get('auth') : null;
  const openAuth = (m) => { dispatch(clearAuthError()); setParams({ auth: m }); };
  const closeAuth = () => { dispatch(clearAuthError()); setParams({}, { replace: true }); };
  const done = (u) => navigate(roleHome(u.role), { replace: true });
  return (
    <>
      <header className="land-nav">
        <Brand />
        <nav className="row" aria-label="Account">
          <ThemeToggle />
          {user ? <Link className="btn primary" to={roleHome(user.role)}>Open dashboard</Link> : <>
            <button className="btn ghost" onClick={() => openAuth('login')}>Log in</button><button className="btn primary" onClick={() => openAuth('register')}>Get started</button></>}
        </nav>
      </header>
      <main>
        <section className="hero">
          <div>
            <h1>Plan the work. Ship it on time.</h1>
            <p className="lead">WorkSync gives project managers a clear view of progress and workload, and gives teams a focused place to move tasks forward, with AI that plans from your real data.</p>
            <div className="row wrap"><button className="btn primary" onClick={() => openAuth('register')}>Create a free account</button><button className="btn" onClick={() => openAuth('login')}>Log in</button></div>
          </div>
          <BoardPreview />
        </section>
        <section aria-labelledby="features-h" style={{ maxWidth: 1200, margin: '0 auto', padding: '0 28px' }}><h2 id="features-h" style={{ fontSize: '1.5rem' }}>Everything a delivery team needs</h2></section>
        <section className="feature-grid">
          {FEATURES.map(([Icon, title, text]) => (
            <article key={title} className="card col gap-s">
              <span className="pcard-icon"><Icon size={20} aria-hidden="true" /></span><h3>{title}</h3><p className="muted small">{text}</p>
            </article>
          ))}
        </section>
      </main>
      <footer style={{ textAlign: 'center', padding: 24 }} className="muted small">WorkSync &middot; Built with React, Redux Toolkit, Express and MongoDB</footer>
      {mode && (
        <Modal key={mode} size="sm" title={mode === 'login' ? 'Welcome back' : 'Create your account'} onClose={closeAuth}>
          {mode === 'login' ? <LoginForm embedded onSuccess={done} onSwitch={openAuth} /> : <RegisterForm embedded onSuccess={done} onSwitch={openAuth} />}
        </Modal>)}
    </>
  );
}
