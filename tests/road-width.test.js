import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from 'three';
import { COURSES, getCourse } from '../shared/courses.js';
import { TILE_DEFS } from '../shared/tiles.js';
import {
  courseRoadPatches,
  createWorld,
  obstaclePose,
  sampleSurface,
} from '../shared/physics.js';
import { buildCourse } from '../client/graphics/course.js';
import { Palette, removeBatch } from '../client/graphics/primitives.js';

const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-5, actual + ' vs. ' + expected);
const width = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const tile = (type, z = 0, rot = 0, h = 0) => ({
  type,
  id: type + '-' + z,
  x: 0,
  z,
  rot,
  h,
});

test('the authored race ribbons keep ten metres from kerb to kerb, with full-width junction mouths and parapets outside', () => {
  for (const course of COURSES) {
    const { tiles } = getCourse(course.id);
    const patches = courseRoadPatches(tiles);
    for (const t of tiles) {
      assert.equal(TILE_DEFS[t.type].roadWidth, 10, course.id + ': ' + t.type);
      if (['cross', 'fork', 'merge'].includes(t.type)) {
        const w = createWorld({ tiles: [tile(t.type)] });
        for (const { x, z } of TILE_DEFS[t.type].connectors) {
          for (const side of [-1, 1]) {
            const nx = (z / 6) * side,
              nz = (-x / 6) * side;
            assert.ok(
              sampleSurface(w, x * 0.999 + nx * 4.99, z * 0.999 + nz * 4.99),
            );
            assert.equal(
              sampleSurface(w, x * 0.999 + nx * 5.01, z * 0.999 + nz * 5.01),
              null,
            );
          }
        }
      } else {
        for (const {
          points: [a, b, c, d],
        } of patches(t)) {
          near(width(a, d), 10);
          near(width(b, c), 10);
        }
      }
      const sideWalls = obstaclePose(t).filter((p) =>
        ['rail', 'tunnelPillar'].includes(p.kind),
      );
      for (const wall of sideWalls)
        assert.ok(Math.abs(wall.x) - wall.w / 2 >= 5 - 1e-6);
    }
  }
});

test('editor variants taper at both ends, retain like-width runs, and never link to the deck overhead', () => {
  const tiles = [
    tile('straight', 0),
    tile('narrow', 1, 2),
    tile('narrow', 2),
    tile('wide', 3),
    tile('wide', 4, 2),
    tile('landing', 5),
    tile('narrow', 5, 0, 2),
  ];
  const patches = courseRoadPatches(tiles);
  const world = createWorld({ tiles });
  // Cross-sections on each approach, midpoint and join. Opposing directions
  // on two tiles verify that port negotiation works from either direction.
  for (const [z, metres] of [
    [6, 10],
    [12, 6],
    [18, 6],
    [24, 6],
    [30, 9],
    [36, 12],
    [42, 12],
    [48, 12],
    [54, 10],
    [60, 10],
  ]) {
    assert.ok(
      sampleSurface(world, metres / 2 - 0.01, z, 0.01),
      'inner wheel at ' + z,
    );
    assert.equal(
      sampleSurface(world, metres / 2 + 0.01, z, 0.01),
      null,
      'outer wheel at ' + z,
    );
  }
  for (const t of tiles) {
    let previous;
    for (const {
      points: [a, b, c, d],
    } of patches(t)) {
      if (previous) near(previous, width(a, d));
      previous = width(b, c);
    }
  }
});

test('painted edge lines meet on the same 12 cm stripe at the ends of straights, ramps, curves, jumps and special surfaces', () => {
  const p = new Palette();
  for (const type of [
    'straight',
    'bridge',
    'wide',
    'narrow',
    'up',
    'down',
    'landing',
    'jumpSmall',
    'curve90',
    'grandRight',
    'sweepLeft',
    'essesRight',
    'diagonalLeft',
    'tunnel',
    'boost',
    'gravel',
  ]) {
    const t = tile(type);
    const patches = courseRoadPatches([t])(t);
    // The basic preview still draws the stripes as separate quads.
    const mesh = buildCourse(p, [t], 'coast', { preview: true });
    const vertices = mesh.surface.geometry.getAttribute('position');
    const rendered = new Set();
    const key = (x, y, z) =>
      [x, y, z].map((n) => Math.round(n * 10000)).join(',');
    for (let i = 0; i < vertices.count; i++)
      rendered.add(key(vertices.getX(i), vertices.getY(i), vertices.getZ(i)));
    for (const [a, b] of [
      [patches[0].points[0], patches[0].points[3]],
      [patches.at(-1).points[1], patches.at(-1).points[2]],
    ]) {
      near(width(a, b), 10);
      for (const metres of [0.66, 0.78, 9.22, 9.34]) {
        const u = metres / 10;
        assert.ok(
          rendered.has(
            key(
              a[0] + u * (b[0] - a[0]),
              a[1] + 0.015,
              a[2] + u * (b[2] - a[2]),
            ),
          ),
          type,
        );
      }
    }
    removeBatch(mesh.group);
  }
  p.dispose();
});

test('race markings follow the bed across tapered roads and bends, excluding walls and junctions', () => {
  const p = new Palette();
  p.textures.set('asphalt', new Texture());
  const tiles = [tile('straight'), tile('narrow', 1), tile('straight', 2), tile('curve90', 3), tile('cross', 8)];
  const patches = courseRoadPatches(tiles);
  const course = buildCourse(p, tiles, 'coast');
  const { position, marking } = course.surface.geometry.attributes;
  assert.equal(marking.count, position.count);
  for (const t of tiles) {
    const painted = [];
    course.triangleIds.forEach((id, i) => {
      if (id === t.id && marking.getY(3 * i) > 0) painted.push(3 * i);
    });
    if (t.type === 'cross') {
      assert.deepEqual(painted, []);
      continue;
    }
    const sections = patches(t);
    assert.equal(painted.length, sections.length * 2);
    let distance = 0;
    for (const [i, { points: [a, b, c, d] }] of sections.entries()) {
      const start = width(a, d) / 2, end = width(b, c) / 2;
      const length = Math.hypot(b[0] + c[0] - a[0] - d[0], b[2] + c[2] - a[2] - d[2]) / 2;
      const first = painted[2 * i];
      for (const [j, x] of [-start, -end, end, -start, end, start].entries()) {
        near(marking.getX(first + j), x);
        near(marking.getY(first + j), Math.abs(x));
        near(marking.getZ(first + j), distance + ([1, 2, 4].includes(j) ? length : 0));
      }
      distance += length;
    }
  }
  removeBatch(course.group);
  p.dispose();
});
