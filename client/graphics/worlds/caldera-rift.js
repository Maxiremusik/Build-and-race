import * as T from 'three';
import { columnGeometry } from './basalt-columns.js';
import { plumes } from './plumes.js';
import { rockMaterial } from './rock-face.js';
import { sign } from './signs.js';

const iron = '#555261', ochre = '#f39229', ember = '#ff5d15', silver = '#acaeae';
const dark = '#393342', half = Math.PI / 2;

function shapes(b) {
  const { p } = b;
  for (const [name, ...form] of [['columns', 11, 2, .62], ['cliff', 23, 4, .55]])
    if (!p.geometries.has(name)) p.geometries.set(name, columnGeometry(...form));
  const rock = rockMaterial(p, 'canyon', 'basalt', { tone: true });
  b.skin(['columns'], rock);
  b.skin(['cliff'], rock, { shadow: false });
}

// One stand of columns with the blocks that have fallen from it.
function basalt(b, x, z, h) {
  const w = 5 + b.random() * 9;
  if (!b.clear(x, z, w * 1.15)) return;
  // The lowest corner decides, so no column hangs over a slope.
  const corners = [-w / 2, w / 2].flatMap(dx => [-w / 2, w / 2].map(dz => b.ground(x + dx, z + dz)));
  const foot = Math.min(...corners) - 1, tall = b.ground(x, z) - foot + 4 + h * (.6 + b.random() * .5);
  b.site(x, foot, z);
  b.shape('columns', '#ffffff', 0, tall / 2, 0, w, tall, w);
  b.detail(() => {
    for (let i = 0; i < 4; i++) {
      const a = b.random() * 6.28, r = w * (.55 + .5 * b.random()), size = .6 + 1.5 * b.random();
      const at = x + Math.cos(a) * r, to = z + Math.sin(a) * r;
      if (!b.clear(at, to, size * 3)) continue;
      b.site(at, b.ground(at, to), to, a * 3);
      b.shape('boulder2-lean', '#4c4555', 0, size * .2, 0, size * 1.5, size, size * 1.2, 0, 0, 0, 'stone');
    }
  }, 140);
}

function rim(b) {
  shapes(b);
  // Broken lava flows close the view between the course and the volcano.
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4, r = 430 + b.random() * 210, x = r * Math.sin(a), z = r * Math.cos(a);
    const tall = 70 + b.random() * 80, wide = 110 + b.random() * 90, deep = 70 + b.random() * 40;
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    if (!b.clear(x, z, wide * c + deep * s, wide * s + deep * c)) continue;
    b.site(x, -22, z, a);
    b.shape('cliff', '#ffffff', 0, tall / 2, 0, wide, tall, deep);
  }
  for (let i = 0; i < 112; i++) {
    const x = b.random() * 657 - 330, z = b.random() * 605 - 304;
    if (x < -202 && z < 142 && z > -135) continue;
    basalt(b, x, z, 5 + b.random() * 24);
  }
  for (const [x, z, h] of [[-282, -157, 22], [-239, -180, 14], [-295, 132, 28],
    [-222, 111, 11], [-134, 7, 32], [-127, 81, 35], [87, 80, 18], [206, -74, 39]])
    basalt(b, x, z, h);
}

function coolingTower(b, x, z, steam) {
  if (!b.p.geometries.has('cooler')) {
    const profile = [[.5, -.5], [.37, -.34], [.29, -.12], [.24, .15], [.25, .31], [.28, .5]];
    const curve = profile.map(([r, y]) => new T.Vector2(r, y));
    b.p.geometries.set('cooler', new T.LatheGeometry(curve, 18));
  }
  b.site(x, 0, z);
  b.shape('disc', iron, 0, -6.75, 0, 32, 18.5, 32, 0, 0, 0, 'concrete');
  b.shape('cooler', '#b0a59e', 0, 20.2, 0, 29, 36, 29, 0, 0, 0, 'concrete');
  b.shape('pole', '#bd5232', 0, 37.55, 0, 16.84, 2.3, 16.84);
  b.shape('pole', dark, 0, 38.72, 0, 14.7, .24, 14.7);
  steam.push([x, 37.5, z, 32, 60], [x + 5, 42, z, 33, 55]);
}

// Prefabricated pressure pipes and control wheels. Local +z runs along the
// shoulders. The supports leave an opening for the lower crossing at x=-96.
function pipeline(b, x, y, z, yaw, length, steam) {
  b.site(x, y, z, yaw);
  for (const dx of [-1.26, 1.26]) {
    b.shape('pole', silver, dx, 1.95, 0, 2.21, length, 2.21, 0, half, 0, 'metal');
    for (let k = 0; k <= length; k += 6)
      b.shape('pole', k % 24 ? iron : ochre, dx, 1.95, k - length / 2, 2.43, .23, 2.43, 0, half, 0, 'metal');
  }
  for (let k = 0; k <= length; k += 12) {
    const along = k - length / 2;
    const px = x + along * Math.sin(yaw), pz = z + along * Math.cos(yaw);
    if (b.clear(px, pz, 5)) {
      b.box(iron, 0, -.04, along, 5.54, 1.33, 1.84, 'concrete');
      b.box('#665963', 0, -y / 2 - 8, along, 1.81, 16 + y, 1.52, 'concrete');
    }
    if (k % 36 !== 12) continue;
    b.box(ochre, 0, 3.15, along, 1.41, 3.47, 1.41, 'metal');
    b.shape('pole', dark, 0, 4.91, along, 1.34, .27, 1.34);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      b.box('#d94724', Math.cos(a) * 1.54, 4.38, along + Math.sin(a) * 1.54, .24, .26, 1.33, 'metal', -a);
    }
    if (b.clear(px, pz, 10)) steam.push([px, y + 4.38, pz, 10, 17]);
  }
}

function drillingRig(b, x, z) {
  b.site(x, 0, z, half);
  b.box('#6b6262', 0, -6.32, 0, 16, 17.8, 16, 'concrete');
  for (const s of [-1, 1]) {
    for (const side of [-1, 1]) {
      b.beam(ochre, [s * 5, 2, side * 5], [s * 1.44, 31, side * 1.44], .62, .62, 'metal');
      for (let i = 0; i < 6; i++) {
        const w = 5 - .59 * i, y = 2 + 4.72 * i;
        b.beam(iron, [s * w, y, side * w],
          [-s * (w - .59), y + 4.72, side * (w - .59)], .32, .32, 'metal');
      }
    }
  }
  b.shape('pole', silver, 0, 16, 0, 1.24, 32, 1.24, 0, 0, 0, 'metal');
  b.box(ochre, 0, 31, 0, 5, 2.11, 5);
  b.box(ember, 0, 32.81, 0, .71, 1.44, .71, 'light');
  b.box('#3d3747', 0, 8, 0, 12, .68, 12, 'metal');
  b.box('#ffc568', 0, 8.34, 0, 12.14, .18, 12.14, 'light');
}

export function calderaRift(b) {
  const steam = [];
  rim(b);
  for (const z of [-9, 35, 79]) coolingTower(b, -326, z, steam);
  b.site(-304, 0, 49, half);
  b.box('#544954', 0, -2, 0, 72, 28, 18, 'container');
  b.box('#82a497', 0, 8, 0, 70, 4, 18.18, 'windows');
  b.box('#efb452', -4.5, 11.21, 0, 63.2, .26, 18.47, 'light');
  b.box(iron, 31, 7, 0, 10, 17, 19, 'metal');
  sign(b, 'GEO  07', '#ffcb69', '#373946', 36.1, 11.92, 0, 15, 4.13, half);
  drillingRig(b, -294, -27);
  drillingRig(b, -239, 27);
  drillingRig(b, -235, 79);
  pipeline(b, -283, 0, 36, 0, 144, steam);
  pipeline(b, -245, 0, 52, 0, 120, steam);
  pipeline(b, -119, 24, 65, half, 120, steam);
  pipeline(b, 147, 9, -163, half, 48, steam);
  plumes(b, steam, 'steam');
}
