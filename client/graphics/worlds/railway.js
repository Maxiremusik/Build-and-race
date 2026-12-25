import * as T from 'three';
import { cable, upTo, within } from './city-kit.js';
import { sign } from './signs.js';

// Trains, tracks and stations. Every part works in the current site with the
// track along x and the rails at y 0.
export const sodium = '#ff9a3c';
const steel = '#3d4c5c', iron = '#23282f', stone = '#8d8479', signal = '#8fd0ff';
const quarter = Math.PI / 2;
export const PITCH = 13.8; // One coach and its gangway.

export function railShapes(b) {
  const { p } = b;
  for (const shape of ['vault', 'cab']) b.quiet.add(shape);
  if (p.geometries.has('cab')) return;
  // Half round of a coach: straight sides, a flat arch as the roof.
  const arch = [];
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI * i / 6, c = Math.cos(a), s = Math.sin(a);
    arch.push([Math.sign(c) * Math.abs(c) ** .7, s ** .8]);
  }
  p.geometries.set('vault', loft([-.5, .5].map(x => arch.map(([z, y]) => [x, y, z * .5]))));
  // The nose starts with the section of the coach and leans back over the cab.
  const rings = [];
  for (const s of [0, .22, .42, .60, .75, .88, .97, 1]) {
    const wide = 1.525 * (1 - .40 * s ** 3.2), wall = 2.75 - 1.72 * s ** 2.1, crown = .62 - .20 * s, foot = .28 * s ** 4;
    rings.push([[1, foot], [1, .5 * (foot + wall)], ...arch.map(([z, y]) => [z, wall + crown * y]), [-1, .5 * (foot + wall)], [-1, foot]]
      .map(([z, y]) => [5.2 * (1 - (1 - s) ** 1.35), y, z * wide * (y < .4 ? 1 - .12 * s : 1)]));
  }
  p.geometries.set('cab', loft(rings));
}

// Skin over cross-sections with the same number of points, closed at both ends.
function loft(rings) {
  const at = rings.flat(2), index = [], n = rings[0].length;
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i + 1 < n; i++) {
    const a = j * n + i;
    index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  for (const [ring, way] of [[rings[0], 1], [rings.at(-1), 0]]) {
    const low = at.length / 3;
    at.push(...ring.flat());
    for (let i = 1; i + 1 < n; i++) index.push(low, low + i + (way ? 0 : 1), low + i + (way ? 1 : 0));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function bogies(b, x, out, axle) {
  for (const s of [-1, 1]) b.box('#2c3138', x + s * out, .56, 0, 3.0, .30, 2.36, 'metal');
  const wheels = () => {
    for (const s of [-1, 1]) for (const k of [-axle, axle])
      b.shape('pole', '#4a4e54', x + s * out + k, .44, 0, .86, 1.9, .86, 0, quarter, 0, 'metal');
  };
  // A moving part has no fixed distance to the camera.
  if (!b.actor) upTo(b, 190, wheels);
  else if (!b.p.store?.light) wheels();
}

function coach(b, x, paint, motor) {
  b.box(paint, x, 2.28, 0, 13.3, 2.75, 3.05, 'carriage');
  b.shape('vault', '#8d969c', x, 3.65, 0, 13.3, .62, 3.05, 0, 0, 0, 'metal');
  b.box('#1a1d22', x, .80, 0, 12.4, .34, 2.6, 'metal');
  if (b.actor) b.box(iron, x, .50, 0, 4.8, .52, 2.3, 'metal');
  else upTo(b, 300, () => b.box(iron, x, .50, 0, 4.8, .52, 2.3, 'metal'));
  bogies(b, x, 4.6, .95);
  if (b.actor && b.p.store?.light) return;
  b.style = 3;
  b.box('#767f86', x - 2.4, 4.32, 0, 3.0, .32, 1.7, 'gadget');
  b.style = 0;
  if (!motor) return;
  // Pantograph against the contact wire.
  b.beam(iron, [x + 2.6, 4.3, 0], [x + 3.8, 4.8, 0], .08, .08, 'metal');
  b.beam(iron, [x + 3.8, 4.8, 0], [x + 2.8, 5.34, 0], .08, .08, 'metal');
  b.box(iron, x + 2.8, 5.36, 0, .22, .05, 1.7, 'metal');
}

// A whole train with its middle at x. `way` names the end with white lamps.
export function train(b, x, cars, paint, { way = 1, stripe = sodium } = {}) {
  for (let i = 0; i < cars; i++) {
    const at = x + (i - (cars - 1) / 2) * PITCH;
    coach(b, at, paint, i % 3 === 1);
    // Only a train in service has its line of light switched on.
    b.box(stripe, at, 1.0, 0, 13.32, .09, 3.09, b.actor ? 'light' : 'matte');
    if (i) b.box('#14171b', at - PITCH / 2, 2.2, 0, .52, 2.5, 2.3);
  }
  for (const s of [-1, 1]) {
    b.style = s === way ? 0 : 1;
    b.shape('cab', paint, x + s * (cars * PITCH / 2 - .25), .905, 0, 1, 1, 1, s < 0 ? Math.PI : 0, 0, 0, 'carriage');
  }
  b.style = 0;
}

// Ballast, sleepers and rails on top of a slab. Its width sets their number.
export function trackBed(b, x, y, z, long, wide, colour = '#5b5550') {
  b.style = 8;
  b.box(colour, x, y - .25, z, long, .5, wide, 'plaza');
  b.style = 0;
}

// Contact wire below a catenary, hung from masts at the given stations.
export function overhead(b, stations, z, y = 0) {
  const [from, to] = [stations[0], stations.at(-1)];
  b.box('#1b1e22', (from + to) / 2, y + 5.42, z, to - from, .035, .035);
  for (let i = 0; i + 1 < stations.length; i++) {
    const x = stations[i], next = stations[i + 1];
    upTo(b, 420, () => cable(b, [x, y + 6.75, z], [next, y + 6.75, z], .95));
    b.detail(() => {
      for (const t of [.17, .34, .5, .66, .83]) {
        const high = 1.33 - .95 * (1 - (2 * t - 1) ** 2);
        b.box('#1b1e22', x + (next - x) * t, y + 5.42 + high / 2, z, .025, high, .025);
      }
    }, 90);
  }
}

// Mast with a bracket over one track or a portal over several.
export function mast(b, ...design) {
  upTo(b, 480, () => mastParts(b, ...design));
}

function mastParts(b, x, z, tracks, lampColour) {
  b.box(steel, x, 3.6, z, .30, 7.4, .30, 'metal');
  b.box('#6c6a66', x, .15, z, .7, .5, .7, 'concrete');
  const far = tracks.at(-1), way = Math.sign(far - z);
  b.box(steel, x, 6.95, (z + far + way * .5) / 2, .14, .16, Math.abs(far - z) + .5, 'metal');
  b.beam(steel, [x, 5.6, z], [x, 6.9, z + way * 1.5], .09, .09, 'metal');
  for (const at of tracks) b.box('#6d3b2a', x, 6.62, at, .12, .42, .12, 'metal');
  if (!lampColour) return;
  b.box(iron, x, 5.9, z - way * .75, .16, .10, 1.4, 'metal');
  b.box(lampColour, x, 5.83, z - way * 1.0, .24, .05, .8, 'light');
}

const curve = (n, wide, low, high) => Array.from({ length: n + 1 }, (_, i) => {
  const a = Math.PI * i / n;
  return [low + high * Math.sin(a), -wide * Math.cos(a)];
});

// Points on two arcs joined by a lattice: one rib of the great roof.
function rib(b, x, outer, inner, colour) {
  for (let i = 0; i + 1 < outer.length; i++) {
    b.beam(colour, [x, ...inner[i]], [x, ...inner[i + 1]], .34, .26, 'metal');
    b.beam(colour, [x, ...outer[i]], [x, ...inner[i + 1]], .16, .16, 'metal');
    if (i) b.beam(colour, [x, ...outer[i]], [x, ...inner[i]], .16, .16, 'metal');
  }
}

export const HALL = 11.9; // Rails in the station above the road.
const N = 12;

// The terminus over the metro tunnel, 36 m wide. Site: road level in the middle
// of the tunnel. Below 9.3 m the bore keeps its width of twelve metres free.
export function stationHall(b, length, { through = false } = {}) {
  const L = length / 2, wall = '#6f4738';
  for (const s of [-1, 1]) {
    b.box(wall, 0, -9.2, s * 16.95, length - 2.6, 47.6, 2.0, 'brickwork');
    b.box(stone, 0, 14.95, s * 16.9, length - 2, .8, 2.7, 'concrete');
    b.box('#4a5158', 0, 15.6, s * 17.6, length - 2, .5, .5, 'metal');
    for (let x = -L + 6; x < L; x += 12) b.box('#7b5546', x, -9, s * 18.1, 1.5, 47, .5, 'brick');
  }
  // Floor, four tracks and two platforms.
  b.box('#57524d', 0, 10.4, 0, length - 1, 1.9, 31.8, 'concrete');
  for (const z of [-12.2, -2.4, 2.4, 12.2]) trackBed(b, 0, HALL, z, length - .6, 4.6);
  for (const s of [-1, 1]) {
    b.box('#77706a', 0, HALL + .48, s * 7.3, length - 5, .96, 5.4, 'paving');
    for (const e of [-1, 1]) b.box('#e8b04a', 0, HALL + .985, s * 7.3 + e * 2.35, length - 5, .03, .12, 'light');
    for (let x = -L + 12; x < L; x += 24) {
      b.box(steel, x, HALL + 3.2, s * 7.3, .34, 4.6, .34, 'metal');
      b.box(steel, x, HALL + 5.3, s * 7.3, .2, .24, 4.6, 'metal');
      b.box('#dfe7ea', x + 6, HALL + 3.9, s * 7.3, 2.6, .7, .16, 'metal');
      b.box('#1b4b86', x + 6, HALL + 3.9, s * 7.3, 2.3, .46, .19, 'light');
    }
    // A row of sodium lamps hangs over each platform.
    for (let x = -L + 6; x < L; x += 12) {
      b.box(sodium, x, HALL + 7.2, s * 7.3, 1.8, .16, .5, 'light');
      b.box(iron, x, HALL + 7.36, s * 7.3, 2.0, .16, .7, 'metal');
      b.box(iron, x, HALL + 10.6, s * 7.3, .04, 6.4, .04);
      if (Math.round((x + L) / 12) % 2) b.lamp('#ffb070', x, HALL + 6.6, s * 7.3, 60, 26);
    }
  }
  // Roof: zinc at the foot, glass between, a louvred ridge on top.
  const outer = curve(N, 16.6, 15.2, 12.6), inner = curve(N, 15.4, 14.6, 11.6);
  for (let i = 0; i < N; i++) {
    const [y0, z0] = outer[i], [y1, z1] = outer[i + 1], glazed = i > 1 && i < N - 2;
    b.style = 5;
    b.shape('box', glazed ? '#5a6a74' : '#59666c', 0, (y0 + y1) / 2, (z0 + z1) / 2, length - 1.6, .2, Math.hypot(y1 - y0, z1 - z0) + .06,
      0, -Math.atan2(y1 - y0, z1 - z0), 0, glazed ? 'gadget' : 'metal');
    b.style = 0;
    if (i) b.box(steel, 0, y0 - .16, z0, length - 1.6, .3, .3, 'metal');
  }
  b.style = 3;
  b.box('#5a646b', 0, 28.5, 0, length - 8, 1.5, 3.4, 'gadget');
  b.style = 0;
  b.box('#4a545c', 0, 29.4, 0, length - 7, .22, 4.4, 'metal');
  for (let i = 0; i <= length / 12; i++) {
    const draw = () => rib(b, -L + 1.4 + i * (length - 2.8) / (length / 12), outer, inner, '#586b7d');
    upTo(b, i % 2 ? 260 : 420, draw);
  }
  for (const e of [-1, 1]) stationFront(b, e, L, wall);
  for (const z of [-12.2, -2.4, 2.4, 12.2]) overhead(b, Array.from({ length: 5 }, (_, i) => (i - 2) * (length - 6) / 4), z, HALL);
  // Trains at the platforms, their noses near both ends of the hall.
  within(b, 0, HALL, -2.4, () => train(b, -L + 46, 5, '#27456f', { way: -1 }));
  within(b, 0, HALL, 2.4, () => train(b, -L + 52, 4, '#7c3429', { way: -1, stripe: '#ffd9a0' }));
  within(b, 0, HALL, 2.4, () => train(b, L - 38, 4, '#2d5648', { stripe: '#ffd9a0' }));
  within(b, 0, HALL, 12.2, () => train(b, -L + 60, 6, '#b9b4a4', { way: -1, stripe: '#4aa3ff' }));
  if (!through) within(b, 0, HALL, -12.2, () => train(b, 8, 7, '#27456f', { way: -1 }));
}

// Front of the hall: brick towers, the glazed arch with its clock and the
// lit booking halls on both sides of the tunnel.
function stationFront(b, e, L, wall) {
  const x = e * L, at = d => x + e * d, yaw = e * quarter;
  for (const s of [-1, 1]) {
    b.box(wall, at(-.75), -10.8, s * 12.1, 1.5, 44.4, 11.9, 'brickwork');
    b.style = 1;
    b.box('#4a4038', at(.15), 2.2, s * 12.05, .7, 4.6, 10.2, 'shop');
    b.style = 0;
    b.box(stone, at(.2), 4.85, s * 12.05, 1.3, .7, 11.6, 'concrete');
    b.box(iron, at(1.3), 4.45, s * 12.05, 2.2, .14, 10.4, 'metal');
    b.box(sodium, at(2.3), 4.33, s * 12.05, .10, .07, 10.2, 'light');
    b.lamp('#ffb873', at(2.5), 3.6, s * 11, 34, 20);
    for (const z of [6.55, 17.5]) b.box(stone, at(.1), 5.2, s * z, 1.1, 13.2, .9, 'concrete');
    // Slim corner tower with a copper cap.
    b.box(wall, at(-1.9), 6, s * 16.15, 3.7, 39, 3.6, 'brickwork');
    for (const y of [12.2, 19.4, 25.5]) b.box(stone, at(-1.9), y, s * 16.15, 4.3, .6, 4.2, 'concrete');
    b.shape('cone', '#4d7d72', at(-1.9), 28.4, s * 16.15, 4.6, 5.2, 4.6, 0, 0, 0, 'metal');
    b.box(iron, at(-1.9), 31.8, s * 16.15, .1, 2.4, .1, 'metal');
    b.box('#ffb060', at(.02), 22.6, s * 16.15, .1, 3.0, .7, 'light');
  }
  b.box('#5f4a40', at(-.6), 10.55, 0, 1.2, 2.3, 12.4, 'concrete');
  b.box(stone, at(-.3), 11.5, 0, 2.0, .7, 28.2, 'concrete');
  // The mouth of the hall. Trains stand behind it, the fan above it glows.
  const ring = curve(N, 14.0, 14.2, 13.0), light = curve(N, 13.1, 14.2, 12.1);
  for (let i = 0; i < N; i++) {
    b.beam(stone, [at(-.9), ...ring[i]], [at(-.9), ...ring[i + 1]], 1.7, 1.5, 'concrete');
    b.beam('#ffc27a', [at(-.2), ...light[i]], [at(-.2), ...light[i + 1]], .14, .12, 'light');
  }
  const sill = 20.4, bays = 9, w = 23.6 / bays;
  b.box(steel, at(-.9), sill, 0, .8, .7, 25.4, 'metal');
  b.style = 5;
  for (let i = 0; i < bays; i++) {
    const z = (i - (bays - 1) / 2) * w, top = 14.2 + 12.6 * Math.sqrt(1 - (z / 13.6) ** 2);
    b.box('#4a545e', at(-.95), (sill + top) / 2, z, .24, top - sill, w - .16, 'gadget');
    b.style = 0;
    if (i) b.box(steel, at(-.85), (sill + top) / 2, z - w / 2, .5, top - sill, .24, 'metal');
    b.style = 5;
  }
  b.style = 0;
  for (const s of [-1, 1]) b.box(steel, at(-.9), 16.2, s * 7.3, .5, 8.2, .5, 'metal');
  b.shape('disc', iron, at(-.55), 23.8, 0, 5.6, .7, 5.6, 0, 0, quarter, 'metal');
  sign(b, '10', '#1b2430', '#fff3d6', at(-.16), 23.8, 0, 5.0, 5.0, yaw, false, { kind: 'clock', power: 1.0 });
  // Buffer stops of the two inner tracks.
  for (const s of [-1, 1]) {
    b.box('#a33426', at(-3.4), HALL + .9, s * 2.4, .7, .7, 2.6, 'metal');
    b.box('#ff4a30', at(-3.0), HALL + 1.5, s * 2.4, .2, .22, .3, 'light');
  }
  b.box('#233a5c', at(.5), 9.76, 0, .49, 3.64, 22.44, 'metal');
  sign(b, 'METRO  07', '#e8fbff', '#14406e', at(.8), 9.76, 0, 21.86, 3.4, yaw, false, { kind: 'box', power: 1.1 });
  b.lamp('#bfe0ff', at(5), 6.5, 0, 14, 20);
}

// Lattice mast on a brick transmitter house. Site: street level of the house.
export function transmitter(b, roof) {
  const foot = roof + 1.2, top = roof + 50, red = '#a8452f', white = '#c8ccc8';
  b.box('#6b4a3e', 0, (roof - 33) / 2, 0, 21, roof + 33, 21, 'brickwork');
  b.box(stone, 0, roof + .1, 0, 22, .9, 22, 'concrete');
  b.box('#55595d', 0, roof + 2.1, 0, 13, 3.4, 13, 'concrete');
  b.box(stone, 0, roof + 3.9, 0, 13.8, .4, 13.8, 'concrete');
  const wide = y => .55 + 5.2 * (1 - (y - foot) / (top - foot)) ** 1.35;
  const steps = 7, level = Array.from({ length: steps + 1 }, (_, i) => foot + 3 + (top - foot - 3) * (1 - (1 - i / steps) ** 1.25));
  for (let i = 0; i < steps; i++) {
    const [y, up] = [level[i], level[i + 1]], [w, n] = [wide(y), wide(up)], paint = i % 2 ? white : red;
    for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const [qx, qz] = [-sz, sx]; // The next corner round.
      b.beam(paint, [sx * w, y, sz * w], [sx * n, up, sz * n], .46 - i * .035, .46 - i * .035, 'metal');
      b.beam(paint, [sx * w, y, sz * w], [qx * n, up, qz * n], .17, .17, 'metal');
      b.beam(paint, [qx * w, y, qz * w], [sx * n, up, sz * n], .17, .17, 'metal');
      b.beam(paint, [sx * n, up, sz * n], [qx * n, up, qz * n], .2, .2, 'metal');
    }
  }
  // Lookout with a lit gallery, relay drums and the aerial.
  const pod = level[3] + .4;
  b.shape('disc', '#39464f', 0, pod, 0, 9.6, .7, 9.6, 0, 0, 0, 'metal');
  b.shape('disc', '#ffb45c', 0, pod + 1.25, 0, 8.4, 1.5, 8.4, 0, 0, 0, 'light');
  b.shape('disc', '#39464f', 0, pod + 2.4, 0, 9.9, .9, 9.9, 0, 0, 0, 'metal');
  for (let i = 0; i < 12; i++) b.box(iron, 4.22 * Math.cos(i * .5236), pod + 1.25, 4.22 * Math.sin(i * .5236), .16, 1.5, .3, 'metal', -i * .5236);
  for (const [i, a] of [.4, 1.9, 3.3, 4.6, 5.5].entries()) {
    const y = level[2] - 3 + i * 5.2, r = wide(y) + .9;
    if (Math.abs(y - pod) < 2.6) continue;
    b.shape('disc', white, r * Math.cos(a), y, r * Math.sin(a), 2.3, .8, 2.3, -a, 0, quarter, 'metal');
  }
  b.shape('pole', white, 0, top + 5, 0, .5, 10.5, .5, 0, 0, 0, 'metal');
  for (const y of [top + 10.6, level[5], level[2]]) {
    const r = y > top ? 0 : wide(y) + .2;
    for (const s of r ? [-1, 1] : [0]) b.box('#ff4530', s * r, y, s * r, .6, .7, .6, 'light');
  }
  for (const s of [-1, 1]) {
    b.box(iron, s * 5.4, roof + 4.4, 5.4, .8, .6, .8, 'metal');
    b.box('#ffc78a', s * 5.4, roof + 4.76, 5.4, .6, .1, .6, 'light');
  }
}
