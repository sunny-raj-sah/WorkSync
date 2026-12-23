import test from 'node:test';
import assert from 'node:assert/strict';
import { createsCycle, allowedTransitions, isBackward, projectProgress, projectStatus, subtaskProgress } from '../src/services/taskRules.js';
import { riskOf } from '../src/controllers/insightsController.js';
import { assertNotPast, assertDueInProject } from '../src/services/dates.js';

const map = (o) => new Map(Object.entries(o));
const day = (n) => new Date(Date.now() + n * 86400000);

test('detects direct and indirect dependency cycles', () => {
  assert.equal(createsCycle('A', map({ A: ['A'] })), true);
  assert.equal(createsCycle('A', map({ A: ['B'], B: ['C'], C: ['A'] })), true);
  assert.equal(createsCycle('C', map({ C: ['B'], B: ['A'], A: [] })), false);
});

test('status transitions respect roles', () => {
  assert.deepEqual(allowedTransitions({ status: 'todo', role: 'member', isAssignee: true }), ['in_progress']);
  assert.deepEqual(allowedTransitions({ status: 'todo', role: 'member', isAssignee: false }), []);
  assert.deepEqual(allowedTransitions({ status: 'in_review', role: 'member', isAssignee: true }), []);
  assert.deepEqual(allowedTransitions({ status: 'completed', role: 'manager', isAssignee: true }), []);
});

test('manager may move backwards unless STRICT_WORKFLOW', () => {
  assert.deepEqual(allowedTransitions({ status: 'in_review', role: 'manager', isAssignee: false }), ['completed', 'in_progress', 'todo']);
  assert.deepEqual(allowedTransitions({ status: 'in_progress', role: 'manager', isAssignee: false }), ['in_review', 'todo']);
  assert.deepEqual(allowedTransitions({ status: 'in_review', role: 'manager', isAssignee: false, strict: true }), ['completed', 'in_progress']);
  assert.deepEqual(allowedTransitions({ status: 'in_progress', role: 'member', isAssignee: true }), ['in_review']);
  assert.equal(isBackward('in_review', 'todo'), true);
  assert.equal(isBackward('todo', 'in_progress'), false);
});

test('date validation rejects past dates and out-of-window due dates', () => {
  assert.throws(() => assertNotPast(day(-10), 'startDate', 'Start date'), /past/);
  assert.doesNotThrow(() => assertNotPast(day(0), 'startDate', 'Start date'));
  const project = { startDate: day(-5), deadline: day(10) };
  assert.doesNotThrow(() => assertDueInProject(project, day(3)));
  assert.throws(() => assertDueInProject(project, day(20)), /after the project deadline/);
  assert.throws(() => assertDueInProject(project, day(-9)), /before the project start/);
});

test('progress and project status rules', () => {
  assert.equal(projectProgress(0, 0), 0);
  assert.equal(projectProgress(20, 13), 65);
  assert.equal(projectStatus({ archived: false, total: 0, completed: 0 }), 'Active');
  assert.equal(projectStatus({ archived: false, total: 3, completed: 3 }), 'Completed');
  assert.equal(projectStatus({ archived: true, total: 3, completed: 3 }), 'Archived');
  assert.equal(subtaskProgress([]), 0);
  assert.equal(subtaskProgress([{ completed: true }, { completed: false }]), 50);
});

test('risk is computed deterministically', () => {
  const past = { status: 'Active', deadline: day(-3), startDate: day(-30), progress: 50 };
  assert.equal(riskOf(past, 4, 0, 0), 'high');
  assert.equal(riskOf({ ...past, status: 'Completed' }, 0, 0, 0), 'none');
});
