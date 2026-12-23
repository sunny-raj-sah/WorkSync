// Synthetic demo data. Run: npm run seed   (wipes the configured database!)
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { User } from './models/User.js';
import { Project } from './models/Project.js';
import { Task } from './models/Task.js';
import { Comment } from './models/Comment.js';
import { Activity } from './models/Activity.js';
import { Notification } from './models/Notification.js';

const PASSWORD = 'Password@123';
const day = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

await mongoose.connect(env.mongoUri);
await Promise.all([User, Project, Task, Comment, Activity, Notification].map((m) => m.deleteMany({})));

const mk = (name, email, role, designation, skills, bio) => User.create({ name, email, password: PASSWORD, role, designation, skills, bio });
const [arjun, ananya] = await Promise.all([
  mk('Arjun Mehta', 'manager@worksync.dev', 'manager', 'Engineering Manager', ['Planning', 'Delivery', 'Mentoring'], 'Runs delivery for the web platform team.'),
  mk('Ananya Verma', 'manager2@worksync.dev', 'manager', 'Product Manager', ['Roadmapping', 'Analytics'], 'Owns the CRM and analytics roadmap.'),
]);
const m = {};
for (const [key, name, des, skills] of [
  ['rahul', 'Rahul Verma', 'Full-stack Developer', ['Node.js', 'React', 'MongoDB']],
  ['priya', 'Priya Singh', 'Frontend Developer', ['React', 'CSS', 'Accessibility']],
  ['vikram', 'Vikram Rao', 'Backend Developer', ['Express', 'PostgreSQL', 'Docker']],
  ['sneha', 'Sneha Kapoor', 'QA Engineer', ['Cypress', 'Testing', 'Automation']],
  ['karan', 'Karan Patel', 'UI/UX Designer', ['Figma', 'Research']],
  ['meera', 'Meera Nair', 'DevOps Engineer', ['AWS', 'CI/CD', 'Terraform']],
]) m[key] = await mk(name, `${key}@worksync.dev`, 'member', des, skills, `Synthetic demo profile for ${name}.`);

// task template: [title, description, assignee, priority, status, dueOffsetDays, hours, depsByIndex, subtasks[[title,done]], completedDaysAgo]
async function buildProject(owner, info, members, templates) {
  const project = await Project.create({ ...info, owner: owner._id, members: members.map((u) => u._id) });
  await Activity.create({ project: project._id, actor: owner._id, type: 'project_created', message: `created project "${project.name}"`, createdAt: ago(40) });
  const created = [];
  for (const [i, t] of templates.entries()) {
    const [title, description, who, priority, status, due, hours, deps = [], subs = [], doneAgo] = t;
    const createdAt = ago(35 - i);
    const task = await Task.create({
      project: project._id, title, description, assignee: who._id, priority, status, dueDate: day(due), estimatedHours: hours,
      dependencies: deps.map((d) => created[d]._id), subtasks: subs.map(([s, c]) => ({ title: s, completed: c })),
      completedAt: status === 'completed' ? ago(doneAgo ?? 3) : null, createdBy: owner._id, createdAt,
    });
    created.push(task);
    await Activity.create({ project: project._id, task: task._id, actor: owner._id, type: 'task_created', message: `created task "${title}" and assigned it to ${who.name}`, createdAt });
    if (status === 'completed') await Activity.create({ project: project._id, task: task._id, actor: owner._id, type: 'status_changed', message: `moved "${title}" from In Review to Completed`, createdAt: ago(doneAgo ?? 3) });
    if (status === 'in_progress') await Activity.create({ project: project._id, task: task._id, actor: who._id, type: 'status_changed', message: `moved "${title}" from To Do to In Progress`, createdAt: ago(2) });
  }
  return { project, tasks: created };
}

const web = await buildProject(arjun, {
  name: 'Website Redesign', description: 'Redesign the company website with a modern UI, better performance and improved accessibility.',
  startDate: day(-40), deadline: day(21), priority: 'high',
}, [m.rahul, m.priya, m.karan, m.sneha], [
  ['Audit current site', 'Review analytics, Lighthouse scores and accessibility issues.', m.karan, 'medium', 'completed', -30, 8, [], [['Run Lighthouse', true], ['List a11y issues', true]], 28],
  ['Design system tokens', 'Define colour, type and spacing tokens in Figma.', m.karan, 'high', 'completed', -24, 12, [0], [], 22],
  ['Build component library', 'Reusable buttons, inputs, cards and navigation.', m.priya, 'high', 'completed', -14, 24, [1], [['Buttons', true], ['Form fields', true]], 12],
  ['Implement home page', 'Responsive home page using the new components.', m.priya, 'high', 'in_review', -2, 16, [2], [['Hero section', true], ['Feature grid', true]]],
  ['Set up image optimisation', 'Serve responsive, lazy-loaded images with modern formats.', m.rahul, 'medium', 'in_progress', 3, 10, [2], [['Choose CDN', true], ['Write build step', false]]],
  ['Accessibility pass', 'Keyboard navigation, focus states and contrast fixes.', m.priya, 'urgent', 'in_progress', -3, 14, [2], [['Keyboard audit', false], ['Contrast fixes', false]]],
  ['Cross-browser testing', 'Test on latest Chrome, Firefox, Safari and Edge.', m.sneha, 'medium', 'todo', 10, 12, [3, 4]],
  ['Launch checklist', 'Redirects, analytics events and rollback plan.', m.rahul, 'low', 'todo', 18, 6, [5, 6]],
]);
await Comment.create([
  { task: web.tasks[3]._id, project: web.project._id, user: m.priya._id, text: 'Home page is ready for review. Lighthouse performance is looking healthy.', createdAt: ago(1) },
  { task: web.tasks[3]._id, project: web.project._id, user: arjun._id, text: 'Thanks Priya, reviewing this afternoon.', createdAt: ago(1) },
]);

await buildProject(arjun, {
  name: 'Mobile App v2', description: 'Build and launch the v2.0 mobile app with new features, performance improvements and bug fixes.',
  startDate: day(-60), deadline: day(-5), priority: 'urgent',
}, [m.rahul, m.vikram, m.meera, m.sneha], [
  ['API contract', 'Agree REST endpoints and error format for v2.', m.vikram, 'high', 'completed', -50, 8, [], [], 45],
  ['Authentication endpoints', 'Login, refresh token and logout.', m.vikram, 'high', 'completed', -40, 16, [0], [], 36],
  ['Offline sync engine', 'Queue writes offline and replay with conflict handling.', m.rahul, 'urgent', 'in_progress', -10, 40, [1], [['Design queue', true], ['Conflict policy', false], ['Retry logic', false]]],
  ['Push notifications', 'Integrate push provider and notification preferences.', m.rahul, 'high', 'todo', -6, 18, [1]],
  ['CI pipeline for builds', 'Automated signed builds for iOS and Android.', m.meera, 'medium', 'in_review', -4, 14, [], [['Android build', true], ['iOS build', true]]],
  ['Regression test suite', 'Automated regression tests across core flows.', m.sneha, 'high', 'todo', 4, 20, [2]],
  ['Store release', 'Submit to app stores and monitor crash rate.', m.meera, 'high', 'todo', 8, 6, [3, 4, 5]],
]);

await buildProject(ananya, {
  name: 'CRM System', description: 'Develop a customer relationship management system for the sales and support teams.',
  startDate: day(-30), deadline: day(45), priority: 'medium',
}, [m.vikram, m.priya, m.rahul], [
  ['Data model', 'Contacts, accounts and deals schema.', m.vikram, 'high', 'completed', -20, 10, [], [], 18],
  ['Contact list UI', 'Searchable, sortable contact table.', m.priya, 'medium', 'completed', -10, 14, [0], [], 8],
  ['Deal pipeline board', 'Drag-and-drop pipeline stages.', m.rahul, 'high', 'in_progress', 12, 22, [0, 1], [['Stage model', true], ['Board UI', false]]],
  ['Email integration', 'Sync emails to contact timelines.', m.vikram, 'medium', 'todo', 25, 20, [0]],
]);

await buildProject(arjun, {
  name: 'Marketing Campaign', description: 'Set up an automated marketing workflow for campaigns, leads and performance tracking.',
  startDate: day(-50), deadline: day(-10), priority: 'medium',
}, [m.karan, m.rahul], [
  ['Campaign brief', 'Goals, audience and channels.', m.karan, 'medium', 'completed', -40, 6, [], [], 30],
  ['Landing page', 'Conversion-focused landing page.', m.rahul, 'high', 'completed', -25, 12, [0], [], 20],
]);

const mins = (n) => new Date(Date.now() - n * 60000);
await Notification.create([
  { user: arjun._id, actor: m.priya._id, type: 'status_changed', message: 'Priya Singh submitted "Implement home page" for review', link: `/tasks/${web.tasks[3]._id}`, project: web.project._id, task: web.tasks[3]._id, createdAt: mins(12) },
  { user: arjun._id, actor: m.priya._id, type: 'comment_added', message: 'Priya Singh commented on "Implement home page"', link: `/tasks/${web.tasks[3]._id}`, project: web.project._id, task: web.tasks[3]._id, createdAt: mins(14) },
  { user: m.rahul._id, actor: arjun._id, type: 'task_assigned', message: 'Arjun Mehta assigned you "Set up image optimisation"', link: `/tasks/${web.tasks[4]._id}`, project: web.project._id, task: web.tasks[4]._id, createdAt: mins(90) },
  { user: m.rahul._id, actor: arjun._id, type: 'member_added', message: 'Arjun Mehta added you to "Website Redesign"', link: `/projects/${web.project._id}`, project: web.project._id, createdAt: mins(300), read: true },
]);

console.log('Seeded. Demo logins (password Password@123):');
console.log('  manager@worksync.dev, manager2@worksync.dev');
console.log('  rahul@worksync.dev, priya@worksync.dev, vikram@worksync.dev, sneha@worksync.dev, karan@worksync.dev, meera@worksync.dev');
await mongoose.disconnect();
