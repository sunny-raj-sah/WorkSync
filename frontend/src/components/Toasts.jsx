import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { removeToast } from '../features/ui/uiSlice.js';
import { markRead } from '../features/notifications/notificationsSlice.js';
import { CheckCircle2, AlertCircle, Bell, X } from 'lucide-react';

function Toast({ toast }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  useEffect(() => { const t = setTimeout(() => dispatch(removeToast(toast.id)), toast.link ? 8000 : 6000); return () => clearTimeout(t); }, [dispatch, toast.id, toast.link]);
  const Icon = toast.type === 'error' ? AlertCircle : toast.type === 'info' ? Bell : CheckCircle2;
  const color = toast.type === 'error' ? 'var(--danger)' : toast.type === 'info' ? 'var(--primary)' : 'var(--success)';
  const open = () => {
    if (toast.notificationId) dispatch(markRead(toast.notificationId));
    dispatch(removeToast(toast.id)); navigate(toast.link);
  };
  return (
    <div className={`toast ${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
      <Icon size={20} color={color} aria-hidden="true" />
      {toast.link
        ? <button className="grow small" style={{ border: 0, background: 'none', textAlign: 'left', cursor: 'pointer', padding: 0 }} onClick={open}>{toast.message}<span className="xs muted" style={{ display: 'block' }}>Click to open</span></button>
        : <span className="grow small">{toast.message}</span>}
      <button className="icon-btn" style={{ width: 24, height: 24 }} aria-label="Dismiss" onClick={() => dispatch(removeToast(toast.id))}><X size={14} /></button>
    </div>
  );
}
export default function Toasts() {
  const toasts = useSelector((s) => s.ui.toasts);
  return <div className="toasts" aria-live="polite">{toasts.map((t) => <Toast key={t.id} toast={t} />)}</div>;
}
