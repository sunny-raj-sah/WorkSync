import { Activity } from '../models/Activity.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { ah } from '../utils/AppError.js';
import { isId } from '../services/access.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const GROUPS = {
  task: ['task_created', 'task_updated', 'task_deleted', 'assignment_changed', 'subtask_changed'],
  status: ['status_changed'],
  comment: ['comment_added'],
  member: ['member_added', 'member_removed'],
  project: ['project_created', 'project_updated', 'project_archived', 'project_restored'],
};

/** Activity across every project the user can access, with search, filters and paging. */
export const listActivity = ah(async (req, res) => {
  const isManager = req.user.role === 'manager';
  const projects = await Project.find(isManager ? { owner: req.user._id } : { members: req.user._id }).select('name').lean();
  const ids = projects.map((p) => p._id);
  const { q, project, actor, type, from, to, sort = 'newest' } = req.query;
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 20, 50);

  const filter = { project: { $in: ids } };
  if (project && isId(project)) filter.project = projects.some((p) => String(p._id) === project) ? project : { $in: [] };
  if (actor && isId(actor)) filter.actor = actor;
  if (GROUPS[type]) filter.type = { $in: GROUPS[type] };
  if (q) filter.message = new RegExp(esc(String(q).slice(0, 80)), 'i');
  const start = from ? new Date(from) : null;
  const end = to ? new Date(new Date(to).getTime() + 86400000 - 1) : null;
  if ((start && !isNaN(start)) || (end && !isNaN(end))) {
    filter.createdAt = {};
    if (start && !isNaN(start)) filter.createdAt.$gte = start;
    if (end && !isNaN(end)) filter.createdAt.$lte = end;
  }

  const [total, items, actorIds] = await Promise.all([
    Activity.countDocuments(filter),
    Activity.find(filter).sort({ createdAt: sort === 'oldest' ? 1 : -1 }).skip((page - 1) * limit).limit(limit)
      .populate('actor', 'name avatar role').populate('project', 'name').populate('task', 'title').lean(),
    Activity.distinct('actor', { project: { $in: ids } }),
  ]);
  const actors = await User.find({ _id: { $in: actorIds } }).select('name').sort('name').lean();
  res.json({ activity: items, total, page, pages: Math.max(Math.ceil(total / limit), 1), projects: projects.map((p) => ({ _id: p._id, name: p.name })), actors });
});
