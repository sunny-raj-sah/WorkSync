import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Activity } from '../models/Activity.js';
import { ah } from '../utils/AppError.js';
import { todayStart } from '../services/access.js';
import { projectStatsMap, deriveProject, dailySeries } from '../services/stats.js';
import { decorateTasks } from '../services/taskView.js';
import { isOverdue, STATUS_LABEL } from '../services/taskRules.js';

const STATUS_ORDER = ['todo', 'in_progress', 'in_review', 'completed'];
const statusCounts = (tasks) => STATUS_ORDER.map((s) => ({ status: s, label: STATUS_LABEL[s], count: tasks.filter((t) => t.status === s).length }));
const trend14 = (tasks) => {
  const to = new Date(); const from = new Date(); from.setDate(from.getDate() - 13);
  return dailySeries(tasks.filter((t) => t.completedAt && new Date(t.completedAt) >= from).map((t) => t.completedAt), from, to);
};
const recentActivity = (projectIds) =>
  Activity.find({ project: { $in: projectIds } }).sort('-createdAt').limit(10)
    .populate('actor', 'name avatar role').populate('project', 'name').populate('task', 'title').lean();

async function managerDashboard(user) {
  const projects = await Project.find({ owner: user._id }).lean();
  const statsMap = await projectStatsMap(projects.map((p) => p._id));
  const derived = projects.map((p) => deriveProject(p, statsMap.get(String(p._id))));
  const live = derived.filter((p) => !p.archived);
  const liveIds = live.map((p) => p._id);
  const tasks = await Task.find({ project: { $in: liveIds } })
    .populate('assignee', 'name avatar').select('title status dueDate project assignee completedAt priority').lean();
  const pending = tasks.filter((t) => t.status !== 'completed');
  const today = todayStart();

  const workloadMap = new Map();
  pending.forEach((t) => {
    const k = String(t.assignee._id);
    const row = workloadMap.get(k) || { userId: k, name: t.assignee.name, avatar: t.assignee.avatar, pending: 0 };
    row.pending += 1; workloadMap.set(k, row);
  });
  const projName = new Map(live.map((p) => [String(p._id), p.name]));
  const upcoming = [
    ...pending.filter((t) => new Date(t.dueDate) >= today).map((t) => ({ kind: 'task', id: t._id, title: t.title, projectId: t.project, projectName: projName.get(String(t.project)), dueDate: t.dueDate, priority: t.priority })),
    ...live.filter((p) => p.status === 'Active' && new Date(p.deadline) >= today).map((p) => ({ kind: 'project', id: p._id, title: p.name, projectId: p._id, projectName: p.name, dueDate: p.deadline })),
  ].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 8);

  return {
    role: 'manager',
    cards: {
      activeProjects: live.filter((p) => p.status === 'Active').length,
      totalMembers: new Set(projects.flatMap((p) => p.members.map(String))).size,
      pendingTasks: pending.length,
      overdueTasks: pending.filter((t) => isOverdue(t)).length,
    },
    projectProgress: live.map((p) => ({ _id: p._id, name: p.name, progress: p.progress, total: p.totalTasks, completed: p.completedTasks, status: p.status })),
    workload: [...workloadMap.values()].sort((a, b) => b.pending - a.pending),
    statusDistribution: statusCounts(tasks),
    completionTrend: trend14(tasks),
    upcomingDeadlines: upcoming,
    recentActivity: await recentActivity(projects.map((p) => p._id)),
  };
}

async function memberDashboard(user) {
  const projects = await Project.find({ members: user._id, archived: false }).select('name').lean();
  const ids = projects.map((p) => p._id);
  const raw = await Task.find({ assignee: user._id, project: { $in: ids } }).lean();
  const tasks = await decorateTasks(raw, user);
  const pending = tasks.filter((t) => t.status !== 'completed');
  const completed = tasks.length - pending.length;
  const nameOf = new Map(projects.map((p) => [String(p._id), p.name]));
  const slim = (t) => ({ _id: t._id, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate, blocked: t.blocked, overdue: t.overdue, project: t.project, projectName: nameOf.get(String(t.project)) });
  const today = todayStart();

  const byProject = projects.map((p) => ({
    project: { _id: p._id, name: p.name },
    tasks: tasks.filter((t) => String(t.project) === String(p._id)).map(slim),
  })).filter((g) => g.tasks.length);

  return {
    role: 'member',
    cards: { assigned: tasks.length, completed, pending: pending.length, overdue: pending.filter((t) => t.overdue).length, blocked: pending.filter((t) => t.blocked).length },
    upcomingDeadlines: pending.filter((t) => new Date(t.dueDate) >= today).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 8).map(slim),
    tasksByProject: byProject,
    statusDistribution: statusCounts(tasks),
    completionTrend: trend14(tasks),
    completionRate: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
    recentActivity: await recentActivity(ids),
  };
}

export const getDashboard = ah(async (req, res) => {
  res.json(req.user.role === 'manager' ? await managerDashboard(req.user) : await memberDashboard(req.user));
});
