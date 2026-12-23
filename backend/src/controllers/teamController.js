import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { Activity } from '../models/Activity.js';
import { AppError, ah } from '../utils/AppError.js';
import { todayStart, isId } from '../services/access.js';
import { decorateTasks } from '../services/taskView.js';
import { dailySeries } from '../services/stats.js';
import { STATUS_LABEL } from '../services/taskRules.js';
import { projectProgress } from '../services/taskRules.js';

/** Team analytics across every active project the manager owns. */
export const getTeam = ah(async (req, res) => {
  const projects = await Project.find({ owner: req.user._id, archived: false }).select('name members').lean();
  const memberIds = [...new Set(projects.flatMap((p) => p.members.map(String)))];
  const [users, tasks] = await Promise.all([
    User.find({ _id: { $in: memberIds } }).select('name avatar designation skills email').lean(),
    Task.find({ project: { $in: projects.map((p) => p._id) } }).select('assignee status dueDate estimatedHours').lean(),
  ]);
  const today = todayStart();
  const members = users.map((u) => {
    const mine = tasks.filter((t) => String(t.assignee) === String(u._id));
    const pending = mine.filter((t) => t.status !== 'completed');
    const completed = mine.length - pending.length;
    return {
      ...u,
      projects: projects.filter((p) => p.members.some((m) => String(m) === String(u._id))).map((p) => ({ _id: p._id, name: p.name })),
      assigned: mine.length, completed, pending: pending.length,
      overdue: pending.filter((t) => new Date(t.dueDate) < today).length,
      pendingHours: pending.reduce((s, t) => s + (t.estimatedHours || 0), 0),
      completionRate: projectProgress(mine.length, completed),
    };
  }).sort((a, b) => b.pending - a.pending);
  const withWork = members.filter((m) => m.assigned > 0);
  res.json({
    members,
    summary: {
      totalMembers: members.length,
      avgCompletion: withWork.length ? Math.round(withWork.reduce((s, m) => s + m.completionRate, 0) / withWork.length) : 0,
      mostLoaded: members[0] && members[0].pending ? { name: members[0].name, pending: members[0].pending } : null,
      overdueTotal: members.reduce((s, m) => s + m.overdue, 0),
    },
  });
});

/** Everything about one team member, limited to projects this manager owns. */
export const getTeamMember = ah(async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) throw new AppError(404, 'NOT_FOUND', 'Team member not found.');
  const projects = await Project.find({ owner: req.user._id, members: id }).select('name archived deadline').lean();
  if (!projects.length) throw new AppError(404, 'NOT_FOUND', 'This person is not on any of your projects.');
  const user = await User.findById(id).select('name email avatar designation bio skills createdAt').lean();
  const ids = projects.map((p) => p._id);
  const names = new Map(projects.map((p) => [String(p._id), p]));
  const live = new Set(projects.filter((p) => !p.archived).map((p) => String(p._id)));

  const raw = await Task.find({ assignee: id, project: { $in: ids } }).populate('assignee', 'name avatar').lean();
  const all = await decorateTasks(raw, req.user);
  const active = all.filter((t) => live.has(String(t.project)));
  const pending = active.filter((t) => t.status !== 'completed');
  const completed = active.length - pending.length;
  const today = todayStart();
  const to = new Date(), from = new Date(); from.setDate(from.getDate() - 13);

  const slim = (t) => ({
    _id: t._id, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate, blocked: t.blocked, overdue: t.overdue && live.has(String(t.project)),
    estimatedHours: t.estimatedHours, subtaskProgress: t.subtaskProgress, project: { _id: t.project, name: names.get(String(t.project)).name, archived: names.get(String(t.project)).archived },
  });
  const order = { in_progress: 0, in_review: 1, todo: 2, completed: 3 };
  const tasks = all.map(slim).sort((a, b) => order[a.status] - order[b.status] || new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 80);

  const activity = await Activity.find({ actor: id, project: { $in: ids } }).sort('-createdAt').limit(10)
    .populate('actor', 'name avatar role').populate('project', 'name').populate('task', 'title').lean();

  res.json({
    user,
    stats: {
      assigned: active.length, completed, pending: pending.length,
      overdue: pending.filter((t) => new Date(t.dueDate) < today).length, blocked: pending.filter((t) => t.blocked).length,
      pendingHours: pending.reduce((s, t) => s + (t.estimatedHours || 0), 0), completionRate: active.length ? Math.round((completed / active.length) * 100) : 0,
    },
    statusDistribution: ['todo', 'in_progress', 'in_review', 'completed'].map((s) => ({ status: s, label: STATUS_LABEL[s], count: active.filter((t) => t.status === s).length })),
    completionTrend: dailySeries(active.filter((t) => t.completedAt && new Date(t.completedAt) >= from).map((t) => t.completedAt), from, to),
    projects: projects.map((p) => {
      const mine = all.filter((t) => String(t.project) === String(p._id));
      const done = mine.filter((t) => t.status === 'completed').length;
      return { _id: p._id, name: p.name, archived: p.archived, deadline: p.deadline, assigned: mine.length, completed: done, pending: mine.length - done };
    }),
    tasks, activity,
  });
});
