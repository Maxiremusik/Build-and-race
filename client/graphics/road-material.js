import * as T from 'three';
import { roadTexture } from './finishes.js';
import { weatherNoise } from './weather.js';

// The same batched mesh covers slopes, paint and kerbs. The fourth finish
// channel marks exposed surfaces, keeping the inside of a tunnel dry.
export function roadMaterial(p, official, theme, kerbPaint) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map: roadTexture(p),
    side: T.DoubleSide,
  });
  if (official) material.defines.COURSE_SURFACES = 1;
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
    Object.assign(shader.uniforms, weather, {
      edgePaint: { value: new T.Color(theme.edge) },
      centrePaint: { value: new T.Color(theme.stripe) },
      straightKerb: { value: new T.Color(theme.trim).lerp(new T.Color(theme.edge), .5) },
      bendKerb: { value: new T.Color(kerbPaint).lerp(new T.Color('#fff3d8'), .5) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        #ifdef COURSE_SURFACES
          attribute float pavement;
          varying float vPavement;
        #endif
        attribute vec4 roadFinish;
        attribute vec3 marking;
        varying vec3 vMarking;
        varying vec4 vRoadFinish;
        varying vec3 vRoad;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef COURSE_SURFACES
          vPavement = pavement;
        #endif
        vRoad = position;
        vMarking = marking;
        vRoadFinish = roadFinish;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vRoadFinish;
        varying vec3 vRoad;
        varying vec3 vMarking;
        uniform vec3 edgePaint, centrePaint, straightKerb, bendKerb;
        #ifdef COURSE_SURFACES
          varying float vPavement;
        #endif
        uniform sampler2D grain, mirror;
        uniform bool hasMirror;
        uniform vec4 mirrorPlane;
        uniform mat4 mirrorMatrix;
        uniform vec3 horizon, tailLeft, tailRight;
        uniform float wetness, rainfall, clock, tailLight;

        // Fraction of a pixel covered by a stripe. A subpixel stripe keeps
        // its energy instead of switching between full brightness and zero.
        float stripe(float offset, float width, float span) {
          return clamp((.5 * (width + span) - abs(offset)) / span, 0., min(1., width / span));
        }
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
        #ifdef COURSE_SURFACES
          if (vPavement > 1.5) {
            // Loose aggregate absorbs water and breaks up specular reflections.
            float pebbles = smoothstep(.45, .76, fine.b + .19 * (fine.g - .5));
            diffuseColor.rgb *= .84 + .46 * pebbles + .23 * (fine.r - .5);
            film *= .18;
          } else if (vPavement > .5) {
            // Keep asphalt wear continuous along the road, including across tile seams.
            float shoulder = smoothstep(.59, .93, lateral + (fine.r - .5) * .29);
            diffuseColor.rgb *= 1. + .23 * shoulder + (fine.b - .5) * .18;
          }
        #endif
        diffuseColor.rgb *= (1. + aggregate * .69 + (fine.g - .5) * .13) *
          (1. - .21 * wear) * (1. - .42 * wet - .19 * film);`)
      .replace('#include <color_fragment>', `
        vec3 paint = vColor.rgb;
        vec3 span = max(fwidth(vMarking), vec3(.0001));
        float edge = 0., centre = 0.;
        if (vMarking.y > 0.) {
          float inset = vMarking.y - abs(vMarking.x);
          edge = stripe(inset - .72, .12, span.x + span.y);
          float phase = mod(vMarking.z - 1.325 + 3.5, 7.) - 3.5;
          float dash = mix(stripe(phase, 2.65, span.z), 2.65 / 7., smoothstep(2., 7., span.z));
          centre = stripe(vMarking.x, .12, span.x) * dash;
          paint = mix(mix(paint, edgePaint, edge), centrePaint, centre);
        } else if (vRoadFinish.z > 0.) {
          // Average alternating kerb blocks only when they get too small.
          paint = mix(paint, mix(straightKerb, bendKerb, vMarking.x), smoothstep(.55, 2.1, span.z));
        }
        diffuseColor.rgb *= paint;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float dry = clamp(vRoadFinish.x + aggregate * .22 - wear * .2, .13, 1.);
        roughnessFactor = mix(dry, .27 - .12 * puddle, wet);
        #ifdef COURSE_SURFACES
          if (vPavement > 1.5) roughnessFactor = .98 - wet * .25;
        #endif
        float paintRoughness = mix(centre > edge ? .58 : .55, .27 - .12 * puddle, wet);
        roughnessFactor = mix(roughnessFactor, paintRoughness, max(edge, centre));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vRoadFinish.z +
          edgePaint * (.19 * edge) + centrePaint * (.10 * centre);`)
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
