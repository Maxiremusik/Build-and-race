import assert from 'node:assert/strict';
import test from 'node:test';
import { DriveInput } from '../client/input.js';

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
