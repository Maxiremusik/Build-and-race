import * as T from 'three';
import { randomSource } from '../primitives.js';
import { lumps } from './ridge.js';

// Neighbours of a six-sided column, one for each of its faces.
const around = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Columns on a six-sided grid. `heads` maps "q,r" to a height in metres,
// `drums` is the number of pieces a column has broken into. Faces hidden by a
// neighbour are left out. A single drum also gets a plain flat head. uv.x runs across a face, uv.y names the column.
function columnField(heads, { pitch, foot, drums, random }) {
  const lean = drums === 1;
  const position = [], shade = [], uv = [];
  const point = ([x, y, z], tone, u, id) => { position.push(x, y, z); shade.push(tone); uv.push(u, id); };
  const cells = [...heads].map(([key, top]) => {
    const [q, r] = key.split(',').map(Number);
    return { q, r, top, x: (q + r / 2) * pitch, z: r * .866 * pitch, id: random(), tint: .74 + .26 * random(), slope: [random() - .5, random() - .5], chips: Array.from({ length: 6 }, () => random() ** 2) };
  });
  for (const cell of cells) {
    const { q, r, top, x, z, id, tint, slope, chips } = cell, cuts = [foot];
    // Low heads lie in the shade of the columns behind them.
    const above = Math.max(...around.map(([u, v]) => (heads.get((q + u) + ',' + (r + v)) ?? -9) - top)), lid = tint * (above > pitch * 1.2 ? .22 : 1);
    for (let k = 1; k < drums; k++) cuts.push(foot + (top - foot) * Math.min(.97, (k + .7 * (random() - .5)) / drums + .12));
    cuts.push(top);
    const shift = cuts.map(() => [(random() - .5) * .035 * pitch, (random() - .5) * .035 * pitch, .594 + .012 * random()]);
    // Each head breaks at a slant, with chips off its corners.
    const corner = (i, y, k) => {
      const a = (i + .5) * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), [dx, dz, wide] = shift[k], last = y === top;
      return [x + c * wide * pitch + dx, last ? y + pitch * ((c * slope[0] + s * slope[1]) * .26 - .14 * chips[i % 6]) : y, z + s * wide * pitch + dz];
    };
    for (let i = 0; i < 6; i++) {
      const next = heads.get((q + around[i][0]) + ',' + (r + around[i][1])) ?? -Infinity;
      if (next >= top + pitch * .3) continue;
      for (let k = 0; k < drums; k++) {
        if (cuts[k + 1] < next - pitch * .3) continue;
        const low = Math.max(cuts[k], Math.min(next - pitch * .3, cuts[k + 1])), dark = y => tint * (.46 + .54 * smooth(0, pitch * 5, y - Math.max(next, foot)));
        const a = corner(i, low, k), b = corner(i + 1, low, k), c = corner(i + 1, cuts[k + 1], k), d = corner(i, cuts[k + 1], k);
        for (const [p, u] of [[a, 0], [d, 0], [c, 1], [a, 0], [c, 1], [b, 1]]) point(p, dark(p[1]), u, id);
      }
      if (lean) continue;
      const middle = [x + shift[drums - 1][0], top + pitch * .06, z + shift[drums - 1][1]];
      for (const [p, u] of [[middle, .5], [corner(i + 1, top, drums - 1), .5], [corner(i, top, drums - 1), .5]]) point(p, lid, u, id);
    }
    if (lean) {
      for (let i = 1; i < 5; i++) for (const p of [corner(0, top, 0), corner(i + 1, top, 0), corner(i, top, 0)]) point(p, lid, .5, id);
      continue;
    }
    // Sectors of the head whose side face is hidden still need their lid.
    for (let i = 0; i < 6; i++) {
      const next = heads.get((q + around[i][0]) + ',' + (r + around[i][1])) ?? -Infinity;
      if (next < top + pitch * .3 || next > top + pitch * 9) continue;
      const middle = [x + shift[drums - 1][0], top + pitch * .06, z + shift[drums - 1][1]];
      for (const p of [middle, corner(i + 1, top, drums - 1), corner(i, top, drums - 1)]) point(p, lid * .8, .5, id);
    }
  }
  return { position, shade, uv };
}

// Fits a list of triangles in metres into the unit cube that instances scale.
function unitGeometry({ position, shade, uv }) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('shade', new T.Float32BufferAttribute(shade, 1));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2);
  geometry.scale(1 / (max.x - min.x), 1 / (max.y - min.y), 1 / (max.z - min.z));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

// A free stand of columns, highest off its middle, crumbled at the rim.
export function standGeometry(seed, rings, drums) {
  const random = randomSource(seed), heads = new Map();
  for (let q = -rings; q <= rings; q++) for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) {
    const x = q + r / 2 - .5, z = r * .866 + .3, out = Math.hypot(x, z) / (rings + .6);
    if (out > .86 && random() < .45) continue;
    heads.set(q + ',' + r, 17 * (1 - .78 * out ** 1.5) * (.80 + .20 * random()) + 1.5 * lumps(q * .9, seed, r * .9));
  }
  return unitGeometry(columnField(heads, { pitch: 1.9, foot: -1, drums, random }));
}

// A flow front: a bent wall of columns that steps down over broken shelves to
// a skirt of rubble. Gullies and slumps keep its skyline uneven.
export function cliffGeometry(seed, { long, deep, high, drums = 1 }) {
  const random = randomSource(seed), heads = new Map(), pitch = 1, foot = -.5;
  for (let r = 0; r < deep; r++) for (let q = -Math.ceil(long / 2) - (r >> 1); q <= long / 2 - (r >> 1); q++) {
    const x = q + r / 2, end = smooth(0, long * .20, long / 2 - Math.abs(x) + 1.5 * lumps(r * .7, seed, 3));
    const back = 1 - r / (deep - 1), edge = back * deep - 1.5 - 1.5 * lumps(x * .16, seed, 1) - .8 * lumps(x * .5, seed, 2);
    const gully = smooth(.10, .34, Math.abs(lumps(x * .11 + 7, seed, 5)));
    const crown = high * (.90 + .12 * lumps(x * .08, seed, 9) + .03 * lumps(x * .4, seed, 11)) * (.84 + .16 * gully);
    // The front rows have partly fallen: shelves at a third and at two thirds.
    const shelf = edge > .2 ? 1 : edge > -.8 ? .66 + .14 * random() : edge > -1.8 ? .30 + .20 * random() : .12 * random();
    const head = crown * shelf * (.10 + .90 * end) * (.965 + .05 * random());
    if (head > .7) heads.set(q + ',' + r, head);
  }
  const field = columnField(heads, { pitch, foot, drums, random });
  // Rubble slides forward from the foot.
  const steps = Math.round(long / (drums > 1 ? 1.3 : 2.6)), z0 = (deep - 1) * .866, slide = (n, k) => {
    const i = drums > 1 ? n : n * 2;
    const x = (n / steps - .5) * long * 1.02, end = smooth(0, .16, .5 - Math.abs(n / steps - .5)), pile = high * .34 * (.55 + .75 * Math.max(0, .5 + lumps(x * .22, seed, 21))) * (.25 + .75 * end);
    return [x + .35 * lumps(i * 1.7, k, seed), Math.max(foot, foot + pile * (1 - k / 3) ** 1.4 + (k < 3 ? .22 * lumps(i * .9, k * 2, 4) : 0)), z0 - 2.4 + k * 2.1 * (.7 + .3 * end) + .3 * lumps(x, k, 8)];
  };
  for (let i = 0; i < steps; i++) for (let k = 0; k < 3; k++) {
    const a = slide(i, k), b = slide(i + 1, k), c = slide(i + 1, k + 1), d = slide(i, k + 1);
    for (const p of [a, d, c, a, c, b]) { field.position.push(...p); field.shade.push(.62 + .3 * k / 3); field.uv.push(.5, -1); }
  }
  // The whole front bows, so no two views show a straight wall.
  for (let i = 0; i < field.position.length; i += 3) {
    const t = field.position[i] / long;
    field.position[i + 2] -= (t * t * 1.6 + .10 * Math.sin(t * 9)) * deep * .9;
  }
  return unitGeometry(field);
}
