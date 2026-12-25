import * as T from 'three';
import { plumes } from './plumes.js';

const red = '#d72830', slate = '#545b65', snow = '#e9f2f6', wood = '#7d4c34';
const half = Math.PI / 2;

function shapes(p) {
  if (p.geometries.has('tarn')) return;
  p.geometries.set('tarn', new T.CircleGeometry(.5, 40).rotateX(-half));
  p.geometries.set('dome', new T.SphereGeometry(.5, 20, 9, 0, Math.PI * 2, 0, half));
}

function pine(b, x, z, height) {
  const ground = b.ground(x, z);
  if (ground < -6 || ground > 12.4 || !b.clear(x, z, height * .5)) return;
  b.plant('fir', x, ground - .12, z, height * 1.18, { variants: 3 });
}

function chalet(b, x, z, yaw, floors, shutters) {
  const y = b.ground(x, z) + .5;
  b.site(x, y, z, yaw);
  b.box('#d7c5a3', 0, -4.5, 0, 14, 15.1, 11, 'concrete');
  const height = (floors + 1) * 3;
  b.box(wood, 0, 3 + 1.5 * floors, 0, 14.4, floors * 3, 11.4);
  for (let i = 0; i <= floors; i++) {
    for (const dx of [-5, -1.67, 1.67, 5]) {
      b.box(shutters, dx, i * 3 + 1.7, 5.7, 2.56, 1.68, .17);
      b.box('#5c8795', dx, i * 3 + 1.7, 5.85, 1.44, 1.76, .18, 'glass');
      b.detail(() => {
        b.box('#ffe1aa', dx, i * 3 + 1.7, 5.98, .09, 1.75, .1);
        b.box('#f7d795', dx, i * 3 + 1.9, 5.98, 1.44, .12, .1);
        if (i) b.box(red, dx, i * 3 + 1.03, 7.14, 2.1, .32, .56);
      }, 98);
    }
    if (!i) continue;
    b.box('#603c2e', 0, i * 3 + .14, 6.42, 15.28, .24, 1.65);
    b.box('#ad6d45', 0, i * 3 + .64, 7.15, 15.28, .81, .21);
  }
  for (const side of [-1, 1]) {
    b.shape('box', slate, side * 4, height + 1.46, .4, 9.2, .43, 14.8, 0, 0, -side * .435);
    b.box('#ece0c7', side * 6.39, height + 1, -2.4, .96, 3.4, 1);
  }
  for (let i = 0; i < 6; i++) b.box(wood, 0, height + .22 + i * .5, 0, 11.1 - i * 2.1, .52, 11.4);
  b.detail(() => {
    for (let i = 0; i <= floors; i++)
      for (const z of [-3.2, 0, 3.2]) {
        b.box(shutters, 0, i * 3 + 1.8, z, 14.54, 1.62, 2.39);
        b.box('#506785', 0, i * 3 + 1.8, z, 14.63, 1.67, 1.39, 'glass');
      }
  });
}

function village(b) {
  for (let i = 0; i < 11; i++) {
    const x = -209 + i * 22;
    chalet(b, x, -262 - b.random() * 6, .21, i % 3 ? 2 : 1, i % 3 ? '#477d59' : red);
    if (i < 4) chalet(b, x, -216 + b.random() * 6, Math.PI - .24, 1, red);
  }
  b.site(-73, -1, -215, -half);
  b.box('#eed8a4', 0, .5, 0, 9, 13.4, 22, 'concrete');
  b.box('#f2deaf', 0, 6.53, 7, 5.73, 22.84, 5.73);
  b.shape('cone', '#43665e', 0, 24.18, 7, 8.8, 12.8, 8.8);
  b.shape('disc', '#ffeec7', 0, 14.6, 9.98, 3.76, .16, 3.76, 0, half);
  b.beam(slate, [0, 14.6, 10.1], [1.2, 15.3, 10.1], .17);
  b.beam(slate, [0, 14.6, 10.1], [-.35, 15.49, 10.1], .19);
  b.box(wood, 0, 2.54, 11.17, 2.62, 5.32, .42);
  b.box('#ecbf57', 0, 30.66, 7, .19, 2.92, .19, 'metal');
  b.box('#ecbf57', 0, 31.12, 7, 1.83, .22, .22, 'metal');
  for (const side of [-1, 1]) {
    b.shape('box', '#734036', side * 2.58, 8.44, 0, 6.2, .47, 23.5, 0, 0, -side * .55);
    b.box('#394351', 0, 11.53, 7 + side * 2.91, 2.27, 1.78, .23);
  }
  for (const z of [-8, -3, 2, 7])
    b.box('#315775', 0, 3.78, z, 9.22, 4.21, 1.72, 'glass');
}

function lake(b) {
  b.site(0, 0, 0);
  b.shape('tarn', '#16878d', -10, -4.8, -167, 322, 1, 127, 0, 0, 0, 'lake');
  // A broken wall behind the falls. The scans only have a front, so boulders
  // close the ends and the foot. The shore towards the bridge stays open.
  for (const [i, [x, z, h, width]] of [
    [-66, -96, 44, 34], [-43, -92, 69, 35], [-18, -90, 56, 43],
    [6, -88, 34, 31], [25, -89, 22, 28],
  ].entries()) {
    for (const turn of [0, Math.PI]) {
      b.site(x, h / 2 - 15, z, turn);
      b.shape(i % 2 ? 'crag1' : 'crag0', '#8f938c', 0, 0, 5, width * 1.18, h, 22, 0, 0, 0, 'stone');
    }
    b.site(0, 0, 0);
    b.shape('boulder' + i % 4, '#878b84', x, h * .42 - 15, z, width * .98, h * 1.02, 30, i * 1.3, 0, 0, 'stone');
    b.shape('boulder' + (i + 2) % 4, '#7f847c', x, h - 17, z, width * 1.05, 11, 30, i * 2.1, 0, 0, 'stone');
    for (const offset of [-10, 0, 10])
      b.shape('boulder' + (i + 1) % 4, '#858983', x + offset, h * .12 - 9, z - 13, 13.6, 7 + h * .3, 13,
        offset + i, 0, .12, 'stone');
    for (let k = 0; k < 3; k++) {
      const dx = (k - 1) * width * .3;
      b.plant('fir', x + dx, h - 13.5, z + 3 * Math.sin(k * 2.4 + i), 5 + b.random() * 6, { variants: 3 });
    }
  }
  for (const [x, z, h, w] of [[-45, -106, 59, 9.6], [-38, -107, 58, 3.8], [-26, -105, 46, 5.9]]) {
    b.shape('box', '#d9ebf1', x, -5 + h / 2, z - 2, w, h + .45, 4.2, .21, .08, 0, 'falls');
    b.shape('rock', '#dcecf0', x, -4.81, z - 5, w * 1.8, 2.3, 9, 0, 0, 0, 'falls');
  }
  plumes(b, [[-43, -5, -114, 23, 9.6], [-28, -5, -112, 17, 7.6]], 'mist');
}

function gondolas(b) {
  const span = 246, z = -124;
  // Both lines and every hanger use the same cable equation. The cabins
  // change direction inside the terminal buildings at the ends of the span.
  const cable = u => 37 - 19 * u - 28 * u * (1 - u);
  b.site(0, 0, z);
  for (const t of [0, 1]) {
    const x = (t - .5) * span, y = cable(t);
    b.box('#737982', x, y / 2 - 9, 0, 12, y + 12, 12, 'concrete');
    b.box('#5c6873', x, y - 1, 0, 16, 8.32, 13.8, 'windows');
    b.box(red, x, y + 3, 0, 17.1, 1.25, 14.21, 'metal');
  }
  for (const side of [-1, 1]) {
    const rope = u => [(u - .5) * span, cable(u), side * 3.28];
    for (let i = 0; i < 30; i++) b.beam('#303940', rope(i / 30), rope((i + 1) / 30), .11);
  }
  for (let i = 0; i < 12; i++) {
    b.moving((node, time) => {
      const t = (i / 6 + time * .025) % 2, u = t < 1 ? t : 2 - t;
      node.position.set((u - .5) * span, cable(u), t < 1 ? 3.28 : -3.28);
      node.rotation.z = .031 * Math.sin(time * 1.53 + i);
    }, () => {
      b.box(slate, 0, -.82, 0, .22, 1.82, .25);
      b.box(red, 0, -3.66, 0, 4.42, 3.43, 3.45);
      b.box('#145376', 0, -3.04, 0, 4.56, 1.91, 3.57, 'glass');
      b.box('#423d40', 0, -3.06, 0, .12, 2, 3.6);
      b.box(snow, 0, -4.67, 0, .32, .97, 3.49);
      b.box(snow, 0, -4.67, 0, .99, .31, 3.49);
      b.box(slate, 0, -1.8, 0, 4.57, .23, 3.54, 'metal');
    });
  }
}

function observatory(b) {
  b.site(-28, 20, 190, 2.35);
  b.shape('taper', '#7b8284', 0, -16, 0, 40, 34, 40, -2.35, 0, 0, 'stone');
  b.shape('disc', snow, 0, 6.4, 0, 24, 11.4, 24, 0, 0, 0, 'concrete');
  b.shape('disc', '#174269', 0, 9.63, 0, 24.35, 2.15, 24.35, 0, 0, 0, 'glass');
  b.shape('disc', slate, 0, 12.33, 0, 26, .93, 26, 0, 0, 0, 'metal');
  b.shape('dome', snow, 0, 12.73, 0, 24.8, 24.8, 24.8);
  for (let i = 0; i < 11; i++) {
    const a = i * .149;
    b.shape('box', '#283a4a', 0, 12.73 + Math.sin(a) * 12.36, Math.cos(a) * 12.36,
      4.8, 2.03, .4, 0, -a, 0, 'metal');
  }
  b.shape('disc', '#afc4ce', 0, 22.8, 10.3, 3.68, 11, 3.68, 0, .82, 0, 'metal');
  b.shape('disc', '#193344', 0, 26.59, 14.36, 3.76, .65, 3.76, 0, .82, 0, 'glass');
  b.box('#dcd9c5', -14, 4.25, 0, 13, 7, 13, 'concrete');
  b.box(slate, -14, 8.11, 0, 14, .81, 14);
  b.box('#2f6476', -14, 5.3, 0, 13.3, 2.4, 13.2, 'windows');
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI / 10;
    b.box(slate, Math.sin(a) * 12.07, 9.6, Math.cos(a) * 12.07, .16, 2.27, .29, 'metal', a);
  }
}

export function summitRun(b) {
  shapes(b.p);
  lake(b);
  gondolas(b);
  village(b);
  observatory(b);
  // Fallen rocks lie on the banks, half sunk into the turf.
  for (let i = 0; i < 260; i++) {
    const x = b.random() * 520 - 262, z = b.random() * 540 - 290, y = b.ground(x, z), size = .5 + 3.4 * b.random() ** 3;
    if (y < -4.5 || !b.clear(x, z, size * 2.4)) continue;
    b.site(x, y + size * .12, z, b.random() * 6.28);
    const draw = () => b.shape('boulder' + i % 4, '#9a9a92', 0, 0, 0, size * 1.6, size * .95, size * 1.3, 0, .1, .12, 'stone');
    if (size > 1.5) draw(); else b.detail(draw, 90);
  }
  for (let i = 0; i < 420; i++) {
    const x = b.random() * 520 - 262, z = b.random() * 540 - 290, y = b.ground(x, z);
    if (y < -4 || y > 16 || !b.clear(x, z, 2.2)) continue;
    b.plant('bush', x, y - .05, z, .7 + b.random() * 1.1, { variants: 4 });
  }
  for (let i = 0; i < 760; i++) {
    const x = b.random() * 540 - 272, z = b.random() * 575 - 295;
    if (z > -142 && z < -74 && x > -145 && x < 140 ||
        z < -248 && z > -280 && x < 27 || z < -196 && z > -228 && x < -50) continue;
    pine(b, x, z, 5 + b.random() * 10);
  }
}
