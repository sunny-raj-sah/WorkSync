import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { AppError, ah } from '../utils/AppError.js';
import { isId } from '../services/access.js';
import { dailySeries } from '../services/stats.js';
import { isOverdue, projectProgress, STATUS_LABEL } from '../services/taskRules.js';
import { decorateTasks } from '../services/taskView.js';

const DAY = 86400000;
const inRange = (d, from, to) => d && (!from || new Date(d) >= from) && (!to || new Date(d) <= to);
const pct = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);

export const getAnalytics = ah(async (req, res) => {
  const { project: projectId } = req.query;
  const from = req.query.from ? new Date(req.query.from) : null;
  const to = req.query.to ? new Date(new Date(req.query.to).getTime() + DAY - 1) : null;
  if ((from && isNaN(from)) || (to && isNaN(to))) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid date range.');
  if (from && to && from > to) throw new AppError(400, 'VALIDATION_ERROR', 'Start date must be before end date.');

  const owned = await Project.find({ owner: req.user._id }).select('name archived').lean();
  let scope = owned;
  if (projectId) {
    if (!isId(projectId) || !owned.some((p) => String(p._id) === projectId)) throw new AppError(403, 'FORBIDDEN', 'You do not have access to this project.');
    scope = owned.filter((p) => String(p._id) === projectId);
  }
  const archivedIds = new Set(scope.filter((p) => p.archived).map((p) => String(p._id)));
  const tasks = await Task.find({ project: { $in: scope.map((p) => p._id) } })
    .populate('assignee', 'name avatar').select('project status dueDate assignee createdAt completedAt').lean();

  // Task populations use creation date; the completed-over-time chart uses completion timestamps.
  const population = tasks.filter((t) => !from && !to ? true : inRange(t.createdAt, from, to));
  const live = population.filter((t) => !archivedIds.has(String(t.project)));
  const pending = live.filter((t) => t.status !== 'completed');

  const summarize = (list) => ({
    total: list.length,
    completed: list.filter((t) => t.status === 'completed').length,
    inProgress: list.filter((t) => t.status === 'in_progress').length,
    overdue: list.filter((t) => !archivedIds.has(String(t.project)) && isOverdue(t)).length,
  });
  const cur = summarize(population);
  let deltas = null;
  if (from && to) {
    const len = to - from + 1;
    const prevFrom = new Date(from.getTime() - len), prevTo = new Date(from.getTime() - 1);
    const prev = summarize(tasks.filter((t) => inRange(t.createdAt, prevFrom, prevTo)));
    deltas = { total: pct(cur.total, prev.total), completed: pct(cur.completed, prev.completed), inProgress: pct(cur.inProgress, prev.inProgress), overdue: pct(cur.overdue, prev.overdue) };
  }

  const projectCompletion = scope.map((p) => {
    const list = population.filter((t) => String(t.project) === String(p._id));
    const completed = list.filter((t) => t.status === 'completed').length;
    return { projectId: p._id, name: p.name, completed, pending: list.length - completed, percentage: projectProgress(list.length, completed) };
  });
  const overdueByProject = scope.filter((p) => !p.archived).map((p) => ({
    projectId: p._id, name: p.name, count: live.filter((t) => String(t.project) === String(p._id) && isOverdue(t)).length,
  }));

  const wl = new Map();
  pending.forEach((t) => {
    const k = String(t.assignee._id);
    const r = wl.get(k) || { userId: k, name: t.assignee.name, avatar: t.assignee.avatar, pending: 0 };
    r.pending += 1; wl.set(k, r);
  });

  const tp = new Map();
  population.forEach((t) => {
    const k = String(t.assignee._id);
    const r = tp.get(k) || { userId: k, name: t.assignee.name, avatar: t.assignee.avatar, assigned: 0, completed: 0, overdue: 0 };
    r.assigned += 1;
    if (t.status === 'completed') r.completed += 1;
    if (!archivedIds.has(String(t.project)) && isOverdue(t)) r.overdue += 1;
    tp.set(k, r);
  });
  const teamPerformance = [...tp.values()].map((r) => ({ ...r, pending: r.assigned - r.completed, completionRate: projectProgress(r.assigned, r.completed) })).sort((a, b) => b.assigned - a.assigned);

  const completedDates = tasks.filter((t) => t.completedAt && inRange(t.completedAt, from, to)).map((t) => t.completedAt);
  const end = to || new Date();
  const start = from || (completedDates.length ? new Date(Math.min(...completedDates.map((d) => +new Date(d)))) : new Date(end.getTime() - 29 * DAY));

  res.json({
    summary: { ...cur, deltas },
    projectCompletion,
    statusDistribution: ['todo', 'in_progress', 'in_review', 'completed'].map((s) => ({ status: s, label: STATUS_LABEL[s], count: population.filter((t) => t.status === s).length })),
    teamPerformance,
    workload: [...wl.values()].sort((a, b) => b.pending - a.pending),
    overdueByProject,
    completedOverTime: dailySeries(completedDates, start, end),
    projects: owned.map((p) => ({ _id: p._id, name: p.name })),
    range: { from: from?.toISOString() || null, to: to?.toISOString() || null },
  });
});

/** Personal work analytics for a team member (same filter rules as the manager page). */
export const getMyAnalytics = ah(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : null;
  const to = req.query.to ? new Date(new Date(req.query.to).getTime() + DAY - 1) : null;
  if ((from && isNaN(from)) || (to && isNaN(to))) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid date range.');
  if (from && to && from > to) throw new AppError(400, 'VALIDATION_ERROR', 'Start date must be before end date.');

  const projects = await Project.find({ members: req.user._id }).select('name archived').lean();
  const archived = new Set(projects.filter((p) => p.archived).map((p) => String(p._id)));
  const names = new Map(projects.map((p) => [String(p._id), p.name]));
  const raw = await Task.find({ assignee: req.user._id, project: { $in: projects.map((p) => p._id) } }).lean();
  const all = await decorateTasks(raw, req.user, {});

  const population = all.filter((t) => (!from && !to) || inRange(t.createdAt, from, to));
  const live = population.filter((t) => !archived.has(String(t.project)));
  const pending = live.filter((t) => t.status !== 'completed');
  const completed = population.filter((t) => t.status === 'completed');
  const onTime = completed.filter((t) => t.completedAt && new Date(t.completedAt) <= new Date(new Date(t.dueDate).getTime() + DAY - 1));

  const byProject = projects.map((p) => {
    const list = population.filter((t) => String(t.project) === String(p._id));
    const done = list.filter((t) => t.status === 'completed').length;
    return { projectId: p._id, name: p.name, archived: p.archived, assigned: list.length, completed: done, pending: list.length - done,
      overdue: p.archived ? 0 : list.filter((t) => isOverdue(t)).length, percentage: projectProgress(list.length, done) };
  }).filter((p) => p.assigned > 0);

  const dates = all.filter((t) => t.completedAt && inRange(t.completedAt, from, to)).map((t) => t.completedAt);
  const end = to || new Date();
  const start = from || (dates.length ? new Date(Math.min(...dates.map((d) => +new Date(d)))) : new Date(end.getTime() - 29 * DAY));

  res.json({
    summary: {
      assigned: population.length, completed: completed.length, pending: pending.length,
      overdue: pending.filter((t) => isOverdue(t)).length, blocked: pending.filter((t) => t.blocked).length,
      completionRate: projectProgress(population.length, completed.length),
      onTimeRate: completed.length ? Math.round((onTime.length / completed.length) * 100) : null,
      pendingHours: pending.reduce((s, t) => s + (t.estimatedHours || 0), 0),
    },
    statusDistribution: ['todo', 'in_progress', 'in_review', 'completed'].map((s) => ({ status: s, label: STATUS_LABEL[s], count: population.filter((t) => t.status === s).length })),
    byProject, completedOverTime: dailySeries(dates, start, end), projectNames: [...names.values()],
  });
});
