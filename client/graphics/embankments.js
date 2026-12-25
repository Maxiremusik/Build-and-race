import * as T from 'three';
import { lavaMask, lavaShader } from './worlds/lava.js';
import { groundMaterial, vergeDistance } from './ground-material.js';
import { makeTurf } from './turf.js';
import { courseRoadPatches } from '../../shared/physics.js';
import { CELL, LEVEL } from '../../shared/tiles.js';
import { terrainForTrack } from '../../shared/course-terrain.js';

const turn = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const toWorld = (t, [x, y, z]) => {
  const [c, s] = turn[t.rot];
  return [t.x * CELL + c * x + s * z, t.h * LEVEL + y, t.z * CELL + c * z - s * x];
};

const turfs = {
  'summit-run': { tint: [1.05, 1.3, .8], density: .62, high: 19 },
  'redrock-rally': { tint: [2.6, 1.5, .8], density: .06 },
  'caldera-rift': null,
  coast: { tint: [1.0, 1.35, .75], density: .5, low: -8.2 },
};

// One opaque indexed terrain mesh. Empty grid cells under open water and
// distant ground are omitted, preserving the channels under the coastal spans.
export function makeEmbankments(p, tiles, theme, id) {
  const patches = courseRoadPatches(tiles), terrain = terrainForTrack({ tiles, theme }, patches);
  if (!terrain) return null;
  const volcanic = id === 'caldera-rift';
  const { w, h, heights, step, base, x0, z0 } = terrain;
  const positions = new Float32Array(w * h * 3), face = [];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = j * w + i, b = a + 1, d = a + w + 1, c = a + w;
      positions.set([x0 + i * step, heights[a], z0 + j * step], a * 3);
      if (i >= w - 1 || j >= h - 1) continue;
      if (volcanic || Math.max(heights[a], heights[b], heights[c]) > base + 0.01) face.push(a, c, b);
      if (volcanic || Math.max(heights[d], heights[b], heights[c]) > base + 0.01) face.push(c, d, b);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  const verge = vergeDistance(terrain, tiles, patches, toWorld);
  geo.setAttribute('verge', new T.BufferAttribute(verge, 1));
  if (volcanic) geo.setAttribute('heat', lavaMask(terrain, tiles));
  geo.setIndex(face);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, groundMaterial(p, theme, { molten: volcanic ? lavaShader : null }));
  mesh.name = 'Cut-and-fill terrain';
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  const turf = turfs[id] ?? turfs[theme];
  if (turf && p.store && !p.store.light) {
    mesh.userData.turf = makeTurf(p, terrain, verge, turf);
    mesh.add(mesh.userData.turf);
  }
  return mesh;
}
