import { Comment } from '../models/Comment.js';
import { AppError, ah } from '../utils/AppError.js';
import { getTaskFor, getProjectFor, assertWritable, isId } from '../services/access.js';
import { logActivity } from '../services/activity.js';
import { notify } from '../services/notifier.js';

const shape = (c) => c.populate('user', 'name avatar role');

export const listComments = ah(async (req, res) => {
  const { task } = await getTaskFor(req.user, req.params.id);
  const comments = await Comment.find({ task: task._id }).sort('createdAt').populate('user', 'name avatar role').lean();
  res.json({ comments });
});

export const addComment = ah(async (req, res) => {
  const { task, project } = await getTaskFor(req.user, req.params.id);
  assertWritable(project);
  const comment = await Comment.create({ task: task._id, project: project._id, user: req.user._id, text: req.body.text });
  await logActivity({ project, task, actor: req.user, type: 'comment_added', message: `commented on "${task.title}"` });
  await notify({ users: [task.assignee, project.owner], actor: req.user, type: 'comment_added', message: `${req.user.name} commented on "${task.title}"`, link: `/tasks/${task._id}`, project, task });
  res.status(201).json({ comment: await shape(comment) });
});

async function ownComment(req) {
  if (!isId(req.params.id)) throw new AppError(404, 'NOT_FOUND', 'Comment not found.');
  const comment = await Comment.findById(req.params.id);
  if (!comment) throw new AppError(404, 'NOT_FOUND', 'Comment not found.');
  const { project } = await getProjectFor(req.user, comment.project);
  assertWritable(project);
  if (!comment.user.equals(req.user._id)) throw new AppError(403, 'FORBIDDEN', 'You can only change your own comments.');
  return comment;
}

export const editComment = ah(async (req, res) => {
  const comment = await ownComment(req);
  comment.text = req.body.text;
  comment.editedAt = new Date();
  await comment.save();
  res.json({ comment: await shape(comment) });
});

export const deleteComment = ah(async (req, res) => {
  const comment = await ownComment(req);
  await comment.deleteOne();
  res.json({ ok: true });
});
