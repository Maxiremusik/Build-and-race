import * as T from 'three';
import { tileBounds } from '../../../shared/tiles.js';

// The molten channels follow the existing cut-and-fill mesh, including the
// ravine under the high bridge. Only the vertex colour mask is new. Leave a
// cold strip beside each drivable deck and at the edges of the terrain grid.
export function lavaMask(terrain, tiles) {
  const { w, h, heights, step, x0, z0 } = terrain;
  const heat = new Float32Array(w * h);
  for (let j = 1; j < h - 1; j++) {
    const z = z0 + j * step;
    const bend = 8 * Math.sin(z * .054) + 5 * Math.sin(z * .103);
    for (let i = 1; i < w - 1; i++) {
      const x = x0 + i * step;
      const split = Math.sin(x * .051 + 1) * 12 + Math.sin(x * .095) * 7;
      const distance = Math.min(
        Math.abs(x + 288 + .62 * bend) / 17,
        Math.abs(x + 144 - bend) / 26,
        Math.abs(x + 34 + bend) / 17,
        Math.abs(x - 93 - bend) / 18,
        Math.abs(x - 194 + bend) / 23,
        Math.abs(z - 94 - split) / 19,
        Math.abs(z + 88 + split) / 21,
      );
      heat[j * w + i] = Math.max(0, 1.26 - distance);
    }
  }
  for (const tile of tiles) {
    const r = tileBounds(tile);
    for (let j = Math.floor((r.minZ - z0) / step); j <= Math.ceil((r.maxZ - z0) / step); j++)
      for (let i = Math.floor((r.minX - x0) / step); i <= Math.ceil((r.maxX - x0) / step); i++) {
        const at = j * w + i;
        if (heights[at] > r.minY - 3) heat[at] = 0;
      }
  }
  return new T.BufferAttribute(heat, 1);
}

export function lavaShader(shader) {
  shader.vertexShader = 'attribute float heat; varying float vHeat;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHeat = heat;');
  shader.fragmentShader = 'varying float vHeat;\n' + shader.fragmentShader
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (vHeat > .001) {
        // Cooled plates drift on the melt. Only the cracks between them glow.
        vec2 at = vGround.xz * .036, stream = at * vec2(1.25, .6) - climate.z * vec2(.008, .042);
        vec3 drift = texture(grain, stream + broad.rg * .18).rgb;
        float crust = texture(grain, stream * 1.74 - drift.rg * .13).r, fine = texture(grain, at * 5.1 - climate.z * vec2(.01, .05)).r;
        float melt = smoothstep(.20, .80, vHeat + .77 * (middle.r - .5) + .42 * (fine - .5));
        float cracks = smoothstep(.34, .60, .6 * drift.r + .4 * crust);
        float heat = melt * (.05 + .95 * cracks * cracks);
        totalEmissiveRadiance += mix(vec3(1.1, .030, .002), vec3(5.2, 1.25, .05), heat) * heat + vec3(.20, .010, .001) * vHeat * vHeat;
        diffuseColor.rgb *= 1. - .8 * melt;
        roughnessFactor = mix(roughnessFactor, .55, melt);
      }`);
}
