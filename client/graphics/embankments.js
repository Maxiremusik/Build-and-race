import * as T from 'three';
import { lavaLight, lavaMask, moltenGround } from './worlds/lava.js';
import { groundMaterial, groundRule, vergeDistance } from './ground-material.js';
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
  'summit-run': { tint: [1.15, 1.25, 1], density: .72, high: 19 },
  'redrock-rally': { tint: [.80, 1.45, 1.9], density: .22, share: .45 },
  'caldera-rift': null,
  coast: { tint: [1.1, 1.2, .95], density: .6, low: -8.2, share: .75 },
};

// Part of a terrain that shares its vertices with the others.
function field({ attributes }, face) {
  const geometry = new T.BufferGeometry(), box = new T.Box3(), point = new T.Vector3();
  Object.assign(geometry.attributes, attributes);
  geometry.setIndex(face);
  for (const i of face) box.expandByPoint(point.fromBufferAttribute(attributes.position, i));
  geometry.boundingBox = box;
  geometry.boundingSphere = box.getBoundingSphere(new T.Sphere());
  return geometry;
}

// One opaque indexed terrain mesh. Empty grid cells under open water and
// distant ground are omitted, preserving the channels under the coastal spans.
export function makeEmbankments(p, tiles, theme, id) {
  const patches = courseRoadPatches(tiles), terrain = terrainForTrack({ tiles, theme }, patches);
  if (!terrain) return null;
  const volcanic = id === 'caldera-rift';
  const { w, h, heights, step, base, x0, z0 } = terrain;
  const positions = new Float32Array(w * h * 3), melt = volcanic ? lavaMask(terrain, tiles) : null, heat = melt?.array;
  const verge = vergeDistance(terrain, tiles, patches, toWorld);
  // Phones draw the land in sixteen fields and skip those out of view.
  const fields = p.store?.light ? 4 : 1, faces = Array.from({ length: fields ** 2 }, () => []);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = j * w + i, b = a + 1, d = a + w + 1, c = a + w;
      positions.set([x0 + i * step, heights[a], z0 + j * step], a * 3);
      if (i >= w - 1 || j >= h - 1) continue;
      const face = faces[Math.floor(j / h * fields) * fields + Math.floor(i / w * fields)], hot = heat && Math.max(heat[a], heat[b], heat[c], heat[d]) > 0;
      if (hot || Math.max(heights[a], heights[b], heights[c]) > base + 0.01) face.push(a, c, b);
      if (hot || Math.max(heights[d], heights[b], heights[c]) > base + 0.01) face.push(c, d, b);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('verge', new T.BufferAttribute(verge, 1));
  if (volcanic) {
    geo.setAttribute('heat', melt);
    lavaLight(p.lamps, terrain, melt);
  }
  geo.setIndex(faces.flat());
  geo.computeVertexNormals();
  const molten = volcanic ? moltenGround(p) : null, material = groundMaterial(p, theme, { molten: molten?.shade });
  material.addEventListener('dispose', () => molten?.release());
  const mesh = new T.Mesh(geo, material);
  mesh.name = 'Cut-and-fill terrain';
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  if (fields > 1) {
    const [first, ...rest] = faces.filter(face => face.length).map(face => field(geo, face));
    mesh.geometry = first;
    for (const part of rest) {
      const piece = new T.Mesh(part, material);
      piece.userData.ownsGeo = true;
      mesh.add(piece);
    }
  }
  const turf = turfs[id] ?? turfs[theme];
  if (turf && p.store && !p.store.light) {
    const rule = groundRule(p.stack, theme), at = 3 * p.stack.layer(rule.flat), mean = p.stack.uniforms.layerMean.value;
    const colour = [0, 1, 2].map(i => mean[at + i] * (rule.tint?.[rule.flat]?.[i] ?? 1) * turf.tint[i]);
    mesh.userData.turf = makeTurf(p, terrain, verge, { ...turf, tint: colour });
    mesh.add(mesh.userData.turf);
  }
  return mesh;
}
