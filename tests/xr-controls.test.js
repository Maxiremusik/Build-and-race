import assert from 'node:assert/strict';
import test from 'node:test';
import { XRControls } from '../client/xr-controls.js';
import { requestRaceXR } from '../client/xr-session.js';

const idle = { gas: 0, brake: 0, steer: 0, handbrake: false, respawn: false };

function inputRig() {
  const mux = new XRControls();
  const space = {};
  const points = new Map();
  const pulses = [];
  const pads = [], hands = [];
  for (const [i, side] of ['left', 'right'].entries()) {
    const x = (i * 2 - 1) * .22;
    const hand = new Map();
    for (const [joint, dx, dz] of [
      ['wrist', 0, 0], ['thumb-tip', -.045, -.10], ['index-finger-tip', .045, -.14],
      ['middle-finger-tip', .01, -.16], ['middle-finger-phalanx-proximal', 0, -.085],
    ]) {
      const jointSpace = {};
      hand.set(joint, jointSpace);
      points.set(jointSpace, { x: x + dx, y: 1, z: -.45 + dz });
    }
    hands.push({ handedness: side, hand, targetRayMode: 'tracked-pointer' });
    const gripSpace = {};
    points.set(gripSpace, { x, y: 1, z: -.45 });
    pads.push({ handedness: side, gripSpace, targetRayMode: 'tracked-pointer', gamepad: {
      mapping: 'xr-standard', connected: true, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 6 }, () => ({ value: 0 })),
      hapticActuators: [{ pulse(power) { pulses.push(power); } }],
    } });
  }
  const pose = key => points.has(key) ? { transform: { position: points.get(key) } } : null;
  const frame = { getPose: pose, getJointPose: pose };
  let time = 0;
  function tick(sources, options = {}) {
    time += 20;
    return mux.update(sources, { frame, space, time, ...options });
  }
  function hold(frames, sources, options) {
    for (let i = 0; i < frames; i++) tick(sources, options);
  }
  return { mux, pulses, points, pads, hands, tick, hold };
}

test('session requests hand tracking as an optional feature in the same immersive session', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'isSecureContext');
  Object.defineProperty(globalThis, 'isSecureContext', { configurable: true, value: true });
  t.after(() => previous ? Object.defineProperty(globalThis, 'isSecureContext', previous) : delete globalThis.isSecureContext);
  const session = {};
  t.mock.getter(globalThis, 'navigator', () => ({ xr: { requestSession(mode, options) {
    assert.equal(mode, 'immersive-vr');
    assert.deepEqual(options.optionalFeatures, ['local-floor', 'hand-tracking']);
    assert.equal(options.requiredFeatures, undefined);
    return Promise.resolve(session);
  } } }));
  assert.equal(await requestRaceXR(), session);
});

test('inactive or unavailable hand support preserves analogue controllers, menu edges and haptics', () => {
  const { mux, pads, pulses, tick } = inputRig();
  tick([]);
  assert.equal(mux.mode, 'none');
  assert.deepEqual(mux.sample(), idle);
  tick(pads);
  assert.equal(mux.mode, 'controllers');
  pads[0].gamepad.axes[2] = -1;
  pads[1].gamepad.buttons[0].value = .6;
  tick(pads);
  const driving = mux.sample(true, 1);
  assert.ok(driving.gas > .55 && driving.gas < .6);
  assert.equal(driving.steer, -1);
  mux.feedback('go');
  assert.ok(pulses.some(power => power > 0));
  pads[1].gamepad.buttons[5].value = 1;
  assert.equal(tick(pads).menu, true);
  assert.equal(tick(pads).menu, false);
  mux.setHaptics(false);
  assert.equal(pulses.at(-1), 0);
  mux.dispose();
  assert.deepEqual(mux.sample(), idle);
});

test('optical pinch rays without skeleton access cannot masquerade as Touch Plus controllers', () => {
  for (const profile of ['generic-hand-select', 'generic-hand-select-grasp', 'generic-hand', 'oculus-hand']) {
    const {mux, pads, tick} = inputRig();
    const rays = pads.map(pad => ({...pad, profiles: [profile, 'generic-trigger'], hand: null,
      targetRaySpace: pad.gripSpace, gripSpace: null,
      gamepad: {mapping: 'xr-standard', axes: [], buttons: [{value:0}]},
    }));
    tick(rays);
    rays[1].gamepad.buttons[0].value = 1;
    tick(rays);
    assert.equal(mux.mode, 'none', profile);
    assert.deepEqual(mux.sample(true, 1), idle);

    // The real Touch Plus profiles may arrive alongside the pinch rays.
    for (const pad of pads) pad.profiles = ['meta-quest-touch-plus', 'oculus-touch-v3', 'oculus-touch', 'generic-trigger-squeeze-thumbstick'];
    const all = [...rays, ...pads];
    tick(all);
    assert.equal(mux.mode, 'controllers');
    assert.deepEqual(mux.sample(true, 1), idle);
    pads[1].gamepad.buttons[0].value = 1;
    tick(all);
    assert.equal(mux.sample(true, 1).gas, 1);
    mux.dispose();
  }
});

test('putting down both controllers selects hands, holding a controller during coasting does not', () => {
  const { mux, pads, hands, points, hold, pulses, tick } = inputRig();
  tick(pads);
  const mixed = [...hands, ...pads];
  hold(90, mixed);
  assert.equal(mux.mode, 'controllers');
  points.get(pads[0].gripSpace).y = .5;
  hold(60, mixed);
  assert.equal(mux.mode, 'controllers'); // one hand still at a grip
  points.get(pads[1].gripSpace).y = .5;
  hold(12, mixed);
  pads[1].gamepad.buttons[0].value = .8;
  hold(50, mixed);
  assert.equal(mux.mode, 'controllers');
  pads[1].gamepad.buttons[0].value = 0;
  hold(42, mixed);
  assert.equal(mux.mode, 'hands');
  assert.deepEqual(mux.sample(), idle);
  hold(12, mixed);
  assert.equal(mux.status, 'ready');
  mux.feedback('land');
  assert.deepEqual(pulses, []);
});

test('an intentional pad pickup consumes the takeover trigger and cancels optical throttle', () => {
  const { mux, pads, hands, points, hold, tick } = inputRig();
  hold(12, hands);
  assert.equal(mux.mode, 'hands');
  assert.equal(mux.status, 'ready');
  const rightThumb = points.get(hands[1].hand.get('thumb-tip'));
  Object.assign(points.get(hands[1].hand.get('index-finger-tip')), rightThumb);
  tick(hands);
  assert.ok(mux.sample().gas > 0);
  const mixed = [...pads, ...hands];
  hold(10, mixed);
  assert.equal(mux.mode, 'hands');
  pads[1].gamepad.buttons[0].value = 1;
  tick(mixed);
  assert.equal(mux.mode, 'controllers');
  hold(16, mixed);
  assert.deepEqual(mux.sample(), idle);
  pads[1].gamepad.buttons[0].value = 0;
  tick(mixed);
  pads[1].gamepad.buttons[0].value = 1;
  tick(mixed);
  assert.ok(mux.sample().gas > 0);
});

test('occluded hands keep their device and cannot borrow a controller; replacement pairs recover', () => {
  const { mux, pads, hands, points, hold, tick } = inputRig();
  hold(12, hands);
  const wrist = hands[1].hand.get('wrist');
  const point = points.get(wrist);
  points.delete(wrist);
  hold(70, [...pads, ...hands]);
  assert.equal(mux.mode, 'hands');
  assert.equal(mux.status, 'lost');
  assert.deepEqual(mux.sample(), idle);
  points.set(wrist, point);
  hold(12, hands);
  assert.equal(mux.status, 'ready');
  tick(pads);
  assert.equal(mux.mode, 'hands');
  hold(23, pads);
  assert.equal(mux.mode, 'controllers');
  hold(25, hands);
  assert.equal(mux.mode, 'hands');
  assert.equal(mux.status, 'ready');
  tick(hands, { tracked: false });
  assert.deepEqual(mux.sample(), idle);
  mux.reset(true);
  assert.equal(mux.mode, 'none');
});

test('gloves retain reported wrists during fingertip occlusion and hide removed sources immediately', () => {
  const { mux, points, hands, pads, tick, hold } = inputRig();
  hold(12, hands);
  points.delete(hands[1].hand.get('index-finger-tip'));
  tick(hands);
  assert.equal(mux.renderHands.right, hands[1]);
  tick([hands[0]]);
  assert.deepEqual(mux.renderHands, { left: hands[0], right: null });
  tick(hands, { tracked: false });
  assert.deepEqual(mux.renderHands, { left: null, right: null });
  pads[1].gamepad.buttons[0].value = 1;
  tick([...hands, ...pads]);
  assert.equal(mux.mode, 'controllers');
  assert.deepEqual(mux.renderHands, { left: null, right: null });
});
