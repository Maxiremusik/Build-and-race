import test from 'node:test';
import assert from 'node:assert/strict';
import { XRHandInput } from '../client/xr-hand-input.js';

const idle = { gas: 0, brake: 0, steer: 0, handbrake: false, respawn: false };
const joints = ['wrist', 'thumb-tip', 'index-finger-tip', 'middle-finger-tip', 'middle-finger-phalanx-proximal'];

function source(handedness, size) {
  const src = { handedness, size, index: size, middle: size, hidden: new Set(), broken: new Set() };
  src.hand = new Map(joints.map(name => [name, { src, name }]));
  return src;
}

// Supply metre-scale joint positions through the XRFrame joint API. Translating or
// rotating the entire pair mimics changing seats without changing the wheel tilt.
function rig(size = .085) {
  const input = new XRHandInput();
  const left = source('left', size), right = source('right', size);
  const rig = {
    input, left, right, sources: [left, right], center: [0, 1.23, -.32],
    time: 0, angle: 0, yaw: 0, spacing: .38, menu: false, tracked: true, space: {},
  };
  rig.frame = {
    getJointPose({ src, name }, space) {
      assert.equal(space, rig.space);
      if (src.hidden.has(name)) return null;
      if (src.broken.has(name)) throw new Error('XRJointSpace unavailable');
      const side = src.handedness === 'left' ? -1 : 1;
      const reach = side * Math.cos(rig.angle) * rig.spacing / 2;
      const x = rig.center[0] + Math.cos(rig.yaw) * reach;
      const y = rig.center[1] - side * Math.sin(rig.angle) * rig.spacing / 2;
      let z = rig.center[2] + Math.sin(rig.yaw) * reach;
      let offset = 0;
      if (name.includes('tip')) {
        z -= .12;
        if (name.startsWith('index')) offset = src.index;
        if (name.startsWith('middle')) offset = src.middle;
      } else if (name.includes('proximal')) z -= src.size;
      return { emulatedPosition: src.emulated === name, transform: { position: { x: x + offset, y, z } } };
    },
  };
  rig.tick = (ms = 10) => {
    rig.time += ms;
    const actions = input.update(rig.sources, {
      frame: rig.frame, space: rig.space, tracked: rig.tracked, menu: rig.menu, time: rig.time,
    });
    const controls = input.sample(true, ms / 1000);
    return { ...controls, actions };
  };
  rig.advance = (duration, ms = 10) => {
    let last;
    for (let elapsed = 0; elapsed < duration; elapsed += ms) last = rig.tick(Math.min(ms, duration - elapsed));
    return last;
  };
  rig.arm = () => {
    rig.advance(240);
    assert.equal(input.status, 'ready');
  };
  return rig;
}

test('hands calibrate open, read proportional pedals on different hand sizes and give the brake priority', () => {
  for (const size of [.068, .085, .103]) {
    const r = rig(size);
    r.right.index = .008;
    assert.equal(r.advance(600).gas, 0);
    assert.equal(r.input.status, 'release');
    r.right.index = size;
    r.arm();
    r.right.index = .30 * size;
    const partial = r.advance(300);
    assert.ok(partial.gas > .55 && partial.gas < .7);
    r.right.index = r.left.index = .012;
    const braking = r.advance(80);
    assert.equal(braking.gas, 0);
    assert.equal(braking.brake, 1);
    r.left.index = size;
    const accelerating = r.advance(110);
    assert.ok(Math.abs(accelerating.gas - .5) < 1e-10);
    assert.equal(r.advance(130).gas, 1);
    r.right.index = size;
    assert.equal(r.tick().gas, 0);
  }
});

test('steering follows wrist roll at any seat heading and filters resting-hand tremor at 30–120 Hz', () => {
  for (const hz of [30, 72, 120]) {
    const r = rig();
    r.angle = -.15;
    r.yaw = 1.9;
    r.arm();
    for (let n = 0; n < 30; n++) {
      r.angle = -.15 + (n % 2 ? 1 : -1) * .032;
      assert.equal(Math.abs(r.tick(1000 / hz).steer), 0);
    }
    r.center = [-.24, .99, .48];
    r.yaw = -1.5;
    r.angle = -.15 + Math.PI / 6;
    assert.ok(Math.abs(r.advance(300, 1000 / hz).steer - .6) < .02);
    assert.ok(Math.abs(r.input.wheelAngle - Math.PI / 6) < .01);
    r.angle = -.15 - Math.PI / 3;
    assert.equal(r.advance(360, 1000 / hz).steer, -1);
    r.angle = -.15;
    assert.equal(Math.abs(r.advance(290, 1000 / hz).steer), 0);
  }
});

test('a brief optical occlusion decays existing inputs, never accelerates and recovers without recentering', () => {
  const r = rig();
  r.arm();
  r.angle = .46;
  r.right.index = .012;
  const moving = r.advance(260);
  r.right.hidden.add('wrist');
  const missed = r.tick(15);
  assert.equal(r.input.status, 'brief');
  assert.ok(Math.abs(missed.steer - moving.steer) < .001);
  const softened = r.advance(60);
  assert.ok(softened.gas < moving.gas && softened.gas > 0);
  assert.ok(softened.steer < moving.steer && softened.steer > 0);
  r.right.hidden.clear();
  assert.ok(r.advance(70).steer > softened.steer);
  assert.equal(r.input.status, 'ready');
  assert.equal(r.advance(220).gas, 1);

  r.right.index = .085;
  r.tick();
  r.right.index = .012;
  const first = r.tick();
  r.sources = [r.right];
  assert.ok(r.tick().gas <= first.gas);
  r.sources = [r.left, r.right];
  assert.equal(r.input.update(r.sources, { ...r, time: r.time + 10 }).menu, false);
  assert.equal(r.input.status, 'ready');
});

test('either missing wrist neutralises all commands and requires fresh open-hand calibration at the new wrist angle', () => {
  for (const side of ['left', 'right']) {
    const r = rig();
    r.arm();
    r.angle = -.6;
    r.right.index = .01;
    r.advance(250);
    r[side].hidden.add('wrist');
    r.advance(155);
    assert.deepEqual(r.input.sample(), idle);
    assert.equal(r.input.status, 'lost');
    r[side].hidden.clear();
    r.angle = .42;
    assert.equal(r.advance(290).gas, 0);
    assert.equal(r.input.status, 'release');
    r.right.index = .071;
    r.advance(155);
    assert.equal(r.input.status, 'release');
    r.advance(45);
    assert.deepEqual(r.input.sample(), idle);
    assert.equal(r.input.status, 'ready');
    r.right.index = .009;
    assert.equal(r.advance(250).gas, 1);
    assert.equal(Math.abs(r.input.wheelAngle), 0);
  }
});

test('source replacement, a long frame gap, a ref-space reset and focus loss discard held gestures immediately', () => {
  for (const disruption of ['replace', 'gap', 'space', 'focus', 'dispose']) {
    const r = rig();
    r.arm();
    r.right.index = .009;
    r.advance(250);
    if (disruption === 'replace') {
      r.right = source('right', .085);
      r.right.index = .009;
      r.sources = [r.right, r.left];
    }
    if (disruption === 'space') r.space = {};
    if (disruption === 'focus') r.tracked = false;
    if (disruption === 'dispose') r.input.dispose();
    r.tick(disruption === 'gap' ? 620 : 10);
    assert.deepEqual(r.input.sample(), idle);
    r.tracked = true;
    r.advance(240);
    assert.deepEqual(r.input.sample(), idle);
    if (disruption !== 'dispose') {
      r.right.index = .08;
      r.arm();
      r.right.index = .009;
      assert.equal(r.advance(250).gas, 1);
    }
  }
});

test('malformed or estimated essential joints are ignored, while optional joint loss preserves index driving', () => {
  const r = rig();
  r.arm();
  r.right.index = .012;
  r.left.broken.add('middle-finger-tip');
  r.right.hidden.add('middle-finger-phalanx-proximal');
  assert.equal(r.advance(250).gas, 1);
  r.left.index = .011;
  assert.equal(r.advance(90).brake, 1);
  r.left.index = .07;
  r.right.emulated = 'wrist';
  r.advance(180);
  assert.deepEqual(r.input.sample(), idle);
  r.right.emulated = null;
  r.right.index = NaN;
  r.advance(280);
  assert.equal(r.input.status, 'release');
  r.right.index = .085;
  r.arm();
  r.right.index = .7;
  r.advance(180);
  assert.equal(r.input.status, 'ready');
  assert.equal(r.input.missingPedal, 'gas');
  assert.deepEqual(r.input.sample(), idle);
});

test('middle-finger menu and index navigation work with one hand at a time and require release between actions', () => {
  const r = rig();
  r.sources = [r.left];
  r.tick();
  r.left.middle = .012;
  assert.equal(r.advance(390).actions.menu, false);
  r.left.hidden.add('middle-finger-tip');
  r.tick();
  r.left.hidden.clear();
  assert.equal(r.advance(320).actions.menu, false);
  r.left.middle = .085;
  r.tick();
  r.left.middle = .012;
  let opens = 0;
  for (let i = 0; i < 75; i++) opens += Number(r.tick().actions.menu);
  assert.equal(opens, 1);
  r.menu = true;
  r.tick();
  assert.equal(r.input.status, 'menu');
  assert.equal(r.advance(750).actions.menu, false);
  r.left.middle = .085;
  r.left.index = .012;
  let next = 0;
  for (let i = 0; i < 30; i++) next += Number(r.tick().actions.down);
  assert.equal(next, 1);
  r.right.index = .012;
  r.sources = [r.right];
  assert.equal(r.advance(120).actions.confirm, false);
  r.right.index = .085;
  r.tick();
  r.right.index = .012;
  let confirmed = 0;
  for (let i = 0; i < 30; i++) confirmed += Number(r.tick().actions.confirm);
  assert.equal(confirmed, 1);
  r.menu = false;
  r.sources = [r.right, r.left];
  assert.deepEqual(r.advance(200).gas, 0);
});

test('right middle pinch engages drift only with a free index; losing tracking or starting gas releases the handbrake', () => {
  const r = rig();
  r.arm();
  r.right.middle = .011;
  assert.equal(r.advance(40).handbrake, false);
  assert.equal(r.advance(80).handbrake, true);
  r.right.index = .011;
  assert.equal(r.tick().handbrake, false);
  assert.equal(r.advance(230).gas, 0);
  r.right.index = .08;
  assert.equal(r.advance(120).handbrake, false);
  r.right.middle = .08;
  r.tick();
  r.right.middle = .012;
  assert.equal(r.advance(100).handbrake, true);
  r.right.hidden.add('middle-finger-tip');
  assert.equal(r.tick().handbrake, false);
  r.right.hidden.clear();
  assert.equal(r.advance(140).handbrake, false);
  assert.equal(r.input.status, 'ready');
});

test('occluding a fingertip preserves wrist steering, the other pedal and the ability to brake during a turn', () => {
  for (const joint of ['thumb-tip', 'index-finger-tip']) {
    const r = rig();
    r.arm();
    r.right.index = .009;
    r.angle = .52;
    r.advance(300);
    r.right.hidden.add(joint);
    assert.ok(r.tick(50).gas > .5);
    const turning = r.advance(175);
    assert.equal(turning.gas, 0);
    assert.ok(turning.steer > .4);
    assert.equal(r.input.missingPedal, 'gas');
    r.left.index = .011;
    assert.equal(r.advance(60).brake, 1);
    r.left.index = .08;
    r.right.hidden.clear();
    assert.equal(r.advance(140).gas, 0);
    // An ambiguous fist after re-acquisition does not count as an open index.
    r.right.middle = .015;
    r.advance(120);
    r.right.middle = .08;
    assert.equal(r.advance(120).gas, 0);
    r.right.index = .08;
    r.tick();
    assert.equal(r.input.missingPedal, null);
    r.right.index = .009;
    assert.equal(r.advance(250).gas, 1);

    // Occluding an idle brake leaves the opposite throttle intact.
    r.left.hidden.add(joint);
    assert.equal(r.advance(250).gas, 1);
    assert.equal(r.input.missingPedal, 'brake');
    r.left.hidden.clear();
    r.tick();
    r.left.index = .009;
    assert.equal(r.tick().gas, 0);
    // Disappearing during braking cannot cause held throttle to surge back in.
    r.left.hidden.add(joint);
    assert.equal(r.advance(220).gas, 0);
    assert.equal(r.input.sample().brake, 0);
    r.left.hidden.clear();
    assert.equal(r.advance(280).gas, 0);
    r.left.index = .08;
    assert.equal(r.advance(230).gas, 1);
  }
});

test('anatomically coupled middle pinches trigger the intended action while loose grasps, fists and tripod contacts stay neutral', () => {
  const r = rig(.097);
  r.arm();
  for (const [index, middle] of [[.020, .033], [.045, .045], [.006, .005]]) {
    r.left.index = r.right.index = index;
    r.left.middle = r.right.middle = middle;
    const sample = r.advance(620);
    assert.equal(sample.gas, 0);
    assert.equal(sample.brake, 0);
    assert.equal(sample.handbrake, false);
    assert.equal(sample.actions.menu, false);
    r.left.index = r.right.index = .094;
    r.left.middle = r.right.middle = .132;
    r.advance(100);
  }
  r.left.index = r.right.index = .042;
  r.left.middle = r.right.middle = .007;
  let opens = 0;
  for (let i = 0; i < 70; i++) {
    const sample = r.tick();
    opens += Number(sample.actions.menu);
    assert.equal(sample.gas, 0);
    assert.equal(sample.brake, 0);
  }
  assert.equal(opens, 1);
  assert.ok(r.input.sample().handbrake);
});
