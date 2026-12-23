import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Bell, CheckCheck, Trash2, X, ClipboardCheck, MessageSquare, UserPlus, UserMinus, Archive, ArchiveRestore, Unlock, AlarmClock, AlertTriangle, ArrowRightLeft, UserCheck } from 'lucide-react';
import { fetchNotifications, markRead, markAllRead, deleteNotification, clearRead } from '../features/notifications/notificationsSlice.js';
import { Avatar, Card, PageHeader, EmptyState, ErrorState, LoadingBlock } from '../components/ui.jsx';
import { toastOk, toastError } from '../features/ui/uiSlice.js';
import { timeAgo, formatDateTime } from '../utils/format.js';

const ICONS = {
  task_assigned: [ClipboardCheck, 'var(--primary)'], task_unassigned: [UserMinus, 'var(--muted)'], status_changed: [ArrowRightLeft, 'var(--purple)'],
  task_unblocked: [Unlock, 'var(--success)'], comment_added: [MessageSquare, 'var(--primary)'], member_added: [UserPlus, 'var(--success)'],
  member_removed: [UserMinus, 'var(--danger)'], project_archived: [Archive, 'var(--warning)'], project_restored: [ArchiveRestore, 'var(--success)'],
  task_due_soon: [AlarmClock, 'var(--warning)'], task_overdue: [AlertTriangle, 'var(--danger)'],
};

export default function Notifications() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { items, unread, status, error, hasMore, live } = useSelector((s) => s.notifications);
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(30);

  useEffect(() => { dispatch(fetchNotifications({ unread: filter === 'unread', limit })); }, [dispatch, filter, limit]);

  const readCount = items.filter((n) => n.read).length;
  const remove = async (n) => {
    try { await dispatch(deleteNotification(n._id)).unwrap(); } catch (e) { dispatch(toastError(e.message || 'Could not delete the notification.')); }
  };
  const clearAllRead = async () => {
    const count = readCount;
    try { await dispatch(clearRead()).unwrap(); dispatch(toastOk(`Removed ${count} read notification${count === 1 ? '' : 's'}`)); }
    catch (e) { dispatch(toastError(e.message || 'Could not clear notifications.')); }
  };
  const open = (n) => { if (!n.read) dispatch(markRead(n._id)); navigate(n.link || '/projects'); };
  const list = filter === 'unread' ? items.filter((n) => !n.read || false) : items;
  const liveLabel = { live: 'Live', polling: 'Auto-refresh', connecting: 'Connecting...', reconnecting: 'Reconnecting...', idle: 'Offline' }[live];

  return (
    <>
      <PageHeader title="Notifications" subtitle="Updates about your tasks, projects and team. Click one to open it."
        actions={<>
          <span className="badge" title="Real-time connection status"><span className={`live-dot ${live === 'live' || live === 'polling' ? 'live' : ''}`} />{liveLabel}</span>
          <button className="btn" onClick={() => dispatch(markAllRead())} disabled={!unread}><CheckCheck size={16} />Mark all as read</button>
          <button className="btn" onClick={clearAllRead} disabled={!readCount} title="Permanently remove notifications you have already read"><Trash2 size={16} />Clear read{readCount ? ` (${readCount})` : ''}</button></>} />
      <div className="seg" role="group" aria-label="Filter notifications" style={{ marginBottom: 14 }}>
        <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
        <button aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread{unread > 0 && ` (${unread})`}</button>
      </div>
      <Card className="" style={{ padding: 0, overflow: 'hidden' }}>
        {status === 'error' ? <ErrorState error={error} onRetry={() => dispatch(fetchNotifications({ unread: filter === 'unread', limit }))} title="Could not load notifications" />
          : status !== 'ready' && !items.length ? <div style={{ padding: 18 }}><LoadingBlock rows={4} label="Loading notifications" /></div>
          : !list.length ? <EmptyState icon={Bell} title={filter === 'unread' ? 'You are all caught up' : 'No notifications yet'} text="New assignments, comments, reviews and deadlines will appear here the moment they happen." />
          : <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-live="polite">
            {list.map((n) => {
              const [Icon, color] = ICONS[n.type] || [UserCheck, 'var(--primary)'];
              return (
                <li key={n._id} className="notif-row">
                  <button className={`notif ${n.read ? '' : 'unread'}`} onClick={() => open(n)}>
                    {n.actor ? <Avatar user={n.actor} size={38} /> : <span className="notif-ico" style={{ color }}><Icon size={18} aria-hidden="true" /></span>}
                    <span className="grow"><span className={n.read ? '' : 'bold'}>{n.message}</span>
                      <span className="xs muted row gap-s" style={{ marginTop: 2 }}><Icon size={12} color={color} aria-hidden="true" /><time dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>{timeAgo(n.createdAt)}</time>{!n.read && <span className="sr-only">Unread</span>}</span></span>
                    {!n.read && <span className="unread-dot" aria-hidden="true" />}
                  </button>
                  <button className="icon-btn del" onClick={() => remove(n)} aria-label={`Remove notification: ${n.message}`} title="Remove"><X size={16} /></button>
                </li>);
            })}
          </ul>}
      </Card>
      {hasMore && <div className="pager" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => setLimit(limit + 30)}>Load more</button></div>}
    </>
  );
}
