import { z } from 'zod';
import mongoose from 'mongoose';

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
const dateField = (label) =>
  z.coerce.date({ errorMap: () => ({ message: `${label} is required` }) });
const priority = z.enum(['low', 'medium', 'high', 'urgent'], { errorMap: () => ({ message: 'Choose a priority' }) });
const trimmed = (label, max) =>
  z.string({ required_error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} is too long (max ${max})`);

export const registerSchema = z.object({
  name: trimmed('Name', 80).min(2, 'Name must be at least 2 characters'),
  email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Enter a valid email'),
  password: z.string({ required_error: 'Password is required' }).min(8, 'Password must be at least 8 characters').max(100)
    .regex(/[A-Za-z]/, 'Password must include a letter').regex(/\d/, 'Password must include a number'),
  role: z.enum(['manager', 'member'], { errorMap: () => ({ message: 'Choose a role' }) }),
  designation: z.string().trim().max(80).optional(),
});

export const loginSchema = z.object({
  email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Enter a valid email'),
  password: z.string({ required_error: 'Password is required' }).min(1, 'Password is required'),
});

const avatarUrl = z.string().trim().max(500, 'Image URL is too long')
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'Enter a valid image URL starting with http:// or https://');
export const avatarSchema = z.object({ avatar: avatarUrl });

export const profileSchema = z.object({
  name: trimmed('Name', 80).min(2, 'Name must be at least 2 characters'),
  bio: z.string().trim().max(500, 'Bio is too long (max 500)').default(''),
  designation: z.string().trim().max(80).default(''),
  skills: z.array(z.string().trim().min(1).max(30)).max(20, 'Up to 20 skills').default([]),
});

export const projectSchema = z
  .object({
    name: trimmed('Project name', 100).min(3, 'Project name must be at least 3 characters'),
    description: trimmed('Description', 1000).min(10, 'Description must be at least 10 characters'),
    startDate: dateField('Start date'),
    deadline: dateField('Deadline'),
    priority,
    members: z.array(objectId).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.deadline < v.startDate) ctx.addIssue({ code: 'custom', path: ['deadline'], message: 'Deadline cannot be earlier than the start date' });
    if (new Set(v.members).size !== v.members.length) ctx.addIssue({ code: 'custom', path: ['members'], message: 'A team member cannot be added more than once' });
  });

export const taskCreateSchema = z.object({
  title: trimmed('Title', 150).min(3, 'Title must be at least 3 characters'),
  description: z.string().trim().max(3000).default(''),
  assignee: objectId,
  priority,
  dueDate: dateField('Due date'),
  estimatedHours: z.coerce.number({ invalid_type_error: 'Enter a number' }).min(0, 'Cannot be negative').max(1000).default(0),
  dependencies: z.array(objectId).default([]),
});
export const taskUpdateSchema = taskCreateSchema.partial();

export const statusSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'in_review', 'completed']),
  comment: z.string().trim().max(1000).optional(),
});

export const subtaskSchema = z.object({ title: trimmed('Subtask title', 200) });
export const subtaskPatchSchema = z
  .object({ title: trimmed('Subtask title', 200).optional(), completed: z.boolean().optional() })
  .refine((v) => v.title !== undefined || v.completed !== undefined, 'Nothing to update');
export const subtaskBulkSchema = z.object({ titles: z.array(trimmed('Subtask title', 200)).min(1, 'Select at least one subtask').max(15) });

export const memberAddSchema = z.object({
  userIds: z.array(objectId).min(1, 'Select at least one member'),
}).superRefine((v, ctx) => {
  if (new Set(v.userIds).size !== v.userIds.length) ctx.addIssue({ code: 'custom', path: ['userIds'], message: 'A team member cannot be added more than once' });
});

export const commentSchema = z.object({ text: trimmed('Comment', 1000) });

export const insightSchema = z.object({
  question: trimmed('Question', 500),
  projectId: objectId.optional().nullable(),
});

// Validates the LLM's JSON before it ever reaches the UI.
const strList = (min, max, len) =>
  z.array(z.string().trim().min(1).max(len)).min(min).max(max);
export const aiPlanSchema = z.object({
  plan: strList(1, 10, 300),
  subtasks: strList(1, 10, 120),
  challenges: strList(0, 6, 300),
  testing: strList(0, 8, 300),
});
