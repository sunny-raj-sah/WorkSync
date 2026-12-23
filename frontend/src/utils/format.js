export const STATUS_META = {
  todo: { label: 'To Do', color: '#ef6b73', badge: 'b-danger' },
  in_progress: { label: 'In Progress', color: '#3b82f6', badge: 'b-info' },
  in_review: { label: 'In Review', color: '#f5b83d', badge: 'b-warn' },
  completed: { label: 'Completed', color: '#22b35a', badge: 'b-success' },
};
export const STATUSES = Object.keys(STATUS_META);
export const PRIORITY_META = {
  low: { label: 'Low', badge: '' }, medium: { label: 'Medium', badge: 'b-info' },
  high: { label: 'High', badge: 'b-warn' }, urgent: { label: 'Urgent', badge: 'b-danger' },
};
export const PRIORITIES = Object.keys(PRIORITY_META);
export const PROJECT_STATUS_BADGE = { Active: 'b-info', Completed: 'b-success', Archived: '' };

export const formatDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '-');
export const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
export const formatDateTime = (d) => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export function timeAgo(d) {
  const s = Math.max(1, Math.round((Date.now() - new Date(d)) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return formatDate(d);
}
export const isPast = (d) => { const t = new Date(); t.setHours(0, 0, 0, 0); return new Date(d) < t; };
export const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const roleHome = (role) => (role === 'manager' ? '/manager/dashboard' : '/member/dashboard');
