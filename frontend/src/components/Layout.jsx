import { useState, useEffect, useCallback } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { LayoutDashboard, FolderKanban, ListChecks, BarChart3, History, Sparkles, UserRound, Users, Bell, Moon, Sun, Menu, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { logout } from '../features/auth/authSlice.js';
import { toggleTheme, toastInfo } from '../features/ui/uiSlice.js';
import { fetchNotifications, notificationReceived, setLive, resetNotifications } from '../features/notifications/notificationsSlice.js';
import { connectNotifications } from '../services/notificationStream.js';
import { Avatar } from './ui.jsx';
import { roleHome } from '../utils/format.js';

const LogoMark = () => (
  <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 9l4.5 14L16 13l6.5 10L27 9" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

export const Brand = ({ to = '/' }) => (
  <Link to={to} className="brand" aria-label="WorkSync home"><span className="brand-mark"><LogoMark /></span><span className="brand-text">WorkSync</span></Link>
);

export function ThemeToggle() {
  const dispatch = useDispatch();
  const theme = useSelector((s) => s.ui.theme);
  return (
    <button className="icon-btn" onClick={() => dispatch(toggleTheme())} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title="Toggle dark mode">
      {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}

const isMobile = () => window.matchMedia('(max-width: 900px)').matches;
const initialCollapsed = () => {
  try { const v = localStorage.getItem('ws-sidebar'); if (v) return v === 'collapsed'; } catch { /* ignore */ }
  return window.innerWidth < 1280; // laptops start with the compact icon rail
};

/** Keeps a live notification stream open while the user is logged in. */
function useLiveNotifications(userId) {
  const dispatch = useDispatch();
  const store = useStore();
  useEffect(() => {
    dispatch(fetchNotifications());
    const stop = connectNotifications({
      mode: import.meta.env.VITE_REALTIME === 'poll' ? 'poll' : 'stream',
      getSince: () => store.getState().notifications.items[0]?.createdAt,
      onStatus: (s) => dispatch(setLive(s)),
      onReady: () => dispatch(fetchNotifications()), // catch up on anything missed while offline
      onNotification: (n) => { dispatch(notificationReceived(n)); dispatch(toastInfo(n.message, n.link, n._id)); },
    });
    return () => { stop(); dispatch(resetNotifications()); };
  }, [dispatch, store, userId]);
}

export default function Layout() {
  const user = useSelector((s) => s.auth.user);
  const unread = useSelector((s) => s.notifications.unread);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false); // mobile drawer
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const isManager = user.role === 'manager';
  useLiveNotifications(user._id);
  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => { const k = (e) => e.key === 'Escape' && setOpen(false); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, []);

  const toggle = useCallback(() => {
    if (isMobile()) { setOpen((o) => !o); return; }
    setCollapsed((c) => { const n = !c; try { localStorage.setItem('ws-sidebar', n ? 'collapsed' : 'expanded'); } catch { /* ignore */ } return n; });
  }, []);

  const links = [
    { to: roleHome(user.role), label: 'Dashboard', icon: LayoutDashboard },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/tasks', label: isManager ? 'Tasks' : 'My Tasks', icon: ListChecks },
    ...(isManager ? [{ to: '/team', label: 'Team', icon: Users }, { to: '/analytics', label: 'Analytics', icon: BarChart3 }] : [{ to: '/my-analytics', label: 'My Analytics', icon: BarChart3 }]),
    { to: '/activity', label: 'Activity', icon: History },
    ...(isManager ? [{ to: '/ai-insights', label: 'AI Insights', icon: Sparkles }] : []),
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: unread },
    { to: '/profile', label: 'Profile', icon: UserRound },
  ];

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <a href="#main" className="skip-link">Skip to content</a>
      <aside id="sidebar" className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-head">
          <Brand to={roleHome(user.role)} />
          {/* Collapsed rail: the logo turns into an "open sidebar" button on hover/focus */}
          <button className="brand-toggle" onClick={toggle} aria-label="Expand sidebar" title="Expand sidebar"><span className="w-ico"><LogoMark /></span><PanelLeftOpen className="open-ico" size={20} aria-hidden="true" /></button>
          <button className="icon-btn collapse-btn" onClick={toggle} aria-label={open ? 'Close navigation' : 'Collapse sidebar'} title="Collapse sidebar"><PanelLeftClose size={20} /></button>
        </div>
        <nav className="col gap-s">
          {links.map(({ to, label, icon: Icon, badge }) => (
            <NavLink key={to} to={to} data-tip={label} aria-label={badge ? `${label}, ${badge} unread` : label} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={20} aria-hidden="true" /><span className="nav-label">{label}</span>
              {badge > 0 && <span className="nav-badge" aria-hidden="true">{badge > 99 ? '99+' : badge}</span>}
            </NavLink>
          ))}
        </nav>
        {isManager && (
          <div className="sidebar-card">
            <div className="row bold"><Sparkles size={18} color="var(--primary)" /> AI Project Insights</div>
            <p className="small muted" style={{ margin: '6px 0 10px' }}>Ask about risks, workload and blockers.</p>
            <Link className="btn primary sm" to="/ai-insights" style={{ width: '100%' }}>Ask AI</Link>
          </div>
        )}
      </aside>
      <div className={`scrim ${open ? 'open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={toggle} aria-label="Open navigation menu" aria-controls="sidebar" aria-expanded={open}><Menu size={22} /></button>
          <div className="grow" />
          <Link to="/notifications" className="icon-btn bell" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} title="Notifications"><Bell size={20} />{unread > 0 && <span className="nav-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}</Link>
          <ThemeToggle />
          <Link to="/profile" className="row" style={{ color: 'inherit' }}>
            <Avatar user={user} size={36} />
            <span className="col hide-sm" style={{ gap: 0, lineHeight: 1.25 }}><span className="bold small">{user.name}</span><span className="xs muted">{isManager ? 'Project Manager' : 'Team Member'}</span></span>
          </Link>
          <button className="icon-btn" onClick={() => { dispatch(logout()); navigate('/?auth=login', { replace: true }); }} aria-label="Log out" title="Log out"><LogOut size={20} /></button>
        </header>
        <main id="main" className="content" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  );
}
