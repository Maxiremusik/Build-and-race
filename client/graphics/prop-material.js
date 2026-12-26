import * as T from 'three';
import { weatherNoise } from './weather.js';

// Painted, metal and concrete parts beside and on the road. One noise lookup
// gives dirt and uneven gloss, and boxes get rounded edges in the shader.
const looks = {
  paint: { roughness: .46, metalness: 0, dirt: .42 },
  matte: { roughness: .86, metalness: 0, dirt: .5 },
  metal: { roughness: .30, metalness: .75, dirt: .3 },
  rail: { roughness: .40, metalness: .82, dirt: .55 },
  glass: { roughness: .06, metalness: 0, dirt: .08 },
  concrete: { roughness: .88, metalness: 0, dirt: .8 },
  decal: { roughness: .8, metalness: 0, dirt: .5 },
};

export function propMaterial(p, color, kind, boxy = false) {
  const { roughness, metalness, dirt } = looks[kind] ?? looks.paint;
  const material = new T.MeshStandardMaterial({
    color, roughness, metalness, side: kind === 'rail' || kind === 'concrete' || boxy ? T.FrontSide : T.DoubleSide,
    polygonOffset: kind === 'decal', polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  material.defines = { STANDARD: '', DIRT: dirt.toFixed(2) };
  if (boxy) material.defines.BOXY = 1;
  if (kind === 'concrete') material.defines.CAST = 1;
  material.customProgramCacheKey = () => 'prop' + kind + boxy;
  material.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: weatherNoise(p) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSite;
        #ifdef BOXY
          varying vec3 vLocal, vFace;
          flat varying vec3 vHalf;
          flat varying mat3 vFrame;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 pose = modelMatrix * instanceMatrix;
        #else
          mat4 pose = modelMatrix;
        #endif
        vSite = (pose * vec4(position, 1.)).xyz;
        #ifdef BOXY
          vec3 span = vec3(length(pose[0].xyz), length(pose[1].xyz), length(pose[2].xyz));
          vFrame = mat3(pose[0].xyz / span.x, pose[1].xyz / span.y, pose[2].xyz / span.z);
          vHalf = span * .5;
          vLocal = position * span;
          vFace = normal;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D grain;
        varying vec3 vSite;
        #ifdef BOXY
          varying vec3 vLocal, vFace;
          flat varying vec3 vHalf;
          flat varying mat3 vFrame;
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 streaks = texture2D(grain, vec2((vSite.x + vSite.z) * .19, vSite.y * .045)).rgb;
        vec3 spots = texture2D(grain, (vSite.xz + vSite.y * vec2(.61, .37)) * .21).rgb;
        float soil = clamp(streaks.r * .75 + spots.r * .45 - .22, 0., 1.);
        diffuseColor.rgb *= 1. - DIRT * soil * .85;
        #ifdef CAST
          vec3 pores = texture2D(grain, (vSite.xy + vSite.zz) * 1.7).rgb;
          diffuseColor.rgb *= .90 + .16 * pores.g - .16 * step(.90, pores.b);
        #endif`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = clamp(roughness + (spots.g - .4) * .22 + DIRT * soil * .24, .04, 1.);
        roughnessFactor = mix(roughnessFactor, .14, climate.x * .7 * step(.05, DIRT));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef BOXY
        {
          vec3 rest = vHalf - abs(vLocal);
          float radius = min(.045, .2 * min(vHalf.x, min(vHalf.y, vHalf.z)));
          vec3 near = (1. - smoothstep(0., radius, rest)) * (1. - abs(vFace)) * (1. - smoothstep(.4, 1.6, length(dFdx(vLocal)) / radius));
          vec3 bent = normalize(vFace + sign(vLocal) * near * .8);
          normal = normalize((viewMatrix * vec4(vFrame * bent, 0.)).xyz);
          diffuseColor.rgb *= 1. + .22 * max(near.x, max(near.y, near.z));
        }
        #endif`);
  };
  return material;
}

// W-beam with posts for one twelve-metre tile. It fills the unit box exactly,
// the same volume as the wall that cars collide with. Traffic is on -x.
export function railGeometry(low) {
  const position = [], normal = [], index = [];
  const metres = low ? [.19, .35] : [.3, .92];
  function sheet(outline, z0, z1, closed = false) {
    // Outline in metres from the road face (0) and the foot (0).
    const at = outline.map(([x, y]) => [x / metres[0] - .5, y / metres[1] - .5]);
    for (let i = 0; i < at.length - (closed ? 0 : 1); i++) {
      const [ax, ay] = at[i], [bx, by] = at[(i + 1) % at.length], k = position.length / 3;
      const nx = (by - ay) * metres[1], ny = -(bx - ax) * metres[0], l = Math.hypot(nx, ny) || 1;
      position.push(ax, ay, z0, bx, by, z0, ax, ay, z1, bx, by, z1);
      for (let n = 0; n < 4; n++) normal.push(-nx / l, -ny / l, 0);
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const wave = (base, height, depth) => [
    [depth, base], [.0, base + height * .10], [.0, base + height * .24], [depth * .8, base + height * .42],
    [depth * .8, base + height * .58], [.0, base + height * .76], [.0, base + height * .90], [depth, base + height],
  ];
  const beam = low ? wave(0, .35, .075) : wave(.56, .36, .085);
  sheet(beam, -.5, .5);
  sheet([...beam].reverse().map(([x, y]) => [x + .012, y]), -.5, .5);
  if (!low) {
    // Lower strip that keeps bikes and low cars from sliding under the beam.
    sheet([[.055, .10], [.03, .14], [.03, .34], [.055, .38]], -.5, .5);
    sheet([[.066, .38], [.041, .34], [.041, .14], [.066, .10]], -.5, .5);
  }
  for (let i = 0; i < 6; i++) {
    const z = (i + .5) / 6 - .5, w = .07 / 12, back = metres[0], tall = low ? .30 : .88, x0 = low ? .09 : .10;
    const y0 = low ? .05 : 0;
    const post = [[x0, y0], [x0, tall], [back, tall], [back, y0]];
    sheet(post, z - w, z + w, true);
    for (const side of [-1, 1]) {
      const k = position.length / 3;
      for (const [x, y] of post) { position.push(x / metres[0] - .5, y / metres[1] - .5, z + side * w); normal.push(0, 0, side); }
      index.push(...side > 0 ? [k, k + 2, k + 1, k, k + 3, k + 2] : [k, k + 1, k + 2, k, k + 2, k + 3]);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

// Cast barrier for the city, closed at both ends.
export function barrierGeometry() {
  const outline = [[-.5, -.5], [-.5, -.36], [-.14, -.02], [-.02, .5], [.02, .5], [.14, -.02], [.5, -.36], [.5, -.5]];
  const position = [], normal = [], index = [];
  outline.slice(0, -1).forEach(([ax, ay], i) => {
    const [bx, by] = outline[i + 1], nx = -(by - ay) * .92, ny = (bx - ax) * .3, l = Math.hypot(nx, ny), k = position.length / 3;
    position.push(ax, ay, -.5, bx, by, -.5, ax, ay, .5, bx, by, .5);
    for (let n = 0; n < 4; n++) normal.push(nx / l, ny / l, 0);
    index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  });
  for (const side of [-1, 1]) {
    const k = position.length / 3;
    for (const [x, y] of outline) { position.push(x, y, side / 2); normal.push(0, 0, side); }
    // Three bands from foot to top, because the outline is not convex.
    for (const [a, b, c, d] of [[0, 1, 6, 7], [1, 2, 5, 6], [2, 3, 4, 5]])
      index.push(...(side > 0 ? [a, d, c, a, c, b] : [a, c, d, a, b, c]).map(i => k + i));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}
