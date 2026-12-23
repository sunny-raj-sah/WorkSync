import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { ah } from '../utils/AppError.js';
import { projectStatsMap, deriveProject } from '../services/stats.js';
import { todayStart } from '../services/access.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Registered team members, for the manager's "add members" picker. */
export const listMembers = ah(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 60);
  const filter = { role: 'member' };
  if (q) filter.$or = [{ name: new RegExp(esc(q), 'i') }, { designation: new RegExp(esc(q), 'i') }];
  const users = await User.find(filter).select('name avatar designation skills').sort('name').limit(50).lean();
  res.json({ users });
});

export const updateProfile = ah(async (req, res) => {
  Object.assign(req.user, req.body);
  await req.user.save();
  res.json({ user: req.user });
});

export const updateAvatar = ah(async (req, res) => {
  req.user.avatar = req.body.avatar;
  await req.user.save();
  res.json({ user: req.user });
});

export const myProfile = ah(async (req, res) => {
  const u = req.user;
  const isManager = u.role === 'manager';
  const projects = await Project.find(isManager ? { owner: u._id } : { members: u._id })
    .populate('owner', 'name avatar').select('name status archived deadline owner members').lean();
  const statsMap = await projectStatsMap(projects.map((p) => p._id));
  const list = projects.map((p) => {
    const d = deriveProject(p, statsMap.get(String(p._id)));
    return { _id: d._id, name: d.name, status: d.status, progress: d.progress, owner: d.owner, deadline: d.deadline };
  });

  const activeIds = projects.filter((p) => !p.archived).map((p) => p._id);
  const today = todayStart();
  const base = { project: { $in: activeIds } };
  const scope = isManager ? base : { ...base, assignee: u._id };
  const [total, completed, overdue] = await Promise.all([
    Task.countDocuments(scope),
    Task.countDocuments({ ...scope, status: 'completed' }),
    Task.countDocuments({ ...scope, status: { $ne: 'completed' }, dueDate: { $lt: today } }),
  ]);
  const stats = isManager
    ? { projects: projects.length, tasks: total, completed, overdue }
    : { projects: projects.length, assigned: total, completed, pending: total - completed, overdue };
  res.json({ user: u, projects: list, stats });
});
