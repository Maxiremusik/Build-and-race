import { crate, drum, pipeRun, railing, tube, turned } from './kit.js';
import { sign } from './signs.js';

const steel = '#a3a5a6', iron = '#55535c', dark = '#2f2d35', ochre = '#d98a2b', red = '#b4392a', pale = '#c9c2b4';
const concrete = '#9b928b', clad = '#6f7a80', deep = '#46525a', cover = '#b9bcbc', warm = '#ffc27a', beacon = '#ff4a2a';
const ninety = Math.PI / 2;

const bar = (b, from, to, wide = .2, color = iron) => b.beam(color, from, to, wide, wide, 'metal');

// Vertical ladder with a cage, seen as rungs only from close by.
function ladder(b, x, y0, y1, z) {
  for (const s of [-.3, .3]) b.box(ochre, x + s, (y0 + y1) / 2, z, .07, y1 - y0, .07, 'metal');
  b.detail(() => { for (let y = y0 + .4; y < y1; y += .45) b.box(ochre, x, y, z, .6, .04, .05, 'metal'); }, 70);
}

// Hand wheel, stem and yoke on a flanged body.
function valve(b, x, y, z, size = 1, color = red) {
  b.shape('pole', ochre, x, y, z, 1.7 * size, 1.1 * size, 1.7 * size, 0, 0, 0, 'metal');
  b.shape('dome', ochre, x, y + .85 * size, z, 1.5 * size, .7 * size, 1.5 * size, 0, 0, 0, 'metal');
  b.shape('pole', steel, x, y + 1.7 * size, z, .22 * size, 1.5 * size, .22 * size, 0, 0, 0, 'metal');
  b.detail(() => {
    b.shape('wheel', color, x, y + 2.35 * size, z, 2.1 * size, 2.1 * size, 1.5 * size, 0, ninety, 0, 'metal');
    for (const r of [0, ninety]) b.box(color, x, y + 2.35 * size, z, 1.8 * size, .09, .10, 'metal', r);
    for (const s of [-1, 1]) b.box(iron, x + s * .5 * size, y + 1.45 * size, z, .16 * size, 1.1 * size, .3 * size, 'metal');
  }, 140);
}

function floodlight(b, x, z, height, yaw = 0) {
  tube(b, steel, [x, -.2, z], [x, height, z], .26);
  b.box(iron, x, height, z, 2.4, .16, .3, 'metal', yaw);
  for (const s of [-.8, 0, .8]) b.box('#ffe2b0', x + s * Math.cos(yaw), height - .22, z - s * Math.sin(yaw), .6, .26, .42, 'light', yaw);
  b.lamp('#ffcf94', x, height - 1, z, 16, 24);
}

export function coolingTower(b, x, z, steam, world) {
  turned(b.p, 'cooler', [[.5, -.40], [.445, -.28], [.385, -.12], [.335, .06], [.312, .22], [.318, .36], [.338, .49], [.338, .5], [.322, .5], [.300, .34], [.294, .20]], 30);
  b.shape('pole', concrete, x, -.2, z, 34.5, 1.6, 34.5, 0, 0, 0, 'concrete');
  b.shape('pole', '#3a4549', x, .62, z, 33.3, .1, 33.3, 0, 0, 0, 'tinted');
  b.shape('cooler', '#b6aca3', x, 23.6, z, 33, 46, 33, 0, 0, 0, 'concrete');
  b.shape('pole', '#26242a', x, 40.5, z, 19.6, .2, 19.6);
  b.shape('pole', '#1d1c21', x, 5.0, z, 27, 8.4, 27);
  // Crossed legs carry the shell, air enters between them.
  for (let i = 0; i < 18; i++) {
    const a = i * Math.PI / 9, c = a + Math.PI / 18, e = a - Math.PI / 18, ring = (r, t, y) => [x + r * Math.cos(t), y, z + r * Math.sin(t)];
    b.beam('#a59b92', ring(16.6, a, .4), ring(15.9, c, 5.4), .5, .6, 'concrete');
    b.beam('#a59b92', ring(16.6, a, .4), ring(15.9, e, 5.4), .5, .6, 'concrete');
  }
  for (const a of [.4, 2.5, 4.6]) b.box(beacon, x + 11.2 * Math.cos(a), 46.9, z + 11.2 * Math.sin(a), .5, .7, .5, 'light');
  const [wx, wz] = world(x, z);
  steam.push([wx, 43, wz, 34, 62], [wx + 4, 47, wz + 2, 36, 70]);
}

function turbineHall(b) {
  const x = -12, z = -10, w = 58, d = 20;
  b.box(concrete, x, 1.1, z, w + .5, 2.8, d + .5, 'concrete');
  b.box(clad, x, 8.2, z, w, 14.6, d, 'container');
  // Tall glazing between the ribs, both floors lit in the evening shift.
  b.box('#5c7078', x, 6.1, z, w - 6, 7.2, d + .5, 'office');
  b.box(deep, x, 14.4, z, w + .4, 2.4, d + .4, 'container');
  b.box(ochre, x, 13.1, z, w + .5, .28, d + .55, 'metal');
  b.box(iron, x, 15.75, z, w + 1.1, .36, d + 1.1, 'metal');
  for (let i = 0; i <= 11; i++) for (const s of [-1, 1]) b.box(deep, x - w / 2 + 3 + i * (w - 6) / 11, 7.6, z + s * (d / 2 + .3), .5, 11, .42, 'metal');
  // Roof monitor, vents and the duct to the towers.
  b.box(clad, x, 17.0, z, w - 14, 2.3, 6, 'container');
  b.box('#ffcf8c', x, 17.1, z, w - 16, .9, 6.1, 'light');
  b.box(iron, x, 18.3, z, w - 13, .3, 7, 'metal');
  for (let i = 0; i < 4; i++) {
    const at = x - 21 + i * 14;
    b.shape('pole', steel, at, 17, z + 7, 1.9, 2.4, 1.9, 0, 0, 0, 'metal');
    b.shape('dome', steel, at, 18.6, z + 7, 2.5, .9, 2.5, 0, 0, 0, 'metal');
  }
  b.detail(() => railing(b, ochre, x - w / 2, x + w / 2, 15.9, z + d / 2 + .3, { posts: 3 }), 200);
  // End wall towards the arriving cars: a gate, a crane rail and the name.
  const end = x + w / 2;
  b.box('#8f9594', end + .12, 3.6, z + 3, .3, 7, 6.2, 'container');
  b.box(ochre, end + .16, 7.3, z + 3, .4, .4, 7, 'metal');
  b.box(ochre, end + 3.2, 12.2, z + 3, 7, .7, .5, 'metal');
  b.box(red, end + 5, 11.3, z + 3, .8, .9, .8, 'metal');
  b.box(dark, end + .3, 11.4, z - 4.2, .5, 4.6, 10.6, 'metal');
  sign(b, 'GEO 07', '#ffcb69', '#373946', end + .57, 11.4, z - 4.2, 10, 4, ninety);
  b.box(dark, x - 16, 14.4, z + d / 2 + .32, 24, 2.2, .3, 'metal');
  sign(b, 'CALDERA GEOTHERMIE', '#ffcb69', '#373946', x - 16, 14.4, z + d / 2 + .49, 23.4, 1.9);
  for (const at of [-26, -6, 12]) {
    b.box(dark, at, 1.5, z + d / 2 + .3, 1.5, 2.7, .2, 'metal');
    b.box(warm, at, 3.2, z + d / 2 + .5, 1.1, .2, .4, 'light');
    b.lamp('#ffb765', at, 3.4, z + d / 2 + 2.5, 9, 15);
  }
}

// Cyclones part water from steam, drums collect it, stacks let the rest go.
function separators(b, steam, world) {
  for (let i = 0; i < 3; i++) {
    const x = 27 + i * 7.5, z = -9;
    for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) b.box(iron, x + dx, 1.4, z + dz, .3, 3, .3, 'metal');
    b.shape('pole', cover, x, 7.6, z, 3.5, 9.6, 3.5, 0, 0, 0, 'metal');
    b.shape('dome', cover, x, 13.1, z, 3.5, 1.5, 3.5, 0, 0, 0, 'metal');
    b.shape('cone', cover, x, 2.3, z, 3.5, 1.6, 3.5, 0, Math.PI, 0, 'metal');
    for (const y of [4.4, 7.4, 10.4]) b.shape('pole', '#8b8e8f', x, y, z, 3.62, .16, 3.62, 0, 0, 0, 'metal');
    b.shape('pole', iron, x, 9.1, z, 5.6, .14, 5.6, 0, 0, 0, 'metal');
    b.detail(() => {
      for (const y of [9.7, 10.2]) b.shape('wheel', ochre, x, y, z, 5.7, 5.7, .8, 0, ninety, 0, 'metal');
      for (let k = 0; k < 10; k++) b.box(ochre, x + 2.68 * Math.cos(k * .628), 9.7, z + 2.68 * Math.sin(k * .628), .06, 1.1, .06, 'metal');
    }, 170);
    ladder(b, x, .2, 9.2, z + 2.9);
    pipeRun(b, steel, [[x, 13.6, z], [x, 15.6, z], [x, 15.6, -16.5], [17, 15.6, -16.5]], 1.0);
    pipeRun(b, cover, [[x, 5.6, z + 1.6], [x, 5.6, 3], [x, 1.7, 3], [x, 1.7, 9]], 1.1);
    valve(b, x, 1.9, 8.2, .8);
  }
  for (const z of [9, 11.4]) {
    tube(b, cover, [21, 1.7, z], [52, 1.7, z], 1.3);
    b.detail(() => { for (let x = 23; x < 52; x += 4.8) b.shape('pole', ochre, x, 1.7, z, 1.44, .14, 1.44, 0, 0, ninety, 'metal'); }, 170);
  }
  for (let x = 22; x <= 52; x += 6) b.box(concrete, x, .5, 10.2, .8, 1.2, 4.6, 'concrete');
  // Twin silencers of concrete, always boiling.
  for (const x of [57, 64]) {
    b.shape('pole', concrete, x, 3.4, -13, 5.6, 7.2, 5.6, 0, 0, 0, 'concrete');
    b.shape('pole', dark, x, 7.03, -13, 4.8, .1, 4.8);
    b.shape('pole', iron, x, 5.9, -13, 5.8, .3, 5.8, 0, 0, 0, 'metal');
    const [wx, wz] = world(x, -13);
    steam.push([wx, 6.4, wz, 15, 30]);
  }
  pipeRun(b, cover, [[52, 1.7, 9], [60.5, 1.7, 9], [60.5, 1.7, -8.4]], 1.3);
  // Tall vents with aviation bands.
  for (const [x, z] of [[20.5, -21], [24.5, -21]]) {
    tube(b, steel, [x, 0, z], [x, 37, z], 1.5);
    for (const y of [28, 31.4, 34.8]) tube(b, red, [x, y, z], [x, y + 1.7, z], 1.56);
    b.box(beacon, x, 37.4, z, .4, .5, .4, 'light');
  }
  bar(b, [20.5, 20, -21], [24.5, 20, -21], .3);
  bar(b, [20.5, 30, -21], [24.5, 30, -21], .3);
}

function substation(b) {
  b.box(concrete, -55, .06, 3, 21, .3, 16, 'concrete');
  for (const x of [-61, -54, -47]) {
    b.box('#6b7a74', x, 2.1, 0, 3.6, 3.2, 2.6, 'metal');
    b.box('#5c6a65', x, 1.9, 2.0, 3.2, 2.4, 1.3, 'container');
    b.shape('pole', '#7b8a84', x, 4.7, -.4, .9, 3, .9, 0, 0, ninety, 'metal');
    for (const s of [-1, 0, 1]) {
      b.shape('pole', '#7c4b38', x + s, 4.3, .5, .28, 1.5, .28, 0, 0, 0, 'glass');
      b.detail(() => { for (let k = 0; k < 4; k++) b.shape('pole', '#8d5a45', x + s, 3.9 + k * .32, .5, .46, .07, .46); }, 90);
      bar(b, [x + s, 5.05, .5], [x + s, 9.6, 7], .05, dark);
    }
  }
  for (const x of [-64.5, -43.5]) for (const s of [-.6, .6]) bar(b, [x + s, 0, 7 + s], [x, 10.6, 7], .26, steel);
  for (const y of [9.7, 10.5]) b.box(steel, -54, y, 7, 21.4, .22, .3, 'metal');
  b.detail(() => {
    for (let i = 0; i < 12; i++) bar(b, [-64.5 + i * 1.75, 9.7 + .8 * (i % 2), 7], [-62.75 + i * 1.75, 10.5 - .8 * (i % 2), 7], .1, steel);
    // Mesh fence with posts.
    for (const z of [-5, 11]) for (let x = -65.5; x <= -44.5; x += 3) b.box(steel, x, 1.1, z, .09, 2.2, .09, 'metal');
    for (const y of [.5, 1.2, 2.1]) for (const z of [-5, 11]) b.box(steel, -55, y, z, 21, .04, .04, 'metal');
  }, 170);
  b.detail(() => b.box('#f0c63f', -55, 1.5, 11.06, .9, .8, .05), 120);
}

function yard(b) {
  for (const [x, z, size] of [[45, -23, 11], [58, -27, 9]]) {
    b.shape('pole', pale, x, 3.6, z, size, 7.4, size, 0, 0, 0, 'metal');
    b.shape('dome', pale, x, 8.0, z, size * 1.02, 1.5, size * 1.02, 0, 0, 0, 'metal');
    for (const y of [2, 4.4, 7.2]) b.shape('pole', '#a59f93', x, y, z, size * 1.012, .14, size * 1.012, 0, 0, 0, 'metal');
    ladder(b, x, 0, 7.6, z + size / 2 + .12);
  }
  // A site cabin on containers.
  b.box('#a8532f', 3, 1.5, 9.5, 12.2, 2.7, 2.6, 'container');
  b.box('#3f6d72', 3.4, 4.25, 9.5, 12.2, 2.7, 2.6, 'container');
  b.box('#ffdba0', 3.4, 4.5, 10.84, 7.4, 1.1, .06, 'light');
  for (let k = 0; k < 6; k++) b.box(dark, .3 + k * 1.25, 4.5, 10.88, .1, 1.2, .06);
  b.detail(() => {
    for (const [x, z] of [[-14, 5], [-13, 5.6], [-13.2, 4.4], [16.4, 8], [17.3, 8.4]]) drum(b, x < 0 ? '#3d6f7a' : red, x, z);
    for (let i = 0; i < 9; i++) tube(b, i % 2 ? steel : '#8d6b52', [-34, .3 + .42 * Math.floor(i / 4), 5 + (i % 4) * .5], [-22, .3 + .42 * Math.floor(i / 4), 5 + (i % 4) * .5], .4);
    crate(b, -17, 6, 1.4);
    crate(b, -18.7, 6.4, 1.1, 0, .7);
    crate(b, 13.6, 9.4, 1.3);
  }, 130);
  for (const [x, z] of [[-39, 10], [-8, 12], [21, 13], [54, 3]]) floodlight(b, x, z, 11);
}

export function plant(b, steam) {
  const x0 = -324, z0 = 30, world = (x, z) => [x0 + z, z0 - x];
  b.site(x0, 0, z0, ninety);
  b.shape('mound', '#ffffff', 0, -9.05, -13, 176, 18, 92);
  b.box('#6f6a69', 0, -.12, -9, 134, .34, 46, 'concrete');
  for (const [x, z] of [[-46, -34], [-8, -40], [30, -36]]) coolingTower(b, x, z, steam, world);
  turbineHall(b);
  separators(b, steam, world);
  // Small from the start line, and phones only draw them close by.
  b.detail(() => {
    substation(b);
    yard(b);
  }, 235);
}

// Steam lines beside the shoulder: two clad pipes on saddles, with loops that
// take up the heat. Supports leave an opening wherever a road passes below.
export function steamLine(b, x, y, z, yaw, length, steam, { loops = true } = {}) {
  b.site(x, y, z, yaw);
  const bay = 36, count = Math.round(length / bay), turn = 4.2;
  for (const [n, dx] of [-1.3, 1.3].entries()) {
    const path = [[dx, 1.95, -length / 2]];
    for (let i = 0; i < count && loops; i++) {
      const at = -length / 2 + (i + .5) * length / count + (n - .5) * 3.2, rise = 1.95 + turn + n * 1.3;
      path.push([dx, 1.95, at - 2.7], [dx, rise, at - 2.7], [dx, rise, at + 2.7], [dx, 1.95, at + 2.7]);
    }
    path.push([dx, 1.95, length / 2]);
    pipeRun(b, cover, path, 1.75);
    b.detail(() => {
      for (let k = 3; k < length; k += 6) b.shape('pole', '#8c8f90', dx, 1.95, k - length / 2, 1.83, .12, 1.83, 0, ninety, 0, 'metal');
    }, 170);
    for (const s of [-1, 1]) b.shape('pole', ochre, dx, 1.95, s * length / 2, 2.4, .3, 2.4, 0, ninety, 0, 'metal');
  }
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  for (let k = 0; k <= length; k += 12) {
    const along = k - length / 2, px = x + along * sin, pz = z + along * cos;
    if (b.clear(px, pz, 6)) {
      const foot = Math.min(b.ground(px - 2, pz - 2), b.ground(px + 2, pz + 2), b.ground(px, pz)) - 1 - y;
      b.box(iron, 0, .86, along, 5.2, .34, .7, 'metal');
      for (const s of [-1, 1]) {
        b.beam(iron, [s * 2.1, .8, along], [s * 2.7, Math.max(foot, -9), along], .42, .42, 'metal');
        if (foot < -9) b.beam(iron, [s * 2.7, -8.8, along], [s * 3.3, foot, along], .5, .5, 'metal');
        b.box(concrete, s * (foot < -9 ? 3.3 : 2.7), foot + .5, along, 1.5, 2.2, 1.5, 'concrete');
        b.box(steel, s * 1.3, 1.1, along, 1.5, .3, .9, 'metal');
      }
      bar(b, [-2.3, -1.6, along], [2.6, Math.max(foot, -7.5), along], .2);
      bar(b, [2.3, -1.6, along], [-2.6, Math.max(foot, -7.5), along], .2);
      b.box(iron, 0, -1.5, along, 4.8, .26, .3, 'metal');
    }
    if (k % 36 !== 0 || !k || k >= length) continue;
    for (const dx of [-1.3, 1.3]) valve(b, dx, 2.5, along + dx * .8, .8);
    if (b.clear(px, pz, 10)) steam.push([px, y + 3.4, pz, 7, 13]);
  }
}

// A drilling site on its own pad: substructure, lattice mast, driller's cabin,
// pipe rack, mud tanks and generators.
export function drillingRig(b, x, z, yaw) {
  const y = Math.max(0, ...[-7, 7].flatMap(dx => [-7, 7].map(dz => b.ground(x + dx, z + dz)))) + .25;
  b.site(x, y, z, yaw);
  b.shape('mound', '#ffffff', 0, -10.05, -2, 31, 20, 34);
  b.box('#6f6a69', 0, -.06, 0, 21, .3, 20, 'concrete');
  const floor = 5.4;
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) b.box(ochre, s * 4.1, floor / 2, t * 4.1, .55, floor, .55, 'metal');
    b.box(ochre, 0, floor - .3, s * 4.1, 8.8, .6, .5, 'metal');
    b.box(ochre, s * 4.1, floor - .3, 0, .5, .6, 8.8, 'metal');
    bar(b, [-4.1, .2, s * 4.1], [4.1, floor - .5, s * 4.1], .26);
    bar(b, [4.1, .2, s * 4.1], [-4.1, floor - .5, s * 4.1], .26);
    bar(b, [s * 4.1, .2, -4.1], [s * 4.1, floor - .5, 4.1], .26);
  }
  b.box(iron, 0, floor + .12, 0, 9.6, .24, 9.6, 'metal');
  b.box('#26252b', 0, 2.2, 0, 2.6, 4.4, 2.6, 'metal');
  b.detail(() => {
    for (const s of [-1, 1]) railing(b, ochre, -4.7, 4.7, floor + .24, s * 4.7, { posts: 1.9 });
    for (const s of [-1, 1]) for (const h of [.55, 1.05]) b.box(ochre, s * 4.7, floor + .24 + h, 0, .06, .06, 9.4, 'metal');
  }, 170);
  // The mast narrows in steps, braced on all four sides.
  const levels = 7, high = 30, at = (sx, sz, k) => { const w = 3.0 - 2.1 * k / levels; return [sx * w, floor + .2 + high * k / levels, sz * w]; };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(b, at(sx, sz, 0), at(sx, sz, levels), .40, ochre);
  for (let k = 0; k < levels; k++) for (const s of [-1, 1]) {
    bar(b, at(-1, s, k + 1), at(1, s, k + 1), .22, ochre);
    bar(b, at(s, -1, k + 1), at(s, 1, k + 1), .22, ochre);
    const flip = (k + (s > 0)) % 2 ? 1 : -1;
    bar(b, at(-flip, s, k), at(flip, s, k + 1), .17, ochre);
    bar(b, at(s, flip, k), at(s, -flip, k + 1), .17, ochre);
    if (k < 3) {
      bar(b, at(flip, s, k), at(-flip, s, k + 1), .17, ochre);
      bar(b, at(s, -flip, k), at(s, flip, k + 1), .17, ochre);
    }
  }
  const top = floor + high;
  b.box(iron, 0, top + .5, 0, 3.0, .7, 3.0, 'metal');
  for (const s of [-.5, .5]) b.shape('wheel', dark, s, top + 1.5, 0, 1.7, 1.7, 1.2, ninety, 0, 0, 'metal');
  b.box(beacon, 0, top + 2.9, 0, .5, .8, .5, 'light');
  bar(b, [0, top + .9, 0], [0, top + 2.6, 0], .16);
  b.box(iron, 0, floor + 19.4, 1.1, 5, .2, 3.4, 'metal');
  b.box(red, 0, floor + 12.6, 0, 1.4, 2.2, .9, 'metal');
  for (const s of [-.3, .3]) bar(b, [s, floor + 13.6, 0], [s, top, 0], .06, dark);
  tube(b, steel, [0, 0, 0], [0, floor + 11.4, 0], .34);
  for (let k = 1; k < levels; k += 2) for (const s of [-1, 1]) b.box('#ffe0a8', at(s, 1, k)[0], at(s, 1, k)[1], at(s, 1, k)[2] + .25, .5, .26, .2, 'light');
  b.lamp('#ffc88a', 0, floor + 3, 0, 24, 26);
  // Cabin with a lit window, stairs and the ramp for new pipes.
  b.box('#c9cbc6', -3.2, floor + 1.5, -3.1, 2.8, 2.6, 2.8, 'container');
  b.box('#ffd694', -1.77, floor + 1.7, -3.1, .06, 1.1, 1.8, 'light');
  b.box(iron, -3.2, floor + 2.9, -3.1, 3.2, .16, 3.2, 'metal');
  for (const s of [-.6, .6]) b.beam(ochre, [-4.8, floor, 3.2 + s], [-9.6, .1, 3.2 + s], .14, .34, 'metal');
  b.detail(() => { for (let k = 0; k < 12; k++) b.box(iron, -5.0 - k * .4, floor - .3 - k * .43, 3.2, .34, .06, 1.2, 'metal'); }, 120);
  b.shape('box', steel, 0, floor / 2 + .15, 7.7, 1.9, .2, 8.0, 0, .74, 0, 'metal');
  for (let i = 0; i < 9; i++) tube(b, i % 3 ? '#8d8f90' : '#7c5a45', [-2.9 + i * .42, 1.0, 11.6], [-2.9 + i * .42, 1.0, 13.4], .3);
  for (const [k, color] of ['#5d6d6a', '#6a6460', '#5d6d6a'].entries()) {
    b.box(color, 8.0, 1.35, -5.6 + k * 5, 2.6, 2.4, 4.6, 'container');
    b.box(iron, 8.0, 2.62, -5.6 + k * 5, 2.8, .12, 4.8, 'metal');
  }
  b.detail(() => { for (const s of [6.7, 9.3]) for (let k = 0; k < 8; k++) b.box(ochre, s, 3.15, -7.8 + k * 2.0, .06, 1.0, .06, 'metal'); for (const s of [6.7, 9.3]) b.box(ochre, s, 3.65, -.8, .07, .07, 14.2, 'metal'); }, 120);
  b.box('#b5622c', -8.2, 1.5, -6, 3, 2.7, 6, 'container');
  for (const s of [-1, 1]) tube(b, dark, [-8.2, 2.7, -6 + s * 1.6], [-8.2, 5.0, -6 + s * 1.6], .34);
  pipeRun(b, steel, [[8, 2.2, -8.4], [8, 2.2, -9.4], [1.6, 2.2, -9.4], [1.6, floor + 8, -9.4], [1.6, floor + 8, -3.4]], .42);
}
