import assert from 'node:assert/strict';
import test from 'node:test';
import { XRDriveInput } from '../client/xr-input.js';

const idle = { gas: 0, brake: 0, steer: 0, handbrake: false, respawn: false };
function touchPlus(handedness) {
  return {
    handedness, targetRayMode: 'tracked-pointer', gripSpace: {}, profiles: ['meta-quest-touch-plus'],
    gamepad: {
      mapping: 'xr-standard', connected: true, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 7 }, () => ({ value: 0 })),
    },
  };
}
function rig() {
  const input = new XRDriveInput();
  const left = touchPlus('left');
  const right = touchPlus('right');
  const sources = [right, left];
  input.update(sources);
  return { input, left, right, sources };
}

test('Touch Plus axes, analogue triggers and drift use the published handed mapping and fixed gas rise', () => {
  for (const sampleRate of [20, 60]) {
    const { input, left, right, sources } = rig();
    left.gamepad.axes[0] = 1; // reserved touchpad axis
    left.gamepad.axes[2] = -1;
    right.gamepad.buttons[0].value = 1;
    right.gamepad.buttons[1].value = 0.8;
    input.update(sources);
    for (let tick = 1; tick <= sampleRate; tick++) {
      const car = input.sample(true, 1 / sampleRate);
      assert.ok(Math.abs(car.gas - Math.min(1, tick / (sampleRate * .22))) < 1e-12);
      assert.equal(car.steer, -1);
      assert.equal(car.handbrake, true);
    }
    right.gamepad.buttons[0].value = .55;
    input.update(sources);
    const partThrottle = input.sample().gas;
    assert.ok(partThrottle > .5 && partThrottle < .56);
    left.gamepad.buttons[0].value = .25;
    left.gamepad.axes[2] = .09;
    input.update(sources);
    const braking = input.sample();
    assert.equal(braking.gas, 0);
    assert.ok(braking.brake > .2 && braking.brake < .26);
    assert.equal(braking.steer, 0);
  }
});

test('face buttons and menu stick fire once, and held confirm or gas cannot carry out of the menu', () => {
  const { input, left, right, sources } = rig();
  right.gamepad.buttons[4].value = 1;
  left.gamepad.buttons[4].value = 1;
  const edge = input.update(sources);
  assert.ok(edge.respawn && edge.recenter && !edge.confirm);
  assert.equal(input.update(sources).respawn, false);
  assert.ok(input.sample().respawn);
  assert.equal(input.sample().respawn, false);
  right.gamepad.buttons[5].value = 1;
  assert.ok(input.update(sources).menu);
  assert.equal(input.update(sources, { menu: true }).menu, false);
  assert.equal(input.update(sources, { menu: true }).confirm, false);
  right.gamepad.buttons[4].value = 0;
  left.gamepad.axes[3] = -.8;
  assert.ok(input.update(sources, { menu: true }).up);
  left.gamepad.axes[3] = -.52;
  input.update(sources, { menu: true });
  left.gamepad.axes[3] = -.73;
  assert.equal(input.update(sources, { menu: true }).up, false);
  left.gamepad.axes[3] = .12;
  input.update(sources, { menu: true });
  left.gamepad.axes[3] = .85;
  right.gamepad.buttons[0].value = 1;
  right.gamepad.buttons[4].value = 1;
  const select = input.update(sources, { menu: true });
  assert.ok(select.down && select.confirm && !select.respawn);
  input.update(sources, { menu: false });
  assert.deepEqual(input.sample(), idle);
  right.gamepad.buttons[0].value = .01;
  input.update(sources);
  right.gamepad.buttons[0].value = 1;
  input.update(sources);
  assert.ok(input.sample().gas > 0);
});

test('replug, pose loss, background, hand tracking and a disconnected pad cannot leave held throttle', () => {
  const { input, left, right, sources } = rig();
  right.gamepad.buttons[0].value = 1;
  input.update(sources);
  assert.ok(input.sample().gas > 0);
  input.update([right]);
  assert.deepEqual(input.sample(), idle);
  for (const lost of [
    { tracked: false },
    { frame: { getPose: (space) => space === right.gripSpace ? {} : null }, space: {} },
    { frame: { getPose: () => { throw Error('frame ended'); } }, space: {} },
  ]) {
    input.update(sources, lost);
    assert.deepEqual(input.sample(), idle);
    input.update(sources);
    assert.deepEqual(input.sample(), idle);
    right.gamepad.buttons[0].value = 0;
    input.update(sources);
    right.gamepad.buttons[0].value = 1;
    input.update(sources);
    assert.ok(input.sample().gas > 0);
  }
  for (const unsupported of [
    { ...left, hand: {} },
    { ...left, targetRayMode: 'gaze' },
    { ...left, gamepad: { ...left.gamepad, connected: false } },
    { ...left, gamepad: { ...left.gamepad, mapping: '' } },
  ]) {
    input.update([right, unsupported]);
    assert.deepEqual(input.sample(), idle);
  }
  input.reset();
  input.update(sources);
  assert.deepEqual(input.sample(), idle);
  input.dispose();
  assert.deepEqual(input.sample(), idle);
});

test('bounded haptic cues choose the intended controller, tolerate missing actuators and switch off immediately', () => {
  const { input, left, right } = rig();
  const leftPulses = [], rightEffects = [];
  left.gamepad.hapticActuators = [{ pulse(...args) { leftPulses.push(args); return Promise.resolve(); } }];
  right.gamepad.vibrationActuator = { playEffect(...args) { rightEffects.push(args); return Promise.reject(); } };
  input.feedback('checkpoint');
  assert.equal(leftPulses.length, 1);
  assert.equal(rightEffects.length, 0);
  input.feedback('impact');
  input.feedback('impact');
  assert.equal(leftPulses.length, 2);
  assert.equal(rightEffects.length, 1);
  input.setHaptics(false);
  assert.deepEqual(leftPulses.at(-1), [0, 0]);
  assert.equal(rightEffects.at(-1)[1].duration, 0);
  input.feedback('finish');
  assert.equal(leftPulses.length, 3);
  assert.equal(rightEffects.length, 2);
  input.setHaptics(true);
  right.gamepad.vibrationActuator = null;
  input.feedback('go');
  input.dispose();
  input.feedback('finish');
  assert.equal(leftPulses.length, 3);
});

// 6DoF grip poses, in metres. The line is rolled clockwise in the driver's
// plane and can then be turned to any seated heading or translated as a pair.
function wheelRig() {
  const rigged = rig();
  const { input, sources, left, right } = rigged;
  const positions = new Map();
  const reference = {};
  const frame = { getPose: (space) => positions.get(space) };
  function pose(roll, heading = 0, centre = [0, 1.2, -0.4], distance = .38) {
    const radians = roll * Math.PI / 180;
    for (const [source, sign] of [[left, -1], [right, 1]]) {
      const radius = sign * distance / 2;
      positions.set(source.gripSpace, {transform: {position: {
        x: centre[0] + Math.cos(heading) * Math.cos(radians) * radius,
        y: centre[1] - Math.sin(radians) * radius,
        z: centre[2] + Math.sin(heading) * Math.cos(radians) * radius,
      }}});
    }
  }
  function update(menu = false, space = reference) {
    input.update(sources, { frame, space, menu });
    return input.sample();
  }
  pose(0);
  update();
  return { ...rigged, pose, positions, update };
}

test('held left grip calibrates a virtual steering wheel at the seated angle and leaves individual pedals free', () => {
  const { input, left, right, pose, update } = wheelRig();
  left.gamepad.axes[2] = -1;
  assert.equal(update().steer, -1);
  pose(18, 2.2);
  left.gamepad.buttons[1].value = .8;
  assert.equal(update().steer, 0);
  pose(19, 2.75, [1, 0.8, -2]);
  assert.equal(update().steer, 0); // turn head/body or reach forward within dead zone
  right.gamepad.buttons[0].value = .7;
  right.gamepad.buttons[1].value = .7;
  pose(48, 2.2);
  const clockwise = update();
  assert.ok(Math.abs(input.wheelAngle - Math.PI / 6) < 1e-12);
  assert.ok(clockwise.steer > .50 && clockwise.steer < .55);
  assert.ok(clockwise.gas > 0 && clockwise.handbrake);
  pose(-12, 2.65, [2, 1.5, -1]);
  assert.ok(Math.abs(update().steer + clockwise.steer) < 1e-12);
  pose(118, 2.2);
  assert.equal(update().steer, 1);
  assert.ok(Math.abs(input.wheelAngle - 100 * Math.PI / 180) < 1e-12);
  for (let angle = 110; angle >= -80; angle -= 10) {
    pose(angle, 2.2);
    update();
  }
  pose(-84, 2.2);
  assert.equal(update().steer, -1);
  left.gamepad.buttons[1].value = .1;
  assert.equal(update().steer, -1); // same stick position immediately takes over
  assert.equal(input.wheelAngle, null);
  pose(-32, -1);
  left.gamepad.buttons[1].value = .9;
  assert.equal(update().steer, 0); // new seated angle calibrated from scratch
});

test('a change of seated heading keeps the wheel centred, and crossing full wheel lock cannot reverse a corner', () => {
  const { input, left, pose, update } = wheelRig();
  pose(15);
  left.gamepad.buttons[1].value = 1;
  update();
  for (let i = 0; i <= 20; i++) {
    pose(15, i * Math.PI / 10);
    assert.equal(update().steer, 0);
  }
  for (let angle = 25; angle <= 225; angle += 5) {
    pose(angle);
    const steer = update().steer;
    if (angle >= 75) assert.equal(steer, 1);
    assert.ok(Math.abs(input.wheelAngle - (angle - 15) * Math.PI / 180) < 1e-12);
  }
  for (let angle = 220; angle >= 15; angle -= 5) {
    pose(angle);
    update();
  }
  assert.equal(Math.abs(update().steer), 0);
});

test('physical steering disarms across invalid grip separation, emulated position, menu and reference-space changes', () => {
  const { left, right, pose, positions, update } = wheelRig();
  left.gamepad.buttons[1].value = 1;
  update();
  pose(45);
  assert.ok(update().steer > .8);
  pose(0, 0, [0, 0, 0], 0);
  assert.equal(update().steer, 0);
  pose(45);
  assert.equal(update().steer, 0);
  left.gamepad.buttons[1].value = 0;
  update();
  left.gamepad.buttons[1].value = 1;
  update();
  pose(15);
  assert.ok(update().steer < -.5);
  positions.get(right.gripSpace).emulatedPosition = true;
  assert.equal(update().steer, 0);
  pose(0);
  assert.equal(update().steer, 0);
  left.gamepad.buttons[1].value = 0;
  update();
  left.gamepad.buttons[1].value = 1;
  update();
  pose(42);
  assert.ok(update().steer > .7);
  assert.equal(update(false, {}).steer, 0);
  assert.equal(update().steer, 0);
  assert.deepEqual(update(true), idle);
  pose(28);
  assert.deepEqual(update(), idle);
  left.gamepad.buttons[1].value = 0;
  update();
  left.gamepad.buttons[1].value = 1;
  update();
  pose(-27);
  assert.equal(update().steer, -1);
});
