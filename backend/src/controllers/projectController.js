import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { Activity } from '../models/Activity.js';
import { AppError, ah } from '../utils/AppError.js';
import { getProjectFor, assertWritable, todayStart, isId } from '../services/access.js';
import { projectStatsMap, deriveProject } from '../services/stats.js';
import { decorateTasks } from '../services/taskView.js';
import { logActivity } from '../services/activity.js';
import { notify } from '../services/notifier.js';
import { assertNotPast, sameDay } from '../services/dates.js';
import { projectProgress } from '../services/taskRules.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SORTERS = {
  deadline_asc: (a, b) => new Date(a.deadline) - new Date(b.deadline),
  deadline_desc: (a, b) => new Date(b.deadline) - new Date(a.deadline),
  name_asc: (a, b) => a.name.localeCompare(b.name),
  progress_desc: (a, b) => b.progress - a.progress,
  progress_asc: (a, b) => a.progress - b.progress,
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
};

const populateProject = (q) =>
  q.populate('owner', 'name avatar designation').populate('members', 'name avatar designation email');

async function assertMembersValid(memberIds) {
  if (!memberIds.length) return;
  const count = await User.countDocuments({ _id: { $in: memberIds }, role: 'member' });
  if (count !== memberIds.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some selected users are not registered team members.', { members: 'Some selected users are not registered team members' });
  }
}

export const listProjects = ah(async (req, res) => {
  const { q, status, manager, deadline, sort = 'deadline_asc' } = req.query;
  const scope = req.user.role === 'manager' ? { owner: req.user._id } : { members: req.user._id };
  const filter = { ...scope };
  if (q) {
    const rx = new RegExp(esc(String(q).slice(0, 80)), 'i');
    filter.$or = [{ name: rx }, { description: rx }];
  }
  if (manager && isId(manager)) {
    // A manager's scope is already "projects I own": the filter may only narrow it, never widen it.
    if (req.user.role === 'manager') { if (manager !== String(req.user._id)) filter._id = { $in: [] }; }
    else filter.owner = manager;
  }

  const [raw, everything] = await Promise.all([
    populateProject(Project.find(filter)).lean(),
    Project.find(scope).populate('owner', 'name').select('owner').lean(),
  ]);
  const statsMap = await projectStatsMap(raw.map((p) => p._id));
  let projects = raw.map((p) => deriveProject(p, statsMap.get(String(p._id))));
  if (['Active', 'Completed', 'Archived'].includes(status)) projects = projects.filter((p) => p.status === status);
  if (['overdue', 'week', 'month'].includes(deadline)) {
    const today = todayStart();
    const limit = new Date(today); limit.setDate(limit.getDate() + (deadline === 'week' ? 7 : 30));
    projects = projects.filter((p) => {
      const d = new Date(p.deadline);
      if (deadline === 'overdue') return p.status === 'Active' && d < today;
      return p.status !== 'Archived' && d >= today && d <= limit;
    });
  }
  projects.sort(SORTERS[sort] || SORTERS.deadline_asc);

  const managers = [...new Map(everything.map((p) => [String(p.owner._id), { _id: p.owner._id, name: p.owner.name }])).values()];
  res.json({ projects, total: everything.length, managers });
});

export const createProject = ah(async (req, res) => {
  assertNotPast(req.body.startDate, 'startDate', 'Start date');
  assertNotPast(req.body.deadline, 'deadline', 'Deadline');
  await assertMembersValid(req.body.members);
  const project = await Project.create({ ...req.body, owner: req.user._id });
  await logActivity({ project, actor: req.user, type: 'project_created', message: `created project "${project.name}"` });
  res.status(201).json({ project });
});

export const getProject = ah(async (req, res) => {
  const { project } = await getProjectFor(req.user, req.params.id);
  const full = await populateProject(Project.findById(project._id)).lean();
  const statsMap = await projectStatsMap([project._id]);
  const derived = deriveProject(full, statsMap.get(String(project._id)));

  const tasks = await Task.find({ project: project._id }).select('status dueDate dependencies title assignee priority subtasks').lean();
  const decorated = await decorateTasks(tasks, req.user, { archived: project.archived });
  const byStatus = { todo: 0, in_progress: 0, in_review: 0, completed: 0 };
  decorated.forEach((t) => { byStatus[t.status] += 1; });
  const today = todayStart();
  const upcoming = decorated
    .filter((t) => t.status !== 'completed' && new Date(t.dueDate) >= today)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 5)
    .map((t) => ({ _id: t._id, title: t.title, dueDate: t.dueDate, priority: t.priority, status: t.status }));

  res.json({
    project: derived,
    stats: { byStatus, total: derived.totalTasks, completed: derived.completedTasks, overdue: derived.overdueTasks, blocked: decorated.filter((t) => t.blocked).length },
    upcoming,
    isOwner: project.owner.equals(req.user._id),
  });
});

export const updateProject = ah(async (req, res) => {
  const { project } = await getProjectFor(req.user, req.params.id);
  assertWritable(project);
  if (!sameDay(req.body.startDate, project.startDate)) assertNotPast(req.body.startDate, 'startDate', 'Start date');
  if (!sameDay(req.body.deadline, project.deadline)) assertNotPast(req.body.deadline, 'deadline', 'Deadline');
  await assertMembersValid(req.body.members);

  const newIds = req.body.members.map(String);
  const removed = project.members.filter((m) => !newIds.includes(String(m)));
  if (removed.length) {
    const blockers = await Task.aggregate([
      { $match: { project: project._id, assignee: { $in: removed }, status: { $ne: 'completed' } } },
      { $group: { _id: '$assignee', count: { $sum: 1 } } },
    ]);
    if (blockers.length) {
      const users = await User.find({ _id: { $in: blockers.map((b) => b._id) } }).select('name').lean();
      const names = blockers.map((b) => `${users.find((u) => u._id.equals(b._id))?.name} (${b.count} open task${b.count > 1 ? 's' : ''})`);
      throw new AppError(409, 'MEMBER_HAS_TASKS', `Reassign tasks before removing: ${names.join(', ')}.`, { members: `Reassign tasks before removing: ${names.join(', ')}.` });
    }
  }
  const added = newIds.filter((id) => !project.members.some((m) => String(m) === id));
  Object.assign(project, req.body);
  await project.save();

  const people = await User.find({ _id: { $in: [...added, ...removed] } }).select('name').lean();
  const nameOf = (id) => people.find((p) => String(p._id) === String(id))?.name || 'a member';
  await logActivity({ project, actor: req.user, type: 'project_updated', message: `updated project details` });
  for (const id of added) await logActivity({ project, actor: req.user, type: 'member_added', message: `added ${nameOf(id)} to the project` });
  for (const id of removed) await logActivity({ project, actor: req.user, type: 'member_removed', message: `removed ${nameOf(id)} from the project` });
  await notify({ users: added, actor: req.user, type: 'member_added', message: `${req.user.name} added you to "${project.name}"`, link: `/projects/${project._id}`, project });
  await notify({ users: removed, actor: req.user, type: 'member_removed', message: `You were removed from "${project.name}"`, link: '/projects', project });
  res.json({ project });
});

export const archiveProject = ah(async (req, res) => {
  const { project } = await getProjectFor(req.user, req.params.id);
  assertWritable(project);
  project.archived = true;
  project.archivedAt = new Date();
  await project.save();
  await logActivity({ project, actor: req.user, type: 'project_archived', message: 'archived the project' });
  await notify({ users: project.members, actor: req.user, type: 'project_archived', message: `"${project.name}" was archived and is now read-only`, link: `/projects/${project._id}`, project });
  res.json({ project });
});

export const projectMembers = ah(async (req, res) => {
  const { project } = await getProjectFor(req.user, req.params.id);
  const users = await User.find({ _id: { $in: project.members } }).select('name avatar designation email skills').lean();
  const today = todayStart();
  const [byStatus, late] = await Promise.all([
    Task.aggregate([{ $match: { project: project._id } }, { $group: { _id: { a: '$assignee', s: '$status' }, n: { $sum: 1 }, hours: { $sum: '$estimatedHours' } } }]),
    Task.aggregate([{ $match: { project: project._id, status: { $ne: 'completed' }, dueDate: { $lt: today } } }, { $group: { _id: '$assignee', n: { $sum: 1 } } }]),
  ]);
  const map = new Map();
  for (const r of byStatus) {
    const k = String(r._id.a);
    const e = map.get(k) || { assigned: 0, completed: 0, overdue: 0, pendingHours: 0 };
    e.assigned += r.n;
    if (r._id.s === 'completed') e.completed += r.n; else e.pendingHours += r.hours;
    map.set(k, e);
  }
  for (const r of late) { const e = map.get(String(r._id)); if (e) e.overdue = r.n; }
  const members = users.map((u) => {
    const r = map.get(String(u._id)) || { assigned: 0, completed: 0, overdue: 0, pendingHours: 0 };
    return { ...u, assigned: r.assigned, completed: r.completed, pending: r.assigned - r.completed, overdue: r.overdue,
      pendingHours: r.pendingHours, completionRate: projectProgress(r.assigned, r.completed) };
  });
  res.json({ members });
});

export const projectActivity = ah(async (req, res) => {
  const { project } = await getProjectFor(req.user, req.params.id);
  const limit = Math.min(Number(req.query.limit) || 30, 200);
  const [items, total] = await Promise.all([
    Activity.find({ project: project._id }).sort('-createdAt').limit(limit)
      .populate('actor', 'name avatar role').populate('task', 'title').lean(),
    Activity.countDocuments({ project: project._id }),
  ]);
  res.json({ activity: items, total, hasMore: total > items.length });
});

export const unarchiveProject = ah(async (req, res) => {
  const { project } = await getProjectFor(req.user, req.params.id);
  if (!project.archived) throw new AppError(409, 'NOT_ARCHIVED', 'This project is not archived.');
  project.archived = false;
  project.archivedAt = undefined;
  await project.save();
  await logActivity({ project, actor: req.user, type: 'project_restored', message: 'restored the project from the archive' });
  await notify({ users: project.members, actor: req.user, type: 'project_restored', message: `"${project.name}" was restored and is active again`, link: `/projects/${project._id}`, project });
  res.json({ project });
});

export const addMembers = ah(async (req, res) => {
  const { project } = await getProjectFor(req.user, req.params.id);
  assertWritable(project);
  const ids = req.body.userIds;
  const dupes = ids.filter((id) => project.members.some((m) => String(m) === id));
  if (dupes.length) throw new AppError(409, 'DUPLICATE_MEMBER', 'Some selected people are already on this project.', { userIds: 'Some selected people are already on this project' });
  await assertMembersValid(ids);
  project.members.push(...ids);
  await project.save();
  const people = await User.find({ _id: { $in: ids } }).select('name').lean();
  for (const p of people) await logActivity({ project, actor: req.user, type: 'member_added', message: `added ${p.name} to the project` });
  await notify({ users: ids, actor: req.user, type: 'member_added', message: `${req.user.name} added you to "${project.name}"`, link: `/projects/${project._id}`, project });
  res.status(201).json({ ok: true });
});

export const removeMember = ah(async (req, res) => {
  const { project } = await getProjectFor(req.user, req.params.id);
  assertWritable(project);
  const { userId } = req.params;
  if (!isId(userId) || !project.members.some((m) => String(m) === userId)) throw new AppError(404, 'NOT_FOUND', 'That person is not on this project.');
  const open = await Task.find({ project: project._id, assignee: userId, status: { $ne: 'completed' } }).select('title status').lean();
  const user = await User.findById(userId).select('name').lean();
  if (open.length) {
    const message = `${user.name} still has ${open.length} open task${open.length > 1 ? 's' : ''}. Reassign them before removing this member.`;
    throw new AppError(409, 'MEMBER_HAS_TASKS', message, { members: message, tasks: open.map((t) => ({ _id: t._id, title: t.title, status: t.status })) });
  }
  project.members = project.members.filter((m) => String(m) !== userId);
  await project.save();
  await logActivity({ project, actor: req.user, type: 'member_removed', message: `removed ${user.name} from the project` });
  await notify({ users: userId, actor: req.user, type: 'member_removed', message: `You were removed from "${project.name}"`, link: '/projects', project });
  res.json({ ok: true });
});
