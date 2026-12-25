import * as T from 'three';
import { getCourse, getCourseSectors } from '../../../shared/courses.js';
import { TILE_DEFS } from '../../../shared/tiles.js';

// Parts shared by both city courses: clearance tests, cables, roofs, towers
// and the lower city under the raised streets.
export const GROUND = -33;
const half = Math.PI / 2;

export function cityShapes(b) {
  const { p } = b;
  for (const shape of ['sag', 'lantern', 'hoop', 'plane', 'rock', 'eaves', 'cone', 'disc']) b.quiet.add(shape);
  if (p.geometries.has('sag')) return;
  // Hanging cable between two points, one metre long and one metre deep.
  const at = [], normal = [], index = [], steps = 7;
  for (let i = 0; i <= steps; i++) {
    const x = i / steps - .5, y = 4 * x * x - 1;
    for (let k = 0; k < 3; k++) {
      const a = k * 2.0944;
      at.push(x, y, 0);
      normal.push(0, Math.cos(a), Math.sin(a));
      if (i < steps) {
        const p0 = i * 3 + k, p1 = i * 3 + (k + 1) % 3;
        index.push(p0, p1, p0 + 3, p1, p1 + 3, p0 + 3);
      }
    }
  }
  const sag = new T.BufferGeometry();
  // The thickness is baked in: scaling a cable must not flatten it.
  const position = at.map((v, i) => v + (i % 3 ? normal[i] * .022 : 0));
  sag.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  sag.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  sag.setIndex(index);
  p.geometries.set('sag', sag);
  const lantern = new T.LatheGeometry((p.store?.light ? [[.19, -.5], [.48, -.18], [.48, .18], [.19, .5]] : [[.19, -.5], [.44, -.25], [.5, 0], [.44, .25], [.19, .5]])
    .map(([x, y]) => new T.Vector2(x, y)), p.store?.light ? 6 : 8);
  p.geometries.set('lantern', lantern);
  p.geometries.set('hoop', new T.TorusGeometry(.5, .007, 5, 72));
  p.geometries.set('eaves', eaves());
}

// Tiled roof of a temple tier: hollow slopes with corners that turn up.
function eaves() {
  const at = [], index = [], n = 8, m = 5;
  const point = (side, u, v) => {
    const r = .5 * (1 - .62 * v), lift = .30 * Math.abs(u) ** 3 * (1 - v) ** 2, y = v ** 1.55 + lift - .5;
    const x = u * r, z = r;
    return [[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]][side];
  };
  for (let side = 0; side < 4; side++) {
    const base = at.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) at.push(...point(side, i / n * 2 - 1, j / m));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const a = base + j * (n + 1) + i;
      index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
    }
    // Soffit back to the wall.
    const low = at.length / 3;
    for (let i = 0; i <= n; i++) {
      const u = i / n * 2 - 1, [x, y, z] = point(side, u, 0), inner = point(side, u * .5, 0);
      at.push(x, y - .06, z, inner[0] * .55, y - .06 - .30 * Math.abs(u) ** 3 + .02, inner[2] * .55);
      if (i < n) index.push(low + i * 2, low + i * 2 + 1, low + i * 2 + 2, low + i * 2 + 1, low + i * 2 + 3, low + i * 2 + 2);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// A second origin inside the current site, for a roof or a balcony.
export function within(b, x, y, z, draw) {
  const outer = b.frame.matrix.clone();
  b.frame.matrix.multiply(new T.Matrix4().makeTranslation(x, y, z));
  draw();
  b.frame.matrix.copy(outer);
}

// Lattice work, rails and running gear, left out where they are too small to
// see. The distance shrinks with the quality setting.
export const upTo = (b, metres, draw) => b.graded(metres, draw, () => {});

// Is this box free of every road, with the headroom the cameras need?
export function free(b, x, z, w, d, low, high, margin = .02) {
  return !b.roads.some(r => x + w / 2 + margin > r.minX && x - w / 2 - margin < r.maxX && z + d / 2 + margin > r.minZ && z - d / 2 - margin < r.maxZ &&
    high > r.minY - .01 && low < r.maxY + 5.05);
}
// The highest roof that neither touches a deck above it nor hides the view
// from the streets around it.
export function ceiling(b, x, z, size, open = 46) {
  let top = Infinity;
  for (const r of b.roads) {
    const away = Math.max(r.minX - x, x - r.maxX, r.minZ - z, z - r.maxZ) - size / 2;
    if (away < .6) top = Math.min(top, r.minY - 7);
    else if (away < open) top = Math.min(top, r.minY - 2.4 + away * .16);
  }
  return top;
}
export const awayFromRoads = (b, x, z) => Math.min(...b.roads.map(r => Math.hypot(Math.max(0, r.minX - x, x - r.maxX), Math.max(0, r.minZ - z, z - r.maxZ))));

// Rectangles already built on, in world space.
export class Plots {
  constructor() { this.list = []; }
  take(x, z, w, d) { this.list.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]); }
  clear(x, z, w, d = w, gap = .5) {
    return !this.list.some(([x0, x1, z0, z1]) => x + w / 2 + gap > x0 && x - w / 2 - gap < x1 && z + d / 2 + gap > z0 && z - d / 2 - gap < z1);
  }
}

export function cable(b, from, to, sag, colour = '#14161b') {
  const [ax, ay, az] = from, [bx, by, bz] = to, along = Math.hypot(bx - ax, bz - az);
  // The shape hangs below its ends. A tilt takes care of unequal heights.
  b.shape('sag', colour, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, Math.hypot(along, by - ay), sag, 1,
    -Math.atan2(bz - az, bx - ax), 0, Math.atan2(by - ay, along), 'matte');
}

export function condenser(b, x, y, z, yaw = 0, k = 1) {
  b.style = 0;
  b.box('#b9b6aa', x, y, z, .92 * k, .66 * k, .36 * k, 'gadget', yaw);
}

// Everything that stands on a flat roof. The site is the middle of the roof.
export function roofClutter(b, w, d, { neon = null, rich = 1 } = {}) {
  const rnd = b.random, kind = Math.floor(rnd() * 5), side = rnd() < .5 ? -1 : 1;
  b.style = 3;
  b.box('#8d9296', side * w * .22, .85, -d * .18, Math.min(4.4, w * .34), 1.5, Math.min(2.4, d * .22), 'gadget');
  if (kind < 2) {
    // Stair hut with a lamp over the door.
    b.box('#716f70', -side * w * .22, 1.4, d * .12, w * .26, 2.8, d * .3, 'concrete');
    b.box('#55595f', -side * w * .22, 2.88, d * .12, w * .26 + .4, .16, d * .3 + .4, 'metal');
    b.box('#ffd9a0', -side * w * .22, 2.45, d * .27 + .05, .5, .12, .08, 'light');
  } else if (kind < 4) {
    // Water tank on legs.
    const r = Math.min(2.6, w * .2);
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
      b.box('#3c4046', -side * w * .2 + i * r * .36, .75, d * .16 + j * r * .36, .12, 1.5, .12, 'metal');
    b.shape('pole', kind === 2 ? '#8a6a4c' : '#a9b0b4', -side * w * .2, 1.5 + r * .55, d * .16, r, r * 1.1, r, 0, 0, 0, kind === 2 ? 'planks' : 'metal');
    b.shape('cone', '#4a4d52', -side * w * .2, 1.5 + r * 1.28, d * .16, r * 1.12, r * .36, r * 1.12, 0, 0, 0, 'metal');
  }
  if (rich > .5) {
    b.style = 3;
    b.box('#777c80', side * w * .1, .45, d * .3, 1.4, .8, 1.4, 'gadget');
    b.box('#9a9d9f', -side * w * .05, .3, -d * .05, w * .5, .34, .42, 'metal');
    b.box('#4c5056', side * w * .38, 2.4, d * .36, .07, 4.8, .07, 'metal');
    b.box('#4c5056', side * w * .38, 3.9, d * .36, 1.3, .05, .05, 'metal');
    b.box('#4c5056', side * w * .38, 4.4, d * .36, .9, .05, .05, 'metal');
  }
  if (neon) {
    for (const s of [-1, 1]) b.box('#2a2d33', s * w * .3, 1.4, d * .40, .14, 2.8, .14, 'metal');
    b.box(neon, 0, 2.6, d * .42, w * .74, .13, .13, 'light');
    b.box(neon, 0, .9, d * .42, w * .74, .13, .13, 'light');
  }
}

// Far and middle distance towers: podium, shaft, setback, crown and mast.
export function tower(b, x, z, width, height, { glass, stone, accent, flats = .3, crown = 0 }) {
  const rnd = b.random, w = width, d = width * (.72 + .3 * rnd()), turn = rnd() < .5 ? 0 : half;
  b.site(x, GROUND, z, turn);
  const housing = rnd() < flats, tint = housing ? stone[Math.floor(rnd() * stone.length)] : glass[Math.floor(rnd() * glass.length)];
  const finish = housing ? 'flats' : 'tower';
  b.style = housing ? Math.floor(rnd() * 4) : crown * 5 + Math.floor(rnd() * 5);
  const plan = Math.floor(rnd() * 4), step = height * (.62 + .2 * rnd());
  b.box(tint, 0, 7, 0, w + 5, 14, d + 5, 'flats');
  if (plan === 0) {
    b.box(tint, 0, height / 2, 0, w, height, d, finish);
    b.box(tint, 0, height + 2.6, 0, w * .62, 5.2, d * .62, 'concrete');
  } else if (plan === 1) {
    b.box(tint, 0, step / 2, 0, w, step, d, finish);
    b.box(tint, 0, height / 2, 0, w * .72, height, d * .74, finish);
  } else if (plan === 2) {
    // Two slabs of different height share a core.
    b.box(tint, -w * .24, height / 2, 0, w * .46, height, d, finish);
    b.box(tint, w * .24, step / 2, d * .06, w * .46, step, d * .86, finish);
    b.box('#2b3038', 0, height * .51, 0, w * .16, height * 1.02, d * .6, 'concrete');
  } else {
    b.box(tint, 0, height * .5, 0, w * .78, height, d * .78, finish);
    for (const s of [-1, 1]) b.box(tint, s * w * .36, step * .46, s * d * .1, w * .28, step * .92, d * .92, finish);
  }
  // A glowing cornice follows the plan of the highest part.
  const [cx, cw, cd] = [[0, .8, .8], [0, .73, .75], [-.24, .47, 1.01], [0, .79, .79]][plan];
  if (rnd() < .4) b.box(accent[Math.floor(rnd() * accent.length)], w * cx, height + .15, 0, w * cw, .5, d * cd, 'light');
  if (rnd() < .5) {
    b.box('#4a4f58', w * .1, height + 9, 0, .5, 14, .5, 'metal');
    b.box('#ff4530', w * .1, height + 16.2, 0, .7, .7, .7, 'light');
  }
}

// Slabs under every road tile close the ditch between asphalt and pavement.
export function aprons(b, tiles, colour) {
  b.site(0, 0, 0);
  // Long diagonals cross their cells as open bridges.
  for (const [i, r] of b.roads.entries()) if (!bends[tiles[i].type] && Math.min(r.maxX - r.minX, r.maxZ - r.minZ) < 13) b.box(colour, (r.minX + r.maxX) / 2, r.minY - .52, (r.minZ + r.maxZ) / 2, r.maxX - r.minX - .02, 1, r.maxZ - r.minZ - .02, 'paving');
}

const turns = [[1, 0], [0, -1], [-1, 0], [0, 1]];
const plain = new Set(['straight', 'boost', 'guardrail', 'brake', 'checkpoint', 'start', 'finish', 'oil', 'narrow', 'cross']);
const bends = { curve90: [6, 1], sweepLeft: [18, 1], sweepRight: [18, -1], grandLeft: [30, 1], grandRight: [30, -1] };

// A stretch of service walk with a rail. The normal points off the road.
// `rise` tilts the walk along a ramp. Where a house stands in the way, the
// two halves are tried on their own.
function walk(b, plots, x, y, z, nx, nz, colours, rise = 0, long = 12) {
  const { rail, lamp, base } = colours, w = nz ? long : 2.5, d = nz ? 2.5 : long;
  if (!free(b, x, z, w, d, y - 1.4, y + 3) || !plots.clear(x, z, w, d, -.3)) {
    if (long > 4) for (const s of [-1, 1])
      walk(b, plots, x + s * nz * long / 4, y + s * rise / 4, z - s * nx * long / 4, nx, nz, colours, rise / 2, long / 2);
    return false;
  }
  b.site(x, y, z, Math.atan2(nx, nz));
  if (rise) b.frame.matrix.multiply(new T.Matrix4().makeRotationZ(Math.atan2(rise, long))).scale(new T.Vector3(Math.hypot(1, rise / long), 1, 1));
  b.box(base, 0, -.62, 0, long, 1.3, 2.5, 'paving');
  upTo(b, 480, () => {
    b.box('#4b4e54', 0, -1.7, .2, long, 1.0, 1.5, 'concrete');
    b.box(rail, 0, 1.12, 1.1, long, .07, .09, 'metal');
    b.box(lamp, 0, .06, 1.1, long, .07, .05, 'light');
  });
  b.detail(() => {
    b.box('#a7a5a0', 0, -.55, -1.12, long, 1.22, .24, 'concrete');
    for (const at of [.38, .62, .86]) b.box(rail, 0, at, 1.1, long, .035, .035, 'metal');
    for (let i = 0; i < long; i += 2.4) b.box(rail, i + 1.2 - long / 2, .56, 1.1, .07, 1.12, .09, 'metal');
  }, 120);
  return true;
}

function mastLamp(b, colour, power = 34, drop = .1) {
  b.shape('pole', '#3b4350', 0, 4.25 - drop / 2, .6, .20, 8.5 + drop, .20, 0, 0, 0, 'metal');
  b.box('#3b4350', 0, 8.35, -.9, .12, .12, 3.2, 'metal');
  b.box('#2c323d', 0, 8.28, -2.0, .42, .14, 1.5, 'metal');
  b.box(colour, 0, 8.18, -2.0, .32, .05, 1.36, 'light');
  b.lamp(colour, 0, 7, -7, power, 24);
}

// Service walks along every straight edge that has no house.
export function walkways(b, plots, tiles, colours) {
  for (const { type, x, z, h, rot } of tiles) {
    const rise = TILE_DEFS[type].heightDelta;
    if (!plain.has(type) && !rise) continue;
    const [cx, cz] = turns[rot];
    let lit = !rise;
    for (const s of [-1, 1]) {
      const px = x * 12 + s * cx * 7.3, pz = z * 12 + s * cz * 7.3, top = h * 3 + Math.max(0, rise);
      if (!walk(b, plots, px, h * 3 + rise / 2, pz, s * cx, s * cz, colours, -s * rise) || lit || !free(b, px, pz, 6, 6, top + 7.4, top + 9)) continue;
      // Ramps have no street lamps of their own.
      b.site(px, top, pz, Math.atan2(s * cx, s * cz));
      mastLamp(b, colours.mast, 34, 1.7);
      lit = true;
    }
  }
}

// Every bend lies in a small square: rings of paving round the pivot, light
// lines that follow the road, masts on the rim and a sight to steer towards.
export function squares(b, plots, tiles, { base, inner, outer, sight, colours, variant = 0 }) {
  tiles.forEach(({ type, x, z, h, rot }, index) => {
    if (!bends[type]) return;
    const [radius, side] = bends[type], [cx, cz] = turns[rot], [fx, fz] = [-cz, cx], r = b.roads[index], y = h * 3;
    const px = x * 12 + side * radius * cx - 6 * fx, pz = z * 12 + side * radius * cz - 6 * fz;
    const mx = (r.minX + r.maxX) / 2, mz = (r.minZ + r.maxZ) / 2, size = r.maxX - r.minX;
    b.site(0, 0, 0);
    b.style = (px > mx ? 1 : 0) + (pz > mz ? 2 : 0) + 4 * variant;
    b.box(base, mx, r.minY - .52, mz, size - .02, 1, size - .02, 'plaza');
    b.style = 0;
    const [ux, uz] = [Math.sign(mx - px), Math.sign(mz - pz)];
    for (let i = 0; i < 5; i++) {
      const a = (i + .5) / 5 * half, c = Math.cos(a), k = Math.sin(a);
      b.lamp(inner, px + ux * c * (radius - 6.2), y + .4, pz + uz * k * (radius - 6.2), 1 + radius * .10, 8);
      b.lamp(outer, px + ux * c * (radius + 6.2), y + .4, pz + uz * k * (radius + 6.2), 3 + radius * .16, 10);
    }
    const aside = -side * (size / 2 - 8);
    for (const [nx, nz] of turns) for (let k = -size / 2 + 6; k < size / 2; k += 12) {
      const ex = mx + nx * (size / 2 + 1.3) + (nz ? k : 0), ez = mz + nz * (size / 2 + 1.3) + (nx ? k : 0);
      if (!walk(b, plots, ex, y, ez, nx, nz, colours) || !free(b, ex, ez, 6, 6, y + 7.4, y + 9)) continue;
      if (nx === fx && nz === fz && Math.abs(k - aside * (cx + cz)) < 11) continue; // Keep the sight clear.
      if (Math.round((k + size / 2) / 12 + (nx ? 0 : 1)) % 2 && size > 24) continue;
      mastLamp(b, colours.mast);
    }
    // The sight stands beyond the bend, where the entry lane points.
    const out = 5 + size / 2, sx = mx + fx * out + aside * cx, sz = mz + fz * out + aside * cz;
    const w = fx ? 3 : 14, d = fx ? 14 : 3;
    if (size > 12 && plots.clear(sx, sz, w, d) && free(b, sx, sz, w, d, y - 4, y + 14)) {
      plots.take(sx, sz, w, d);
      sight(sx, y, sz, Math.atan2(-fx, -fz), index);
    }
  });
}

// The name of a sector hangs over its checkpoint. `draw` works in a site with
// the road at y 0 and the driver coming from +z.
export function sectorGates(b, id, draw) {
  const { tiles } = getCourse(id), gates = tiles.filter(tile => tile.type === 'checkpoint');
  getCourseSectors(id).forEach(({ name, x, y, z }, i) => {
    const tile = gates.find(gate => gate.x * 12 === x && gate.z * 12 === z && gate.h * 3 === y);
    if (!tile || !free(b, x, z, 11, 11, y + 7.3, y + 11)) return;
    const [cx, cz] = turns[tile.rot];
    b.site(x, y, z, Math.atan2(cz, -cx));
    draw(name.toUpperCase(), i);
  });
}

// Towers stand on the street grid of the lower city, away from the race.
export function skyline(b, plots, { near = 52, reach = 640, tall = [58, 96], density = .5, ...palette }) {
  const lean = b.p.store?.light;
  for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) {
    const x = i * 42 + 21, z = j * 42 + 21, r = Math.hypot(x, z), pick = b.random(), rise = b.random(), width = 20 + 8 * b.random();
    if (r > reach || pick > (r < 330 ? density : density * (lean ? .4 : .62))) continue;
    if (awayFromRoads(b, x, z) < near || !plots.clear(x, z, 28)) continue;
    plots.take(x, z, 30, 30);
    tower(b, x, z, width, tall[0] + (tall[1] - tall[0]) * rise ** 1.6 + Math.max(0, r - 300) * .16 * rise, palette);
  }
}

// Blocks of the lower city. They fill the gaps between the raised streets
// with roofs, lit windows and streets far below.
export function lowerCity(b, plots, { walls, neon, reach = 340, finish = 'flats' }) {
  const lean = b.p.store?.light, rnd = b.random;
  b.site(0, 0, 0);
  b.style = 0;
  b.shape('plane', '#23232a', 0, GROUND, 0, 2600, 1, 2600, 0, 0, 0, 'streets');
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const w = 12.6 + rnd() * 1.6, d = 12.6 + rnd() * 1.6, pick = rnd(), tall = rnd(), style = Math.floor(rnd() * 4);
    const x = (i + .5) * 42 + u * 7.3, z = (j + .5) * 42 + v * 7.3;
    if (Math.hypot(x, z) > (lean ? reach - 60 : reach) || !plots.clear(x, z, w, d)) continue;
    const limit = ceiling(b, x, z, 14), top = Math.min(limit - (limit < Infinity ? rnd() * 5 : 0), limit < Infinity ? limit : -10 + tall * 26);
    const height = Math.max(9, top - GROUND);
    if (GROUND + height > limit) continue;
    b.site(x, GROUND + height, z, half * Math.floor(pick * 4));
    b.style = style;
    b.box(walls[Math.floor(pick * walls.length * 3.99) % walls.length], 0, -height / 2, 0, w, height, d, finish);
    if (lean && pick < .5) continue;
    b.detail(() => roofClutter(b, w, d, { neon: tall > .84 ? neon[Math.floor(pick * 97) % neon.length] : null, rich: lean ? 0 : pick }), 120);
  }
}
