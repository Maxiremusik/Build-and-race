import assert from 'node:assert/strict';
import test from 'node:test';
import { DriveInput, steeringAxis } from '../client/input.js';

function control(settings = {}) {
  return Object.assign(Object.create(DriveInput.prototype), {
    keys: new Map([['KeyW', 'gas']]),
    touches: new Map(),
    settings,
    throttle: 0,
  });
}

test('every control source follows the fixed 0.22 second gas ramp at local and online sample rates', () => {
  const keyboard = control({ throttleResponse: 'direct' }); // previous version
  const touch = control({ throttleResponse: 'gentle' });
  touch.keys.clear();
  touch.touches.set(1, { key: 'gas' });
  const auto = control({ gasAuto: true });
  auto.keys.clear();
  for (let step = 1; step <= 6; step++) {
    for (let i = 0; i < 3; i++) {
      keyboard.sample();
      touch.sample();
    }
    auto.sample(true, 1 / 20);
    const expected = Math.min(1, (step / 20) / 0.22);
    for (const pedal of [keyboard, touch, auto])
      assert.ok(Math.abs(expected - pedal.throttle) < 1e-12);
  }
});

test('braking or losing control releases the throttle, including automatic gas and touch', () => {
  const pedal = control();
  pedal.keys.clear();
  pedal.touches.set(1, { key: 'gas' });
  const first = pedal.sample().gas;
  assert.ok(first > 0);
  assert.ok(pedal.sample().gas > first);
  pedal.touches.delete(1);
  assert.equal(pedal.sample().gas, 0);
  pedal.settings.gasAuto = true;
  assert.equal(pedal.sample().gas, first);
  pedal.touches.set(2, { key: 'brake' });
  const braking = pedal.sample();
  assert.equal(braking.gas, 0);
  assert.equal(braking.brake, 1);
  pedal.touches.clear();
  pedal.sample();
  assert.equal(pedal.sample(false).gas, 0);
  assert.equal(pedal.sample().gas, first);
});

test('gas held while the car waits for its start is fully down on the first tick, as after a restart', () => {
  const waiting = control(), driving = control();
  waiting.requestRespawn();
  for (let i = 0; i < 20; i++) {
    waiting.press();
    driving.sample();
  }
  assert.equal(waiting.throttle, 1);
  // Building up the pedal leaves a reset for the first driving sample.
  assert.deepEqual(waiting.sample(), { ...driving.sample(), respawn: true });
  waiting.keys.clear();
  assert.equal(waiting.press(), 0);
  waiting.keys.set('KeyW', 'gas');
  assert.equal(waiting.press(false), 0);
});

test('a cancelled auto throttle stays neutral until a new drive action', () => {
  const input = control({ gasAuto: true });
  input.keys.clear();
  input.autoSuspended = true;
  for (let i = 0; i < 60; i++) assert.equal(input.sample().gas, 0);
  input.autoSuspended = false;
  input.touches.set(1, { key: 'handbrake' });
  assert.deepEqual(input.sample(), {
    gas: 1 / 60 / .22, steer: 0, brake: 0, handbrake: true, respawn: false,
  });
  input.keys.set('KeyS', 'brake');
  assert.equal(input.sample().gas, 0);
});

test('the touch centre is neutral and fine steering is symmetric up to full lock', () => {
  for (const x of [.47, .5, .53]) assert.equal(steeringAxis(x), 0);
  for (const x of [.54, .6, .75, .88, 1]) {
    assert.ok(Math.abs(steeringAxis(x) + steeringAxis(1 - x)) < 1e-10);
    assert.ok(steeringAxis(x) > 0 && steeringAxis(x) <= 1);
  }
  assert.ok(steeringAxis(.54) < .03);
  assert.equal(steeringAxis(.88), 1);
});
