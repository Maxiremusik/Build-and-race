import * as T from 'three';
import { plumes } from './plumes.js';

const red = '#d72830', slate = '#545b65', snow = '#e9f2f6', wood = '#7d4c34';
const half = Math.PI / 2;

// Asymmetric spurs, saddles and rock ribs. The snow line is sampled in world
// space so smaller peaks and the steep faces below the crest stay exposed.
function massif(p) {
  if (p.geometries.has('massif')) return;
  const positions = [], indices = [], sides = 14;
  for (let i = 0; i < sides; i++) {
    const a = i * Math.PI * 2 / sides, x = Math.sin(a), z = Math.cos(a);
    const k = .69 + Math.sin(i * 4.4) * .24;
    positions.push(.5 * x, 0, .5 * z,
      .47 * x * k, .25 + .27 * k, .43 * z * k,
      .21 * x * k + .03, .59 + .23 * Math.cos(a * 3), .23 * z * k - .06);
    const col = i * 3, next = (i + 1) % sides * 3;
    for (let r = 0; r < 2; r++) {
      const f = col + r, g = next + r;
      indices.push(f, g, g + 1, f, g + 1, f + 1);
    }
    indices.push(col + 2, next + 2, sides * 3);
  }
  positions.push(.071, 1, -.09);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  p.geometries.set('massif', geo);
  p.geometries.set('tarn', new T.CircleGeometry(.5, 40).rotateX(-half));
  p.geometries.set('dome', new T.SphereGeometry(.5, 20, 9, 0, Math.PI * 2, 0, half));
}

function alps(b) {
  massif(b.p);
  b.shape('plane', '#657759', 0, -15, 0, 2600, 1, 2600);
  for (let i = 0; i < 37; i++) {
    const angle = i * 2.4, r = 571 + b.random() * 230;
    b.site(r * Math.sin(angle), -35, r * Math.cos(angle), i * .37);
    const w = 232 + b.random() * 176, h = 161 + b.random() * 175;
    b.shape('massif', snow, 0, 0, 0, w, h, w * .74, 0, 0, 0, 'alpine');
  }
  for (let i = 0; i < 21; i++) {
    const a = i * 2.4;
    b.site(476 * Math.cos(a), -34, 476 * Math.sin(a), a);
    b.shape('rock', '#51735f', 0, 0, 0, 198, 82 + b.random() * 98, 181, 0, 0, 0, 'stone');
  }
  for (const [x, z, w, h] of [[-335, 66, 186, 168], [-292, 230, 205, 217], [-154, 390, 227, 178],
    [267, 9, 131, 166], [324, 113, 215, 198], [453, 225, 235, 289],
    [-113, -384, 143, 139], [67, -404, 190, 184], [-381, -181, 149, 163]]) {
    b.site(x, -30, z);
    b.shape('massif', snow, 0, 0, 0, w, h, w * .83, 0, 0, 0, 'alpine');
  }
}

function pine(b, x, z, height) {
  const ground = b.ground(x, z);
  if (ground < -6 || ground > 12.4 || !b.clear(x, z, height * .5)) return;
  b.site(x, ground - .3, z);
  const pine = b.random() < .5 ? '#306151' : '#31574d';
  b.shape('cone', pine, 0, height * .61, 0, height * .47, height * .89, height * .47);
  b.box(wood, 0, height * .16, 0, .58, height * .46, .58);
  b.detail(() => {
    for (const j of [0, 1]) {
      const w = height * (.42 - .11 * j);
      b.shape('cone', j ? '#447360' : '#3d6a51', 0, height * (.58 + .22 * j), 0,
        w, height * .61, w, .25);
    }
  }, 155);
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
  // Leave the foreground shore open from the long bridge and village.
  for (const [x, z, h, width] of [
    [-66, -96, 44, 34], [-43, -92, 69, 35], [-18, -90, 56, 43],
    [6, -88, 34, 31], [25, -89, 22, 28],
  ]) {
    b.shape('taper', '#68767e', x, h / 2 - 15, z, width, h, 32, 0, 0, 0, 'stone');
    b.shape('rock', '#4d7054', x, h - 15, z, width, 7, 31);
    for (const offset of [-10, 0, 10])
      b.shape('rock', '#6c7471', x + offset, h * .19 - 7, z - 12, 13.6, h * .87, 18,
        offset, 0, .18, 'stone');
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
  alps(b);
  lake(b);
  gondolas(b);
  village(b);
  observatory(b);
  for (let i = 0; i < 530; i++) {
    const x = b.random() * 493 - 249, z = b.random() * 335 - 295;
    if (z > -142 && z < -74 && x > -145 && x < 140 ||
        z < -248 && z > -280 && x < 27 || z < -196 && z > -228 && x < -50) continue;
    pine(b, x, z, 5 + b.random() * 10);
  }
}
