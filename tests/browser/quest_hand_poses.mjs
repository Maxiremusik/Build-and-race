// Uses the poses supplied with the separate IWER 2.8 browser test tool.
// Set IWER_BUNDLE just as for quest_vr.py. The game never loads these assets.
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { XRHandInput } from '../../client/xr-hand-input.js';

if (!process.env.IWER_BUNDLE) throw new Error('IWER_BUNDLE must point to iwer/build/iwer.min.js');
const poseFiles = resolve(dirname(process.env.IWER_BUNDLE), '../lib/device/configs/hand');
const load = name => import(pathToFileURL(resolve(poseFiles, name)).href);
const { relaxedHandPose } = await load('relaxed.js');
const { pinchHandPose } = await load('pinch.js');
const { libraryHandPoses } = await load('library.js');
const models = { ...libraryHandPoses, relaxed: relaxedHandPose, pinch: pinchHandPose };

function driver(scale) {
  const input = new XRHandInput();
  const space = {};
  const pose = { left: 'relaxed', right: 'relaxed' };
  const sources = ['left', 'right'].map(handedness => ({
    handedness,
    hand: new Map(Object.keys(relaxedHandPose.jointTransforms).map(key => [key, {handedness, key}])),
  }));
  let clock = 0;
  const frame = { getJointPose({handedness, key}) {
    const matrix = models[pose[handedness]].jointTransforms[key].offsetMatrix;
    const side = handedness === 'left' ? -1 : 1;
    // IWER stores all joints in the same frame. Mirror the model for the other
    // hand and place the hands apart as they would be at the steering wheel.
    return {emulatedPosition:false, transform: {position: {
      x: side * (.20 - matrix[12] * scale), y: 1.1 + matrix[13] * scale,
      z: -.30 + matrix[14] * scale,
    }}};
  }};
  function advance(count, menu = false) {
    const events = [];
    let controls;
    for (let step = 0; step < count; step++) {
      clock += 1000 / 72;
      const actions = input.update(sources, {time:clock, frame, space, menu});
      for (const [name, active] of Object.entries(actions)) if (active) events.push(name);
      controls = input.sample(true, 1 / 72);
    }
    return {controls, events};
  }
  return {input, pose, advance};
}

for (const scale of [.85, 1, 1.1]) {
  const {input, pose, advance} = driver(scale);
  advance(60);
  assert.equal(input.status, 'ready');
  pose.right = 'pinch';
  assert.equal(advance(40).controls.gas, 1);
  pose.left = 'pinch';
  const braking = advance(40).controls;
  assert.equal(braking.brake, 1);
  assert.equal(braking.gas, 0);

  pose.left = pose.right = 'relaxed';
  advance(30);
  pose.left = 'pinch-middle';
  const menuHold = advance(65);
  assert.deepEqual(menuHold.events, ['menu'], `middle pinch at ${scale} scale`);
  assert.equal(menuHold.controls.brake, 0, 'left middle finger must not apply the brake');
  pose.left = 'relaxed';
  advance(20, true);
  pose.left = 'pinch';
  assert.deepEqual(advance(20, true).events, ['down']);
  pose.left = 'relaxed';
  pose.right = 'pinch';
  assert.deepEqual(advance(20, true).events, ['confirm']);

  pose.right = 'relaxed';
  advance(60);
  pose.right = 'pinch-middle';
  const drifting = advance(25).controls;
  assert.equal(drifting.handbrake, true);
  assert.equal(drifting.gas, 0, 'right middle finger must not accelerate the car');
  for (const name of ['fist', 'grip', 'tripod']) {
    pose.left = pose.right = 'relaxed';
    advance(30);
    pose.left = pose.right = name;
    const ambiguous = advance(60);
    assert.deepEqual(ambiguous.events, [], name);
    assert.equal(ambiguous.controls.handbrake, false, name);
    assert.equal(ambiguous.controls.brake, 0, name);
    assert.equal(ambiguous.controls.gas, 0, name);
  }
  input.dispose();
}
console.log('PASS IWER reference skeletons at three scales: index pedals, middle-finger menu and handbrake, menu navigation and ambiguous closed hands.');
