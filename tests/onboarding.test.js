import test from 'node:test';
import assert from 'node:assert/strict';
import { actionKeys, actionFor } from '../client/input.js';

test('keyboard prompts show only the bindings that actually drive the vehicle', () => {
  assert.deepEqual(actionKeys('gas'), ['KeyW', 'ArrowUp']);
  assert.deepEqual(actionKeys('left'), ['KeyA', 'ArrowLeft']);
  const custom = { brake: 'ArrowUp', gas: 'KeyI', left: 'ArrowLeft' };
  assert.deepEqual(actionKeys('gas', custom), ['KeyI']);
  assert.deepEqual(actionKeys('left', custom), ['ArrowLeft']);
  assert.deepEqual(actionKeys('brake', custom), ['ArrowUp', 'ArrowDown']);
  assert.equal(actionFor('ArrowUp', custom), 'brake');
  assert.equal(actionFor('KeyW', custom), undefined);
});
