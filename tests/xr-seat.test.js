import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Group, Quaternion, Vector3 } from 'three';
import { DriverSeat } from '../client/graphics/xr-seat.js';

const vec = (x, y, z) => new Vector3(x, y, z);
const orientation = (pitch, yaw, roll) => new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
const centre = seat => seat.head.getWorldPosition(new Vector3());
const gaze = seat => vec(0, 0, -1).applyQuaternion(seat.head.getWorldQuaternion(new Quaternion()));

function close(a, b) {
  assert.ok(a.distanceTo(b) < 1e-8, 'Expected [' + a.toArray() + '] to match [' + b.toArray() + ']');
}

test('calibrates rotated, seated or standing headset at the car eye without cancelling head pitch', () => {
  const body = new Group();
  body.position.set(35, 12, -80);
  body.rotation.y = Math.PI / 2;
  const eye = vec(0.29, 1.38, -0.13);
  for (const height of [0, 1.17, 1.83]) {
    const seat = new DriverSeat();
    seat.follow(body, eye, 1 / 72, true);
    seat.track({ position: vec(-0.3, height, 1.1), orientation: orientation(0.2, 0.74, 0) });
    close(centre(seat), body.localToWorld(eye.clone()));
    close(gaze(seat), vec(Math.cos(0.2), Math.sin(0.2), 0));
  }
});

test('physical lean and shoulder look are one-to-one between frames, and recentering keeps the seat', () => {
  const body = new Group(), seat = new DriverSeat(), eye = vec(0.28, 1.2, -0.15);
  seat.follow(body, eye, 1 / 72, true);
  seat.track({ position: vec(1, 1.4, -0.2), orientation: orientation(0, 0, 0) });
  const next = { position: vec(1.23, 1.51, -0.2), orientation: orientation(0, 1.2, 0) };
  seat.track(next);
  close(centre(seat), eye.clone().add(vec(-0.23, 0.11, 0)));
  close(gaze(seat), vec(Math.sin(1.2), 0, Math.cos(1.2)));
  seat.needsCentre = true;
  seat.track(next);
  close(centre(seat), eye);
  close(gaze(seat), vec(0, 0, 1));
});

test('comfort suppresses artificial banking, full head roll and the baseline between eyes survive', () => {
  const body = new Group(), seat = new DriverSeat(), eye = vec(0, 1.32, -0.3);
  body.rotation.set(-0.36, 0.42, 0.6, 'YXZ');
  seat.follow(body, eye, 1 / 72, true);
  const head = { position: vec(0, 1.56, 0), orientation: orientation(0, 0, 0.31) };
  seat.track(head);
  close(vec(0, 1, 0).applyQuaternion(seat.quaternion), vec(0, 1, 0));
  assert.ok(Math.abs(vec(0, 1, 0).applyQuaternion(seat.head.getWorldQuaternion(new Quaternion())).y - Math.cos(0.31)) < 1e-8);
  const positions = [-0.032, 0.032].map(x => seat.head.localToWorld(vec(x, 0, 0)));
  assert.ok(Math.abs(positions[0].distanceTo(positions[1]) - 0.064) < 1e-8);
  seat.comfort = false;
  seat.follow(body, eye, 1 / 72, true);
  assert.ok(seat.roll > 0 && seat.pitch < 0);
});
