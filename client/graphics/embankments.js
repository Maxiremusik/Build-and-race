import * as T from 'three';
import { lavaMask, lavaShader } from './worlds/lava.js';
import { weatherNoise } from './weather.js';
import { courseRoadPatches } from '../../shared/physics.js';
import { cliffBlend, terrainForTrack, terrainNoise, terrainSlope, turfBlend } from '../../shared/course-terrain.js';

// One opaque indexed terrain mesh. Empty grid cells under open water and
// distant ground are omitted, preserving the channels under the coastal spans.
export function makeEmbankments(p, tiles, theme, id) {
  const terrain = terrainForTrack({ tiles, theme }, courseRoadPatches(tiles));
  if (!terrain) return null;
  const volcanic = id === 'caldera-rift';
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
  const ash = rgb('#373441'), scoria = rgb('#84483e');
  const red = rgb('#b86946'),
    redLight = rgb('#d39e71'),
    granite = rgb('#7a8389'),
    grass = rgb('#6d9858'), snow = rgb('#e4edf6');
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
      } else if (volcanic) {
        const band = (1 + Math.sin(y * 0.82 + n * 0.9)) / 2;
        c.copy(ash).lerp(scoria, 0.12 + 0.62 * band * band);
      } else if (id === 'summit-run') {
        const treeline = T.MathUtils.smoothstep(y + 1.8 * n, 10, 18);
        c.copy(grass).lerp(granite, Math.max(treeline, cliffBlend(slope)));
        c.lerp(snow, T.MathUtils.smoothstep(y + 3.6 * n - slope, 17, 23));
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
      if (volcanic || Math.max(heights[a], heights[b], heights[cc]) > base + 0.01)
        face.push(a, cc, b);
      if (volcanic || Math.max(heights[d], heights[b], heights[cc]) > base + 0.01)
        face.push(cc, d, b);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  if (volcanic) geo.setAttribute('heat', lavaMask(terrain, tiles));
  geo.setIndex(face);
  geo.computeVertexNormals();
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    map: weatherNoise(p),
    roughness: 1,
  });
  mat.customProgramCacheKey = () => volcanic ? 'lava' : 'bank';
  mat.onBeforeCompile = (shader) => {
    if (volcanic) lavaShader(shader, p.sceneryLight.clock);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 stones = texture2D(map, vMapUv * 2.91).rgb;
      vec3 ground = texture2D(map, vMapUv * .38).rgb;
      float clusters = smoothstep(.27, .72, ground.r + (stones.r - .5) * .37);
      vec3 tint = mix(vec3(.59, .68, .63), vec3(1.16, 1.05, .96), clusters);
      diffuseColor.rgb *= tint * (.63 + .35 * stones.r + .19 * stones.g + .25 * stones.b);`);
  };
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Cut-and-fill terrain';
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  return mesh;
}
