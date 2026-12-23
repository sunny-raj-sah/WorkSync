import { Task } from '../models/Task.js';
import { projectProgress, projectStatus } from './taskRules.js';
import { todayStart } from './access.js';

/** Aggregate task counts per project (two small grouped queries, no server-side expressions). */
export async function projectStatsMap(projectIds) {
  if (!projectIds.length) return new Map();
  const today = todayStart();
  const [byStatus, late] = await Promise.all([
    Task.aggregate([{ $match: { project: { $in: projectIds } } }, { $group: { _id: { project: '$project', status: '$status' }, n: { $sum: 1 } } }]),
    Task.aggregate([{ $match: { project: { $in: projectIds }, status: { $ne: 'completed' }, dueDate: { $lt: today } } }, { $group: { _id: '$project', n: { $sum: 1 } } }]),
  ]);
  const out = new Map();
  for (const r of byStatus) {
    const k = String(r._id.project);
    const e = out.get(k) || { _id: r._id.project, total: 0, completed: 0, overdue: 0 };
    e.total += r.n; if (r._id.status === 'completed') e.completed += r.n;
    out.set(k, e);
  }
  for (const r of late) { const e = out.get(String(r._id)); if (e) e.overdue = r.n; }
  return out;
}

export function deriveProject(p, s) {
  const total = s?.total || 0;
  const completed = s?.completed || 0;
  return {
    ...p,
    totalTasks: total,
    completedTasks: completed,
    overdueTasks: s?.overdue || 0,
    progress: projectProgress(total, completed),
    status: projectStatus({ archived: p.archived, total, completed }),
  };
}

export const dayKey = (d) => new Date(d).toISOString().slice(0, 10);

/** Fill missing days with zero so charts have a continuous x-axis. */
export function dailySeries(dates, from, to) {
  const counts = new Map();
  for (const d of dates) counts.set(dayKey(d), (counts.get(dayKey(d)) || 0) + 1);
  const out = [];
  const cur = new Date(from); cur.setUTCHours(0, 0, 0, 0);
  const end = new Date(to); end.setUTCHours(0, 0, 0, 0);
  while (cur <= end) {
    const k = dayKey(cur);
    out.push({ date: k, count: counts.get(k) || 0 });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}
