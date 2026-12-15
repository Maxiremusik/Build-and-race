// Metres, seconds and radians. Y is up. A positive yaw turns +Z towards +X.
// The mesh generator and headless collision sampler consume the same road quads.
import { CELL, LEVEL, TILE_DEFS } from './tiles.js';
import { COAST_WATER_Y, courseGround, terrainForTrack } from './course-terrain.js';
import { ROAD_WIDTH, offsetStations } from './road-shapes.js';
export { CELL, LEVEL };
export const STEP = 1 / 60;
export const RULESET = 'br-bicycle-v7';
export const VEHICLE = Object.freeze({
  radius: 0.92,
  height: 1.24,
  reverseSpeed: 8,
  acceleration: 15,
  powerFalloffSpeed: 24,
  braking: 24,
  gravity: 19,
  wheelbase: 2.5,
  maxSteerAngle: 0.58,
});
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const unit = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 1);
const mod = (x, n) => ((x % n) + n) % n;
const quarter = (r) => (mod(r || 0, 4) * Math.PI) / 2;
const approach = (a, b, maxStep) => a + clamp(b - a, -maxStep, maxStep);

const GRASS_POWER = 1 / 3;
const GRASS_TOP_SPEED = 42 / 3.6; // m/s on four grass tyres

function slowOnGrass(car, previousSpeed, dt) {
  const share = car.grassWheels / 4;
  const speed = Math.hypot(car.vx, car.vz);
  const limit = GRASS_TOP_SPEED / share;
  if (speed <= limit) return;
  // Any speed carried in from the road bleeds away over several frames.
  // Once below the limit, throttle and downhill gravity cannot build it back.
  const excess = Math.max(0, previousSpeed - limit);
  const retained = Math.max(0, (excess + 2) * Math.exp(-4 * share * dt) - 2);
  const factor = Math.min(1, (limit + retained) / speed);
  car.vx *= factor;
  car.vz *= factor;
}

// Full-throttle net thrust on level asphalt. It stays positive and tapers
// continuously; drag on a released pedal is handled separately.
function driveAcceleration(speed) {
  const relativeSpeed = speed / VEHICLE.powerFalloffSpeed;
  return VEHICLE.acceleration / (1 + relativeSpeed ** 1.65);
}

export function steeringLock(speed) {
  const fast = Math.max(0, Math.abs(speed) - 24);
  const reduction = 1 + 0.0023 * speed * speed + 0.008 * fast * fast;
  return VEHICLE.maxSteerAngle / reduction;
}

// Fixed-width editor variants share their width with a like neighbour. At
// other joins the variant tapers to the common mouth, in either orientation.
export function courseRoadPatches(tiles) {
  const variants = new Map();
  for (const tile of tiles) {
    if (tile.type === 'narrow' || tile.type === 'wide')
      variants.set([tile.x, tile.z, tile.h || 0].join(','), tile);
  }
  return (tile) => roadPatches(tile, variants);
}

export function roadPatches(tile, variants) {
  const patches = [];
  function strip(stations) {
    const edges = stations.map(([x, z, a, w, y = 0]) => {
      const dx = (Math.cos(a) * w) / 2,
        dz = (-Math.sin(a) * w) / 2;
      return [
        [x - dx, y, z - dz],
        [x + dx, y, z + dz],
      ];
    });
    for (let i = 1; i < edges.length; i++) {
      patches.push({
        points: [edges[i - 1][0], edges[i][0], edges[i][1], edges[i - 1][1]],
      });
    }
  }
  const rect = (width = ROAD_WIDTH, start = -6, end = 6) =>
    strip([
      [0, start, 0, width],
      [0, end, 0, width],
    ]);
  function bend(radius, w, angle, cx = radius, cz = -6) {
    const n = Math.ceil(angle / (Math.PI / 24));
    strip(
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (angle * i) / n;
        return [cx - radius * Math.cos(a), cz + radius * Math.sin(a), a, w];
      }),
    );
  }
  switch (tile.type) {
    case 'curve90':
      bend(6, ROAD_WIDTH, Math.PI / 2);
      break;
    case 'sweepLeft':
    case 'sweepRight':
    case 'grandLeft':
    case 'grandRight': {
      const side = tile.type.endsWith('Left') ? 1 : -1;
      const radius = tile.type.startsWith('grand') ? 30 : 18;
      const steps = radius / 2 + 6;
      strip(Array.from({ length: steps + 1 }, (_, i) => {
        const angle = Math.PI * .5 * i / steps;
        return [side * radius * (1 - Math.cos(angle)),
          -6 + radius * Math.sin(angle), side * angle, ROAD_WIDTH];
      }));
      break;
    }
    case 'diagonalLeft': case 'diagonalRight':
    case 'essesLeft': case 'essesRight':
      strip(offsetStations(tile.type));
      break;
    case 'curve45': {
      // Radial transition followed by a 45-degree exit, clipped at the tile edges.
      const r = 5.5,
        a = Math.PI / 4;
      bend(r, ROAD_WIDTH, a);
      const x = r * (1 - Math.cos(a)),
        z = -6 + r * Math.sin(a);
      const leftX = x - ROAD_WIDTH / 2 * Math.cos(a),
        leftZ = z + ROAD_WIDTH / 2 * Math.sin(a);
      const rightX = x + ROAD_WIDTH / 2 * Math.cos(a),
        rightZ = z - ROAD_WIDTH / 2 * Math.sin(a);
      // Make both sides meet the surrounding grid boundary.
      patches.push({
        points: [
          [leftX, 0, leftZ],
          [leftX + 6 - leftZ, 0, 6],
          [6, 0, rightZ + 6 - rightX],
          [rightX, 0, rightZ],
        ],
      });
      patches.push({
        points: [
          [leftX + 6 - leftZ, 0, 6],
          [6, 0, 6],
          [6, 0, 6],
          [6, 0, rightZ + 6 - rightX],
        ],
      });
      break;
    }
    case 'uturn': {
      const width = 4.4;
      strip([
        [-3, -6, 0, width],
        [-3, 1, 0, width],
      ]);
      bend(3, width, Math.PI, 0, 1);
      strip([
        [3, 1, Math.PI, width],
        [3, -6, Math.PI, width],
      ]);
      break;
    }
    case 'cross': {
      // Fill only the two wings. Coplanar strips otherwise flicker at crossings.
      rect();
      for (const sign of [-1, 1]) {
        const a = sign === -1 ? -6 : 5;
        patches.push({
          points: [
            [a, 0, -5],
            [a, 0, 5],
            [a + 1, 0, 5],
            [a + 1, 0, -5],
          ],
        });
      }
      break;
    }
    case 'fork':
    case 'merge': {
      rect();
      const x = tile.type === 'fork' ? 5 : -6;
      patches.push({
        points: [
          [x, 0, -5],
          [x, 0, 5],
          [x + 1, 0, 5],
          [x + 1, 0, -5],
        ],
      });
      break;
    }
    case 'trapdoor':
      rect(ROAD_WIDTH, -6, -3.8);
      rect(ROAD_WIDTH, 3.8, 6);
      break;
    case 'long':
      rect(ROAD_WIDTH, -6, 18);
      break;
    case 'wide':
    case 'narrow': {
      const width = TILE_DEFS[tile.type].roadWidth;
      const axis = tile.rot || 0;
      const dx = [0, 1, 0, -1][axis], dz = [1, 0, -1, 0][axis];
      function mouth(sign) {
        const key = [tile.x + dx * sign, tile.z + dz * sign, tile.h || 0].join(',');
        const next = variants?.get(key);
        return next && ((next.rot || 0) % 2 === axis % 2)
          ? (width + TILE_DEFS[next.type].roadWidth) / 2 : ROAD_WIDTH;
      }
      const entry = mouth(-1), exit = mouth(1);
      if (entry === width && exit === width) rect(width);
      else strip(Array.from({ length: 13 }, (_, i) => {
        // A four-metre smoothstep at each changing end, with a flat middle.
        const u = Math.min(i, 12 - i, 4) / 4;
        const end = i <= 6 ? entry : exit;
        return [0, i - 6, 0, end + (width - end) * u * u * (3 - 2 * u)];
      }));
      break;
    }
    case 'platform':
      // Full square working area with four bevelled corners and 10 m mouths.
      strip([[0, -6, 0, ROAD_WIDTH], [0, -5, 0, 12],
        [0, 5, 0, 12], [0, 6, 0, ROAD_WIDTH]]);
      break;
    case 'up':
    case 'down':
    case 'dip':
    case 'crest':
    case 'jumpSmall':
    case 'jumpLarge': {
      strip(
        Array.from({ length: 9 }, (_, i) => {
          const t = i / 8;
          let height = LEVEL * t;
          if (tile.type === 'down') height = -LEVEL * t;
          if (tile.type === 'dip') height = LEVEL * t * t;
          if (tile.type === 'crest') height = LEVEL * (1 - (1 - t) ** 2);
          if (tile.type === 'jumpSmall') height = 1.5 * t * t;
          if (tile.type === 'jumpLarge') height = 3 * t * t;
          return [0, -6 + 12 * t, 0, ROAD_WIDTH, height];
        }),
      );
      break;
    }
    default:
      rect();
  }
  return patches;
}

const dyn = new Set([
  'spinner',
  'hammer',
  'wall',
  'gate',
  'bollards',
  'fan',
  'bumper',
  'trapdoor',
  'jumpPad',
  'hazard',
  'guardrail',
  'tunnel',
  'bridge',
]);
export function obstaclePose(tile, tick = 0, world) {
  if (!dyn.has(tile.type)) return [];
  const t = tick * STEP;
  const parts = [];
  const part = (kind, x, y, z, w, h, d, extra = {}) =>
    parts.push({
      kind,
      shape: 'box',
      x,
      y,
      z,
      w,
      h,
      d,
      yaw: 0,
      active: true,
      warning: false,
      ...extra,
    });
  switch (tile.type) {
    case 'bridge':
      for (const side of [-1, 1]) part('rail', side * (ROAD_WIDTH + 0.19) / 2, 0.69, 0, 0.19, 0.35, 12);
      break;
    case 'guardrail':
      for (const side of [-1, 1]) part('rail', side * (ROAD_WIDTH + 0.3) / 2, 0.46, 0, 0.3, 0.92, 12);
      break;
    case 'tunnel': {
      const wall = 0.45, face = ROAD_WIDTH / 2 + 0.025;
      for (const side of [-1, 1])
        part('tunnelPillar', side * (face + wall / 2), 2, 0, wall, 4, CELL);
      part('tunnelRoof', 0, 4.15, 0, 2 * (face + wall), 0.3, CELL);
      break;
    }
    case 'spinner':
      part('spinner', 0, 0.76, 0, 9.2, 0.55, 0.62, { yaw: t * 1.65 });
      break;
    case 'hammer': {
      for (const x of [-5.14, 5.14])
        part('hammerFrame', x, 2.62, 0, 0.28, 5.24, 0.42);
      part('hammerFrame', 0, 5.24, 0, 10.56, 0.32, 0.42);
      const a = 0.92 * Math.sin(t * 2.3);
      const x = Math.sin(a) * 4.5,
        y = 5.2 - Math.cos(a) * 4.5;
      part('hammerArm', x / 2, (5.2 + y) / 2, 0, 0.23, 4.5, 0.23, {
        roll: a,
        solid: false,
      });
      part('hammer', x, y, 0, 1.95, 1.5, 1.95, {
        shape: 'cylinder',
        motionX: 4.5 * Math.cos(a) * 0.92 * 2.3 * Math.cos(t * 2.3),
      });
      break;
    }
    case 'wall': {
      const center = 2.6 * Math.sin(1.7 * t);
      const left = center - 1.8,
        right = center + 1.8;
      part('wall', (-5 + left) / 2, 0.9, 0, left + 5, 1.8, 0.7);
      part('wall', (5 + right) / 2, 0.9, 0, 5 - right, 1.8, 0.7);
      break;
    }
    case 'gate': {
      const p = mod(t, 4.8);
      const lift =
        3.4 * clamp(Math.min((p - 1.7) / 0.6, (4.6 - p) / 0.6), 0, 1);
      part('gate', 0, lift + 0.55, 0, 10, 1.1, 0.7, {
        warning: p > 3.5 && p < 4.6,
      });
      break;
    }
    case 'bollards': {
      const p = mod(t, 4);
      const height =
        1.35 * clamp(Math.min((p - 1.4) / 0.22, (3.3 - p) / 0.22), 0, 1);
      for (const x of [-3.4, 0, 3.4])
        part(
          'bollards',
          x,
          Math.max(0.025, height) / 2,
          0,
          0.9,
          Math.max(0.025, height),
          0.9,
          {
            shape: 'cylinder',
            active: height > 0.08,
            warning: p > 0.55 && p <= 1.4,
          },
        );
      break;
    }
    case 'fan':
      part('fan', 0, 0.035, 0, 9.7, 0.07, 6.8, { solid: false });
      break;
    case 'bumper':
      part('bumper', 0, 0.7, 0, 2, 1.4, 2, { shape: 'cylinder' });
      break;
    case 'trapdoor': {
      const start = world?.obstacleTicks?.[tile.id];
      const age = start === undefined ? -1 : (tick - start) * STEP;
      const drop =
        age < 0
          ? 0
          : clamp(Math.min((age - 0.55) / 0.22, (3.5 - age) / 0.45), 0, 1);
      part('trapdoor', 0, -0.16 - 4 * drop, 0, 10, 0.32, 7.6, {
        warning: age >= 0 && age < 0.55,
        active: drop < 0.04,
        solid: false,
      });
      break;
    }
    case 'jumpPad':
      part('jumpPad', 0, 0.035, 0, 8, 0.07, 4.5, { solid: false });
      break;
    case 'hazard': {
      const p = mod(t, 4);
      part('hazard', 0, 0.032, 0, 9.6, 0.064, 5.6, {
        active: p >= 2.25 && p < 3.45,
        warning: p >= 1.25 && p < 2.25,
        solid: false,
      });
      break;
    }
  }
  return parts;
}

function local(rec, x, z) {
  const dx = x - rec.cx,
    dz = z - rec.cz;
  return [dx * rec.cos - dz * rec.sin, dx * rec.sin + dz * rec.cos];
}
function worldPoint(rec, x, z) {
  return [
    rec.cx + x * rec.cos + z * rec.sin,
    rec.cz - x * rec.sin + z * rec.cos,
  ];
}
function triangle(a, b, c) {
  const x1 = b[0] - a[0],
    z1 = b[2] - a[2],
    x2 = c[0] - a[0],
    z2 = c[2] - a[2];
  const determinant = x1 * z2 - x2 * z1;
  if (Math.abs(determinant) < 1e-8) return null;
  const uX = z2 / determinant,
    uZ = -x2 / determinant,
    vX = -z1 / determinant,
    vZ = x1 / determinant;
  const y1 = b[1] - a[1],
    y2 = c[1] - a[1];
  return {
    x: a[0],
    y: a[1],
    z: a[2],
    uX,
    uZ,
    vX,
    vZ,
    sx: uX * y1 + vX * y2,
    sz: uZ * y1 + vZ * y2,
  };
}
const cellOf = (x) => Math.floor((x + 6) / CELL);
const cellKey = (x, z) => x * 8192 + z;

// Adjacent pieces share one collision face, even if an editor tile is turned
// end for end. This removes the interior end caps when sliding along a join.
function indexRails(world, runs) {
  const boxes = [];
  for (const run of runs.values()) {
    run.sort((a, b) => a.start - b.start);
    let last;
    for (const piece of run) {
      if (last && piece.start <= last.end + 1e-6) {
        last.end = Math.max(last.end, piece.end);
      } else {
        boxes.push(piece);
        last = piece;
      }
    }
  }
  world.railBoxes = boxes.map(({ alongX, cross, start, end, width, y, height }) => {
    const center = (start + end) / 2, half = (end - start) / 2;
    const box = {
      x: alongX ? center : cross, z: alongX ? cross : center, y,
      hx: alongX ? half : width / 2, hz: alongX ? width / 2 : half, hy: height / 2,
    };
    // Three metres cover the circumscribed radius of the gameplay body.
    for (let i = cellOf(box.x - box.hx - 3); i <= cellOf(box.x + box.hx + 3); i++) {
      for (let j = cellOf(box.z - box.hz - 3); j <= cellOf(box.z + box.hz + 3); j++) {
        const key = cellKey(i, j);
        if (!world.rails.has(key)) world.rails.set(key, []);
        world.rails.get(key).push(box);
      }
    }
    return box;
  });
}

export function createWorld(track) {
  const patches = courseRoadPatches(track.tiles);
  const railRuns = new Map();
  const groundLevel = { canyon: -15, neon: -33 }[track.theme];
  const world = {
    terrain: terrainForTrack(track, patches),
    sceneryGround: Number.isFinite(groundLevel) ? { y: groundLevel, sx: 0, sz: 0 } : null,
    grid: new Map(),
    rails: new Map(),
    records: [],
    start: null,
    finish: null,
    checkpoints: [],
    obstacleTicks: Object.create(null),
  };
  for (const tile of track.tiles) {
    const angle = quarter(tile.rot);
    const rec = {
      tile,
      angle,
      sin: Math.sin(angle),
      cos: Math.cos(angle),
      cx: tile.x * CELL,
      cz: tile.z * CELL,
      cy: (tile.h || 0) * LEVEL,
      triangles: [],
    };
    let minX = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxZ = -Infinity;
    for (const { points } of patches(tile)) {
      for (const [x, , z] of points) {
        const [wx, wz] = worldPoint(rec, x, z);
        minX = Math.min(minX, wx);
        maxX = Math.max(maxX, wx);
        minZ = Math.min(minZ, wz);
        maxZ = Math.max(maxZ, wz);
      }
      for (const tri of [
        triangle(points[0], points[1], points[2]),
        triangle(points[0], points[2], points[3]),
      ]) {
        if (tri) rec.triangles.push(tri);
      }
    }
    for (let x = cellOf(minX - 1); x <= cellOf(maxX + 1); x++) {
      for (let z = cellOf(minZ - 1); z <= cellOf(maxZ + 1); z++) {
        const key = cellKey(x, z),
          list = world.grid.get(key) || [];
        list.push(rec);
        world.grid.set(key, list);
      }
    }
    if (tile.type === 'guardrail' || tile.type === 'bridge') {
      rec.rails = obstaclePose(tile);
      const alongX = Boolean(tile.rot % 2);
      for (const p of rec.rails) {
        const [x, z] = worldPoint(rec, p.x, p.z);
        const axis = alongX ? x : z, cross = alongX ? z : x;
        const y = rec.cy + p.y;
        const key = [alongX, cross.toFixed(4), p.w, y, p.h].join('/');
        if (!railRuns.has(key)) railRuns.set(key, []);
        railRuns.get(key).push({ alongX, cross, y, height: p.h, width: p.w,
          start: axis - p.d / 2, end: axis + p.d / 2 });
      }
    }
    world.records.push(rec);
    if (tile.type === 'start') world.start = rec;
    if (tile.type === 'finish') world.finish = rec;
    if (tile.type === 'checkpoint') world.checkpoints.push(rec);
  }
  indexRails(world, railRuns);
  world.checkpoints.sort((a, b) => (a.tile.order || 1) - (b.tile.order || 1));
  return world;
}
export function resetWorld(world) {
  world.obstacleTicks = Object.create(null);
}
const nearby = (world, x, z) =>
  world.grid.get(cellKey(cellOf(x), cellOf(z))) || [];

export function sampleSurface(world, x, z, maxY = Infinity, tick = 0) {
  let best = null;
  for (const rec of nearby(world, x, z)) {
    if (rec.cy - LEVEL > maxY) continue;
    const [lx, lz] = local(rec, x, z);
    function take(y, sx, sz) {
      if (y <= maxY && (!best || y > best.y)) {
        best = {
          y,
          sx: sx * rec.cos + sz * rec.sin,
          sz: -sx * rec.sin + sz * rec.cos,
          tile: rec.tile,
          rec,
        };
      }
    }
    if (
      rec.tile.type === 'trapdoor' &&
      Math.abs(lx) <= 5 &&
      Math.abs(lz) <= 3.8
    ) {
      const plate = obstaclePose(rec.tile, tick, world)[0];
      if (plate.active) take(rec.cy + plate.y + plate.h / 2, 0, 0);
    }
    for (const tri of rec.triangles) {
      const dx = lx - tri.x,
        dz = lz - tri.z;
      const u = dx * tri.uX + dz * tri.uZ,
        v = dx * tri.vX + dz * tri.vZ;
      if (u >= -1e-7 && v >= -1e-7 && u + v <= 1.0000001)
        take(rec.cy + tri.y + dx * tri.sx + dz * tri.sz, tri.sx, tri.sz);
    }
  }
  return best;
}

// Decks have an underside: driving under a bridge must remain possible.
// The landscape and the scenery ground plane are solid from above throughout.
export function landscapeSurface(world, x, z) {
  const bank = courseGround(world.terrain, x, z);
  const base = Math.max(Math.abs(x), Math.abs(z)) <= 1200 ? world.sceneryGround : null;
  return bank && bank.y >= (base?.y ?? -Infinity) ? bank : base;
}
export function sampleSupport(world, x, z, maxDeckY, tick = 0) {
  const deck = sampleSurface(world, x, z, maxDeckY, tick);
  const bank = landscapeSurface(world, x, z);
  return bank && bank.y > (deck?.y ?? -Infinity) ? bank : deck;
}

// Shared wheel contact patches, named from the driver's seat (+Z is forward).
export const WHEEL_PATCHES = Object.freeze([
  { x: -0.98, z: -1.25, bit: 1 }, { x: -0.98, z: 1.25, bit: 2 },
  { x: 0.98, z: -1.25, bit: 4 }, { x: 0.98, z: 1.25, bit: 8 },
].map(Object.freeze));
function contactFrame({ yaw = 0, pitch = 0, roll = 0 }) {
  return {
    sy: Math.sin(yaw), cy: Math.cos(yaw),
    sp: Math.sin(pitch), cp: Math.cos(pitch),
    sr: Math.sin(roll), cr: Math.cos(roll),
  };
}
// YXZ body orientation, also used for visual tyre alignment and skid marks.
export function wheelFootprint(car, x, z, f = contactFrame(car), height = 0) {
  const across = x * f.cr - height * f.sr;
  const rolledY = x * f.sr + height * f.cr;
  const along = z * f.cp + rolledY * f.sp;
  return {
    x: car.x + across * f.cy + along * f.sy,
    y: car.y + rolledY * f.cp - z * f.sp,
    z: car.z - across * f.sy + along * f.cy,
  };
}
const spansWidth = (mask) => Boolean((mask & 3) && (mask & 12));
const spansLength = (mask) => Boolean((mask & 5) && (mask & 10));

// Compare the road tangents in the actual direction of travel. A convex join
// can unload the suspension even if the incoming road is perfectly level.
const ordinaryGrades = new Set(['up', 'down', 'dip', 'crest']);
function gradeAlongTravel(floor, vx, vz, speed) {
  const localGrade = (floor.sx * vx + floor.sz * vz) / speed;
  if (!ordinaryGrades.has(floor.tile.type)) return localGrade;
  // A rounded transition is a succession of short planar facets. Use the
  // section's mean gradient as well as the single facet under the tyre.
  const along = (vx * floor.rec.sin + vz * floor.rec.cos) / speed;
  const meanGrade = along * (floor.tile.type === 'down' ? -LEVEL : LEVEL) / CELL;
  return 0.55 * meanGrade + 0.45 * localGrade;
}

function crestReleaseVelocity(world, car, old, previous, previousMask, hits, tick) {
  const speed = Math.hypot(car.vx, car.vz);
  if (speed < 9) return null;
  const forward = car.vx * previous.sy + car.vz * previous.cy;
  for (const { patch, floor, slopeSpeed } of hits) {
    if (!floor.rec || patch.z * forward >= 0 || !(previousMask & patch.bit)) continue;
    const from = wheelFootprint(old, patch.x, patch.z, previous);
    const incoming = sampleSurface(world, from.x, from.z, from.y + 0.48, tick);
    if (!incoming || incoming.rec === floor.rec ||
        !(ordinaryGrades.has(incoming.tile.type) || ordinaryGrades.has(floor.tile.type))) continue;
    // Deliberate jump ramps retain their own geometry and ballistic departure.
    if (incoming.tile.type.startsWith('jump') || floor.tile.type.startsWith('jump')) continue;
    const before = gradeAlongTravel(incoming, car.vx, car.vz, speed);
    const after = gradeAlongTravel(floor, car.vx, car.vz, speed);
    const separation = clamp((speed - 6) * (before - after) * 0.70, 0, 3.8);
    if (separation < 0.75) continue;
    // Wait until both sides have crossed when the car approaches a join at an
    // angle. A tyre still on the higher tangent is carrying the chassis.
    if (hits.some(hit => hit.slopeSpeed > slopeSpeed + 0.05 && hit.floor.rec === incoming.rec)) continue;
    // Leaving level ground preserves a horizontal tangent at most. On a
    // gently rounding descent gravity can still hold the tyres against it.
    const departure = Math.min(slopeSpeed + separation, before * speed);
    const along = car.vx * floor.rec.sin + car.vz * floor.rec.cos;
    const curvature = floor.tile.type === 'crest' ? 2 * LEVEL / (CELL * CELL) : 0;
    if (departure - slopeSpeed < 0.75 && along * along * curvature < VEHICLE.gravity) continue;
    return departure;
  }
  return null;
}

function settleCar(world, car, old, tick, dt, lean) {
  const wasGrounded = car.grounded;
  const previousMask = car.wheelMask;
  const approachVertical = car.vy;
  // A patch sweeps from its previous height through the predicted height. This
  // catches hard landings without treating bridges above the car as floors.
  const previous = contactFrame(old);
  car.vy -= VEHICLE.gravity * dt;
  car.y += car.vy * dt;
  const frame = contactFrame(car);
  const hits = [];
  let mask = 0, roadMask = 0, grassWheels = 0;
  if (frame.cr * frame.cp > 0.40) {
    for (const patch of WHEEL_PATCHES) {
      const from = wheelFootprint(old, patch.x, patch.z, previous);
      const to = wheelFootprint(car, patch.x, patch.z, frame);
      const reach = wasGrounded ? 0.48 : 0.025;
      // The uphill term follows a grade between fixed steps, even at speed.
      const limit = Math.max(from.y + reach, to.y + reach);
      const floor = sampleSupport(world, to.x, to.z, limit, tick);
      if (!floor) continue;
      const slopeSpeed = car.vx * floor.sx + car.vz * floor.sz;
      if (to.y > floor.y + (wasGrounded ? 0.42 : 0.015)) continue;
      if (!wasGrounded && (to.y - from.y) / dt > slopeSpeed + 0.65) continue;
      hits.push({ patch, floor, slopeSpeed });
      mask |= patch.bit;
      if (floor.rec) roadMask |= patch.bit;
      if (floor.grass) grassWheels++;
    }
  }
  const width = spansWidth(mask), length = spansLength(mask);
  const leftRightTorque = !width && mask ? (mask & 12 ? 1 : -1) : 0;
  if (width) {
    // Sample the lateral road gradient itself; axle pairs can occupy
    // different longitudinal positions on a transition with only three hits.
    const crossSlope = hits.reduce((sum, { floor }) =>
      sum + floor.sx * frame.cy - floor.sz * frame.sy, 0) / hits.length;
    const target = Math.atan(crossSlope) + lean;
    car.rollVelocity += ((target - car.roll) * 88 - car.rollVelocity * 15) * dt;
  } else if (leftRightTorque) {
    // Only the inboard tyre line carries weight. Gravity turns the vehicle
    // about that line; lateral slip takes it past the lip as the load shifts.
    car.rollVelocity += (leftRightTorque * 8.8 - car.rollVelocity * 1.2) * dt;
    const slide = -leftRightTorque * VEHICLE.gravity *
      (0.15 + 0.67 * Math.min(1, Math.abs(Math.sin(car.roll)))) * dt;
    car.vx += frame.cy * slide;
    car.vz -= frame.sy * slide;
  } else {
    car.rollVelocity *= Math.exp(-0.35 * dt);
  }
  if (length) {
    const front = hits.filter(({ patch }) => patch.z > 0);
    const rear = hits.filter(({ patch }) => patch.z < 0);
    const meanY = (axle) => axle.reduce((sum, { floor }) => sum + floor.y, 0) / axle.length;
    const grade = (meanY(front) - meanY(rear)) / VEHICLE.wheelbase;
    const target = -Math.asin(clamp(grade, -0.8, 0.8));
    car.pitchVelocity += ((target - car.pitch) * 220 - car.pitchVelocity * 25) * dt;
  } else if (mask) {
    car.pitchVelocity += (((mask & 5) ? 1 : -1) * 4.8 - car.pitchVelocity * 1.1) * dt;
  } else {
    car.pitchVelocity *= Math.exp(-0.6 * dt);
  }
  car.roll += car.rollVelocity * dt;
  car.pitch += car.pitchVelocity * dt;
  car.grounded = Boolean(mask);
  car.wheelMask = mask;
  car.grassWheels = grassWheels;
  car.roadContact = Boolean(roadMask);
  const settled = contactFrame(car);
  if (mask) {
    let sumHeight = 0, highest = -Infinity, sumSlopeSpeed = 0, sumAngularSpeed = 0;
    for (const { patch, floor, slopeSpeed } of hits) {
      const point = wheelFootprint(car, patch.x, patch.z, settled);
      const seat = floor.y - (point.y - car.y);
      highest = Math.max(highest, seat);
      sumHeight += seat;
      sumSlopeSpeed += slopeSpeed;
      const priorHeight = wheelFootprint(old, patch.x, patch.z, previous).y - old.y;
      sumAngularSpeed += ((point.y - car.y) - priorHeight) / dt;
    }
    // Small tyre compression accommodates a convex join. Limit the departure
    // from the highest wheel explicitly so a hard impact cannot bury a tyre.
    const supportY = Math.max(highest - 0.055, sumHeight / hits.length);
    const normalVelocity = sumSlopeSpeed / hits.length;
    if (!wasGrounded && car.vy < normalVelocity - 2)
      car.springVelocity = Math.max(-1.3, (car.vy - normalVelocity) * 0.12);
    car.y = supportY;
    car.vy = normalVelocity - (width && length ? 0 : sumAngularSpeed / hits.length);
    car.airTime = 0;
    if (wasGrounded && spansWidth(roadMask) && spansWidth(previousMask) &&
        (approachVertical > 0.06 || hits.some(hit => hit.slopeSpeed < -0.05))) {
      const release = crestReleaseVelocity(world, car, old, previous, previousMask, hits, tick);
      if (release !== null) {
        car.vy = release;
        car.grounded = false;
        car.wheelMask = 0;
        car.grassWheels = 0;
        car.roadContact = false;
        car.pitchVelocity = clamp(car.pitchVelocity, -0.6, 0.6);
      }
    }
  } else {
    car.airTime += dt;
  }

  // A low nose, rear bumper or an overturned roof can touch before the
  // suspension plane does. Sweep the corners of the same small chassis hull.
  let chassisContact = false;
  const nearBank = (world.terrain || world.sceneryGround) && roadMask !== 15;
  if (Math.abs(car.pitch) > 0.16 || Math.abs(car.roll) > 0.22 || nearBank) {
    const upY = settled.cr * settled.cp;
    // With the car on its side or sliding across a steep face, the roof can
    // hit a higher triangle than the corner directly below it.
    const shellHeights = Math.abs(upY) < 0.90 ? [0.22, 1.05] : [upY > 0 ? 0.22 : 1.05];
    let lift = 0, pitchMoment = 0, rollMoment = 0;
    for (const x of [-0.85, 0.85]) for (const z of [-1.98, 1.98]) {
      for (const shellY of shellHeights) {
        const from = wheelFootprint(old, x, z, previous, shellY);
        const to = wheelFootprint(car, x, z, settled, shellY);
        const floor = sampleSupport(world, to.x, to.z, from.y + 0.025, tick);
        if (floor && to.y < floor.y && (!floor.rec || from.y >= floor.y - 0.025)) {
          if (!floor.rec) chassisContact = true;
          const depth = floor.y - to.y;
          lift = Math.max(lift, depth);
          const dx = to.x - car.x, dz = to.z - car.z;
          pitchMoment -= Math.sign(dx * settled.sy + dz * settled.cy) * depth;
          rollMoment += Math.sign(dx * settled.cy - dz * settled.sy) * depth;
        }
      }
    }
    if (lift > 0) {
      car.y += lift;
      car.vy = Math.max(0, car.vy);
      car.pitchVelocity += clamp(pitchMoment / lift, -1, 1) * 6 * dt;
      car.rollVelocity += clamp(rollMoment / lift, -1, 1) * 7 * dt;
      car.airTime = 0;
    }
  }
  car.onTerrain = chassisContact || Boolean(mask & ~roadMask);
  const ground = car.onTerrain && !car.roadContact && landscapeSurface(world, car.x, car.z);
  if (ground) {
    // Project gravity onto the hill and lose speed through rolling resistance.
    // A roof slide scrubs speed faster than the tyres on loose ground.
    const slope = VEHICLE.gravity / (1 + ground.sx ** 2 + ground.sz ** 2);
    const drag = Math.exp(-(mask ? 0.28 : 1.2) * dt);
    car.vx = (car.vx - ground.sx * slope * dt) * drag;
    car.vz = (car.vz - ground.sz * slope * dt) * drag;
    if (!mask) car.vy = ground.sx * car.vx + ground.sz * car.vz;
  }
  car.springVelocity += (-car.spring * 150 - car.springVelocity * 20) * dt;
  car.spring = clamp(car.spring + car.springVelocity * dt, -0.065, 0.055);
}

function placeAt(car, rec, initial) {
  const col = car.slot % 2,
    row = Math.floor(car.slot / 2);
  const [x, z] = worldPoint(
    rec,
    initial ? (col ? 1.6 : -1.6) : 0,
    initial ? 4 - row * 2.7 : 1.5,
  );
  Object.assign(car, {
    x,
    y: rec.cy,
    z,
    yaw: rec.angle,
    vx: 0,
    vy: 0,
    vz: 0,
    speed: 0,
    steer: 0,
    steerAngle: 0,
    handbraking: false,
    hardBraking: false,
    brakeLights: false,
    wheelTravel: 0,
    bodyDive: 0, // Reserved in the wire layout; chassis pitch comes from wheel contact.
    roll: 0,
    pitch: 0,
    grounded: true,
    wheelMask: 15,
    grassWheels: 0,
    roadContact: true,
    onTerrain: false,
    offRoadTime: 0,
    stalledTime: 0,
    airTime: 0,
    invertedTime: 0,
    spring: 0,
    springVelocity: 0,
    rollVelocity: 0,
    pitchVelocity: 0,
    hitTick: -999,
    boostTick: -999,
  });
}
export function spawnCar(world, slot = 0) {
  const rec = world.start ||
    world.records[0] || { cx: 0, cz: 0, cy: 0, angle: 0, cos: 1, sin: 0 };
  const car = {
    slot: clamp(Math.floor(slot) || 0, 0, 7),
    checkpoint: 0,
    lastCheckpointTick: null,
    finished: false,
    finishTick: null,
    respawns: 0,
    shieldUntil: 0,
    respawnHeld: false,
    resetTick: -999,
    runStartTick: 0,
    lastCheckpointResetTick: -999,
  };
  placeAt(car, rec, true);
  return car;
}
export function respawnCar(world, car, tick) {
  const rec =
    world.checkpoints[car.checkpoint - 1] || world.start || world.records[0];
  if (!rec) return;
  placeAt(car, rec, car.checkpoint === 0);
  car.shieldUntil = tick + 75;
  car.resetTick = tick;
  car.respawns++;
}
export const DOUBLE_RESET_TICKS = Math.round(1.2 / STEP);

// Only a manual return to a checkpoint arms the second press. Falling, hitting
// a hazard or holding the control cannot discard checkpoint progress or time.
export function fullRestartRequested(car, input, tick) {
  return Boolean(!car.finished && input.respawn && (input.restart ||
    (!car.respawnHeld && (car.checkpoint === 0 ||
      tick - car.lastCheckpointResetTick <= DOUBLE_RESET_TICKS))));
}
export function attemptSeconds(car, tick) {
  return Math.max(0, (car.finishTick ?? tick) - (car.runStartTick ?? 0)) * STEP;
}
function crossing(rec, old, car) {
  if (!rec) return null;
  const [x0, z0] = local(rec, old.x, old.z),
    [x1, z1] = local(rec, car.x, car.z);
  if (z0 >= 0 || z1 < 0) return null;
  const t = -z0 / (z1 - z0);
  const height = old.y + (car.y - old.y) * t - rec.cy;
  return Math.abs(x0 + (x1 - x0) * t) <= 4.65 &&
    height >= -0.55 &&
    height <= 2.8
    ? t
    : null;
}
function railCandidates(world, old, car) {
  const x0 = cellOf(Math.min(old.x, car.x)), x1 = cellOf(Math.max(old.x, car.x));
  const z0 = cellOf(Math.min(old.z, car.z)), z1 = cellOf(Math.max(old.z, car.z));
  if (x0 === x1 && z0 === z1) return world.rails.get(cellKey(x0, z0));
  // An extremely fast crossing should cost at most a scan of the finite track.
  if ((x1 - x0 + 1) * (z1 - z0 + 1) >= world.railBoxes.length) return world.railBoxes;
  const hits = new Set();
  for (let x = x0; x <= x1; x++)
    for (let z = z0; z <= z1; z++)
      for (const box of world.rails.get(cellKey(x, z)) || []) hits.add(box);
  return hits.size ? [...hits] : null;
}

const bodyHalfWidth = 1.22, bodyHalfLength = 2.2;

// Project the tilted body onto a unit axis. Dimensions include the outer
// wheel faces and bumpers and are independent of the cosmetic model.
function bodyProjection(car, frame, nx, ny, nz) {
  const across = nx * frame.cy - nz * frame.sy;
  const along = nx * frame.sy + nz * frame.cy;
  const vertical = along * frame.sp + ny * frame.cp;
  const right = across * frame.cr + vertical * frame.sr;
  const up = vertical * frame.cr - across * frame.sr;
  const forward = along * frame.cp - ny * frame.sp;
  const halfHeight = (VEHICLE.height - 0.08) / 2;
  return {
    center: car.x * nx + car.y * ny + car.z * nz + (halfHeight + 0.08) * up,
    radius: Math.abs(right) * bodyHalfWidth + Math.abs(forward) * bodyHalfLength + Math.abs(up) * halfHeight,
  };
}

// Read-only presentation query. A sustained slide need not trigger hitTick.
// Use the same indexed, joined rails and tilted body as the collision solver.
export function railScrape(world, car) {
  if (!world?.rails?.size || car.ghost || car.finished || !(car.speed > 5)) return;
  const boxes = world.rails.get(cellKey(cellOf(car.x), cellOf(car.z)));
  if (!boxes) return;
  const frame = contactFrame(car);
  const vertical = bodyProjection(car, frame, 0, 1, 0);
  for (const box of boxes) {
    const alongX = box.hx > box.hz;
    const speed = Math.abs(alongX ? car.vx : car.vz);
    if (!(speed > 5) || Math.abs(vertical.center - box.y) >= vertical.radius + box.hy) continue;
    const cross = alongX ? bodyProjection(car, frame, 0, 0, 1) : bodyProjection(car, frame, 1, 0, 0);
    const delta = cross.center - (alongX ? box.z : box.x);
    const gap = Math.abs(delta) - cross.radius - (alongX ? box.hz : box.hx);
    if (Math.abs(gap) > 0.035) continue;
    const nx = alongX ? 0 : Math.sign(delta), nz = alongX ? Math.sign(delta) : 0;
    const nose = frame.sy * nx + frame.cy * nz;
    const side = frame.cy * nx - frame.sy * nz;
    const corner = wheelFootprint(car, -Math.sign(side) * bodyHalfWidth,
      Math.abs(nose) < 0.02 ? -VEHICLE.wheelbase / 2 : -Math.sign(nose) * bodyHalfLength, frame, 0.5);
    const along = alongX ? corner.x - box.x : corner.z - box.z;
    if (Math.abs(along) > (alongX ? box.hx : box.hz) + 0.04) continue;
    return {
      x: alongX ? corner.x : box.x + nx * box.hx,
      y: clamp(box.y, vertical.center - vertical.radius, vertical.center + vertical.radius),
      z: alongX ? box.z + nz * box.hz : corner.z,
      nx, nz, speed,
    };
  }
}

function railAxes(old, car) {
  const start = contactFrame(old), end = contactFrame(car);
  const normals = [[1, 0, 0], [0, 0, 1], [0, 1, 0]];
  if (Math.abs(end.sy * end.cy) > 1e-6)
    normals.push([end.cy, 0, -end.sy], [end.sy, 0, end.cy]);
  return normals.map(([nx, ny, nz]) => ({
    nx, ny, nz, start: bodyProjection(old, start, nx, ny, nz),
    end: bodyProjection(car, end, nx, ny, nz),
  }));
}

// Each face supplies a time interval during which the bodies overlap on its
// axis. Intersecting those intervals finds the entry side even if the nose
// passes completely through a thin rail within a single physics substep.
function sweepRail(axes, box) {
  let entry = -Infinity, exit = 1, nearest = -Infinity;
  let firstFace, insideFace;
  for (const { nx, ny, nz, start, end } of axes) {
    const center = box.x * nx + box.y * ny + box.z * nz;
    const radius = box.hx * Math.abs(nx) + box.hy * Math.abs(ny) + box.hz * Math.abs(nz);
    for (const sign of [-1, 1]) {
      const before = sign * (start.center - center) - start.radius - radius;
      const after = sign * (end.center - center) - end.radius - radius;
      if (before > 0 && after > 0) return null;
      if (before > nearest) {
        nearest = before;
        insideFace = { nx: sign * nx, ny: sign * ny, nz: sign * nz, gap: after };
      }
      if (before > after) {
        const time = before / (before - after);
        if (time > entry) {
          entry = time;
          firstFace = { nx: sign * nx, ny: sign * ny, nz: sign * nz, gap: after };
        }
      } else if (after > before) {
        exit = Math.min(exit, before / (before - after));
      }
      if (exit < Math.max(0, entry)) return null;
    }
  }
  const face = nearest > 0 ? firstFace : insideFace;
  return face && face.gap < -1e-8 && entry <= 1
    ? { ...face, time: Math.max(0, entry) } : null;
}

function resolveRails(world, old, car, tick) {
  if (!world.rails.size) return;
  const candidates = railCandidates(world, old, car);
  if (!candidates?.length) return;
  // Slides can meet a second face at a corner. Re-test the corrected path.
  for (let iteration = 0; iteration < 3; iteration++) {
    const axes = railAxes(old, car);
    let hit;
    for (const box of candidates) {
      const contact = sweepRail(axes, box);
      if (contact && (!hit || contact.time < hit.time)) hit = contact;
    }
    if (!hit) break;
    const { nx, ny, nz, gap } = hit;
    const correction = 0.0001 - gap;
    car.x += nx * correction;
    car.y += ny * correction;
    car.z += nz * correction;
    const incoming = car.vx * nx + car.vy * ny + car.vz * nz;
    if (incoming < 0) {
      car.vx -= incoming * nx;
      car.vy -= incoming * ny;
      car.vz -= incoming * nz;
      if (incoming < -2 && tick - car.hitTick > 10) car.hitTick = tick;
    }
  }
}

function contacts(world, car, tick, dt, old) {
  const radius = VEHICLE.radius;
  for (const rec of nearby(world, car.x, car.z)) {
    if (rec.rails || !dyn.has(rec.tile.type)) continue;
    if (car.y > rec.cy + 6 || car.y + VEHICLE.height < rec.cy - 0.35) continue;
    const [lx, lz] = local(rec, car.x, car.z);
    if (Math.abs(lx) > 7 || Math.abs(lz) > 7) continue;
    for (const p of obstaclePose(rec.tile, tick, world)) {
      const dx = lx - p.x,
        dz = lz - p.z;
      const pa = Math.cos(p.yaw),
        pb = Math.sin(p.yaw);
      const px = dx * pa - dz * pb,
        pz = dx * pb + dz * pa;
      if (p.solid === false) {
        if (car.finished) continue;
        if (
          Math.abs(px) > p.w / 2 ||
          Math.abs(pz) > p.d / 2 ||
          Math.abs(car.y - rec.cy) > 0.65
        )
          continue;
        if (p.kind === 'fan') {
          car.vx += rec.cos * 19 * dt;
          car.vz -= rec.sin * 19 * dt;
        }
        if (p.kind === 'hazard' && p.active && car.shieldUntil <= tick) {
          respawnCar(world, car, tick);
          return true;
        }
        if (p.kind === 'jumpPad' && car.grounded && tick - car.boostTick > 32) {
          car.vy = 9.2;
          car.vx += rec.sin * 5;
          car.vz += rec.cos * 5;
          car.grounded = false;
          car.wheelMask = 0;
          car.grassWheels = 0;
          car.boostTick = tick;
        }
        const triggered = world.obstacleTicks[rec.tile.id];
        if (
          p.kind === 'trapdoor' &&
          car.grounded &&
          (triggered === undefined || tick - triggered > 215)
        )
          world.obstacleTicks[rec.tile.id] = tick;
        continue;
      }
      if (
        !p.active ||
        car.y + VEHICLE.height < rec.cy + p.y - p.h / 2 ||
        car.y + 0.08 > rec.cy + p.y + p.h / 2
      )
        continue;
      let nx, nz, depth;
      if (p.shape === 'cylinder') {
        const dist = Math.hypot(px, pz);
        depth = radius + p.w / 2 - dist;
        nx = dist ? px / dist : 0;
        nz = dist ? pz / dist : -1;
      } else {
        nx = px - clamp(px, -p.w / 2, p.w / 2);
        nz = pz - clamp(pz, -p.d / 2, p.d / 2);
        const dist = Math.hypot(nx, nz);
        if (dist < 1e-8) {
          const ex = p.w / 2 - Math.abs(px),
            ez = p.d / 2 - Math.abs(pz);
          nx = ex < ez ? Math.sign(px) || 1 : 0;
          nz = ex < ez ? 0 : Math.sign(pz) || -1;
          depth = radius + Math.min(ex, ez);
        } else {
          nx /= dist;
          nz /= dist;
          depth = radius - dist;
        }
      }
      if (depth <= 0) continue;
      const a = rec.angle + p.yaw;
      const wx = nx * Math.cos(a) + nz * Math.sin(a),
        wz = -nx * Math.sin(a) + nz * Math.cos(a);
      car.x += wx * depth;
      car.z += wz * depth;
      const normalSpeed = car.vx * wx + car.vz * wz;
      if (normalSpeed < 0) {
        car.vx -= wx * normalSpeed * 1.12;
        car.vz -= wz * normalSpeed * 1.12;
      }
      if (tick - car.hitTick > 10) {
        const bounce = p.kind === 'bumper' ? 13 : p.kind === 'spinner' ? 6 : 0;
        car.vx += wx * bounce + (p.motionX || 0) * rec.cos * 0.85;
        car.vz += wz * bounce - (p.motionX || 0) * rec.sin * 0.85;
        car.rollVelocity += clamp(-normalSpeed * 0.055, -1, 1);
        car.hitTick = tick;
      }
    }
  }
  resolveRails(world, old, car, tick);
  return false;
}

export function stepCar(world, car, input = {}, tick = 0, dt = STEP) {
  if (car.finished) return car;
  const pressed = Boolean(input.respawn && !car.respawnHeld);
  const restart = fullRestartRequested(car, input, tick);
  car.respawnHeld = Boolean(input.respawn);
  if (pressed || restart) {
    if (restart) {
      car.checkpoint = 0;
      car.lastCheckpointTick = null;
      car.runStartTick = tick;
    }
    car.lastCheckpointResetTick = restart ? -999 : tick;
    respawnCar(world, car, tick);
    return car;
  }
  return moveCar(world, car, input, tick, dt);
}

function moveCar(world, car, input, tick, dt) {
  // Narrow gates, tyres and guardrails still need contact samples when a
  // boosted car travels several metres in a single authority tick.
  const travel = Math.hypot(car.vx, car.vz) * dt;
  const slices = Math.min(32, Math.max(1, Math.ceil(travel / 1.1)));
  const resets = car.respawns;
  const wasFinished = car.finished;
  for (let i = 0; i < slices; i++) {
    advanceCar(world, car, input, tick, dt / slices, i, slices);
    if (car.finished !== wasFinished || car.respawns !== resets) break;
  }
  return car;
}

function advanceCar(world, car, input, tick, dt, slice, slices) {
  const old = { x: car.x, y: car.y, z: car.z, yaw: car.yaw, pitch: car.pitch, roll: car.roll };
  const enteringVx = car.vx, enteringVz = car.vz;
  const road = sampleSurface(world, car.x, car.z, car.y + 0.45, tick);
  const grassShare = car.grassWheels / 4;
  const looseGround = car.onTerrain && (!car.roadContact || !road);
  const onGround = car.grounded && spansWidth(car.wheelMask) && spansLength(car.wheelMask) && (road || looseGround);
  let lean = 0;
  // The centre can cross the verge while two tyres still carry the car on
  // asphalt. Keep blending the drive forces using the real contact patches.
  const type = looseGround && !(grassShare && car.roadContact) ? 'gravel' : road?.tile.type;
  let sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw);
  let forward = car.vx * sin + car.vz * cos,
    lateral = car.vx * cos - car.vz * sin;
  const gas = unit(input.gas),
    brake = unit(input.brake);
  const steer = clamp(Number.isFinite(input.steer) ? input.steer : 0, -1, 1);
  const previousForward = forward;
  const previousSteerAngle = car.steerAngle;
  car.steer = approach(car.steer, steer, dt * (steer === 0 ? 5.6 : 4.8));
  // With +Y up and the nose pointing along +Z, a driver's right is local -X.
  // This angle drives both the bicycle model and the two visible steering knuckles.
  car.steerAngle = -car.steer * steeringLock(forward);
  car.handbraking = Boolean(input.handbrake && onGround);
  car.hardBraking = Boolean(brake > 0.7 && previousForward > 4 && onGround);
  // The same pedals switch from braking to driving when direction changes.
  car.brakeLights = Boolean(input.handbrake || (forward < -0.6 ? gas > 0 : brake > 0));
  if (onGround) {
    const speed = Math.abs(forward);
    const surfacePower = type === 'gravel' ? 0.75 : type === 'ice' ? 0.65 : 1;
    const drivePower = surfacePower + (GRASS_POWER - surfacePower) * grassShare;
    const engine = forward < -0.6
      ? VEHICLE.braking
      : driveAcceleration(speed) * drivePower;
    const grassRatio = 1 - (1 - GRASS_POWER) * grassShare;
    const brakeForce = forward < 0.7 ? 7.6 * grassRatio : VEHICLE.braking;
    const resistance = type === 'gravel'
      ? 1.4 + 0.075 * speed
      : 0.65 + 0.036 * speed;
    forward += (gas * engine - brake * brakeForce) * dt;
    const coast = resistance * (1 - (previousForward < 0 ? brake : gas));
    const extraBrake = (type === 'brake' ? 25 : 0) + (input.handbrake ? 7.8 : 0);
    forward = approach(forward, 0, (coast + extraBrake) * dt);
    if (type === 'boost') forward += 18 * (1 - grassShare) * dt;
    const reverseLimit = VEHICLE.reverseSpeed * grassRatio;
    const carriedReverse = Math.min(VEHICLE.reverseSpeed, -previousForward - VEHICLE.braking * dt);
    forward = Math.max(-Math.max(reverseLimit, carriedReverse), forward);
    const axleSteer = Math.tan(car.steerAngle);
    const turn = (forward / VEHICLE.wheelbase) * axleSteer *
      (input.handbrake ? 1.20 : 1);
    const change = turn * dt;
    car.yaw = mod(car.yaw + change + Math.PI, TAU) - Math.PI;
    // Rolling tyres pivot around the rear axle. At the chassis centre this
    // gives a sideways component equal to half the wheelbase times yaw rate.
    // Release that constraint on ice or with a locked rear axle so that
    // sideways momentum persists until the tyres recover their grip.
    const surfaceTracking = type === 'ice' ? 0.06 : type === 'gravel' ? 0.74 : 1;
    const tracking = input.handbrake ? 0 : surfaceTracking;
    const slipTurn = change * (1 - tracking);
    const slipCos = Math.cos(slipTurn), slipSin = Math.sin(slipTurn);
    const velocityAlong = forward * slipCos + lateral * slipSin;
    const velocityAcross = lateral * slipCos - forward * slipSin;
    const surfaceGrip = looseGround ? 2.2 : type === 'ice' ? 1.3 : type === 'gravel' ? 7 : 17;
    const grip = input.handbrake ? 0.22 * surfaceGrip : surfaceGrip;
    const targetAcross = 0.5 * forward * axleSteer;
    const previousAcross = 0.5 * previousForward * Math.tan(previousSteerAngle);
    const slip = velocityAcross + tracking * (targetAcross - previousAcross) - targetAcross;
    forward = velocityAlong;
    lateral = targetAcross + slip * Math.exp(-grip * dt);
    sin = Math.sin(car.yaw);
    cos = Math.cos(car.yaw);
    car.vx = sin * forward + cos * lateral;
    car.vz = cos * forward - sin * lateral;
    if (type === 'conveyor') {
      car.vx += road.rec.sin * 19 * dt;
      car.vz += road.rec.cos * 19 * dt;
    }
    lean = clamp(turn * forward * 0.002, -0.052, 0.052);
  }
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  settleCar(world, car, old, tick, dt, lean);
  if (car.grassWheels) slowOnGrass(car, Math.hypot(enteringVx, enteringVz), dt);
  if (contacts(world, car, tick, dt, old)) return car;
  car.wheelTravel += (car.vx * sin + car.vz * cos) * dt;
  car.speed = Math.hypot(car.vx, car.vz);
  if (car.finished) return car;
  car.invertedTime =
    Math.cos(car.roll) * Math.cos(car.pitch) < -0.3 ? car.invertedTime + dt : 0;
  // Start the grace period on first solid off-road contact, not while flying a
  // jump. Re-entering a deck immediately clears both timers. No controls lock.
  if (car.roadContact) {
    car.offRoadTime = 0;
    car.stalledTime = 0;
  } else if (car.onTerrain || car.offRoadTime > 0) {
    car.offRoadTime += dt;
    car.stalledTime = car.onTerrain && car.speed < 0.75 ? car.stalledTime + dt : 0;
  }
  const voidLevel = world.sceneryGround ? world.sceneryGround.y - 2 : -12;
  if (car.y < voidLevel || car.airTime > 5 || car.offRoadTime > 5 ||
      car.stalledTime > 2.25 || (car.invertedTime > 1.4 && !car.onTerrain && !car.offRoadTime)) {
    respawnCar(world, car, tick);
    return car;
  }
  if (car.resetTick === tick) return car;
  if (car.checkpoint < world.checkpoints.length) {
    const fraction = crossing(world.checkpoints[car.checkpoint], old, car);
    if (fraction !== null) {
      car.checkpoint++;
      car.lastCheckpointTick = tick - 1 + (slice + fraction) / slices;
    }
  } else {
    const fraction = crossing(world.finish, old, car);
    if (fraction !== null) {
      car.finished = true;
      car.handbraking = false;
      car.hardBraking = false;
      car.brakeLights = false;
      car.finishTick = Math.max(0, tick - 1 + (slice + fraction) / slices);
    }
  }
  return car;
}

// Play the run-out on a copy. Race timing, ghost samples and network snapshots
// can all keep the exact crossing pose while the camera follows the car.
export class FinishRollout {
  constructor(world, crossing, tick, seconds = 2.4) {
    this.world = world.sceneryGround ? world : {
      ...world, sceneryGround: { y: COAST_WATER_Y - 0.5, sx: 0, sz: 0 },
    };
    this.pose = { ...crossing };
    this.previous = { ...crossing };
    this.tick = Math.ceil(crossing.finishTick);
    this.endTick = this.tick + Math.round(seconds / STEP);
    // A spectator or a reconnect can first see a finisher several seconds later.
    while (this.tick < tick && !this.done) this.step();
  }

  get done() {
    // High finishes can end above a drop. Let the car land before parking it.
    return this.tick >= this.endTick &&
      (this.pose.grounded || this.pose.onTerrain || this.tick >= this.endTick + 2 / STEP);
  }

  step() {
    if (this.done) return;
    Object.assign(this.previous, this.pose);
    moveCar(this.world, this.pose, {}, ++this.tick, STEP);
    const remaining = Math.max(0, this.endTick - this.tick);
    // Coast off the line, then brake on contact with the road or landscape.
    if (remaining >= 2 / STEP || !(this.pose.grounded || this.pose.onTerrain)) return;
    const retained = remaining / (remaining + 1);
    this.pose.vx *= retained;
    this.pose.vz *= retained;
    this.pose.speed *= retained;
    this.pose.brakeLights = this.pose.speed > 0.5;
  }
}

export function collideCars(cars, tick, world) {
  // A car-to-car shove takes place after both cars' individual driving steps.
  // Keep its starting pose so the same rail constraints apply to that motion.
  const displaced = world?.rails.size ? new Map() : null;
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.finished || a.shieldUntil > tick) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (
        b.finished ||
        b.shieldUntil > tick ||
        Math.abs(a.y - b.y) > VEHICLE.height
      )
        continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        dist = Math.hypot(dx, dz),
        overlap = 2 * VEHICLE.radius - dist;
      if (overlap <= 0) continue;
      if (displaced) {
        if (!displaced.has(a)) displaced.set(a, { ...a });
        if (!displaced.has(b)) displaced.set(b, { ...b });
      }
      const nx = dist ? dx / dist : 1,
        nz = dist ? dz / dist : 0;
      a.x -= (nx * overlap) / 2;
      a.z -= (nz * overlap) / 2;
      b.x += (nx * overlap) / 2;
      b.z += (nz * overlap) / 2;
      const impulse = Math.max(
        0,
        ((a.vx - b.vx) * nx + (a.vz - b.vz) * nz) * 0.55,
      );
      a.vx -= impulse * nx;
      a.vz -= impulse * nz;
      b.vx += impulse * nx;
      b.vz += impulse * nz;
    }
  }
  if (displaced) for (const [car, before] of displaced) {
    resolveRails(world, before, car, tick);
    car.speed = Math.hypot(car.vx, car.vz);
  }
}
