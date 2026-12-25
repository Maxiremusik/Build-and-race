import * as T from 'three';
import { airUniforms } from './atmosphere.js';
import { weatherNoise } from './weather.js';
import { Kit } from './parts.js';

// The workshop behind the car in the menu. Nothing in it moves, so its light is
// worked out once per vertex when it opens: five glowing panels, with shadows
// from every bench and shelf. The same panels stand in studio.js, which is what
// the paint of the car mirrors.
const X = 14.5, Z = 14, Y = 5.6;
const panels = [
  // centre, half sides, normal towards the room, brightness
  { at: [-2.87, 5.32, 0], u: [.71, 0, 0], v: [0, 0, 6.1], n: [0, -1, 0], glow: [6.2, 6.0, 5.8] },
  { at: [2.87, 5.32, 0], u: [.71, 0, 0], v: [0, 0, 6.1], n: [0, -1, 0], glow: [6.2, 6.0, 5.8] },
  { at: [14.42, 2.55, 1.4], u: [0, 0, 6], v: [0, 1.95, 0], n: [-1, 0, 0], glow: [1.75, 2.0, 2.45] },
  { at: [-1.6, 2.36, -13.55], u: [7.6, 0, 0], v: [0, 0, .11], n: [0, -1, 0], glow: [34, 23, 14] },
  { at: [-14.4, 3.2, -1.2], u: [0, 0, 4.6], v: [0, .5, 0], n: [1, 0, 0], glow: [3.1, 3.1, 3.3] },
];
const finish = { plain: 0, floor: 1, metal: 2, glow: 3, rubber: 4, ribbed: 5, wall: 6 };


function furnish(f, blockers) {
  const block = (x, y, z, w, h, d) => blockers.push([x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2]);
  const solid = (x, y, z, w, h, d, bevel = .02) => { f.box(x, y, z, w, h, d, bevel); block(x, y, z, w, h, d); };

  // Turntable: a steel ring flush with the floor and lit ticks.
  f.skin('#8b9198', 'metal').ring(0, 0, 0, [[3.02, .004], [3.03, .016], [3.13, .016], [3.14, .004]], 72);
  for (let i = 0; i < 48; i++) {
    const main = i % 4 === 0;
    f.skin(main ? '#ff9a3c' : '#7d848c', main ? 'glow' : 'metal')
      .at([Math.sin(i * Math.PI / 24) * 2.9, .011, Math.cos(i * Math.PI / 24) * 2.9], [i * Math.PI / 24], () => f.box(0, 0, 0, .035, .012, main ? .17 : .08));
  }

  // Work bench along the back wall, one block of drawers per bay.
  for (let i = 0; i < 9; i++) {
    const x = -9.2 + i * 1.9, open = i === 3 || i === 6;
    if (!open) {
      f.skin('#23272d').box(x, .5, -13.05, 1.84, .8, .86, .015);
      for (let k = 0; k < 4; k++) {
        const y = .22 + k * .19;
        f.skin(i % 3 === 1 ? '#c2521f' : '#363c44').box(x, y, -12.61, 1.74, .17, .03, .008);
        f.skin('#b9bfc5', 'metal').box(x, y + .05, -12.575, 1.1, .018, .035);
      }
    } else for (const side of [-1, 1]) f.skin('#4a5058', 'metal').box(x + side * .86, .5, -13.05, .06, .8, .8);
    f.skin('#17191d').box(x, .06, -13.0, 1.84, .1, .74);
  }
  block(-1.6, .5, -13.05, 17, .9, .86);
  f.skin('#8a5a34').box(-1.6, .945, -13.02, 17.2, .07, .98, .015);
  f.skin('#9aa1a8', 'metal').box(-1.6, .945, -12.525, 17.2, .075, .012);

  // Board with tools, the lamp strip and wall cupboards above.
  f.skin('#2d3238').box(-1.6, 1.58, -13.93, 17.1, 1.16, .05);
  f.skin('#14161a').box(-1.6, 2.45, -13.68, 15.6, .1, .5);
  f.skin('#ffd9b0', 'glow').box(-1.6, 2.385, -13.62, 15.2, .03, .2);
  for (let i = 0; i < 26; i++) {
    const x = -9.6 + i * .63, kind = i * 7 % 5, y = 1.62;
    if (Math.abs(x + 1.6) < .3) continue;
    f.skin(kind === 3 ? '#c2521f' : '#c3c9ce', kind === 3 ? 'plain' : 'metal');
    if (kind === 0) f.tube([[x, y - .3, -13.86], [x, y + .22, -13.86]], .014).ring(x, y + .24, -13.875, [[.022, 0], [.05, 0], [.05, .02], [.022, .02]], 10);
    else if (kind === 1) for (let k = 0; k < 5; k++) f.box(x - .16 + k * .08, y + .1 - k * .035, -13.87, .022, .42 - k * .06, .014);
    else if (kind === 2) f.box(x, y + .2, -13.85, .26, .085, .07, .012).box(x, y - .06, -13.86, .035, .46, .03);
    else if (kind === 3) f.lathe(x, y - .28, -13.86, [[.02, 0], [.026, .02], [.026, .22], [.012, .25]], 8).skin('#c3c9ce', 'metal').tube([[x, y - .04, -13.86], [x, y + .26, -13.86]], .009);
    else f.tube(Array.from({ length: 13 }, (_, k) => [x + Math.sin(k * Math.PI / 6) * .15, y + Math.cos(k * Math.PI / 6) * .15, -13.86]), .02);
  }
  for (let i = 0; i < 6; i++) {
    const x = -8.1 + i * 2.6;
    f.skin(i % 2 ? '#30363d' : '#3b424a').box(x, 3.02, -13.68, 2.52, .98, .5, .015);
    f.skin('#16181b').box(x, 3.02, -13.425, .012, .94, .008);
    f.skin('#b9bfc5', 'metal').box(x - .12, 2.72, -13.41, .02, .22, .03).box(x + .12, 2.72, -13.41, .02, .22, .03);
  }
  block(-1.6, 2.75, -13.68, 15.6, 1.5, .5);
  // Things left on the bench: vice, boxes, an engine block, a monitor.
  f.skin('#3b6ea5').box(-7.3, 1.08, -12.75, .2, .2, .3, .02).box(-7.3, 1.24, -12.62, .3, .13, .08, .015).box(-7.3, 1.24, -12.8, .3, .13, .08, .015);
  f.skin('#b9bfc5', 'metal').tube([[-7.3, 1.12, -12.5], [-7.3, 1.12, -12.3]], .022).tube([[-7.48, 1.12, -12.3], [-7.12, 1.12, -12.3]], .012);
  f.skin('#8f969d', 'metal').box(-3.4, 1.2, -13.05, .74, .36, .52, .03);
  for (let i = 0; i < 4; i++) {
    f.skin('#c2521f').box(-3.66 + i * .175, 1.43, -13.05, .15, .11, .4, .02);
    f.skin('#d8dde1', 'metal').tube([[-3.66 + i * .175, 1.24, -12.8], [-3.66 + i * .175, 1.2, -12.66], [-3.66 + i * .175, 1.06, -12.6]], .035, 8);
  }
  f.skin('#101215').box(2.7, 1.42, -13.3, 1.0, .58, .04, .01).box(2.7, 1.06, -13.32, .08, .2, .05).box(2.7, .99, -13.28, .36, .02, .22);
  f.skin('#3d6f8c', 'glow').box(2.7, 1.42, -13.275, .95, .53, .005);
  f.skin('#e8b13a').box(4.9, 1.1, -13.0, .44, .24, .34, .02).skin('#d6dade').box(5.5, 1.08, -13.05, .34, .2, .3, .02).box(5.52, 1.25, -13.05, .28, .14, .26, .02);

  // Tyre racks on the left wall. The tread is cut from two rows of blocks.
  const tyre = (x, y, z, pose, rim) => f.at([x, y, z], pose, () => {
    f.skin('#1b1c1e', 'rubber').ring(0, 0, 0, [[.21, -.10], [.25, -.125], [.31, -.125], [.335, -.10], [.337, -.03], [.322, -.025], [.322, .025], [.337, .03], [.335, .10], [.31, .125], [.25, .125], [.21, .10]], 26, { crease: .7 });
    if (rim) {
      f.skin(rim, 'metal').ring(0, 0, 0, [[.212, -.10], [.195, -.08], [.19, .06], [.2, .1], [.212, .10]], 26);
      for (let k = 0; k < 5; k++) f.at([0, .05, 0], [k * Math.PI * .4], () => f.box(0, 0, .11, .055, .035, .18, .01));
      f.lathe(0, .03, 0, [[.05, 0], [.05, .045], [0, .05]], 12);
    }
  });
  for (const level of [0, 1]) for (let i = 0; i < 9; i++)
    if (level * 9 + i !== 13) tyre(-13.86, .52 + level * .92, -5.1 + i * .84, [0, 0, -Math.PI / 2], ['#c9ced3', '', '#c98a3a', '', '#3c4148'][(i + level * 2) % 5]);
  for (const z of [-5.6, -3.1, -.6, 1.9, 2.3]) f.skin('#c2521f').box(-14.2, 1.0, z, .06, 2.0, .06).box(-13.5, 1.0, z, .06, 2.0, .06);
  for (const y of [.2, 1.12]) for (const x of [-14.05, -13.66]) f.skin('#8f969d', 'metal').tube([[x, y, -5.65], [x, y, 2.35]], .024);
  block(-13.86, .52, -1.65, .7, .7, 7.6); block(-13.86, 1.44, -1.65, .7, .7, 7.6);

  // Tool trolley, jack, stacked tyres, a bottle rack and an extinguisher.
  f.at([-10.6, 0, 6.2], [.5], () => {
    f.skin('#c2521f').box(0, .52, 0, .92, .72, .5, .025);
    for (let k = 0; k < 5; k++) f.skin('#a64318').box(0, .25 + k * .135, .255, .84, .12, .02, .006).skin('#d0d5da', 'metal').box(0, .29 + k * .135, .275, .6, .014, .02);
    f.skin('#17191c', 'rubber').box(0, .9, 0, .94, .04, .52, .012);
    for (const [x, z] of [[-.36, -.18], [.36, -.18], [-.36, .18], [.36, .18]]) f.at([x, .08, z], [0, 0, Math.PI / 2], () => f.lathe(0, -.02, 0, [[.03, 0], [.08, 0], [.08, .04], [.03, .04]], 12));
    f.skin('#b9bfc5', 'metal').tube([[-.5, .78, -.18], [-.58, .82, -.18], [-.58, .82, .18], [-.5, .78, .18]], .014);
  });
  block(-10.6, .5, 6.2, .95, .95, .75);
  for (let i = 0; i < 4; i++) tyre(-12.4, .125 + i * .252, 11.6, [i * .7], '');
  for (let i = 0; i < 3; i++) tyre(-11.5, .125 + i * .252, 12.2, [i * .4], '');
  block(-12.4, .5, 11.6, .62, 1.0, .62); block(-11.5, .38, 12.2, .62, .75, .62);
  f.skin('#b5261e').lathe(-13.9, .72, 7.9, [[.085, 0], [.09, .02], [.09, .42], [.03, .5]], 14).skin('#17191c').tube([[-13.9, 1.24, 7.9], [-13.82, 1.26, 7.96], [-13.78, 1.0, 8.02]], .014).box(-13.9, 1.24, 7.9, .08, .05, .05);

  // Shutter with its box and rails in the front wall, posters of the courses
  // would need pictures, so the wall keeps its ribs.
  f.skin('#4b525a', 'ribbed').box(1, 2.1, 13.92, 7.4, 4.2, .06);
  f.skin('#2a2e34').box(1, 4.42, 13.72, 8.0, .5, .5, .03);
  for (const x of [-2.8, 4.8]) f.skin('#e3a13a').box(x, 2.1, 13.84, .16, 4.2, .2, .02);
  for (let i = 0; i < 3; i++) f.skin(['#3b424a', '#30363d', '#c2521f'][i]).box(8.2 + i * 1.12, 1.05, 13.55, 1.06, 2.1, .7, .02).skin('#b9bfc5', 'metal').box(8.55 + i * 1.12, 1.1, 13.19, .025, .3, .03);
  block(9.3, 1.05, 13.55, 3.3, 2.1, .7);

  // Frosted glass front on the right: aluminium bars over one lit surface.
  f.skin('#c6e0ff', 'glow').box(14.47, 2.55, 1.4, .02, 3.9, 12);
  for (let i = 0; i <= 8; i++) f.skin('#59616a', 'metal').box(14.42, 2.55, -4.6 + i * 1.5, .14, 4.0, .075, .012);
  for (let i = 0; i <= 5; i++) f.box(14.43, .6 + i * .78, 1.4, .12, .07, 12.1, .012);
  f.skin('#22262b').box(14.4, .3, 1.4, .2, .56, 12.2, .015);

  // Lit panel over the racks, pillars, skirting and pipes.
  f.skin('#e9efff', 'glow').box(-14.44, 3.2, -1.2, .02, 1.0, 9.2);
  f.skin('#59616a', 'metal').box(-14.42, 3.73, -1.2, .12, .06, 9.32).box(-14.42, 2.67, -1.2, .12, .06, 9.32).box(-14.42, 3.2, -5.83, .12, 1.1, .06).box(-14.42, 3.2, 3.43, .12, 1.1, .06);
  for (const [x, z] of [[-14.2, -13.7], [14.2, -13.7], [-14.2, 13.7], [14.2, 13.7], [14.2, -6.3], [-14.2, 5.2]]) {
    f.skin('#3a4047').box(x, 2.8, z, .5, 5.6, .5, .03);
    f.skin('#e3a13a').box(x, .55, z, .52, 1.1, .52, .03);
    block(x, 2.8, z, .5, 5.6, .5);
  }
  f.skin('#8f969d', 'metal');
  for (let i = 0; i < 3; i++) f.tube([[-14, 4.7 + i * .14, -13.85 + i * .02], [14, 4.7 + i * .14, -13.85 + i * .02]], .045, 8);
}

function ceiling(f) {
  for (const x of [-2.87, 2.87]) {
    f.skin('#fff8ee', 'glow').face([[x - .71, 5.32, -6.1], [x + .71, 5.32, -6.1], [x + .71, 5.32, 6.1], [x - .71, 5.32, 6.1]]);
    f.skin('#2b2f35');
    for (const side of [-1, 1]) f.box(x + side * .75, 5.35, 0, .08, .16, 12.36, .01).box(x, 5.35, side * 6.14, 1.58, .16, .08, .01);
  }
  f.skin('#22262b');
  for (let i = -2; i <= 2; i++) f.box(0, 5.48, i * 5.4 + 1.35, 29, .22, .16);
  f.skin('#6d757d', 'metal').tube([[-9, 5.0, -14], [-9, 5.0, 14]], .3, 16);
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Share of the hemisphere filled by a panel (Lambert), times the part of it
// that no furniture hides.
function lightAt(p, n, blockers, sum) {
  for (const { at, u, v, n: face, glow } of panels) {
    const way = [at[0] - p[0], at[1] - p[1], at[2] - p[2]];
    if (dot(way, face) > -.001) continue;
    let share = 0;
    const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => {
      const c = [0, 1, 2].map(a => way[a] + u[a] * i + v[a] * k), l = Math.hypot(...c);
      return c.map(x => x / l);
    });
    for (let i = 0; i < 4; i++) {
      const a = corner[i], b = corner[(i + 1) % 4], c = cross(a, b), l = Math.hypot(...c);
      if (l > 1e-6) share += Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * dot(c, n) / l;
    }
    share = Math.abs(share) / (2 * Math.PI);
    // Panels partly below the horizon of this surface give less.
    const facing = [-1, -.5, 0, .5, 1].reduce((s, k) => s + Math.max(0, Math.sign(dot([0, 1, 2].map(a => way[a] + (Math.hypot(...u) > Math.hypot(...v) ? u : v)[a] * k), n))), 0) / 5;
    if (share * facing < .0005) continue;
    let open = 0;
    const long = Math.hypot(...u) > Math.hypot(...v), a = long ? u : v, b = long ? v : u;
    for (let i = 0; i < 10; i++) {
      const k = (i + .5) / 5 - 1, m = i % 2 ? .5 : -.5;
      const to = [0, 1, 2].map(c => way[c] + a[c] * k + b[c] * m);
      open += blockers.some(box => hits(p, to, box)) ? 0 : 1;
    }
    for (let c = 0; c < 3; c++) sum[c] += glow[c] * share * facing * open / 10;
  }
}
function hits(p, way, box) {
  let near = .004, far = .98;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(way[a]) < 1e-6) { if (p[a] <= box[a] || p[a] >= box[a + 3]) return false; continue; }
    const s = (box[a] - p[a]) / way[a], t = (box[a + 3] - p[a]) / way[a];
    near = Math.max(near, Math.min(s, t));
    far = Math.min(far, Math.max(s, t));
    if (near >= far) return false;
  }
  return true;
}

function bake(geometry, blockers) {
  const { position, normal } = geometry.attributes, light = new Float32Array(position.count * 3), known = new Map();
  for (let i = 0; i < position.count; i++) {
    const n = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    const p = [position.getX(i) + n[0] * .02, position.getY(i) + n[1] * .02, position.getZ(i) + n[2] * .02];
    // Small parts share the light of their spot: a spanner needs one sample.
    const key = p.map(v => Math.round(v * 14)).join() + n.map(v => Math.round(v * 3)).join();
    let sum = known.get(key);
    if (!sum) {
      sum = [0, 0, 0];
      lightAt(p, n, blockers, sum);
      // Light that bounces between the walls, weaker in corners and near things.
      let open = .55 + .45 * Math.min(1, p[1] / .9 + Math.max(0, n[1]));
      for (const d of [X - Math.abs(p[0]), Z - Math.abs(p[2])]) open *= 1 - .4 * Math.exp(-Math.max(0, d) / .7);
      for (const b of blockers) {
        const d = Math.hypot(...[0, 1, 2].map(a => Math.max(b[a] - p[a], 0, p[a] - b[a + 3])));
        if (d > 0) open *= 1 - .5 * Math.exp(-d / .22);
      }
      const up = .5 + .5 * n[1];
      for (let c = 0; c < 3; c++) sum[c] += open * (.26 + .14 * up) * [1, .99, 1.02][c];
      known.set(key, sum);
    }
    light.set(sum, i * 3);
  }
  geometry.setAttribute('light', new T.BufferAttribute(light, 3));
  return geometry;
}

// Floor and walls, fine enough for soft shadow edges.
function shell(lean) {
  const position = [], normal = [], paint = [], index = [], step = lean ? .75 : .42;
  const side = (from, u, v, n, colour, kind) => {
    const lu = Math.hypot(...u), lv = Math.hypot(...v), nu = Math.ceil(lu / step), nv = Math.ceil(lv / step), base = position.length / 3;
    const hex = new T.Color(colour).getHex();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      position.push(...[0, 1, 2].map(a => from[a] + u[a] * i / nu + v[a] * j / nv));
      normal.push(...n);
      paint.push(hex >> 16 & 255, hex >> 8 & 255, hex & 255, finish[kind]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = base + j * (nu + 1) + i;
      index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
    }
  };
  const geometry = () => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(position.splice(0), 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(normal.splice(0), 3));
    g.setAttribute('paint', new T.Uint8BufferAttribute(paint.splice(0), 4, true));
    g.setIndex(index.splice(0));
    return g;
  };
  side([-X, 0, Z], [2 * X, 0, 0], [0, 0, -2 * Z], [0, 1, 0], '#5a5f66', 'floor');
  const floor = geometry();
  side([-X, 0, -Z], [2 * X, 0, 0], [0, Y, 0], [0, 0, 1], '#8a9097', 'wall');
  side([X, 0, Z], [-2 * X, 0, 0], [0, Y, 0], [0, 0, -1], '#8a9097', 'wall');
  side([-X, 0, Z], [0, 0, -2 * Z], [0, Y, 0], [1, 0, 0], '#8a9097', 'wall');
  side([X, 0, -Z], [0, 0, 2 * Z], [0, Y, 0], [-1, 0, 0], '#8a9097', 'wall');
  const walls = geometry();
  side([-X, Y, -Z], [2 * X, 0, 0], [0, 0, 2 * Z], [0, -1, 0], '#2b2f34', 'ribbed');
  return { floor, walls, roof: geometry() };
}

const vertexShader = `
  attribute vec4 paint;
  attribute vec3 light;
  varying vec3 vSpot, vWay, vFace, vPaint, vGlow;
  flat varying int vKind;
  void main() {
    vSpot = position;
    vWay = position - cameraPosition;
    vFace = normal;
    vPaint = pow(paint.rgb, vec3(2.2));
    vGlow = light;
    vKind = int(paint.a * 255. + .5);
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
  }`;
const fragmentShader = `
  #include <common>
  #define USE_FOG
  #include <fog_pars_fragment>
  uniform sampler2D grain, lettering;
  uniform vec3 panelAt[5], panelU[5], panelV[5], panelN[5], panelGlow[5];
  varying vec3 vSpot, vWay, vFace, vPaint, vGlow;
  flat varying int vKind;
  #ifdef FLOOR
    uniform sampler2D mirror;
    uniform bool hasMirror;
    uniform mat4 mirrorMatrix;
  #endif
  // What a ray meets in this room: walls in soft light and the five panels,
  // blurred by the roughness of the surface that mirrors them.
  vec3 roomAt(vec3 from, vec3 ray, float rough) {
    vec3 t3 = (sign(ray) * vec3(${X}, ${(Y / 2).toFixed(2)}, ${Z}.) - (from - vec3(0., ${(Y / 2).toFixed(2)}, 0.))) / ray;
    float t = min(t3.x, min(t3.y, t3.z));
    vec3 hit = from + ray * t;
    vec3 seen = mix(vec3(.030, .032, .036), vec3(.13, .135, .145), smoothstep(1., 1.5, hit.y)) * (1. - .55 * smoothstep(4.6, 5.6, hit.y));
    for (int i = 0; i < 5; i++) {
      float along = dot(ray, panelN[i]);
      if (along > -.001) continue;
      float s = dot(panelAt[i] - from, panelN[i]) / along;
      if (s < 0.) continue;
      vec3 q = from + ray * s - panelAt[i];
      vec2 size = vec2(length(panelU[i]), length(panelV[i])), at = abs(vec2(dot(q, panelU[i]), dot(q, panelV[i])) / size);
      vec2 soft = vec2(.02 + rough * s * .9), low = clamp((at + size) / soft * .5 + .5, 0., 1.), high = clamp((at - size) / soft * .5 + .5, 0., 1.);
      vec2 cover = low - high;
      seen += panelGlow[i] * cover.x * cover.y * min(vec2(1.), size / soft).x * min(1., size.y / soft.y);
    }
    return seen;
  }
  void main() {
    vec3 ray = normalize(vWay), n = normalize(vFace), colour = vPaint;
    vec3 streak = texture2D(grain, vec2((vSpot.x + vSpot.z) * .11, vSpot.y * .05)).rgb;
    vec3 spots = texture2D(grain, (vSpot.xz + vSpot.y * vec2(.61, .37)) * .13).rgb;
    float rough = .55, shine = .04;
    vec3 light = vGlow;
    if (vKind == ${finish.glow}) {
      // The large front is frosted glass: brighter in the middle of each pane.
      colour *= vSpot.x > 14. ? 1.55 + .5 * smoothstep(.2, 4., vSpot.y) : vSpot.y < .1 ? 1.5 : vSpot.y > 5. ? 4.5 : 2.6;
      gl_FragColor = vec4(presentColour(colour), 1.);
      return;
    }
    if (vKind == ${finish.metal}) { rough = .28 + .16 * spots.g; shine = .62; colour *= .55; }
    else if (vKind == ${finish.rubber}) { rough = .7; shine = .03; }
    else if (vKind == ${finish.ribbed}) {
      float way = abs(n.y) > .5 ? vSpot.z * 3.4 : vSpot.y * 8.2, wide = fwidth(way), wave = cos(way * 6.2832);
      n = normalize(n + (abs(n.y) > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)) * sin(way * 6.2832) * .35 * smoothstep(.8, .2, wide));
      light *= 1. + .28 * wave * smoothstep(.7, .2, wide);
      rough = .42;
    }
    #ifdef FLOOR
      // Ground and sealed concrete with joints, a walkway and a dark table.
      float far = length(vSpot.xz), joint = 1e3;
      vec2 cell = vSpot.xz / 4.6 + .5, line = abs(fract(cell) - .5) * 4.6, edge = fwidth(vSpot.xz);
      line = 2.3 - line;
      float cut = max(smoothstep(.012 + edge.x, .0, line.x) / (1. + edge.x * 40.), smoothstep(.012 + edge.y, .0, line.y) / (1. + edge.y * 40.));
      vec3 fine = texture2D(grain, vSpot.xz * 1.9).rgb, cloud = texture2D(grain, vSpot.xz * .035).rgb;
      colour *= .72 + .34 * cloud.r + .22 * (spots.r - .5) + .20 * (fine.g - .5) * smoothstep(.03, .005, edge.x);
      float table = smoothstep(3.02 + edge.x, 3.02, far);
      colour = mix(colour, vec3(.030, .033, .038) * (.85 + .3 * fine.g), table);
      cut *= 1. - table;
      vec2 box = abs(vSpot.xz - vec2(0., 0.)) - vec2(5.9, 6.6);
      float lane = max(box.x, box.y), stripe = smoothstep(.055 + edge.x, .055, abs(lane)) * (1. - table);
      stripe *= smoothstep(.16, .34, spots.b * .6 + fine.r * .5);
      colour = mix(colour, vec3(.62, .30, .06), stripe * .85);
      colour *= 1. - .6 * cut;
      rough = mix(.13 + .13 * spots.g + .06 * cloud.g, .34 + .10 * fine.g, table);
      shine = mix(.075, .05, table) * (1. - .7 * cut);
      if (!hasMirror) rough = mix(.30, .42, table);
      if (hasMirror) n = normalize(n + vec3(fine.r - .5, 0., fine.b - .5) * .012);
      light *= mix(1., sunVisible(), .30);
    #else
      if (vKind == ${finish.plain}) colour *= .84 + .24 * streak.r + .10 * spots.g;
      if (vKind == ${finish.wall}) {
        // Gloss paint up to the elbow, a line, then rendered wall.
        float rise = fwidth(vSpot.y) + .003, low = smoothstep(1.22 + rise, 1.22, vSpot.y);
        colour *= .80 + .28 * streak.r + .12 * spots.g;
        colour = mix(colour, vec3(.034, .038, .045), low);
        colour = mix(colour, vec3(.60, .25, .05), smoothstep(.045 + rise, .045, abs(vSpot.y - 1.26)));
        rough = mix(.75, .30, low);
        light *= mix(1., .72 + .28 * smoothstep(0., .35, vSpot.y), low);
      }
      // Lettering above the cupboards, cut from sheet metal and lit from behind.
      if (vSpot.z < -13.985 && vSpot.y > 3.72 && vSpot.y < 4.62 && abs(vSpot.x + 1.6) < 3.6) {
        vec4 sign = texture2D(lettering, vec2((vSpot.x + 1.6) / 7.2 + .5, (vSpot.y - 3.72) / .9));
        light += vec3(2.4, 1.5, .8) * sign.g * .8;
        colour = mix(colour, vec3(1.), sign.r);
        light = mix(light, vec3(2.3, 2.1, 1.9), sign.r);
      }
    #endif
    vec3 bounce = reflect(ray, n);
    float grazing = pow(1. - max(0., -dot(ray, n)), 5.), f = shine + (1. - shine) * grazing * (1. - rough);
    vec3 seen = roomAt(vSpot + n * .01, bounce, rough);
    #ifdef FLOOR
      if (hasMirror) {
        vec4 at = mirrorMatrix * vec4(vSpot, 1.);
        vec2 uv = at.xy / at.w * .5 + .5, texel = 1. / vec2(textureSize(mirror, 0));
        // Wider the further the mirrored thing stands above the floor. The
        // height is unknown, so the blur follows the grazing angle.
        float blur = rough * 24.;
        vec3 sum = vec3(0.);
        float turn = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
        for (int i = 0; i < 14; i++) {
          float r = sqrt((float(i) + .5) / 14.), a = float(i) * 2.399 + turn;
          vec3 s = texture2D(mirror, uv + vec2(cos(a), sin(a) * 1.6) * r * blur * texel).rgb;
          sum += min(s, vec3(6.));
        }
        seen = sum / 14.;
      }
    #endif
    vec3 tint = vKind == ${finish.metal} ? mix(vPaint * 1.2, vec3(1.), .25) : vec3(1.);
    gl_FragColor = vec4(presentColour(colour * light + seen * f * tint * mix(1., min(1., dot(vGlow, vec3(1.2))), .5)), 1.);
  }`;

const shadowCode = `
  uniform highp sampler2DShadow sunDepth[2];
  float sunVisible() {
    if (sunShadow.x < .5) return 1.;
    vec3 at = (sunMatrix[0] * vec4(vSpot, 1.)).xyz;
    vec2 texel = 1. / vec2(textureSize(sunDepth[0], 0));
    float lit = 0.;
    for (int i = 0; i < 9; i++) {
      float r = sqrt((float(i) + .5) / 9.), a = float(i) * 2.399;
      lit += texture(sunDepth[0], at + vec3(vec2(cos(a), sin(a)) * r * 9. * texel, -.0004));
    }
    return lit / 9.;
  }`;

function lettering() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillRect(0, 0, 1024, 128);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "900 92px Barlow, 'Arial Narrow', sans-serif";
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#0f0';
  for (const blur of [26, 12]) { ctx.filter = `blur(${blur}px)`; ctx.fillText('BUILD & RACE', 512, 66); }
  ctx.filter = 'none';
  ctx.fillStyle = '#f00';
  ctx.fillText('BUILD & RACE', 512, 66);
  const texture = new T.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

export function makeGarage(p) {
  const lean = !!p.store?.light, group = new T.Group(), blockers = [], kit = new Kit(lean, finish), top = new Kit(lean, finish);
  furnish(kit, blockers);
  ceiling(top);
  const { floor, walls, roof } = shell(lean);
  const text = lettering();
  p.textures.set('garage-lettering', text);
  const list = name => ({ value: panels.map(panel => new T.Vector3(...panel[name])) });
  const uniforms = {
    ...airUniforms(), grain: { value: weatherNoise(p) }, lettering: { value: text },
    panelAt: list('at'), panelU: list('u'), panelV: list('v'), panelN: list('n'), panelGlow: list('glow'),
  };
  const mirror = { mirror: { value: null }, hasMirror: { value: false }, mirrorMatrix: { value: new T.Matrix4() }, mirrorPlane: { value: new T.Vector4() } };
  const solid = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  const ground = new T.ShaderMaterial({
    uniforms: { ...uniforms, ...mirror }, vertexShader, defines: { FLOOR: 1 },
    fragmentShader: fragmentShader.replace('  void main() {', shadowCode + '\n  void main() {'),
  });
  ground.userData.weather = mirror;
  const add = (geometry, material, blocks = blockers) => {
    const mesh = new T.Mesh(bake(geometry, blocks), material);
    mesh.matrixAutoUpdate = false;
    mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
    group.add(mesh);
    return mesh;
  };
  const floorMesh = add(floor, ground);
  add(walls, solid);
  add(kit.build(), solid);
  const roofs = [add(roof, solid), add(top.build(), solid)];
  // The camera may rise above the lamps. From there the hall has no roof.
  group.userData = {
    floor: floorMesh,
    look(camera) { for (const mesh of roofs) mesh.visible = camera.position.y < 4.6; },
  };
  return group;
}
