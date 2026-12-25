import * as T from 'three';
import { tileBounds } from '../../../shared/tiles.js';

// Melt in the channels, 1.26 in their middle and 0 on dry ground.
export function channelHeat(x, z) {
  const bend = 8 * Math.sin(z * .054) + 5 * Math.sin(z * .103), split = Math.sin(x * .051 + 1) * 12 + Math.sin(x * .095) * 7;
  return Math.max(0, 1.26 - Math.min(
    Math.abs(x + 288 + .62 * bend) / 17, Math.abs(x + 144 - bend) / 26, Math.abs(x + 34 + bend) / 17, Math.abs(x - 93 - bend) / 18,
    Math.abs(x - 194 + bend) / 23, Math.abs(z - 94 - split) / 19, Math.abs(z + 88 + split) / 21));
}

// The molten channels follow the existing cut-and-fill mesh, including the
// ravine under the high bridge. Only the vertex colour mask is new. Leave a
// cold strip beside each drivable deck and at the edges of the terrain grid.
export function lavaMask(terrain, tiles) {
  const { w, h, heights, step, x0, z0 } = terrain;
  const heat = new Float32Array(w * h);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++)
    heat[j * w + i] = channelHeat(x0 + i * step, z0 + j * step);
  // The melt keeps away from every shoulder on its own level, so it lies below the road and never climbs its bank.
  const reach = 10;
  for (const tile of tiles) {
    const r = tileBounds(tile);
    for (let j = Math.max(0, Math.floor((r.minZ - reach - z0) / step)); j <= Math.min(h - 1, Math.ceil((r.maxZ + reach - z0) / step)); j++)
      for (let i = Math.max(0, Math.floor((r.minX - reach - x0) / step)); i <= Math.min(w - 1, Math.ceil((r.maxX + reach - x0) / step)); i++) {
        const at = j * w + i, x = x0 + i * step, z = z0 + j * step;
        if (heights[at] < r.minY - 10) continue;
        const away = Math.hypot(Math.max(0, r.minX - x, x - r.maxX), Math.max(0, r.minZ - z, z - r.maxZ));
        heat[at] = Math.min(heat[at], Math.max(0, (away - 3) / (reach - 3)) * 1.26);
      }
  }
  return new T.BufferAttribute(heat, 1);
}

// The melt lights rock, columns and the undersides of bridges and pipes.
export function lavaLight(lamps, { w, h, heights, step, x0, z0 }, heat) {
  for (let j = 1; j < h; j += 3) for (let i = 1; i < w; i += 3) {
    const at = j * w + i, power = 15 * Math.max(0, heat.array[at] - .30);
    if (power) lamps.push([x0 + i * step, heights[at] + 3, z0 + j * step, power, power * .20, power * .025, 30]);
  }
}

// From dull red in a closing seam to yellow in open melt.
const glowCode = `
  vec3 lavaGlow(float heat) {
    float h2 = heat * heat;
    return (vec3(1.05, .055, .004) * heat + vec3(2.1, .52, .035) * h2 + vec3(1.5, 1.05, .34) * h2 * h2 * heat) * mix(.20, 1., climate.w);
  }`;

export function moltenGround(p) {
  const crust = p.store?.image('lava.d', { fill: () => [128, 128, 200, 200] }) ?? { value: null };
  const shade = shader => {
    shader.uniforms.crust = crust;
    shader.vertexShader = 'attribute float heat; varying float vHeat;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHeat = heat;');
    shader.fragmentShader = 'varying float vHeat; uniform sampler2D crust;\n' + shader.fragmentShader
      .replace('void main() {', glowCode + '\nvoid main() {')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Old crust reaches a little beyond the melt and is broken the same way.
        float flowing = vHeat + .34 * (middle.r - .5) + .30 * (broad.g - .5), old = smoothstep(.02, .22, flowing);
        if (old > .003) {
          // Plates ride on the melt. A slow bend in the stream keeps them from marching in rows.
          vec2 way = vec2(.28, 1.), at = vGround.xz + 5. * (broad.rg - .5) * vec2(1., .6);
          float core = smoothstep(.50, 1.05, flowing), pace = climate.z * .22 * smoothstep(.25, .6, flowing);
          vec4 plates = texture(crust, (at - way * pace) / 31.);
          #ifdef LEAN
            vec4 small = plates.garb;
          #else
            vec4 small = texture(crust, (at.yx * vec2(1., -1.) - way.yx * vec2(1., -1.) * pace * 1.12) / 11.3 + .37);
          #endif
          float melt = smoothstep(.20, .52, flowing) * (1. - .75 * smoothstep(.16, .42, slope + .2 * (middle.g - .5)) * (1. - core));
          // Seams open towards the middle of the stream until only islands are left.
          float open = mix(.02, .30, core * core) * melt, edge = plates.b + .16 * (small.b - .5) + .07 * (small.a - .5);
          float seam = 1. - smoothstep(open - .10, open + .07, edge), rim = exp(-max(0., edge - open) * 9.) * melt;
          float breath = .82 + .18 * sin(climate.z * .9 + 21. * broad.r + 9. * middle.g) + .06 * sin(climate.z * 3.1 + 40. * middle.r);
          float depth = clamp((open - edge) / max(open, .08), 0., 1.);
          float hair = (1. - smoothstep(.04, .26, min(plates.a, small.a))) * smoothstep(.42, .62, middle.g * .6 + broad.b * .4) * melt;
          float heat = melt * max(seam * (.40 + .24 * depth + .30 * core * small.b), max(rim * .26, hair * .28)) * breath;
          totalEmissiveRadiance += lavaGlow(heat);
          vec2 tilt = ((plates.rg * 255. - 128.) + (small.rg * 255. - 128.) * .7) / 127. * old * (1. - .75 * seam) * (1. - smoothstep(90., 260., farther));
          normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0., tilt.y, 0.)).xyz * 1.25);
          vec3 skinned = vec3(.034, .030, .032) * (.55 + .9 * small.b) * (.7 + .6 * middle.r);
          diffuseColor.rgb = mix(diffuseColor.rgb, skinned, old * .92) * (1. - .8 * seam);
          cavity *= mix(1., .45 + .55 * smoothstep(.0, .22, plates.b), old);
          // Fresh crust shines, but never like metal.
          roughnessFactor = mix(roughnessFactor, .66 + .2 * small.a, old);
        }`);
  };
  return { shade, release: () => p.store?.release('image/lava.d') };
}

// Volcanoes in the far landscape, as sculpted by tools/assets/terrain.py: x, z, width.
export const volcanoes = [[-560, 270, 210], [240, -760, 250], [60, 800, 230], [850, 120, 190]];

// Lava runs down the gullies of the cones, and old flows stain their sides.
export const volcanoGround = () => `
  #ifdef BACKDROP
  {
    float cone = 0., mouth = 0.;
    vec3 peakAt;
    ${volcanoes.map(([x, z, wide]) => `peakAt = vec3(${x.toFixed(1)}, ${z.toFixed(1)}, ${wide.toFixed(1)});
    { float d = distance(vGround.xz, peakAt.xy); cone = max(cone, 1. - d / (peakAt.z * 1.35)); mouth = max(mouth, 1. - d / 72.); }`).join('\n    ')}
    float stain = smoothstep(.42, .66, broad.g * .6 + streaks * .4);
    skin.albedo *= mix(vec3(.80, .78, .84), vec3(1.65, 1.02, .78), stain * smoothstep(.05, .5, slope));
    // Streams split around islands of crust and glow through their cracks.
    vec3 clots = texture(grain, vGround.xz * vec2(.027, .021) + vGround.y * .006).rgb, chips = texture(grain, vGround.xz * .083 - vGround.y * .011).rgb;
    float crack = 1. - smoothstep(.0, .11, abs(clots.r + .35 * (chips.g - .5) - .5));
    float stream = smoothstep(.84, .99, flow + .30 * (clots.g - .5) + .12 * (chips.r - .5)) * smoothstep(.02, .55, cone + .35 * (broad.r - .5)) * smoothstep(.36, .60, broad.b + .3 * cone);
    float heat = max(stream * (.34 + .34 * cone), smoothstep(.05, .9, mouth) * .7) * (.34 + .80 * crack) * (.86 + .14 * sin(climate.z * .7 + vGround.y * .05));
    totalEmissiveRadiance += (vec3(1.3, .10, .008) * heat + vec3(1.6, .50, .06) * heat * heat * heat) * mix(.16, .85, climate.w);
    skin.albedo *= 1. - .7 * stream;
  }
  #endif`;
