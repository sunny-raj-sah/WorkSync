import test from 'node:test';
import assert from 'node:assert/strict';
import { addClient, removeClient, pushToUser } from '../src/services/notifier.js';

test('pushToUser delivers SSE frames only to that user and stops after removal', () => {
  const a = { out: [], write(s) { this.out.push(s); } };
  const b = { out: [], write(s) { this.out.push(s); } };
  addClient('u1', a); addClient('u2', b);
  pushToUser('u1', 'notification', { message: 'hi' });
  assert.equal(a.out.length, 1);
  assert.match(a.out[0], /^event: notification\ndata: \{"message":"hi"\}\n\n$/);
  assert.equal(b.out.length, 0);
  removeClient('u1', a);
  pushToUser('u1', 'notification', {});
  assert.equal(a.out.length, 1);
  removeClient('u2', b);
});
