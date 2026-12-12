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

export function lavaShader(shader, clock) {
  shader.uniforms.clock = clock;
  shader.vertexShader = 'attribute float heat; varying float vHeat;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHeat = heat;');
  shader.fragmentShader = 'uniform float clock; varying float vHeat;\n' + shader.fragmentShader
    .replace('#include <opaque_fragment>', `
      if (vHeat > .001) {
        vec2 stream = vMapUv * vec2(.49, .23) - clock * vec2(.008, .042);
        float molten = vHeat + .77 * (ground.r - .5) + .42 * (stones.r - .5);
        vec3 drift = texture2D(map, stream + ground.rg * .18).rgb;
        float crust = texture2D(map, stream * 1.74 - drift.rg * .13).r;
        float cracks = smoothstep(.3, .62, .6 * drift.r + .4 * crust);
        float intensity = smoothstep(.22, .75, molten) * (.13 + .87 * cracks);
        vec3 lava = mix(vec3(1.35, .045, .002), vec3(2.14, .62, .016), intensity);
        outgoingLight = mix(outgoingLight, lava, intensity) + vec3(.34, .015, .001) * vHeat;
      }
      #include <opaque_fragment>`);
}
