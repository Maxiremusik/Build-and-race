// Course furniture is scenery. A site's entire footprint must clear every road
// tile, including overpasses and the multi-cell sweep bends.
import * as T from 'three';
import { Site } from './primitives.js';
import { glowingShape } from './lamplight.js';
import { makeEmbankments } from './embankments.js';
import { placedPassages, dressPassage } from './passages.js';
import { passageBounds } from '../../shared/course-passages.js';
import { tileBounds } from '../../shared/tiles.js';
import { getCourseLine, getCourseSectors } from '../../shared/courses.js';

const PI = Math.PI;
const steel = '#435560',
  amber = '#f3ad45';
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
    if (finish) glowingShape(this.p.lamps, new T.Matrix4().multiplyMatrices(this.frame.matrix, this.item.matrix), color);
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
  for (const [i, sector] of getCourseSectors(mapId).entries()) {
    const s = path.section(sector.distance - 19),
      pos = place(s, 4.35, i % 2 ? 1 : -1, [8, 12, 17]);
    // The city courses name their sectors above the checkpoint itself.
    if (pos && theme !== 'neon')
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
  if (mapId === 'midnight-express') {
    district.site(90, 24, -144, 0);
    district.shape('box', '#28455f', 0, -28.5, 0, 18, 57, 18);
    broadcastTower(district);
  }
  const banks = makeEmbankments(p, tiles, theme, mapId);
  if (banks) group.add(banks);
  group.add(district.assemble(true));
  return group;
}

// The day cycle looks up light, haze and grade by course.
export function courseSkyStyle(theme, mapId) {
  return { ...theme, mapId };
}
