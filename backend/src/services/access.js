import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { AppError } from '../utils/AppError.js';

export const isId = (id) => mongoose.isValidObjectId(id);

/** Resource-level authorisation: managers must own the project, members must belong to it. */
export async function getProjectFor(user, projectId) {
  if (!isId(projectId)) throw new AppError(404, 'NOT_FOUND', 'Project not found.');
  const project = await Project.findById(projectId);
  if (!project) throw new AppError(404, 'NOT_FOUND', 'Project not found.');
  const isOwner = project.owner.equals(user._id);
  const isMember = project.members.some((m) => m.equals(user._id));
  const allowed = user.role === 'manager' ? isOwner : isMember;
  if (!allowed) throw new AppError(403, 'FORBIDDEN', 'You do not have access to this project.');
  return { project, isOwner, isMember };
}

export function assertWritable(project) {
  if (project.archived) throw new AppError(409, 'PROJECT_ARCHIVED', 'This project is archived and read-only.');
}

export async function getTaskFor(user, taskId) {
  if (!isId(taskId)) throw new AppError(404, 'NOT_FOUND', 'Task not found.');
  const task = await Task.findById(taskId);
  if (!task) throw new AppError(404, 'NOT_FOUND', 'Task not found.');
  const { project } = await getProjectFor(user, task.project);
  return { task, project };
}

export const todayStart = () => {
  const d = new Date(); d.setHours(0, 0, 0, 0); return d;
};
