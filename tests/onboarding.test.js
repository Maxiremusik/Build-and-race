import test from 'node:test';
import assert from 'node:assert/strict';
import { actionKeys, actionFor } from '../client/input.js';
import { assignKey, bindable, defaults, keyLabel } from '../client/bindings.js';
import { filterPreference } from '../client/preferences.js';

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

test('changing a primary key swaps actions without sacrificing arrow shortcuts or any control', () => {
  const bindings = {};
  assert.equal(assignKey(bindings, 'gas', 'KeyS'), 'brake');
  assert.deepEqual(actionKeys('brake', bindings), ['KeyW', 'ArrowDown']);
  assert.equal(assignKey(bindings, 'camera', 'ArrowUp'), undefined);
  assert.deepEqual(actionKeys('gas', bindings), ['KeyS']);
  assert.equal(keyLabel('KeyS'), 'S');
  assert.equal(keyLabel('ArrowUp'), '↑');
  assert.equal(bindable('AltLeft'), false);
  assert.equal(bindable('ShiftLeft'), true);
  const saved = filterPreference('settings', { bindings, driveHints: false });
  assert.equal(saved.driveHints, false);
  assert.deepEqual(saved.bindings, bindings);
  const legacy = filterPreference('settings', { bindings: {
    gas: 'KeyS', brake: 'KeyS', respawn: 'Escape', handbrake: 'Tab', camera: 'ControlRight',
  } });
  for (const action of Object.keys(defaults)) assert.ok(actionKeys(action, legacy.bindings).length);
  assert.equal(actionFor('Escape', legacy.bindings), undefined);
  assert.equal(actionFor('Tab', legacy.bindings), undefined);
  assert.equal(actionFor('ControlRight', legacy.bindings), undefined);
});
