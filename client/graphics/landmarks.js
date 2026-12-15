// Course furniture is scenery. A site's entire footprint must clear every road
// tile, including overpasses and the multi-cell sweep bends.
import * as T from 'three';
import { Site } from './primitives.js';
import { makeEmbankments } from './embankments.js';
import { placedPassages, dressPassage } from './passages.js';
import { passageBounds } from '../../shared/course-passages.js';
import { tileBounds } from '../../shared/tiles.js';
import { getCourseLine, getCourseSectors } from '../../shared/courses.js';

const PI = Math.PI;
const coast = -10.9;
const steel = '#435560',
  cream = '#f4dfb6',
  reef = '#249392',
  amber = '#f3ad45';
const pink = '#ff74bb',
  cyan = '#67e5ed';
// Batch by shape and finish. Per-instance colours keep windows, cliffs, and
// harbour paint in the same draw as other instances of the same geometry.
class District extends Site {
  constructor(p) {
    super();
    this.p = p;
    this.buckets = new Map();
    if (!p.geometries.has('landmark-ring'))
      p.geometries.set('landmark-ring', new T.TorusGeometry(.47, .03, 6, 36));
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
  assemble(solidBoxes = false) {
    const g = new T.Group();
    for (const { type, finish, instances } of this.buckets.values()) {
      const m = new T.InstancedMesh(
        this.p.geometry(type),
        this.p.mat('#ffffff', finish ? 'unlit' : solidBoxes && type === 'box' ? 'concrete' : 'paint'),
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
const sectorInk = {
  'skyport-rush': '#165378',
  'palm-sprint': '#207a74',
  'tidal-viaduct': '#b56539',
  'neon-switchback': '#ad3e89',
  'midnight-express': '#317a9b',
  'redrock-rally': '#a45038',
  'summit-run': '#476e68',
  'caldera-rift': '#226c70',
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
    x + Math.sin(angle) * 0.16,
    y + 2.6,
    z + Math.cos(angle) * 0.16,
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
  if (!Object.hasOwn(sectorInk, mapId)) {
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
  const path = pathData(line, tiles),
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
  for (const [i, sector] of getCourseSectors(mapId).entries()) {
    const s = path.section(sector.distance - 19),
      pos = place(s, 4.35, i % 2 ? 1 : -1, [8, 12, 17]);
    if (pos)
      signalPanel(
        group,
        district,
        { ...pos, y: sector.y, angle: Math.atan2(-s.dx, -s.dz) },
        sector.name,
        sectorInk[mapId],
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
      const footing = coast - s.y;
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
  if (mapId === 'palm-sprint') {
    district.site(180, coast, -211, 0);
    beacon(district);
    district.site(174, coast, 168, 0);
    beach(district);
  } else if (mapId === 'tidal-viaduct') {
    district.site(177, coast, -58, 0);
    beacon(district);
    for (const x of [-114, -72, -30, 12]) {
      district.site(x, coast, -278, .4);
      turbine(district);
    }
  } else if (mapId === 'neon-switchback') {
    district.site(42, -1, -164, 0);
    district.shape('box', '#48435b', 0, -16, 0, 26, 32, 26);
    pagoda(district);
    district.site(-181, -2, 35, 0);
    district.shape('box', '#384155', 0, -15.5, 0, 21, 31, 14);
    observationWheel(district);
  } else if (mapId === 'midnight-express') {
    district.site(90, 24, -144, 0);
    district.shape('box', '#28455f', 0, -28.5, 0, 18, 57, 18);
    broadcastTower(district);
  }
  const banks = makeEmbankments(p, tiles, theme, mapId);
  if (banks) group.add(banks);
  group.add(district.assemble(true));
  return group;
}

// Course-specific sky and sun direction. Restore the default
// sky and light colours whenever a custom or differently themed map is loaded.
const skies = {
  'skyport-rush': {
    zenith: '#215da3', horizon: '#ffc397', fog: '#debab0',
    sun: '#fff2aa', key: '#ffd2a3', bounce: '#97849c', azimuth: -.71,
  },
  'palm-sprint': {
    zenith: '#1983ba', horizon: '#ffedc8', fog: '#9ecdce',
    sun: '#ffdb8d', key: '#ffd199', bounce: '#aa8878', azimuth: .505,
  },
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
    zenith: '#326fb0', horizon: '#e7eeff', fog: '#a8c3d9',
    ambient: '#ebf4ff', bounce: '#819784', sun: '#fff7dd', key: '#fff1cf',
  },
};
export function courseSkyStyle(theme, mapId) {
  return { ...theme, ...skies[mapId] };
}
