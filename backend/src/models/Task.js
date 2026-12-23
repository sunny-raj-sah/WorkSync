import mongoose from 'mongoose';
import { PRIORITIES } from './Project.js';

export const STATUSES = ['todo', 'in_progress', 'in_review', 'completed'];

const subtaskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  completed: { type: Boolean, default: false },
});

const taskSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, default: '', trim: true, maxlength: 3000 },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    status: { type: String, enum: STATUSES, default: 'todo', index: true },
    dueDate: { type: Date, required: true },
    estimatedHours: { type: Number, default: 0, min: 0, max: 1000 },
    subtasks: [subtaskSchema],
    dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
    completedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Task = mongoose.model('Task', taskSchema);
