import * as T from 'three';
import { courseRoadPatches } from '../../shared/physics.js';
import { cliffBlend, terrainForTrack, terrainNoise, terrainSlope, turfBlend } from '../../shared/course-terrain.js';

// One opaque indexed terrain mesh. Empty grid cells under open water and
// distant ground are omitted, preserving the channels under the coastal spans.
export function makeEmbankments(tiles, theme, id) {
  const terrain = terrainForTrack({ tiles, theme }, courseRoadPatches(tiles));
  if (!terrain) return null;
  const { w, h, heights, step, base, x0, z0 } = terrain;
  const positions = new Float32Array(w * h * 3),
    colors = new Float32Array(w * h * 3),
    uv = new Float32Array(w * h * 2);
  const face = [],
    c = new T.Color();
  const rgb = (hex) => new T.Color(hex);
  const sand = rgb('#ddb983'),
    turf = rgb('#82985a'),
    cliff = rgb('#aa8666'),
    shore = rgb('#ead4a1');
  const ash = rgb('#595362'), scoria = rgb('#a46558');
  const red = rgb('#b86946'),
    redLight = rgb('#d39e71'),
    high = rgb('#9f917c'),
    sage = rgb('#9b9d77');
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const idx = j * w + i,
        y = heights[idx],
        x = x0 + i * step,
        z = z0 + j * step;
      positions.set([x, y, z], idx * 3);
      uv.set([x / 14, z / 14], idx * 2);
      const slope = terrainSlope(terrain, i, j);
      const n = terrainNoise(x, z);
      if (theme === 'coast') {
        c.copy(shore).lerp(sand, Math.min(1, (y - base) / 2));
        c.lerp(turf, turfBlend(y - base, n));
        c.lerp(cliff, cliffBlend(slope));
      } else if (id === 'caldera-rift') {
        const band = (1 + Math.sin(y * 0.82 + n * 0.9)) / 2;
        c.copy(ash).lerp(scoria, 0.12 + 0.62 * band * band);
      } else if (id === 'summit-run') {
        c.copy(redLight).lerp(high, Math.min(0.78, Math.max(0, (y + 10) / 32)));
        c.lerp(
          sage,
          Math.max(0, Math.min(0.65, (0.4 - slope) * 1.5 + n * 0.12)),
        );
      } else {
        const sediment = (Math.sin(y * 1.15 + z * 0.009) + 1) * 0.5;
        c.copy(red).lerp(redLight, 0.2 + sediment * 0.39);
        c.lerp(sand, Math.min(0.42, Math.max(0, 0.38 - slope)));
      }
      c.multiplyScalar(0.95 + n * 0.024);
      colors.set([c.r, c.g, c.b], idx * 3);
      if (i >= w - 1 || j >= h - 1) continue;
      const a = idx,
        b = a + 1,
        d = a + w + 1,
        cc = a + w;
      if (Math.max(heights[a], heights[b], heights[cc]) > base + 0.01)
        face.push(a, cc, b);
      if (Math.max(heights[d], heights[b], heights[cc]) > base + 0.01)
        face.push(cc, d, b);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  geo.setIndex(face);
  geo.computeVertexNormals();
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const size = 192,
    pixels = new Uint8Array(size * size * 4);
  let seed = 83;
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = seed / 4294967296,
        theta = (Math.PI * 2) / size;
      const ripple =
        Math.sin(theta * (x * 2 + z * 3) + 0.8 * Math.sin(theta * x * 5)) *
          0.5 +
        0.5;
      const value = Math.round(
        226 + ripple * 11 + grain * 13 - (grain < 0.023 ? 29 : 0),
      );
      const i = (z * size + x) * 4;
      pixels[i] = value;
      pixels[i + 1] = value;
      pixels[i + 2] = value;
      pixels[i + 3] = 255;
    }
  const grit = new T.DataTexture(pixels, size, size);
  grit.wrapS = grit.wrapT = T.RepeatWrapping;
  grit.magFilter = T.LinearFilter;
  grit.minFilter = T.LinearMipMapLinearFilter;
  grit.generateMipmaps = true;
  grit.needsUpdate = true;
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    map: grit,
    roughness: 1,
    flatShading: true,
  });
  mat.addEventListener('dispose', () => grit.dispose());
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Cut-and-fill terrain';
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  return mesh;
}
