import { Activity } from '../models/Activity.js';

export const logActivity = ({ project, task, actor, type, message }) =>
  Activity.create({ project: project._id || project, task: task?._id || task, actor: actor._id || actor, type, message });
