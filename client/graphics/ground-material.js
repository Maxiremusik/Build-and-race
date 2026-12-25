import * as T from 'three';
import { layerCode, layerStack } from './layers.js';
import { weatherNoise } from './weather.js';
import { volcanoGround } from './worlds/lava.js';
import { desertGround, strataCode } from './worlds/strata.js';

// What grows or lies where. `flat` covers level ground, `patch` breaks it up,
// `verge` runs along the road, `steep` faces, `foot` collects below them.
// Wooded hills across the bay, bare rock only on the steepest faces.
const green = { patch: 'forest', foot: 'grass', slope: .82, tint: { grass: [.72, .98, .95], forest: [.62, 1.22, .72], sand: [.8, .78, .76], cliff: [.86, .92, .98] } };
const rules = {
  'summit-run': { flat: 'grass', patch: 'moss', verge: 'gravel', steep: 'granite', foot: 'forest', high: 'snow', highAt: 21, slope: .55, tint: { grass: [.88, .95, .70], moss: [.9, .95, .8], forest: [1.1, 1.15, 1.2] } },
  coast: { flat: 'grass', patch: 'forest', verge: 'sand', steep: 'granite', foot: 'sand', low: 'sand', lowAt: -8.6, slope: .50,
    tint: { sand: [.80, .78, .76] }, far: green },
  'palm-sprint': { flat: 'grass', patch: 'drygrass', verge: 'sand', steep: 'cliff', foot: 'sand', low: 'sand', lowAt: -7.8, slope: .56,
    tint: { sand: [.90, .88, .86], drygrass: [.55, .78, .52], grass: [.95, 1.08, .9] }, far: green },
  canyon: { flat: 'redearth', patch: 'sand', verge: 'sand', steep: 'strata', foot: 'redearth', slope: .46, tint: { sand: [.92, .72, .55] } },
  'redrock-rally': { flat: 'redearth', patch: 'sand', verge: 'gravel', steep: 'strata', foot: 'redearth', slope: .46,
    tint: { sand: [.78, .50, .40], redearth: [1, 1.04, 1.1], gravel: [1.75, 1.08, .78] }, code: strataCode, dress: desertGround },
  'caldera-rift': { flat: 'ash', patch: 'basalt', verge: 'gravel', steep: 'basalt', foot: 'cliff', slope: .42, tint: { gravel: [.35, .31, .31], cliff: [.36, .28, .27] }, dress: volcanoGround },
  neon: { flat: 'screed', patch: 'forest', verge: 'gravel', steep: 'granite', foot: 'screed', slope: .5 },
};

export function groundRule(stack, theme, far = false) {
  const rule = rules[stack.key] ?? rules[theme] ?? rules.coast;
  return far ? { ...rule, ...rule.far } : rule;
}

// Photographed layers blended by slope, height and distance to the road. Rock
// is projected from the side, so cliffs show no stretched pixels.
export function groundMaterial(p, theme, { molten = null, backdrop = null } = {}) {
  const stack = p.stack ??= layerStack(p, theme), rule = groundRule(stack, theme, !!backdrop);
  const material = new T.MeshStandardMaterial({ roughness: 1 });
  material.defines = { STANDARD: '' };
  if (p.store?.light) material.defines.LEAN = 1;
  if (backdrop) material.defines.BACKDROP = 1;
  if (rule.low) material.defines.SHORE = 1;
  if (rule.high) material.defines.SNOWLINE = 1;
  const id = role => stack.layer(rule[role]), grade = role => {
    const [r, g, b] = rule.tint?.[rule[role]] ?? [1, 1, 1];
    return `vec3(${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)})`;
  };
  const key = ['ground', stack.key, theme, molten ? 'hot' : '', backdrop ? 'far' : ''].join('/');
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, stack.uniforms, { grain: { value: weatherNoise(p) },
      relief: backdrop?.relief ?? { value: null }, extent: { value: backdrop?.extent ?? 1 }, peak: { value: rule.peak ?? 170 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        #ifndef BACKDROP
          attribute float verge;
        #endif
        varying float vVerge;
        varying vec3 vGround, vUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef BACKDROP
          vVerge = 60.;
        #else
          vVerge = verge;
        #endif
        vGround = (modelMatrix * vec4(position, 1.)).xyz;
        vUp = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vVerge;
        varying vec3 vGround, vUp;
        uniform sampler2D grain, relief;
        uniform float extent, peak;
        ${layerCode(stack.count)}
        float streaks = .5;
        ${rule.code ?? ''}
        // Near copies show grain, far copies hide the repeat.
        Skin cover(int id, vec3 p, vec3 dx, vec3 dy, vec3 n, float size, float farther, float bump) {
          float near = 1. - smoothstep(9., 42., farther);
          #ifdef BACKDROP
            // Kilometres away a photograph turns into speckles. Its mean
            // colour and the baked relief describe the slope better.
            float blend = smoothstep(90., 480., farther);
            vec3 plain = layerMean[id] * (.80 + .4 * streaks);
            if (blend > .995) return Skin(plain, n, .5, .88, 1.);
            Skin far = skinAt(id, p, dx, dy, n, size * .12, bump);
            far.albedo = mix(far.albedo, plain, blend);
            far.normal = normalize(mix(far.normal, n, blend));
            return far;
          #elif defined(LEAN)
            return skinAt(id, p, dx, dy, n, farther > 26. ? size * .22 : size, bump);
          #else
            Skin wide = skinAt(id, p.zyx * vec3(1., 1., -1.), dx.zyx * vec3(1., 1., -1.), dy.zyx * vec3(1., 1., -1.),
              n.zyx * vec3(1., 1., -1.), size * .19, bump);
            wide.normal = wide.normal.zyx * vec3(-1., 1., 1.);
            if (near < .01) return wide;
            Skin fine = skinAt(id, p, dx, dy, n, size, bump);
            vec3 mean = layerMean[id];
            fine.albedo *= mix(vec3(1.), wide.albedo / mean, .55);
            return mixSkin(wide, fine, near);
          #endif
        }`)
      .replace('#include <map_fragment>', `
        vec3 dx = dFdx(vGround), dy = dFdy(vGround), up = normalize(vUp);
        float farther = length(vAirRay);
        vec3 broad = texture(grain, vGround.xz * .0061).rgb, middle = texture(grain, vGround.xz * .041).rgb;
        #ifdef BACKDROP
          streaks = texture(grain, vec2(vGround.x + vGround.z, vGround.y * 2.6) * .0042).g;
          // Baked relief carries the ridges that the coarse mesh leaves out.
          vec4 carved = texture(relief, vGround.xz / extent + .5);
          vec2 lean = (carved.rg * 255. - 128.) / 127.;
          up = normalize(vec3(lean.x, sqrt(max(.02, 1. - dot(lean, lean))), lean.y));
          float flow = carved.b, shaded = carved.a;
        #else
          float flow = .5, shaded = 1.;
        #endif
        float slope = 1. - up.y, ragged = (middle.r - .5) * .22 + (broad.g - .5) * .16;
        float steep = smoothstep(${(rule.slope * .32).toFixed(3)}, ${(rule.slope * .62).toFixed(3)}, slope + ragged * .55);
        float foot = smoothstep(${(rule.slope * .16).toFixed(3)}, ${(rule.slope * .40).toFixed(3)}, slope + ragged) * (1. - steep);
        float mottled = smoothstep(.44, .60, broad.r * .65 + middle.g * .35);
        #ifdef BACKDROP
          foot = max(foot * .6, smoothstep(.62, .85, flow));
          mottled = smoothstep(.38, .66, broad.r);
        #endif
        Skin skin = cover(${id('flat')}, vGround, dx, dy, up, .46, farther, 1.);
        skin.albedo *= ${grade('flat')};
        if (mottled > .03) {
          Skin s = cover(${id('patch')}, vGround, dx, dy, up, .36, farther, 1.);
          s.albedo *= ${grade('patch')};
          skin = mixSkin(skin, s, heightMix(mottled, skin.height, s.height));
        }
        if (foot > .03) {
          Skin s = cover(${id('foot')}, vGround, dx, dy, up, .40, farther, 1.1);
          s.albedo *= ${grade('foot')};
          skin = mixSkin(skin, s, heightMix(foot * .85, skin.height, s.height));
        }
        if (steep > .03) {
          Skin s = cover(${id('steep')}, vGround, dx, dy, up, .17, farther, 1.5);
          s.albedo *= ${grade('steep')} * (.72 + .5 * middle.b);
          skin = mixSkin(skin, s, heightMix(steep, skin.height, s.height));
        }
        #ifdef SHORE
        {
          float low = 1. - smoothstep(${(rule.lowAt ?? 0).toFixed(1)}, ${((rule.lowAt ?? 0) + 2.2).toFixed(1)}, vGround.y + ragged * 6.);
          if (low > .01) {
            Skin s = cover(${rule.low ? id('low') : 0}, vGround, dx, dy, up, .30, farther, .9);
            skin = mixSkin(skin, s, heightMix(low * (1. - steep * .8), skin.height, s.height));
            // The tide line stays dark and wet.
            float tide = 1. - smoothstep(-10.9, -10.0, vGround.y + ragged);
            skin.albedo *= 1. - .48 * tide;
            skin.rough *= 1. - .6 * tide;
          }
        }
        #endif
        #ifndef BACKDROP
        {
          // Loose stones spread from the asphalt in an uneven strip.
          float strip = 1. - smoothstep(1.1, 3.6, vVerge + (middle.r - .5) * 3.4 + (broad.b - .5) * 2.);
          if (strip > .01) {
            Skin s = cover(${id('verge')}, vGround, dx, dy, up, .52, farther, 1.2);
            s.albedo *= ${grade('verge')} * mix(.72, 1., smoothstep(.2, 1.6, vVerge));
            skin = mixSkin(skin, s, heightMix(strip, skin.height, s.height));
          }
        }
        #endif
        #ifdef SNOWLINE
        {
          #ifdef BACKDROP
            float line = smoothstep(peak * .42, peak * .86, vGround.y + (broad.r - .5) * 60. + (middle.r - .5) * 26. + flow * 22.);
            float white = line * smoothstep(.56, .27, slope + (middle.g - .5) * .22);
          #else
            float white = smoothstep(${(rule.highAt ?? 0).toFixed(1)}, ${((rule.highAt ?? 0) + 3).toFixed(1)}, vGround.y + (broad.r - .5) * 14. + ragged * 12.) * smoothstep(.55, .25, slope);
          #endif
          if (white > .01) {
            Skin s = cover(${rule.high ? id('high') : 0}, vGround, dx, dy, up, .22, farther, .8);
            skin = mixSkin(skin, s, heightMix(white, skin.height, s.height));
          }
        }
        #endif
        ${rule.dress?.(name => stack.layer(name)) ?? ''}
        float soaked = climate.x * (.55 + .45 * smoothstep(.45, .65, middle.r)) * up.y;
        diffuseColor.rgb = skin.albedo * (.82 + .36 * broad.b) * (1. - .42 * soaked);
        #ifdef BACKDROP
          diffuseColor.rgb *= mix(1., .82 + .4 * flow, .5);
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(skin.rough - .42 * soaked, .25, 1.);')
      .replace('#include <normal_fragment_maps>', `
        normal = normalize((viewMatrix * vec4(skin.normal, 0.)).xyz);
        float cavity = skin.cavity * shaded;
        #define SKY_OCCLUSION cavity`);
    molten?.(shader);
  };
  return material;
}

// Distance from every terrain corner to the closest road edge, in metres.
export function vergeDistance({ w, h, step, x0, z0 }, tiles, patches, toWorld) {
  const verge = new Float32Array(w * h).fill(40), reach = 14;
  for (const tile of tiles) for (const { points } of patches(tile)) {
    const [a, b, c, d] = points.map(point => toWorld(tile, point));
    const rows = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2.5));
    for (let n = 0; n <= rows; n++) {
      const t = n / rows, l = [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t], r = [d[0] + (c[0] - d[0]) * t, d[2] + (c[2] - d[2]) * t];
      const x = (l[0] + r[0]) / 2, z = (l[1] + r[1]) / 2, half = Math.hypot(l[0] - r[0], l[1] - r[1]) / 2;
      for (let j = Math.max(0, Math.floor((z - reach - half - z0) / step)); j <= Math.min(h - 1, Math.ceil((z + reach + half - z0) / step)); j++)
        for (let i = Math.max(0, Math.floor((x - reach - half - x0) / step)); i <= Math.min(w - 1, Math.ceil((x + reach + half - x0) / step)); i++) {
          const away = Math.hypot(x0 + i * step - x, z0 + j * step - z) - half;
          verge[j * w + i] = Math.min(verge[j * w + i], away);
        }
    }
  }
  return verge;
}
