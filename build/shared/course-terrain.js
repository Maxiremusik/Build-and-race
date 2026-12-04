// The authored coastal and desert courses have a cut-and-fill landscape. Its
// height is capped at every drivable deck, including the lower deck at crossings.
// Heights are metres; the grid and triangle diagonal are shared with the renderer.
import { getCourse } from './courses.js';
import { versionOf } from './tiles.js';

const STEP = 4;
export const COAST_WATER_Y = -11;
const extents = { coast: -11.35, canyon: -15.3 };
const authored = new Set([
  'caldera-rift',
  'palm-sprint',
  'tidal-viaduct',
  'redrock-rally',
  'summit-run',
]);

export const terrainNoise = (x, z) =>
  Math.sin(x * 0.019 + z * 0.045) + Math.sin(x * 0.074 - z * 0.037);

export function terrainSlope({ heights, w, h, step }, i, j) {
  const dx = heights[j * w + Math.min(w - 1, i + 1)] - heights[j * w + Math.max(0, i - 1)];
  const dz = heights[Math.min(h - 1, j + 1) * w + i] - heights[Math.max(0, j - 1) * w + i];
  return Math.hypot(dx, dz) / (2 * step);
}

// These are the two successive colour blends on a coastal embankment.
// Their combined turf contribution also defines the tyre's driving surface.
export const turfBlend = (heightAboveBase, noise) =>
  Math.min(1, Math.max(0, (heightAboveBase - 2 + noise) * 0.26));
export const cliffBlend = (slope) => Math.min(0.86, Math.max(0, (slope - 0.22) * 1.7));

export function buildCourseTerrain(tiles, theme, mapId, patches) {
  if (!authored.has(mapId) || !tiles.length || !(theme in extents)) return null;
  const base = extents[theme],
    coast = theme === 'coast',
    summit = mapId === 'summit-run';
  const shoulder = coast ? 31 : summit ? 62 : 42,
    margin = shoulder + 18;
  const samples = [];
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i],
      yaw = (tile.rot * Math.PI) / 2,
      cs = Math.cos(yaw),
      sn = Math.sin(yaw);
    const betweenDecks =
      tiles[i - 1]?.type === 'bridge' && tiles[i + 1]?.type === 'bridge';
    const bank =
      tile.type !== 'bridge' &&
      !betweenDecks &&
      !['jumpSmall', 'jumpLarge', 'trapdoor'].includes(tile.type) &&
      !(mapId === 'tidal-viaduct' && tile.h > 0);
    const at = (a) => [
      tile.x * 12 + a[0] * cs + a[2] * sn,
      tile.h * 3 + a[1],
      tile.z * 12 + a[2] * cs - a[0] * sn,
    ];
    for (const p of patches(tile)) {
      const [a, b, c, d] = p.points.map(at);
      const start = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2, (a[2] + d[2]) / 2],
        end = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, (b[2] + c[2]) / 2];
      const half = Math.max(3, Math.hypot(a[0] - d[0], a[2] - d[2]) * 0.5);
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(end[0] - start[0], end[2] - start[2]) / 3),
      );
      for (let j = 0; j < steps; j++) {
        const k = (j + 0.5) / steps,
          x = start[0] + (end[0] - start[0]) * k,
          y = start[1] + (end[1] - start[1]) * k,
          z = start[2] + (end[2] - start[2]) * k;
        samples.push({ x, y, z, half, bank });
        minX = Math.min(minX, x);
        minZ = Math.min(minZ, z);
        maxX = Math.max(maxX, x);
        maxZ = Math.max(maxZ, z);
      }
    }
  }
  if (!samples.length) return null;
  const x0 = Math.floor((minX - margin) / STEP) * STEP,
    z0 = Math.floor((minZ - margin) / STEP) * STEP;
  const w = Math.ceil((maxX + margin - x0) / STEP) + 1,
    h = Math.ceil((maxZ + margin - z0) / STEP) + 1;
  const heights = new Float32Array(w * h).fill(base),
    caps = new Float32Array(w * h).fill(Infinity);
  const heightsNoise = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = x0 + i * STEP,
        z = z0 + j * STEP;
      heightsNoise[j * w + i] =
        Math.sin(x * 0.071 + Math.sin(z * 0.029) * 1.25) * 0.48 +
        Math.cos(z * 0.097 - x * 0.034) * 0.31 +
        Math.sin((x - z) * 0.177) * 0.16;
    }
  for (const { x, y, z, half, bank } of samples) {
    const reach = (bank ? shoulder : 16) + half + 6;
    const jl = Math.max(0, Math.floor((z - reach - z0) / STEP)),
      jh = Math.min(h - 1, Math.ceil((z + reach - z0) / STEP));
    const il = Math.max(0, Math.floor((x - reach - x0) / STEP)),
      ih = Math.min(w - 1, Math.ceil((x + reach - x0) / STEP));
    for (let j = jl; j <= jh; j++) {
      const dz = z0 + j * STEP - z,
        dz2 = dz * dz;
      for (let i = il; i <= ih; i++) {
        const dx = x0 + i * STEP - x,
          r2 = dz2 + dx * dx;
        if (r2 > reach * reach) continue;
        const d = Math.max(0, Math.sqrt(r2) - half),
          index = j * w + i;
        // Keep all terrain triangles safely beneath adjacent ramps and arches.
        // Allow the hillside to climb back up once it clears the graded roadbed.
        caps[index] = Math.min(
          caps[index],
          y - 0.38 + Math.max(0, d - 4.4) * 0.57,
        );
        if (!bank || d > shoulder) continue;
        const n = heightsNoise[index];
        const t = d / shoulder;
        const slope = coast
          ? 0.14 + 0.84 * t * t
          : summit
            ? 0.13 + 0.4 * t
            : 0.19 + 0.5 * t;
        const proposed =
          y - 0.32 - d * slope + n * Math.min(1, d * 0.1) * (coast ? 2.1 : 3.2);
        const feather = Math.min(1, (shoulder - d) / 8);
        heights[index] = Math.max(
          heights[index],
          base + (proposed - base) * feather,
        );
      }
    }
  }
  for (let i = 0; i < heights.length; i++)
    heights[i] = Math.min(heights[i], caps[i]);
  const terrain = { heights, w, h, x0, z0, step: STEP, base, grass: null };
  if (coast) {
    terrain.grass = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const index = j * w + i;
      const turf = turfBlend(heights[index] - base, terrainNoise(x0 + i * STEP, z0 + j * STEP));
      terrain.grass[index] = Math.round(255 * turf * (1 - cliffBlend(terrainSlope(terrain, i, j))));
    }
  }
  return terrain;
}
export function courseGround(terrain, x, z) {
  if (!terrain) return null;
  const { heights, w, h, x0, z0, step, base } = terrain;
  const u = (x - x0) / step,
    v = (z - z0) / step,
    i = Math.floor(u),
    j = Math.floor(v);
  if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return null;
  const row = j * w + i,
    a = heights[row],
    b = heights[row + 1],
    c = heights[row + w],
    d = heights[row + w + 1];
  const du = u - i,
    dv = v - j;
  const lower = du + dv <= 1;
  const y =
    lower
      ? a + (b - a) * du + (c - a) * dv
      : d + (c - d) * (1 - du) + (b - d) * (1 - dv);
  // Match the exact triangle cutout used by makeEmbankments, including the
  // narrow sloping rim where a triangle meets the flat ground or water.
  if (Math.max(lower ? a : d, b, c) <= base + 0.01) return null;
  let grass = false;
  if (terrain.grass) {
    const cover = terrain.grass;
    const bWeight = lower ? du : 1 - dv, cWeight = lower ? dv : 1 - du;
    const turf = cover[lower ? row : row + w + 1] * (1 - bWeight - cWeight) +
      cover[row + 1] * bWeight + cover[row + w] * cWeight;
    grass = turf >= 127.5;
  }
  return { y, sx: (lower ? b - a : d - c) / step, sz: (lower ? c - a : d - b) / step, grass };
}
export function sampleCourseTerrain(terrain, x, z) {
  return courseGround(terrain, x, z)?.y ?? -Infinity;
}

// Matching the immutable track geometry covers renamed or reimported copies.
// The cache also recognizes previously saved courses. Every subsequent
// physics contact reads four heights, regardless of course length.
const knownVersions = new Map();
const terrainCache = new Map();
export function terrainForTrack(track, patches) {
  if (!track?.tiles?.length || !(track.theme in extents)) return null;
  if (!knownVersions.size)
    for (const id of authored) knownVersions.set(versionOf(getCourse(id, { includeRetired: true })), id);
  const id = knownVersions.get(versionOf(track));
  if (!id) return null;
  if (!terrainCache.has(id)) {
    const canonical = getCourse(id, { includeRetired: true });
    terrainCache.set(
      id,
      buildCourseTerrain(canonical.tiles, canonical.theme, id, patches),
    );
  }
  return terrainCache.get(id);
}
