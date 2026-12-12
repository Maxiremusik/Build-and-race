import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createWorld, railScrape, spawnCar, stepCar, STEP } from '../shared/physics.js';
import { packCar, unpackCar } from '../shared/wire.js';
import { RaceHighlights } from '../client/highlights.js';
import { driftStrength } from '../client/graphics/tyre-marks.js';
import { landingTravel, MotionEffects } from '../client/graphics/motion.js';
import { dragTrack } from './support/drag-track.js';

const track = dragTrack();
track.tiles[2].type = 'guardrail';
const world = createWorld(track);
const moving = { ...spawnCar(world), speed: 30, x: 0, z: 24, vz: 30 };

test('scrapes follow the contacted side of joined and rotated rails, including a gentle slide', () => {
  for (const type of ['bridge', 'guardrail']) {
    for (const rot of [0, 1]) {
      const course = createWorld({ tiles: [0, 1].map(i => ({
        id: 'rail' + i, type, x: rot * i, z: (1 - rot) * i, h: 0, rot,
      })) });
      for (const side of [-1, 1]) {
        const car = { ...spawnCar(course), x: rot ? 3 : side * 3.78, z: rot ? side * 3.78 : 3,
          vx: rot * 30, vz: (1 - rot) * 30 };
        for (let tick = 1; tick <= 10; tick++) {
          stepCar(course, car, { gas: 1 }, tick);
          assert.ok(car.hitTick < 0);
          const snap = Object.freeze(unpackCar(packCar(car)));
          const point = railScrape(course, snap);
          assert.ok(point);
          assert.equal(rot ? point.z : point.x, side * 5);
          assert.equal(rot ? point.nz : point.nx, -side);
          assert.equal(railScrape(course, { ...snap, y: 2 }), undefined);
          assert.equal(railScrape(course, { ...snap, ghost: true }), undefined);
        }
      }
    }
  }
  assert.equal(railScrape(world, { ...moving, hitTick: 99 }), undefined);
  assert.equal(railScrape(world, { ...moving, x: 3.7 }), undefined);
  assert.equal(railScrape(world, { ...moving, x: 3.78, z: 38 }), undefined);
  assert.equal(railScrape(world, { ...moving, x: 3.78, speed: 2 }), undefined);
});

test('drift requires rear slip, distinct from braking or an ordinary rolling turn', () => {
  const turn = .32, vx = moving.vz * .5 * Math.tan(turn);
  assert.equal(driftStrength({ ...moving, vx, steerAngle: turn }), 0);
  assert.equal(driftStrength({ ...moving, handbraking: true }), 0);
  const slide = { ...moving, vx: 9 };
  assert.equal(driftStrength(slide), 1);
  for (const extra of [{ wheelMask: 10 }, { grounded: false }, { ghost: true }, { finished: true }])
    assert.equal(driftStrength({ ...slide, ...extra }), 0);
});

test('landing compression follows impact, rebounds and settles without changing the car', () => {
  function drop(speed, respawns = 0) {
    const entry = { spec: { ...moving, vy: -speed, grounded: false } };
    landingTravel(entry, 0);
    entry.spec = Object.freeze({ ...moving, respawns });
    landingTravel(entry, 3);
    return [7, 14, 28, 44].map(t => landingTravel(entry, t));
  }
  const [dip, up, decay, settled] = drop(11);
  assert.ok(dip < drop(5)[0] && dip > -.08 && up > 0 && Math.abs(decay) < up);
  assert.equal(settled, 0);
  assert.deepEqual(drop(11, 1), [0, 0, 0, 0]);
});

test('particle pools stay bounded, skip unsupported wheels and clear on rewind and disposal', () => {
  const scene = new T.Scene(), fx = new MotionEffects(scene);
  const spec = { ...moving, x: 3.78, vx: 9, wheelMask: 4 };
  const entry = { spec, car: { visible: true, position: new T.Vector3() },
    rearPatches: [null, { x: 4.76, y: 0, z: 23 }] };
  const view = { renderer: { domElement: { height: 720 } }, eyeWorld: new T.Vector3(),
    cars: new Map([['own',entry]]), conditions: { wet: 0 } };
  const update = tick => fx.update(view, world, tick, entry, 'high');
  for (let t = 0; t < 250; t++) update(t);
  for (const pool of [fx.smoke,fx.sparks]) assert.equal(pool.count, pool.capacity);
  assert.ok(fx.smoke.origin.getX(0) > 4.5);
  const next = fx.sparks.next;
  update(249);
  assert.equal(fx.sparks.next, next);
  spec.ghost = true;
  update(0);
  assert.ok(!fx.lines.visible);
  assert.equal(fx.smoke.count + fx.sparks.count, 0);
  fx.dispose();
  assert.equal(scene.children.length, 0);
});

test('highlights retain two distinct, bounded action clips, with speed as a fallback', () => {
  const reel = new RaceHighlights();
  const car = { ...moving };
  for (let t = 0; t <= 3600; t++) {
    car.vx = t >= 120 && t < 150 ? 9 : 0;
    car.grounded = t < 460 || t >= 510;
    car.airTime = car.grounded ? 0 : (t - 460) * STEP;
    reel.capture(world, t, car);
  }
  const clips = reel.clips();
  assert.deepEqual(clips.map(c => c.name), ['Drift', 'Sprung']);
  assert.equal(clips[0].samples.find(s => s.tick === 120).vx, 9);
  assert.ok(clips[0].samples.at(-1).tick < clips[1].samples[0].tick);
  assert.ok(reel.recent.length <= 41);
  for (const clip of reel.best.values()) assert.ok(clip.samples.length <= 65);
  const straight = new RaceHighlights();
  for (let t = 0; t < 300; t += 3)
    straight.capture(world, t, { ...moving, speed: t / 6 });
  assert.equal(straight.clips()[0].name, 'Höchsttempo');
});

test('highlight clips never span a reset or a gap in server snapshots', () => {
  const reel = new RaceHighlights();
  for (let tick = 0; tick < 240; tick += 3) {
    if (tick > 90 && tick < 135) continue;
    const car = { ...moving, x: tick === 90 ? 3.78 : 0, respawns: Number(tick >= 75) };
    reel.capture(world, tick, unpackCar(packCar(car)));
  }
  const scrape = reel.best.get('Funkenflug');
  assert.equal(scrape.samples[0].tick, 75);
  assert.equal(scrape.samples.at(-1).tick, 90);
  assert.ok(!reel.clips().includes(scrape));
});
