import * as T from 'three';
import { layerCode, layerStack } from '../layers.js';
import { weatherNoise } from '../weather.js';
import { strataCode } from './strata.js';

// Colour of the bare rock and of what gathers on level ground. Every rock
// reads the same beds at the same height, as if one plateau had worn away.
const kinds = {
  sandstone: {
    code: strataCode, wall: 'strata', dust: 'redearth', fine: .16, wide: .038, dusty: .62,
    paint: `
      vec3 rock = strataAt(at, wander.r);
      paint = mix(skin.albedo * dot(rock, vec3(.4)) / dot(mean, vec3(.4)), rock * relative, .72);
      // Desert varnish runs down the open walls.
      float run = texture(grain, vec2((at.x + at.z) * .048, at.y * .0052 + .2)).g * .6 + texture(grain, vec2((at.x - at.z) * .13, at.y * .011)).r * .4;
      paint *= mix(vec3(1.), vec3(.42, .36, .40), smoothstep(.52, .68, run) * smoothstep(.45, .05, abs(up)) * .75);`,
  },
  // Living skin: pale spines on the ridges, deep green grooves, corky feet.
  cactus: {
    wall: 'plaster', dust: 'plaster', fine: .9, wide: .4, dusty: 3,
    paint: `
      paint = mix(vec3(.050, .092, .030), vec3(.235, .270, .125), smoothstep(.35, 1., vTone)) * mix(vec3(1.), relative, .5);
      paint = mix(paint, vec3(.24, .21, .11), smoothstep(.62, .72, blot.r) * .35);`,
  },
  basalt: {
    wall: 'basalt', dust: 'ash', fine: .30, wide: .06, dusty: .74,
    paint: `
      vec3 rock = mix(vec3(.062, .056, .062), vec3(.165, .142, .132), smoothstep(.35, .70, wander.r * .5 + blot.g * .5));
      // Oxidised faces turn rusty, fresh breaks stay blue-black.
      rock = mix(rock, vec3(.190, .082, .048), smoothstep(.55, .74, blot.g * .6 + wander.r * .4) * .60);
      paint = rock * mix(vec3(1.), relative, .85);
      // Rain draws pale and dark curtains down the walls.
      float run = texture(grain, vec2((at.x + at.z) * .061, at.y * .0071 + .3)).g;
      paint *= mix(1., mix(.62, 1.42, smoothstep(.30, .72, run)), smoothstep(.5, .1, abs(up)));`,
  },
};

// Rock built for one course. \`relief\` names an atlas with the normals and
// hollows of the fine model. Without it the vertex normals and the baked
// vertex tone carry the shape. `jointed` rock comes from basalt-columns.js and
// knows its columns: cooling cracks cut them into drums with worn edges.
export function rockMaterial(p, theme, kind, { relief = null, tone = false, jointed = false } = {}) {
  const stack = p.stack ??= layerStack(p, theme), rule = kinds[kind];
  const layer = name => stack.names.includes(name) ? stack.layer(name) : stack.layer('concrete');
  const material = new T.MeshStandardMaterial();
  material.defines = { STANDARD: '' };
  if (p.store?.light) material.defines.LEAN = 1;
  if (relief) material.defines.RELIEF = 1;
  if (tone) material.defines.TONED = 1;
  if (jointed) material.defines.JOINTED = 1;
  const atlas = relief ? p.store?.image(relief, { fill: () => [128, 255, 128, 255] }) ?? { value: null } : { value: null };
  let alive = !!relief;
  material.addEventListener('dispose', () => {
    if (alive) p.store?.release('image/' + relief);
    alive = false;
  });
  material.customProgramCacheKey = () => ['rock', kind, !!relief, tone, jointed, stack.key].join('/');
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, stack.uniforms, { grain: { value: weatherNoise(p) }, relief: atlas });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        #ifdef RELIEF
          varying vec2 vRow;
        #endif
        #ifdef TONED
          attribute float shade;
        #endif
        #ifdef JOINTED
          varying vec2 vColumn;
        #endif
        varying float vTone;
        varying vec3 vSite, vFace;
        flat varying mat3 vFrame;
        flat varying vec3 vSpan;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat3 pose = mat3(modelMatrix) * mat3(instanceMatrix);
        vSpan = vec3(length(pose[0]), length(pose[1]), length(pose[2]));
        vFrame = mat3(pose[0] / vSpan.x, pose[1] / vSpan.y, pose[2] / vSpan.z);
        vFace = normal / vSpan;
        vSite = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
        #ifdef RELIEF
          vRow = uv * vec2(2., 1.);
        #endif
        #ifdef JOINTED
          vColumn = uv;
        #endif
        #ifdef TONED
          vTone = shade;
        #else
          vTone = 1.;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        #ifdef RELIEF
          varying vec2 vRow;
        #endif
        #ifdef JOINTED
          varying vec2 vColumn;
        #endif
        varying float vTone;
        varying vec3 vSite, vFace;
        flat varying mat3 vFrame;
        flat varying vec3 vSpan;
        uniform sampler2D grain, relief;
        ${layerCode(stack.count)}
        ${rule.code ?? ''}
        // Near copies show the grain of the stone, far copies hide the repeat.
        Skin rockSkin(int id, vec3 at, vec3 dx, vec3 dy, vec3 n, float fine, float wide, float farther) {
          Skin far = skinAt(id, at.zyx * vec3(1., 1., -1.), dx.zyx * vec3(1., 1., -1.), dy.zyx * vec3(1., 1., -1.), n.zyx * vec3(1., 1., -1.), wide, 1.);
          far.normal = far.normal.zyx * vec3(-1., 1., 1.);
          float near = 1. - smoothstep(30., 110., farther);
          if (near < .01) return far;
          Skin close = skinAt(id, at, dx, dy, n, fine, 1.);
          close.albedo *= mix(vec3(1.), far.albedo / layerMean[id], .6);
          return mixSkin(far, close, near);
        }`)
      .replace('#include <map_fragment>', `
        vec3 at = vSite, dx = dFdx(at), dy = dFdy(at);
        float farther = length(vAirRay), hollow = vTone;
        vec3 plane = normalize(vFrame * vFace), face = plane;
        #ifdef RELIEF
          vec4 carved = texture(relief, vRow);
          face = normalize(vFrame * normalize((carved.rgb * 255. - 128.) / 127. / vSpan));
          hollow = carved.a;
        #endif
        vec3 wander = texture(grain, at.xz * .0043).rgb, blot = texture(grain, (at.xz + at.y * vec2(.7, -.4)) * .037).rgb;
        float up = face.y;
        Skin skin = rockSkin(${layer(rule.wall)}, at, dx, dy, plane, ${rule.fine.toFixed(3)}, ${rule.wide.toFixed(3)}, farther);
        vec3 mean = layerMean[${layer(rule.wall)}], relative = skin.albedo / mean, paint;
        ${rule.paint}
        #ifdef JOINTED
          float drumTilt = 0.;
          if (up > .6) paint *= hollow;
          if (vColumn.y >= 0. && abs(up) < .6) {
            // Taller walls have thicker columns with longer drums.
            float tall = clamp(vSpan.x * .34, 3.2, 10.), seed = vColumn.y * 61.7;
            float run = at.y / tall + seed + .35 * sin(at.y / tall * 1.7 + seed), cell = floor(run), part = fract(run);
            vec2 dice = textureLod(grain, (vec2(cell, floor(seed * 4.)) + .5) / 256., 0.).bg;
            float sharp = (1. - smoothstep(.12, .5, fwidth(run))) * (1. - smoothstep(70., 210., farther)), ragged = (blot.r - .5) * .10 + (skin.height - .5) * .10;
            float cut = smoothstep(.030, .0, min(part, 1. - part) + ragged * .4) * step(.55, dice.x) * sharp;
            float rim = min(vColumn.x, 1. - vColumn.x), worn = smoothstep(.16, .02, rim + ragged) * (1. - smoothstep(60., 190., farther));
            paint *= mix(1., .90 + .20 * dice.y, sharp) * (.80 + .42 * fract(seed));
            // Fine ribs run up each face.
            paint *= mix(1., .80 + .40 * texture(grain, vec2(vColumn.x * .11 + vColumn.y, at.y * .006)).g, 1. - smoothstep(50., 140., farther));
            // Chipped arrises show pale stone, the seams between columns stay black.
            paint *= 1. + .75 * worn * smoothstep(.45, .62, blot.g + ragged);
            paint *= (1. - .78 * cut) * (1. - .55 * smoothstep(.035, .0, rim));
            hollow *= 1. - .5 * cut;
            drumTilt = (part - .5) * smoothstep(.36, .5, abs(part - .5)) * 1.5 * sharp;
          }
        #endif
        float level = smoothstep(${(rule.dusty - .18).toFixed(2)}, ${(rule.dusty + .16).toFixed(2)}, up + (blot.r - .5) * .5 + (skin.height - .5) * .25);
        if (level > .01) {
          Skin dust = rockSkin(${layer(rule.dust)}, at, dx, dy, vec3(0., 1., 0.), .40, .07, farther);
          skin.normal = mix(skin.normal, dust.normal + plane - vec3(0., 1., 0.), level);
          skin.rough = mix(skin.rough, dust.rough, level);
          skin.cavity = mix(skin.cavity, dust.cavity, level);
          paint = mix(paint, dust.albedo * (.75 + .5 * blot.g), level);
        }
        paint *= vColor.rgb * (.56 + .50 * hollow);
        vec3 bump = normalize(face + (skin.normal - plane) * 1.1);
        #ifdef JOINTED
          bump = normalize(bump + vec3(0., drumTilt, 0.));
        #endif
        float soaked = climate.x * (.45 + .55 * max(0., up));
        diffuseColor.rgb = paint * (1. - .42 * soaked);
        float rough = mix(skin.rough, .30 + .3 * blot.r, soaked * .7);`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .25, 1.);')
      .replace('#include <normal_fragment_maps>', `
        normal = normalize((viewMatrix * vec4(bump, 0.)).xyz);
        float cavity = skin.cavity * hollow;
        #define SKY_OCCLUSION cavity`);
  };
  return material;
}
