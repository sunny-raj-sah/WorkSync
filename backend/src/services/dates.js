import { AppError } from '../utils/AppError.js';

export const dayStart = (d) => { const x = new Date(d); x.setUTCHours(0, 0, 0, 0); return x; };
export const sameDay = (a, b) => dayStart(a).getTime() === dayStart(b).getTime();
// One day of grace so users in time zones ahead of the server are not rejected near midnight.
const earliestAllowed = () => new Date(dayStart(Date.now()).getTime() - 86400000);
const bad = (field, message) => new AppError(400, 'VALIDATION_ERROR', message, { [field]: message });

export function assertNotPast(date, field, label) {
  if (dayStart(date) < earliestAllowed()) throw bad(field, `${label} cannot be in the past`);
}

export function assertDueInProject(project, due) {
  if (dayStart(due) < dayStart(project.startDate)) throw bad('dueDate', 'Due date cannot be before the project start date');
  if (dayStart(due) > dayStart(project.deadline)) throw bad('dueDate', 'Due date cannot be after the project deadline');
}
