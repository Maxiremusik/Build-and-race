import * as T from 'three';
import { roadTexture } from './finishes.js';
import { weatherNoise } from './weather.js';

// The same batched mesh covers slopes, paint and kerbs. The fourth finish
// channel marks exposed surfaces, keeping the inside of a tunnel dry.
export function roadMaterial(p) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map: roadTexture(p),
    side: T.DoubleSide,
  });
  const weather = material.userData.weather = {
    grain: { value: weatherNoise(p) },
    wetness: { value: 0 },
    rainfall: { value: 0 },
    clock: { value: 0 },
    horizon: { value: new T.Color() },
    mirror: { value: null },
    hasMirror: { value: false },
    mirrorPlane: { value: new T.Vector4() },
    mirrorMatrix: { value: new T.Matrix4() },
    tailLeft: { value: new T.Vector3() },
    tailRight: { value: new T.Vector3() },
    tailLight: { value: 0 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weather);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 roadFinish;
        varying vec4 vRoadFinish;
        varying vec3 vRoad;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vRoad = position;
        vRoadFinish = roadFinish;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vRoadFinish;
        varying vec3 vRoad;
        uniform sampler2D grain, mirror;
        uniform bool hasMirror;
        uniform vec4 mirrorPlane;
        uniform mat4 mirrorMatrix;
        uniform vec3 horizon, tailLeft, tailRight;
        uniform float wetness, rainfall, clock, tailLight;

        // Short-lived rings where drops hit the water film.
        float splash(vec2 uv) {
          vec2 cell = floor(uv);
          vec3 seed = textureLod(grain, (cell * 13. + .5) / 256., 0.).rgb;
          float age = fract(clock * 1.7 + seed.b);
          float radius = length(fract(uv) - .2 - .6 * fract(seed.rg * 6.));
          return (1. - smoothstep(.01, .045, abs(radius - .19 * age))) * (1. - age) * step(.55, seed.g);
        }
        float lamp(vec3 source) {
          vec3 delta = (vRoad - source) * vec3(1.6, 2., 1.6);
          return 1. / (1. + dot(delta, delta));
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 textureNoise = texture2D(grain, vRoad.xz * .049).rgb;
        vec3 fine = texture2D(grain, vRoad.xz * .27).rgb;
        float aggregate = textureNoise.r * .75 + fine.r * .25 - .5;
        float lateral = abs(2. * vRoadFinish.y - 1.);
        float wear = 1. - smoothstep(.035, .22, abs(lateral - .37 + aggregate * .1));
        float puddle = smoothstep(.43, .68, textureNoise.r + (fine.r - .5) * .38 - .065 * wear);
        float wet = wetness * vRoadFinish.w;
        float film = wet * (.38 + .62 * puddle);
        diffuseColor.rgb *= (1. + aggregate * .69 + (fine.g - .5) * .13) *
          (1. - .21 * wear) * (1. - .42 * wet - .19 * film);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float dry = clamp(vRoadFinish.x + aggregate * .22 - wear * .2, .13, 1.);
        roughnessFactor = mix(dry, .27 - .12 * puddle, wet);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vRoadFinish.z;`)
      .replace('#include <opaque_fragment>', `
        if (wet > .001) {
          vec3 eye = normalize(vViewPosition);
          float grazing = pow(1. - abs(dot(eye, normal)), 3.);
          float distanceToEye = length(vViewPosition);
          vec3 reflection = horizon * .65;
          if (hasMirror) {
            vec4 projected = mirrorMatrix * vec4(vRoad, 1.);
            vec2 uv = .5 + .5 * projected.xy / max(projected.w, .01);
            vec2 warp = (fine.gb - .5) * vec2(.009, .036) + (textureNoise.gb - .5) * .011;
            vec3 local = texture2D(mirror, uv + warp).rgb;
            float error = abs(dot(mirrorPlane, vec4(vRoad, 1.)));
            float weight = (1. - smoothstep(.07, .55, error)) * (1. - smoothstep(45., 105., distanceToEye));
            reflection = mix(reflection, local, weight);
          }
          float clarity = (.14 + .7 * grazing) * film;
          outgoingLight = mix(outgoingLight, reflection, clarity);
          float rings = splash(vRoad.xz * 3.8) * (1. - smoothstep(4., 13., distanceToEye));
          outgoingLight += (horizon + .1) * rainfall * rings * .27 * film;
          outgoingLight += vec3(1., .043, .013) * (lamp(tailLeft) + lamp(tailRight)) *
            tailLight * film * (.7 + fine.g);
        }
        #include <opaque_fragment>`);
  };
  return material;
}
