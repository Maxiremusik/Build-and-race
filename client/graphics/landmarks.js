// Course furniture is scenery. A site's entire footprint must clear every road
// tile, including overpasses and the multi-cell sweep bends.
import * as T from 'three';
import { makeEmbankments } from './embankments.js';
import { placedPassages, dressPassage } from './passages.js';
import { passageBounds } from '../../shared/course-passages.js';
import { tileBounds } from '../../shared/tiles.js';
import { getCourseLine, getCourseSectors } from '../../shared/courses.js';

const PI = Math.PI;
const ground = { coast: -10.9, neon: -33, canyon: -15 };
const steel = '#435560',
  cream = '#f4dfb6',
  reef = '#249392',
  amber = '#f3ad45';
const pink = '#ff74bb',
  cyan = '#67e5ed',
  basalt = '#713f37',
  rust = '#bd7148';
function extraGeometry(p, key) {
  if (p.geometries.has(key)) return;
  let g;
  if (key === 'landmark-ring') g = new T.TorusGeometry(0.47, 0.03, 6, 36);
  if (key === 'landmark-sail') {
    g = new T.BufferGeometry();
    // A belly in the canvas catches light from either side of the regatta.
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute([
        0, 0, 0,  0, 1, 0,  0.57, 0.46, 0.18,
        1, 0.06, 0.07,  0.28, 0.32, 0.68,
      ], 3),
    );
    g.setIndex([0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0]);
    g.computeVertexNormals();
  }
  if (key === 'landmark-dish') {
    const profile = [];
    for (let i = 0; i <= 6; i++)
      profile.push(new T.Vector2(i / 12, (i / 6) ** 2 * 0.24));
    g = new T.LatheGeometry(profile, 24);
  }
  if (g) p.geometries.set(key, g);
}

// Batch by shape and finish. Per-instance colours keep windows, cliffs, and
// harbour paint in the same draw as other instances of the same geometry.
class District {
  constructor(p) {
    this.p = p;
    this.buckets = new Map();
    this.frame = new T.Object3D();
    this.item = new T.Object3D();
    for (const key of ['landmark-ring', 'landmark-sail', 'landmark-dish'])
      extraGeometry(p, key);
  }
  site(x, y, z, angle) {
    this.frame.position.set(x, y, z);
    this.frame.rotation.set(0, angle, 0);
    this.frame.updateMatrix();
  }
  stamp(type, color, finish = false) {
    const k = type + (finish ? '/light' : '/matte');
    if (!this.buckets.has(k))
      this.buckets.set(k, { type, finish, instances: [] });
    this.item.updateMatrix();
    this.buckets
      .get(k)
      .instances.push([
        new T.Matrix4().multiplyMatrices(this.frame.matrix, this.item.matrix),
        color,
      ]);
  }
  shape(type, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0, glow = false) {
    this.item.position.set(x, y, z);
    this.item.rotation.set(rx, ry, rz, 'YXZ');
    this.item.scale.set(w, h, d);
    this.stamp(type, c, glow);
  }
  beam(c, from, to, width, depth = width, glow = false) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to);
    this.item.position.copy(a).lerp(b, 0.5);
    const direction = b.sub(a);
    this.item.scale.set(width, direction.length(), depth);
    this.item.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      direction.normalize(),
    );
    this.stamp('box', c, glow);
  }
  assemble() {
    const g = new T.Group();
    for (const { type, finish, instances } of this.buckets.values()) {
      const m = new T.InstancedMesh(
        this.p.geometry(type),
        this.p.mat('#ffffff', finish ? 'unlit' : 'paint'),
        instances.length,
      );
      instances.forEach(([matrix, color], i) => {
        m.setMatrixAt(i, matrix);
        m.setColorAt(i, new T.Color(color));
      });
      m.computeBoundingSphere();
      g.add(m);
    }
    return g;
  }
}

function island(b, w, d) {
  b.shape('rock', '#d4b281', 0, -0.6, 0, w, 5, d);
  b.shape('rock', '#baca82', 0, 0.1, 0, w * 0.84, 5, d * 0.86, 0.22);
}
function palm(b, x, z, h) {
  b.beam('#aa8158', [x, 1, z], [x + 0.7, h * 0.61, z - 0.4], 0.4, 0.52);
  b.beam('#b5946d', [x + 0.7, h * 0.61, z - 0.4], [x + 1, h, z + 0.35], 0.37);
  for (let i = 0; i < 8; i++)
    b.shape(
      'leaf',
      i % 2 ? '#478c69' : '#648e52',
      x + 1,
      h,
      z + 0.35,
      h * 0.52,
      h * 0.45,
      h * 0.57,
      (i * PI) / 4 + 0.37,
    );
}
function beacon(b) {
  island(b, 26, 23);
  palm(b, -6, 4, 8);
  palm(b, -8, 1, 10);
  b.shape('disc', '#baaa87', 1, 2, 0, 8, 1.1, 8);
  for (let i = 0; i < 5; i++) {
    const d = 5.2 - i * 0.39;
    b.shape('taper', i % 2 ? '#dd583b' : cream, 1, 4.2 + i * 3.6, 0, d, 3.8, d);
  }
  b.shape('disc', steel, 1, 20.6, 0, 4.8, 0.55, 4.8);
  b.shape('pole', '#ffe2a1', 1, 21.6, 0, 2.9, 1.85, 2.9, 0, 0, 0, true);
  for (let i = 0; i < 8; i++)
    b.shape(
      'pole',
      steel,
      1 + Math.sin((i * PI) / 4) * 1.55,
      21.6,
      Math.cos((i * PI) / 4) * 1.55,
      0.17,
      2.1,
      0.17,
    );
  b.shape('cone', '#b24736', 1, 23.65, 0, 4.5, 2.7, 4.5);
  b.shape('box', cream, -3, 3, 5, 6, 3, 3.3);
  b.shape('box', '#be653c', -3, 4.7, 5, 7, 0.55, 4.3);
}
function regatta(b) {
  const sails = [
    ['#ff9960', '#fff0d1'],
    ['#78d9db', '#288d92'],
    ['#f7dc79', '#ece2be'],
  ];
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * 6,
      z = ((k % 2) - 0.5) * 8,
      h = 7 + k;
    b.shape('rock', '#f1dcb8', x, 0, z, 2.3, 2.1, 6.5);
    b.shape('box', steel, x, 0.9, z, 1.4, 0.3, 3.7);
    b.shape('pole', cream, x, h / 2, z, 0.14, h, 0.14);
    b.shape('landmark-sail', sails[k][0], x, 0.9, z, 3.1, h - 1, 1, PI / 2);
    b.shape('landmark-sail', sails[k][1], x, 1.1, z, 2.4, h - 2.3, 1, -PI / 2);
  }
}
function beach(b) {
  island(b, 29, 21);
  palm(b, 7, -1, 8);
  palm(b, 5, 3, 11);
  // Raised lifeguard hut on the seaward side of the parasols.
  for (const x of [-4.8, -1.2])
    for (const z of [4.8, 7.2]) b.shape('box', steel, x, 2.3, z, 0.28, 3.4, 0.28);
  b.shape('box', '#c9a078', -3, 4, 5.7, 5.1, 0.36, 4.3);
  b.shape('box', '#e9895b', -3, 5.3, 6.5, 4.2, 2.4, 2.6);
  b.shape('box', '#396b72', -3, 5.8, 5.17, 3.5, 0.85, 0.12);
  b.shape('box', cream, -3, 6.6, 6.1, 5.2, 0.28, 4.1, 0, -0.12);
  for (let i = 0; i < 4; i++) {
    const x = ((i % 2) - 0.5) * 7 - 2,
      z = (Math.floor(i / 2) - 0.5) * 7;
    b.shape('pole', '#c9a078', x, 3.1, z, 0.17, 4, 0.17);
    b.shape('cone', i % 2 ? reef : '#f58c53', x, 5, z, 4.7, 1.6, 4.7);
    b.shape('box', '#e6cf96', x + 1, 1.85, z + 1, 1.1, 0.24, 2.6, 0.24);
  }
}
function portCrane(b) {
  b.shape('box', '#54666e', 0, 0.2, 0, 24, 2, 17);
  for (const x of [-5, 5])
    for (const z of [-3, 3]) {
      b.shape('box', '#d66333', x, 7, z, 1.15, 13, 1.13);
      b.beam('#e18841', [x, 0.8, z], [x * 0.65, 13, z], 0.41);
    }
  b.shape('box', '#e67636', 0, 13.5, 0, 14, 2.4, 8);
  b.shape('box', amber, 0, 19.2, 0, 1.5, 11.4, 1.7);
  b.shape('box', '#e17940', 0, 19, 0, 25, 1.1, 2.1);
  // Open truss over the quay, with a glazed operator's cab on the trolley.
  b.shape('box', amber, 0, 21.1, 0, 25, 0.36, 1.25);
  for (let i = 0; i < 8; i++) {
    const x = -12.4 + i * 3.1;
    b.beam(amber, [x, i % 2 ? 21.1 : 19.3, -0.55],
      [x + 3.1, i % 2 ? 19.3 : 21.1, -0.55], 0.31);
  }
  for (const x of [-11, 11]) b.beam('#8b9698', [0, 24.8, 0], [x, 21.1, 0], 0.19);
  b.shape('box', '#315963', 8.8, 17.7, -1.05, 2.6, 2.2, 2.2);
  b.shape('box', cream, 8.8, 16.7, -1.05, 2.8, 0.45, 2.3);
  b.shape('box', steel, 9, 13.4, 0, 0.11, 10, 0.11);
  b.shape('box', reef, 9, 8.4, 0, 4.4, 2.6, 2.2);
  for (let i = 0; i < 5; i++)
    b.shape(
      'box',
      [reef, '#b54839', '#d89746'][i % 3],
      ((i % 3) - 1) * 6,
      2.1 + Math.floor(i / 3) * 2.2,
      5.8,
      5.7,
      2.1,
      2.8,
    );
}
function bridgePylon(b) {
  b.shape('disc', '#73818b', 0, 0, 0, 14, 2.1, 14);
  for (const side of [-1, 1]) {
    b.beam('#f4d8b3', [side * 5, 0, 0], [side * 0.65, 29, 0], 1.55, 2.1);
    for (let i = 0; i < 4; i++)
      b.beam(
        '#c8c1a8',
        [side * 0.6, 27 - i * 2.1, 0],
        [side * (4 + i * 1.4), 5, side * (2 + i * 1.7)],
        0.16,
      );
  }
  b.shape('box', '#d77b48', 0, 29.5, 0, 3, 1.5, 2.2);
}
function turbine(b) {
  b.shape('pole', '#dfa652', 0, 1, 0, 2.6, 4.5, 2.6);
  b.shape('taper', '#e9e7d6', 0, 12.5, 0, 1.65, 23, 1.65);
  b.shape('box', cream, 0, 24, 0, 1.4, 1.1, 2.4);
  for (let i = 0; i < 3; i++) {
    const a = (i * PI * 2) / 3 + 0.3,
      x = Math.sin(a),
      y = Math.cos(a);
    b.beam(cream, [0, 24, 1.28], [x * 5, 24 + y * 5, 1.4], 0.93, 0.21);
    b.beam(
      '#f3ebd4',
      [x * 5, 24 + y * 5, 1.4],
      [x * 11.5, 24 + y * 11.5, 1.4],
      0.34,
      0.16,
    );
  }
}
function pagoda(b) {
  b.shape('box', '#485067', 0, 9, 0, 16, 18, 13);
  for (let i = 0; i < 5; i++) {
    const w = 16 - i * 1.7,
      h = 19 + i * 3.6;
    b.shape('box', '#503a59', 0, h, 0, w, 3.6, w * 0.82);
    b.shape(
      'box',
      i % 2 ? pink : cyan,
      0,
      h + 0.2,
      0,
      w + 0.36,
      0.24,
      w * 0.82 + 0.36,
      0,
      0,
      0,
      true,
    );
    b.shape('taper', '#393345', 0, h + 1.85, 0, w * 1.35, 2.3, w * 1.1, PI / 4);
  }
  b.shape('pole', '#f8c74d', 0, 39.4, 0, 0.45, 5, 0.45, 0, 0, 0, true);
}
function observationWheel(b) {
  const cy = 14,
    r = 10.4;
  for (const z of [-2.2, 2.2]) {
    b.beam(steel, [-5, 0, z], [0, cy, 0], 0.9);
    b.beam(steel, [5, 0, z], [0, cy, 0], 0.9);
  }
  b.shape('landmark-ring', pink, 0, cy, 0, r * 2.1, r * 2.1, 6, 0, 0, 0, true);
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6,
      x = Math.sin(a) * r,
      y = cy + Math.cos(a) * r;
    b.beam('#83809c', [0, cy, 0], [x, y, 0], 0.17);
    b.shape('box', '#4f647b', x, y - 0.65, 0, 1.83, 1.4, 2);
    b.shape('box', i % 3 ? cyan : amber, x, y - 0.48, 0, 1.9, 0.42, 2.08, 0, 0, 0, true);
  }
  b.shape('landmark-ring', cyan, 0, cy, 0, r * 0.64, r * 0.64, 4, 0, 0, 0, true);
}
function arcade(b) {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 6,
      h = [13, 22, 17][i];
    b.shape('box', '#38364e', x, h / 2, 0, 5.3, h, 9.3);
    b.shape(
      'box',
      i % 2 ? cyan : pink,
      x + 2,
      h * 0.65,
      -4.8,
      0.53,
      h * 0.62,
      0.22,
      0,
      0,
      0,
      true,
    );
    for (let j = 2; j < h - 1; j += 3)
      b.shape(
        'box',
        j % 2 ? '#f9a381' : '#92a9c5',
        x,
        j,
        -4.74,
        3.8,
        0.44,
        0.18,
        0,
        0,
        0,
        true,
      );
    b.shape('box', '#60556c', x, 4, -6, 5.4, 0.6, 3);
  }
}
function station(b) {
  for (const z of [-4, 4]) b.shape('box', '#62707b', 0, 5, z, 27, 2, 2.8);
  b.shape('box', steel, 0, 5, 0, 26, 2, 13);
  for (const x of [-10, 0, 10]) {
    for (const z of [-5, 5]) b.shape('box', steel, x, 9, z, 0.58, 7, 0.58);
    // A folded roof marks the island platform from the elevated expressway.
    for (const side of [-1, 1]) {
      b.shape('box', '#82959b', x, 12.3, side * 3.1, 9.8, 0.5, 6.4, 0, -side * 0.15);
      b.shape('box', cyan, x, 12.67, side * 6.26, 9.8, 0.18, 0.14, 0, 0, 0, true);
    }
  }
  for (const x of [-6, 6]) {
    b.shape('box', '#e5cfaa', x, 7.6, 0, 11.55, 3.4, 3);
    b.shape('box', '#5a596d', x, 8.2, 0, 11.34, 1.13, 3.04);
    for (let k = 0; k < 5; k++)
      b.shape(
        'box',
        '#a9e4d9',
        x - 4 + k * 2,
        8.25,
        -1.54,
        1.37,
        0.75,
        0.04,
        0,
        0,
        0,
        true,
      );
    b.shape('box', amber, x, 6.7, 0, 11.55, 0.25, 3.08);
  }
}
function broadcastTower(b) {
  const levels = [0, 12, 23, 34],
    widths = [6, 4, 2.35, 0.7];
  for (let i = 0; i < 3; i++)
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const w = widths[i],
          nw = widths[i + 1];
        b.beam(
          steel,
          [x * w, levels[i], z * w],
          [x * nw, levels[i + 1], z * nw],
          0.7,
        );
        b.beam(
          '#ae764c',
          [x * w, levels[i], z * w],
          [-x * nw, levels[i + 1], z * nw],
          0.27,
        );
      }
  b.shape('disc', amber, 0, 23.3, 0, 9, 1.1, 9, 0, 0, 0, true);
  b.shape('disc', '#344757', 0, 25, 0, 7, 2.9, 7);
  b.shape('pole', '#d2bd90', 0, 37.6, 0, 0.44, 8, 0.44);
  b.shape('rock', '#ff786d', 0, 41.5, 0, 0.85, 0.85, 0.85, 0, 0, 0, true);
}
function transitTower(b) {
  b.shape('box', '#344052', 0, 12, 0, 14, 24, 11);
  b.shape('taper', '#435465', 0, 34, 0, 11, 24, 11, PI / 4);
  b.shape('landmark-ring', amber, 0, 40, -5.7, 8, 8, 3, 0, 0, 0, true);
  b.beam(cream, [0, 40, -5.85], [1.3, 41.8, -5.85], 0.25, 0.2, true);
  b.beam(cream, [0, 40, -5.85], [-1.7, 40.2, -5.85], 0.25, 0.2, true);
  for (let j = 5; j <= 22; j += 4)
    b.shape('box', cyan, 0, j, 0, 14.1, 0.21, 11.1, 0, 0, 0, true);
}
function sandstone(b, k = 1) {
  // Thick ledges alternate with recessed seams. The windward faces retreat
  // together while the pale caprock projects over the softer layer below.
  const strata = [
    [0.28, 1.00, basalt], [0.31, 0.88, rust], [0.07, 0.89, '#efb887'],
    [0.22, 0.70, '#b16a4f'], [0.12, 0.83, '#df9a6a'],
  ];
  for (const [x, z, w, h] of [
    [-3, 0, 13, 16],
    [4, 2, 8, 23],
    [-6, 4, 9, 11],
  ]) {
    let bottom = 0;
    for (const [thickness, breadth, color] of strata) {
      const d = w * breadth * k,
        hh = h * thickness * k;
      b.shape(
        'taper',
        color,
        x * k + bottom * 0.05,
        bottom + hh * 0.5,
        z * k,
        d,
        hh * 1.04,
        d * 0.87,
        0.31,
      );
      bottom += hh;
    }
  }
}
function arch(b) {
  for (const side of [-1, 1]) {
    b.shape('rock', '#924d3e', side * 6, 3, 0, 7.5, 10, 8, 0.1);
    b.shape(
      'rock',
      rust,
      side * 5.6,
      8,
      0,
      5.7,
      10.2,
      6.3,
      0.2,
      0,
      side * 0.08,
    );
    b.shape(
      'rock',
      '#dda372',
      side * 4.2,
      12.5,
      0,
      8,
      6.7,
      5.7,
      0.12,
      0,
      -side * 0.32,
    );
  }
  b.shape('rock', '#da9266', 0, 13.5, 0, 10, 4, 5, 0.28);
}
function camp(b) {
  b.shape('disc', '#be835e', 0, 0.1, 0, 17, 0.4, 15);
  b.shape('pole', '#866e53', -3, 3.3, 0, 1, 6.6, 1);
  b.shape('pole', '#a77e57', -3, 7.8, 0, 4.5, 3, 4.5);
  b.shape('cone', cream, -3, 9.9, 0, 5.2, 1.5, 5.2);
  for (const z of [-2.4, 2.4]) {
    b.shape('box', '#6d6c61', 3, 1.2, z, 5, 2.4, 3.9);
    b.shape('box', '#de965c', 3, 2.7, z, 5.6, 0.65, 4.5, 0, 0, 0.15);
  }
}
function cactus(b) {
  for (const [x, z, h] of [
    [0, 0, 5.7],
    [-3, -1, 3.7],
    [2.8, 2, 4.1],
  ]) {
    b.shape('taper', '#5f7960', x, h / 2, z, 0.75, h, 0.75);
    b.beam('#6f845f', [x, h * 0.49, z], [x + 0.95, h * 0.55, z], 0.45);
    b.shape('pole', '#69835f', x + 0.95, h * 0.64, z, 0.43, h * 0.23, 0.43);
  }
}
function observatory(b) {
  b.shape('disc', '#d7bc97', 0, 3.2, 0, 10.1, 6.4, 10.1);
  b.shape('disc', '#5f898b', 0, 6.45, 0, 10.4, 0.45, 10.4);
  b.shape('box', steel, 0, 8.3, 0, 2.1, 4, 2.5);
  b.shape('landmark-dish', '#ddd5b9', 0, 10.8, 0, 15, 15, 15, 0.2, -0.75);
  b.beam(steel, [-4, 13.7, -0.7], [0, 16, -3.8], 0.17);
  b.beam(steel, [4, 13.7, -0.7], [0, 16, -3.8], 0.17);
  b.shape('rock', amber, 0, 16, -3.8, 0.9, 0.9, 0.9);
}
function highStation(b) {
  for (const x of [-4, 4]) {
    for (const z of [-3, 3]) b.shape('box', steel, x, 4.7, z, 0.65, 9.4, 0.65);
    b.beam(steel, [x, 1, -3], [x, 7.9, 3], 0.35);
    b.beam(steel, [x, 1, 3], [x, 7.9, -3], 0.35);
  }
  b.shape('box', '#cfa27d', 0, 9, 0, 10, 2.4, 7.6);
  b.shape('box', '#74a5a2', 0, 11.3, 0, 8.9, 2.4, 7.2);
  for (const x of [-4.3, -1.45, 1.45, 4.3])
    b.shape('box', cream, x, 11.4, -3.62, 0.18, 2.2, 0.16);
  b.shape('box', '#d7955f', 0, 12.8, 0, 10.2, 0.65, 8.2);
  b.shape('pole', steel, 3, 15, 0, 0.27, 5, 0.27);
  b.shape('box', '#e98d56', 4.1, 16.7, 0, 2, 0.75, 0.08);
}

function palmGrove(b) {
  island(b, 24, 20);
  palm(b, -4, 1, 10);
  palm(b, 0, 3, 13);
  palm(b, 4, -1, 7.6);
}
function containerStack(b) {
  b.shape('box', '#667779', 0, 1, 0, 16, 2, 11);
  for (let row = 0; row < 2; row++)
    for (let col = 0; col < 3; col++) {
      const n = 1 + ((col + row) % 2);
      for (let i = 0; i < n; i++) {
        const x = (col - 1) * 4.7,
          y = 2.1 + i * 2.1,
          z = (row - 0.5) * 3.3;
        b.shape(
          'box',
          [reef, '#d49c54', '#b95e48', '#8a9891'][(row + col + i) % 4],
          x,
          y,
          z,
          4.4,
          2.05,
          3.15,
        );
        for (const k of [-1, 0, 1])
          b.shape('box', '#a9a99c', x + k * 1.1, y, z + 1.6, 0.06, 1.75, 0.04);
      }
    }
}
function canyonPines(b) {
  for (const [x, z, h] of [
    [-3, 1.4, 7],
    [0, 1, 9],
    [3, -1.8, 5],
  ]) {
    b.shape('pole', '#70604d', x, 1.2, z, 0.48, 2.4, 0.48);
    for (let i = 0; i < 3; i++)
      b.shape(
        'cone',
        i % 2 ? '#697c67' : '#526c5f',
        x,
        h * (0.4 + i * 0.22),
        z,
        h * (0.54 - i * 0.12),
        h * (0.6 - i * 0.12),
        h * (0.54 - i * 0.12),
      );
  }
}

// Radius is a conservative footprint in metres for all geometry at this site,
// including its supporting terrain. Majors are hand sequenced from grid to finish.
const site = (draw, r) => ({ draw, r });
const beaconSite = site(beacon, 15),
  beachSite = site(beach, 16),
  boats = site(regatta, 13),
  palms = site(palmGrove, 14);
const crane = site(portCrane, 17),
  pylon = site(bridgePylon, 15),
  rotor = site(turbine, 14),
  stacks = site(containerStack, 11);
const palace = site(pagoda, 16),
  wheel = site(observationWheel, 13),
  neonShops = site(arcade, 13);
const train = site(station, 17),
  mast = site(broadcastTower, 11),
  clock = site(transitTower, 13);
const canyonArch = site(arch, 12),
  butte = site(sandstone, 13),
  waterTank = site(camp, 11),
  sage = site(cactus, 6);
const dish = site(observatory, 12),
  lookout = site(highStation, 9),
  pines = site(canyonPines, 7);
function warehouses(b) {
  b.shape('box', '#49566a', 0, 4.2, 0, 16, 8.4, 10);
  for (let i = 0; i < 3; i++) {
    b.shape('box', '#76848c', (i - 1) * 5.4, 8.6, 0, 5.35, 1, 10, 0.0, 0, 0.13);
    b.shape('box', '#ba9d8a', (i - 1) * 5.4, 2.6, -5.03, 3.5, 4.6, 0.1);
    b.shape(
      'box',
      cyan,
      (i - 1) * 5.4,
      5.8,
      -5.1,
      3.9,
      0.25,
      0.13,
      0,
      0,
      0,
      true,
    );
  }
  b.shape('box', '#434c56', -4, 9.6, 2, 4.6, 1.8, 2.5);
}
const arcadeLow = site(warehouses, 13);
// The wellheads have a common return pipe, copper flanges and a handwheel
// facing the road. Clusters of fractured basalt mark the outer crater rim.
function pumpStation(b) {
  b.shape('box', steel, 0, 0.3, 0, 17, 0.6, 9);
  for (const [x, h] of [[-4.5, 12], [4.5, 8]]) {
    b.shape('pole', '#327477', x, h / 2, 0, 3.6, h, 3.6);
    for (const y of [1.3, h - 1, h])
      b.shape('disc', '#d69158', x, y, 0, 4.2, 0.32, 4.2);
    b.shape('pole', steel, x, h + 0.9, 0, 1.9, 1.8, 1.9);
    b.shape('disc', '#ffad57', x, h + 1.9, 0, 2.1, 0.2, 2.1, 0, 0, 0, true);
    b.shape('pole', '#bc7451', x, 3, 2, 1.1, 4.2, 1.1, 0, PI / 2);
  }
  b.shape('pole', '#c17c53', 0, 3, 4, 1.2, 13, 1.2, 0, 0, PI / 2);
  b.shape('landmark-ring', '#f1b64d', 0, 3, 4.8, 2.8, 2.8, 2.8);
  for (const angle of [0, PI / 3, -PI / 3])
    b.shape('box', '#f1b64d', 0, 3, 4.8, 2.65, 0.12, 0.16, 0, 0, angle);
}
function basaltColumns(b) {
  for (const [x, z, h, width] of [[0, 1, 15, 4.6], [-3.4, 0, 10, 3.8], [2.8, -2, 8, 3.4], [-1.4, -3, 5, 2.6]]) {
    b.shape('pole', '#4c4750', x, h / 2, z, width, h, width);
    b.shape('pole', '#8d6861', x, h - 0.35, z, width + 0.06, 0.7, width + 0.06);
  }
}
const pumps = site(pumpStation, 11), columns = site(basaltColumns, 7);
const composition = {
  'caldera-rift': {
    main: [pumps, columns, mast, rotor, pumps, lookout],
    fringe: [columns, pumps, columns, waterTank, columns, rotor],
    ink: '#226c70',
  },
  'palm-sprint': {
    main: [beaconSite, boats, beachSite, palms, beachSite, boats],
    fringe: [palms, beachSite, boats, palms],
    ink: '#207a74',
  },
  'tidal-viaduct': {
    main: [crane, rotor, pylon, pylon, beaconSite, crane],
    fringe: [stacks, rotor, stacks, pylon],
    ink: '#b56539',
  },
  'neon-switchback': {
    main: [palace, neonShops, wheel, neonShops, palace, train],
    fringe: [neonShops, arcadeLow, neonShops, arcadeLow],
    ink: '#ad3e89',
  },
  'midnight-express': {
    main: [train, clock, neonShops, train, clock, mast],
    fringe: [train, arcadeLow, neonShops, train],
    ink: '#317a9b',
  },
  'redrock-rally': {
    main: [canyonArch, waterTank, butte, canyonArch, butte, waterTank],
    fringe: [sage, butte, canyonArch, sage],
    ink: '#a45038',
  },
  'summit-run': {
    main: [waterTank, lookout, butte, lookout, dish, dish],
    fringe: [pines, butte, pines, lookout],
    ink: '#476e68',
  },
};

function pathData(line, tiles) {
  const segments = [];
  let length = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz);
    if (len < 0.0001) continue;
    segments.push({
      x: a[0],
      z: a[1],
      dx: dx / len,
      dz: dz / len,
      start: length,
      length: len,
    });
    length += len;
  }
  const bounds = tiles.map((tile) => ({ tile, box: tileBounds(tile) }));
  function section(distance) {
    const d = Math.max(0, Math.min(distance, length));
    let l = 0,
      r = segments.length - 1;
    while (l < r) {
      const m = Math.ceil((l + r) / 2);
      if (segments[m].start > d) r = m - 1;
      else l = m;
    }
    const s = segments[l],
      t = d - s.start;
    // At an overpass the nearest tile in race order supplies the correct elevation.
    const fraction = d / length;
    const x = s.x + s.dx * t,
      z = s.z + s.dz * t;
    let best = Infinity,
      y = 0;
    for (let i = 0; i < bounds.length; i++) {
      const { tile, box } = bounds[i];
      if (
        x < box.minX - 0.01 ||
        x > box.maxX + 0.01 ||
        z < box.minZ - 0.01 ||
        z > box.maxZ + 0.01
      )
        continue;
      const score = Math.abs(i / (bounds.length - 1) - fraction);
      if (score < best) {
        best = score;
        y = tile.h * 3;
      }
    }
    return { x, z, y, dx: s.dx, dz: s.dz };
  }
  return { segments, length, bounds, section };
}

function signalPanel(group, b, anchor, text, ink) {
  const { x, y, z, angle } = anchor;
  b.site(x, y, z, angle);
  b.shape('box', steel, 0, 0.1, 0, 0.24, 4.2, 0.24);
  b.shape('box', '#242c31', 0, 2.6, 0, 8.1, 2.55, 0.2);
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#f1eee4';
  ctx.fillRect(0, 0, 12, 160);
  ctx.font = 'bold 50px Barlow, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), 28, 82, 459);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshBasicMaterial({ map: texture });
  mat.addEventListener('dispose', () => texture.dispose());
  const mesh = new T.Mesh(new T.PlaneGeometry(7.94, 2.4), mat);
  mesh.userData.ownsMat = mesh.userData.ownsGeo = true;
  mesh.position.set(
    x + Math.sin(angle) * 0.12,
    y + 2.6,
    z + Math.cos(angle) * 0.12,
  );
  mesh.rotation.y = angle;
  group.add(mesh);
}

function turns(path) {
  const corners = [];
  let pending = null;
  // Consecutive short changes of heading form one authored circular bend.
  for (let i = 1; i < path.segments.length; i++) {
    const s = path.segments[i],
      p = path.segments[i - 1];
    const sin = p.dx * s.dz - p.dz * s.dx;
    if (Math.abs(sin) > 0.012) {
      if (!pending)
        pending = { start: s.start, end: s.start, sign: Math.sign(sin) };
      pending.end = s.start;
    } else if (pending) {
      corners.push(pending);
      pending = null;
    }
  }
  if (pending) corners.push(pending);
  return corners;
}

// Short-radius corners get a distance board on their braking approach. The
// extruded numerals share the existing batched materials with the signposts.
function brakeBoard(district, sample, site, metres) {
  district.site(site.x, sample.y, site.z, Math.atan2(-sample.dx, -sample.dz));
  district.shape('box', steel, 0, 0.84, 0, 0.14, 2.14, 0.14);
  district.shape('box', '#ecede7', 0, 1.9, 0, 2.35, 1.7, 0.18);
  district.shape(
    'box',
    '#f68a41',
    0,
    2.65,
    0.11,
    2.35,
    0.2,
    0.065,
    0,
    0,
    0,
    true,
  );
  const glyphs = {
    0: [
      [-0.29, 0.44],
      [0.29, 0.44],
      [0.29, -0.44],
      [-0.29, -0.44],
      [-0.29, 0.44],
    ],
    2: [
      [-0.29, 0.44],
      [0.29, 0.44],
      [0.29, 0],
      [-0.29, 0],
      [-0.29, -0.44],
      [0.29, -0.44],
    ],
    5: [
      [0.29, 0.44],
      [-0.29, 0.44],
      [-0.29, 0],
      [0.29, 0],
      [0.29, -0.44],
      [-0.29, -0.44],
    ],
  };
  [...String(metres)].forEach((digit, i) => {
    const x = (i - 0.5) * 0.92;
    const points = glyphs[digit].map(([dx, dy]) => [x + dx, 1.84 + dy, 0.125]);
    for (let j = 1; j < points.length; j++)
      district.beam('#202b32', points[j - 1], points[j], 0.14, 0.07, true);
  });
}
export function buildLandmarks(p, tiles, mapId, theme) {
  const passages = placedPassages(tiles, theme);
  if (!Object.hasOwn(composition, mapId)) {
    const banks = makeEmbankments(p, tiles, theme, null);
    if (!passages.length) return banks;
    const group = new T.Group(), district = new District(p);
    if (banks) group.add(banks);
    for (const passage of passages) dressPassage(group, district, p, passage);
    group.add(district.assemble());
    return group;
  }
  const line = getCourseLine(mapId);
  if (!line.length || !tiles.length) return null;
  const style = composition[mapId],
    path = pathData(line, tiles),
    group = new T.Group(),
    district = new District(p),
    sites = [];
  group.name = 'Circuit scenery · ' + mapId;
  const occupied = path.bounds.map(entry => entry.box);
  for (const passage of passages) {
    dressPassage(group, district, p, passage);
    occupied.push(passageBounds(passage));
  }
  function roomFor(x, z, radius) {
    for (const box of occupied) {
      const dx = Math.max(box.minX - x, 0, x - box.maxX),
        dz = Math.max(box.minZ - z, 0, z - box.maxZ);
      if (dx * dx + dz * dz < (radius + 1.5) ** 2) return false;
    }
    return sites.every(
      (site) => Math.hypot(site.x - x, site.z - z) > radius + site.r + 1,
    );
  }
  function place(s, r, side, offsets) {
    for (const extra of offsets)
      for (const sign of [side, -side]) {
        const x = s.x + sign * s.dz * (r + extra),
          z = s.z - sign * s.dx * (r + extra);
        if (roomFor(x, z, r)) {
          sites.push({ x, z, r });
          return { x, z, sign };
        }
      }
    return null;
  }
  // Delivery yards flank the full-width market shortcut. Their raised
  // foundations connect the loading bays to the lower city below the road.
  if (mapId === 'neon-switchback') {
    const entrance = tiles.find(t => t.type === 'gate' && t.x === -2 && t.z === -6);
    if (entrance) {
      for (const sign of [-1, 1]) {
        const x = entrance.x * 12 + sign * 15.5;
        const z = entrance.z * 12;
        if (!roomFor(x, z, 7.5)) continue;
        sites.push({ x, z, r: 7.5 });
        district.site(x, 0, z, sign * PI / 2);
        district.shape('box', '#474a60', 0, -16.8, 0, 14, 33, 11.5);
        district.shape('box', '#72848d', 0, -.23, 0, 14.2, .5, 11.7);
        district.shape('box', '#526275', 0, 3.2, 1.5, 12.2, 6.4, 7.5);
        for (const offset of [-3.15, 3.15]) {
          district.shape('box', '#c19e86', offset, 2.0, -2.27, 4.2, 3.95, .09);
          district.shape('box', cyan, offset, 4.52, -2.33, 4.6, .16, .12, 0, 0, 0, true);
        }
      }
    }
  }
  // Functional roadside signs come before randomly placed trackside furniture.
  for (const [i, sector] of getCourseSectors(mapId).entries()) {
    const s = path.section(sector.distance - 19),
      pos = place(s, 4.35, i % 2 ? 1 : -1, [8, 12, 17]);
    if (pos)
      signalPanel(
        group,
        district,
        { ...pos, y: sector.y, angle: Math.atan2(-s.dx, -s.dz) },
        sector.name,
        style.ink,
      );
  }
  const bends = turns(path);
  for (const [i, bend] of bends.entries()) {
    const precedingStraight = bend.start - (bends[i - 1]?.end ?? 0);
    const radius = (bend.end - bend.start) / (PI / 2);
    if (radius < 10 || (radius < 22 && precedingStraight >= 135)) {
      const metres = precedingStraight >= 56 ? 50 : 25;
      if (precedingStraight >= metres + 3) {
        const approach = path.section(bend.start - metres);
        const site = place(approach, 1.6, bend.sign, [8.5, 12, 15]);
        if (site) brakeBoard(district, approach, site, metres);
      }
    }
    const s = path.section(bend.start - 9),
      pos = place(s, 2.3, bend.sign, [7.5, 11, 18]);
    if (!pos) continue;
    district.site(pos.x, s.y, pos.z, Math.atan2(-s.dx, -s.dz));
    district.shape('box', steel, 0, 0.55, 0, 0.2, 2.5, 0.22);
    district.shape('box', '#2e3741', 0, 1.9, 0, 4.2, 1.56, 0.22);
    for (const x of [-1, 0, 1]) {
      const sign = bend.sign;
      district.beam(
        i % 2 ? '#ffeab6' : '#fff1d0',
        [x - 0.26 * sign, 2.47, 0.14],
        [x + 0.26 * sign, 1.9, 0.14],
        0.17,
        0.12,
        true,
      );
      district.beam(
        i % 2 ? '#ffeab6' : '#fff1d0',
        [x + 0.26 * sign, 1.9, 0.14],
        [x - 0.26 * sign, 1.33, 0.14],
        0.17,
        0.12,
        true,
      );
    }
  }
  if (mapId === 'tidal-viaduct') {
    // Select a long, straight deck that clears both the lower route and
    // every other support site. Masts flank the asphalt; overhead beams
    // cross 22 metres above it, above the tallest permitted upper course.
    const middle =
      getCourseSectors(mapId).find((q) => q.name === 'Hochbrücke')?.distance ??
      path.length * 0.4;
    const candidates = Array.from(
      { length: Math.floor(path.length / 8) },
      (_, i) => i * 8,
    ).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    for (const d of candidates) {
      const s = path.section(d);
      const spans = [-37, -28, -19, -10, 0, 10, 19, 28, 37].map((delta) =>
        path.section(d + delta),
      );
      if (
        s.y < 9 ||
        spans.some((a) => a.y !== s.y || a.dx * s.dx + a.dz * s.dz < 0.999)
      )
        continue;
      const pts = spans.flatMap((a) =>
        [-1, 1].map((side) => ({
          x: a.x + side * a.dz * 10.6,
          z: a.z - side * a.dx * 10.6,
          r: 1.7,
        })),
      );
      if (pts.some((a) => !roomFor(a.x, a.z, a.r))) continue;
      group.userData.cableBridgeAt = d;
      sites.push(...pts);
      district.site(s.x, s.y, s.z, Math.atan2(s.dx, s.dz));
      const footing = ground.coast - s.y;
      for (const sign of [-1, 1]) {
        const x = sign * 10.6;
        district.shape('disc', '#949c96', x, footing + 1, 0, 3.7, 4.3, 4.3);
        district.shape(
          'box',
          '#ecddc2',
          x,
          (footing + 23) / 2,
          0,
          1.55,
          23 - footing,
          2.1,
        );
        district.shape('box', '#f7a157', x, 22.4, 0, 1.66, 2.2, 2.2);
        district.shape('box', '#53616a', x, -0.43, 0, 1.1, 1.04, 78);
        for (const dir of [-1, 1])
          for (let k = 0; k < 4; k++) {
            district.beam(
              '#e3dbc4',
              [x, 22.7 - k * 2, dir * 0.9],
              [x, 0.18, dir * (36 - k * 7)],
              0.16,
              0.17,
            );
          }
      }
      district.shape('box', '#e9c59d', 0, 22.4, 0, 20.8, 1.4, 1.55);
      break;
    }
  }
  const base = ground[theme];
  function landmark(spec, distance, side, near) {
    const s = path.section(distance),
      pos = place(
        s,
        spec.r,
        side,
        near ? [9, 14, 21, 28, 36] : [13, 21, 27, 34, 49],
      );
    if (!pos) return;
    const angle = Math.atan2(s.dx, s.dz) + (pos.sign * PI) / 2;
    let y = base;
    // Towers rise out of the lower city; canyon sites sit on stratified slopes.
    if (theme !== 'coast') {
      y = s.y - (theme === 'neon' ? 6 : 2.5);
      const height = y - base;
      district.site(pos.x, base, pos.z, angle);
      if (theme === 'neon') {
        district.shape(
          'box',
          '#3e4359',
          0,
          height / 2,
          0,
          spec.r * 1.3,
          height,
          spec.r * 1.25,
        );
        district.shape(
          'box',
          '#657082',
          0,
          height - 0.15,
          0,
          spec.r * 1.37,
          0.5,
          spec.r * 1.32,
        );
      } else {
        let bottom = 0;
        for (let i = 0; i < 4; i++) {
          const h = height * [0.34, 0.29, 0.22, 0.15][i],
            size = spec.r * (1.88 - i * 0.14);
          district.shape(
            'taper',
            [basalt, '#a9674b', '#ce8a5e', '#dfa874'][i],
            0,
            bottom + h / 2,
            0,
            size,
            h + 0.03,
            size * 0.92,
            0.23,
          );
          bottom += h;
        }
      }
    }
    district.site(pos.x, y, pos.z, angle);
    spec.draw(district);
  }
  const fractions = [0.034, 0.205, 0.385, 0.55, 0.746, 0.95];
  style.main.forEach((spec, i) =>
    landmark(spec, fractions[i] * path.length, i % 2 ? 1 : -1, true),
  );
  const count = Math.round(path.length / (theme === 'neon' ? 73 : 65));
  for (let i = 0; i < count; i++) {
    const frac = (i + 0.55 + (i % 3) * 0.09) / count;
    landmark(
      style.fringe[(i * 3 + Math.floor(i / 4)) % style.fringe.length],
      frac * path.length,
      i % 3 === 0 ? -1 : 1,
      false,
    );
  }
  const banks = makeEmbankments(p, tiles, theme, mapId);
  if (banks) group.add(banks);
  group.add(district.assemble());
  return group;
}

// Colour keys for the second route in each environment. Restore the default
// sky and light colours whenever a custom or differently themed map is loaded.
const skies = {
  'caldera-rift': {
    zenith: '#585775',
    horizon: '#f1b397',
    fog: '#c8a6a2',
    sun: '#fff1cb',
    key: '#ffd4ab',
  },
  'tidal-viaduct': {
    zenith: '#6487ac',
    horizon: '#f6d7b3',
    fog: '#d9c6af',
    sun: '#fff1bc',
    key: '#ffceae',
  },
  'midnight-express': {
    zenith: '#101c39',
    horizon: '#3c536b',
    fog: '#334959',
    sun: '#c5edff',
    key: '#a9d8ff',
  },
  'summit-run': {
    zenith: '#5c84ad',
    horizon: '#edcfad',
    fog: '#cbb291',
    sun: '#fff5ca',
    key: '#ffddbb',
  },
};
export function courseSkyStyle(theme, mapId) {
  return { ...theme, ...skies[mapId] };
}
