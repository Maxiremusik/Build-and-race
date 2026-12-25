import * as T from 'three';

const hash = (i, j, k) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
};
const ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
// Smooth noise in [-1, 1] over whole metres.
export function lumps(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ease(x - i), v = ease(y - j), w = ease(z - k);
  const row = (b, c) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w) * 2 - 1;
}

const FOOT = -17, PORTAL = 5.45, LINTEL = 4.55;
const half = [[-17, 25], [-6, 24.6], [-.5, 24], [3.2, 22.9], [4.6, 20.6], [7.4, 19.6], [8.3, 17.4], [11.2, 16.4], [12.2, 13.8], [14.4, 12.6], [15.4, 9.6], [15.9, 0]];

// The ridge above a tunnel: ledges, gullies and a leaning face with a cut
// portal at each end. Metres, the bore along z. The clearance stays open.
export function ridgeGeometry(count, columns) {
  const length = count * 6 - .45, slices = Math.round(length * 2 / 2.6), steps = 26;
  const outline = [];
  let run = 0;
  const legs = half.slice(1).map(([y, x], i) => Math.hypot(y - half[i][0], x - half[i][1])), total = legs.reduce((a, b) => a + b);
  for (let s = 0, k = 0; s <= steps; s++) {
    const way = total * s / steps;
    while (k < legs.length - 1 && way > run + legs[k]) run += legs[k++];
    const t = Math.min(1, (way - run) / legs[k]);
    outline.push([mix(half[k][1], half[k + 1][1], t), mix(half[k][0], half[k + 1][0], t)]);
  }
  const rough = (x, y, z) => {
    const big = lumps(x * .11, y * .16, z * .11), small = lumps(x * .37 + 9, y * .45, z * .37), gully = Math.abs(lumps(z * .16 + 40, y * .02, x * .1));
    // Basalt breaks along upright columns, sandstone along its beds.
    const grid = columns ? .8 * Math.abs(((z / 2.1 + .8 * big) % 1 + 1) % 1 - .5) : .5 * lumps(4, y * .9, 7);
    return 1.5 * big + .55 * small + grid - 1.6 * Math.max(0, .28 - gully);
  };
  const point = (side, s, t) => {
    const [x, y] = outline[s], calm = Math.min(1, x / 6), end = length - Math.max(0, y - LINTEL) * .34;
    const z = mix(-end, end, t), d = rough(side * x, y, z);
    // The foot and both ends keep their line, everything between is worn.
    const least = y < 5.4 ? PORTAL + .6 : 0, crest = s === steps;
    return [crest ? 0 : side * Math.max(least, Math.min(25.4, x + (y > 0 ? d * calm : d * .3))), y > 4.8 ? Math.max(5.2, y + d * .55 * (1.2 - calm)) : y, z];
  };
  const position = [], triangle = (...points) => { for (const p of points) position.push(...p); };
  const quad = (a, b, c, d) => { triangle(a, b, c); triangle(a, c, d); };
  for (const side of [-1, 1]) for (let s = 0; s < steps; s++) for (let k = 0; k < slices; k++) {
    const a = point(side, s, k / slices), b = point(side, s, (k + 1) / slices), c = point(side, s + 1, (k + 1) / slices), d = point(side, s + 1, k / slices);
    if (side > 0) quad(a, d, c, b); else quad(a, b, c, d);
  }
  // Faces around the portals: strips from the opening to the edge of the ridge.
  const strips = 9;
  for (const end of [0, 1]) for (const side of [-1, 1]) for (let s = 0; s < steps; s++) for (let k = 0; k < strips; k++) {
    const at = (row, share) => {
      const [x, y, z] = point(side, row, end), way = end ? 1 : -1;
      const inner = y < LINTEL ? [side * PORTAL, y] : [side * PORTAL * Math.min(1, outline[row][0] / 20), LINTEL];
      const px = mix(inner[0], x, share), py = mix(inner[1], y, share);
      // The face steps back in ledges, deepest between the portal and the rim.
      const worn = Math.sin(Math.PI * Math.min(1, share * 1.15)), d = rough(px * 1.6, py * 1.5, 31 * way);
      const bulge = share && share < 1 ? worn * (Math.min(0, 1.1 * d) - .9 - .5 * Math.max(0, lumps(px * .21, Math.floor(py * .42) * 3.7, way))) : 0;
      return [px, py, way * Math.min(length, mix(length, Math.abs(z), share) + bulge)];
    };
    const a = at(s, k / strips), b = at(s, (k + 1) / strips), c = at(s + 1, (k + 1) / strips), d = at(s + 1, k / strips);
    if (side > 0 === end > 0) quad(a, b, c, d); else quad(a, d, c, b);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(softNormals(position, .72), 3));
  // Hollows see less of the sky.
  const shade = new Float32Array(position.length / 3);
  for (let i = 0; i < shade.length; i++) {
    const [x, y, z] = position.slice(i * 3, i * 3 + 3);
    shade[i] = Math.max(.35, Math.min(1, .80 + .26 * rough(Math.abs(x) * 1.6, y * 1.5, z)));
  }
  geometry.setAttribute('shade', new T.BufferAttribute(shade, 1));
  return geometry;
}

// Shared corners average their faces, except across hard breaks.
export function softNormals(position, crease = .35) {
  const faces = [], corners = new Map(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const key = i => position[i].toFixed(2) + ',' + position[i + 1].toFixed(2) + ',' + position[i + 2].toFixed(2);
  for (let i = 0; i < position.length; i += 9) {
    a.fromArray(position, i); b.fromArray(position, i + 3).sub(a); c.fromArray(position, i + 6).sub(a);
    faces.push(b.clone().cross(c));
    for (let k = 0; k < 3; k++) {
      const at = key(i + k * 3);
      if (!corners.has(at)) corners.set(at, []);
      corners.get(at).push(i / 9);
    }
  }
  const unit = faces.map(face => face.clone().normalize()), out = new Float32Array(position.length), sum = new T.Vector3();
  for (let i = 0; i < position.length; i += 3) {
    const own = Math.floor(i / 9);
    sum.set(0, 0, 0);
    for (const face of corners.get(key(i))) if (unit[face].dot(unit[own]) > crease) sum.add(faces[face]);
    sum.normalize().toArray(out, i);
  }
  return out;
}
