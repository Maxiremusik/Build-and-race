import * as T from 'three';
import { air } from './atmosphere.js';
import { layerCode, layerStack } from './layers.js';
import { weatherNoise } from './weather.js';

// One batched mesh covers slopes, paint and kerbs. The fourth finish channel
// marks exposed surfaces, keeping the inside of a tunnel dry. Wear, patches,
// cracks and puddles are placed in world metres and run on across tile seams.
export function roadMaterial(p, official, theme, kerbPaint) {
  const stack = p.stack ??= layerStack(p, 'coast'), layer = stack.layer;
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
  if (official) material.defines.COURSE_SURFACES = 1;
  if (p.store?.light) material.defines.LEAN = 1;
  p.roadWear ??= p.store?.array('roadwear', ['roadwear.s'], { fill: () => [0, 0, 128, 0], single: true }) ?? { value: null };
  const weather = material.userData.weather = {
    grain: { value: weatherNoise(p) },
    wear: p.roadWear,
    mirror: { value: null },
    hasMirror: { value: false },
    mirrorPlane: { value: new T.Vector4() },
    mirrorMatrix: { value: new T.Matrix4() },
    tailLeft: { value: new T.Vector3() },
    tailRight: { value: new T.Vector3() },
    tailLight: { value: 0 },
    // Shared by every surface, listed here with the state of this road.
    wetness: { get value() { return air.climate[0]; } },
  };
  material.customProgramCacheKey = () => 'road/' + stack.key;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weather, stack.uniforms, {
      roadColour: { value: new T.Color(theme.road) },
      gravelColour: { value: new T.Color('#a78a6c') },
      dust: { value: new T.Color(theme.dust ?? '#8d8576') },
      asphaltTone: { value: new T.Color(theme.asphalt ?? '#4b4b4d') },
      edgePaint: { value: new T.Color('#e4e2d8') },
      centrePaint: { value: new T.Color(theme.stripe).lerp(new T.Color('#e2b23a'), .35) },
      straightKerb: { value: new T.Color(theme.trim).lerp(new T.Color(theme.edge), .5) },
      bendKerb: { value: new T.Color(kerbPaint).lerp(new T.Color('#fff3d8'), .5) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        #ifdef COURSE_SURFACES
          attribute float pavement;
        #endif
        attribute vec4 roadFinish;
        attribute vec3 marking;
        varying vec3 vMarking;
        varying vec4 vRoadFinish;
        varying vec3 vRoad;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vRoad = position;
        #ifdef COURSE_SURFACES
          vRoad.y += pavement * 0.;
        #endif
        vMarking = marking;
        vRoadFinish = roadFinish;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vRoadFinish;
        varying vec3 vRoad;
        varying vec3 vMarking;
        uniform vec3 roadColour, gravelColour, dust, asphaltTone, edgePaint, centrePaint, straightKerb, bendKerb;
        uniform sampler2D grain, wear, mirror;
        uniform bool hasMirror;
        uniform vec4 mirrorPlane;
        uniform mat4 mirrorMatrix;
        uniform vec3 tailLeft, tailRight;
        uniform float tailLight;
        ${layerCode(stack.count)}

        // Fraction of a pixel covered by a stripe. A subpixel stripe keeps
        // its energy instead of switching between full brightness and zero.
        float stripe(float offset, float width, float span) {
          return clamp((.5 * (width + span) - abs(offset)) / span, 0., min(1., width / span));
        }
        // Expanding ring where a drop hits the film: slope along the radius.
        vec2 splash(vec2 uv) {
          vec2 cell = floor(uv);
          vec3 seed = textureLod(grain, (cell * 13. + .5) / 256., 0.).rgb;
          float age = fract(climate.z * 1.7 + seed.b);
          vec2 away = fract(uv) - .2 - .6 * fract(seed.rg * 6.);
          float radius = length(away), ring = (radius - .24 * age) * 34.;
          return away / max(radius, .01) * ring * exp(-ring * ring) * (1. - age) * step(.42, seed.g);
        }
        float lamp(vec3 source) {
          vec3 delta = (vRoad - source) * vec3(1.6, 2., 1.6);
          return 1. / (1. + dot(delta, delta));
        }`)
      .replace('#include <map_fragment>', `
        vec3 dx = dFdx(vRoad), dy = dFdy(vRoad);
        vec3 flatNormal = normalize(cross(dx, dy));
        flatNormal *= sign(dot(flatNormal, cameraPosition - vRoad) + 1e-6);
        float distanceToEye = length(vAirRay);
        vec3 noise = texture(grain, vRoad.xz * .0173).rgb, fine = texture(grain, vRoad.xz * .13).rgb;
        bool upward = flatNormal.y > .55;
        bool tarmac = upward && distance(vColor.rgb, roadColour) < .004;
        bool loose = upward && distance(vColor.rgb, gravelColour) < .004;
        bool kerb = vRoadFinish.z > 0. && vMarking.y == 0. && upward;
        float lateral = abs(2. * vRoadFinish.y - 1.);
        // Red: cracks, green: tar seams, blue: repaired patches, alpha: dips.
        vec4 worn = texture(wear, vRoad.xz / 24.);
        #ifndef LEAN
          vec2 turned = mat2(.8, .6, -.6, .8) * vRoad.xz / 37.;
          vec4 broad = texture(wear, turned);
          worn.a = mix(worn.a, broad.a, .5);
          worn.r = max(worn.r * smoothstep(.40, .62, noise.r), broad.r * .5 * smoothstep(.55, .7, noise.g));
          worn.g *= smoothstep(.45, .5, noise.g + .1);
        #else
          worn.r *= smoothstep(.40, .62, noise.r);
        #endif
        // Boost, brake and conveyor strips are a coloured coat on the same asphalt.
        bool coated = upward && !tarmac && !loose && vMarking.y > 0. && dot(vColor.rgb, vec3(.333)) < .4;
        // Smooth tar would mirror the low sun as a pale blot.
        const float tarShine = .8;
        float lane = 0., polish = 0.;
        Skin skin;
        if (tarmac || coated) {
          skin = skinAt(${layer('asphalt')}, vRoad, dx, dy, vec3(0., 1., 0.), .42, .9);
          #ifndef LEAN
            // A second, turned copy breaks up the repeat of the photograph.
            vec3 q = vec3(dot(vRoad.xz, vec2(.77, .64)), 0., dot(vRoad.xz, vec2(-.64, .77)));
            vec3 qx = vec3(dot(dx.xz, vec2(.77, .64)), 0., dot(dx.xz, vec2(-.64, .77)));
            vec3 qy = vec3(dot(dy.xz, vec2(.77, .64)), 0., dot(dy.xz, vec2(-.64, .77)));
            Skin other = skinAt(${layer('cracked')}, q, qx, qy, vec3(0., 1., 0.), .21, .8);
            skin = mixSkin(skin, other, smoothstep(.38, .66, noise.g + (fine.r - .5) * .4) * .75);
          #endif
          vec3 stone = skin.albedo / layerMean[${layer('asphalt')}];
          float grey = dot(stone, vec3(.333));
          stone = mix(vec3(grey), stone, .5);
          // Bright chips stand out up close and average out with distance.
          stone = mix(stone, stone * stone, .55 * (1. - smoothstep(6., 40., distanceToEye)));
          float patched = (worn.b - .5) * 2.;
          float tone = (.80 + .44 * noise.r) * (1. + .20 * (fine.g - .5));
          tone *= 1. + .30 * patched * smoothstep(.02, .1, abs(patched));
          lane = 1. - smoothstep(.05, .21, abs(lateral - .37 + (noise.b - .5) * .06));
          polish = lane * (.55 + .45 * noise.g);
          tone *= 1. - .30 * polish;
          // Dust and washed-out grit collect outside the racing line.
          float shoulder = smoothstep(.72, .99, lateral + (fine.r - .5) * .22 + (noise.g - .5) * .2);
          skin.albedo = asphaltTone * stone * tone;
          skin.albedo = mix(skin.albedo, dust * (.45 + .4 * grey), shoulder * .62);
          skin.albedo *= (1. - .62 * worn.r) * (1. - .70 * worn.g);
          skin.rough = clamp(.80 + (skin.rough - .8) * .8 - .14 * polish - .34 * worn.g + .1 * shoulder, tarShine, 1.);
          skin.cavity *= 1. - .5 * worn.r;
          if (coated) {
            // Rubbed through on the stones and in the wheel tracks.
            float film = .90 - .55 * smoothstep(.50, .78, fine.r * .45 + skin.height * .40 + .30 * polish) - .5 * worn.r - .35 * shoulder;
            skin.albedo = mix(skin.albedo, vColor.rgb * (.85 + .55 * grey) * (.8 + .4 * noise.g), clamp(film, 0., 1.));
            skin.rough = mix(skin.rough, .62, .6 * film);
          }
        } else if (loose) {
          skin = skinAt(${layer('gravel')}, vRoad, dx, dy, vec3(0., 1., 0.), .5, 1.25);
          skin.albedo *= vColor.rgb / layerMean[${layer('gravel')}] * (.7 + .5 * noise.r);
        } else if (kerb) {
          skin = skinAt(${layer('concrete')}, vRoad, dx, dy, vec3(0., 1., 0.), .55, .8);
          skin.albedo = skin.albedo / layerMean[${layer('concrete')}];
        } else {
          skin = skinAt(${layer('concrete')}, vRoad, dx, dy, flatNormal, .38, 1.);
          // Drip stains run down the side of the deck.
          float drip = texture(grain, vec2((vRoad.x + vRoad.z) * .09, vRoad.y * .02)).r;
          skin.albedo = upward ? vColor.rgb * (.75 + .5 * skin.albedo / layerMean[${layer('concrete')}])
            : skin.albedo * (.52 + .55 * drip);
        }
        float puddle = smoothstep(.44, .60, worn.a + .10 * (noise.r - .5) + .05 * lane) * float(tarmac || coated || kerb);
        float wet = climate.x * vRoadFinish.w * float(upward);
        float film = wet * (loose ? .15 : smoothstep(0., .8, wet * .55 + puddle));
        diffuseColor.rgb = skin.albedo;`)
      .replace('#include <color_fragment>', `
        vec3 span = max(fwidth(vMarking), vec3(.0001));
        float edge = 0., centre = 0.;
        // Paint survives in the valleys and wears off on the stones the tyres touch.
        float chipped = 1. - smoothstep(.46, .70, fine.r * .55 + skin.height * .45 + .34 * polish + .25 * worn.r - .06);
        if (vMarking.y > 0.) {
          float inset = vMarking.y - abs(vMarking.x);
          edge = stripe(inset - .72, .12, span.x + span.y);
          float phase = mod(vMarking.z - 1.325 + 3.5, 7.) - 3.5;
          float dash = mix(stripe(phase, 2.65, span.z), 2.65 / 7., smoothstep(2., 7., span.z));
          centre = stripe(vMarking.x, .12, span.x) * dash;
          float cover = mix(chipped, .82, smoothstep(14., 60., distanceToEye));
          edge *= .30 + .70 * cover;
          centre *= .30 + .70 * cover;
          diffuseColor.rgb = mix(diffuseColor.rgb, edgePaint * (.62 + .25 * skin.height), edge);
          diffuseColor.rgb = mix(diffuseColor.rgb, centrePaint * (.62 + .25 * skin.height), centre);
        } else if (kerb) {
          // Average alternating kerb blocks only when they get too small.
          vec3 paint = mix(vColor.rgb, mix(straightKerb, bendKerb, vMarking.x), smoothstep(.55, 2.1, span.z));
          float joint = 1. - smoothstep(.0, .028 + span.z, abs(mod(vMarking.z + .7, 1.4) - .7) - .0);
          float scuff = smoothstep(.40, .74, fine.g * .5 + noise.g * .35 + skin.height * .2);
          vec3 block = mix(paint * (.70 + .25 * skin.albedo), vec3(.16, .155, .15) * skin.albedo, .12 + .42 * scuff);
          diffuseColor.rgb = block * (1. - .35 * joint * (1. - smoothstep(.2, .8, span.z)));
        }
        diffuseColor.rgb *= mix(1., mix(.58, .36, film), wet);`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = kerb ? .62 + .2 * skin.rough : tarmac || loose || coated ? skin.rough : max(.12, vRoadFinish.x * (.6 + .5 * skin.rough));
        roughnessFactor = mix(roughnessFactor, .56, max(edge, centre) * .8);
        roughnessFactor = mix(roughnessFactor, mix(.34, .045, film), wet * (loose ? .3 : 1.));`)
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 bump = skin.normal - (upward ? vec3(0., 1., 0.) : flatNormal);
          bump *= (1. - .92 * film) * (1. - .75 * smoothstep(20., 110., distanceToEye)) * (1. - .5 * max(edge, centre));
          if (kerb && vMarking.x > .5) {
            // Serrated profile of a racing kerb, felt as well as seen.
            float tooth = fract(vMarking.z / .35);
            vec2 along = normalize(vec2(dFdx(vMarking.z), dFdy(vMarking.z)) + 1e-6);
            vec3 way = normalize(dx * along.x + dy * along.y);
            bump += way * (tooth < .78 ? .16 : -.5) * (1. - smoothstep(.1, .3, span.z)) * (1. - film);
          }
          if (climate.y > .01 && film > .05 && distanceToEye < 26.) {
            vec2 rings = splash(vRoad.xz * 3.1) + splash(vRoad.zx * 4.3 + 17.);
            bump.xz += rings * .5 * climate.y * film * (1. - smoothstep(12., 26., distanceToEye)) * vRoadFinish.w;
          }
          vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
          normal = normalize((viewMatrix * vec4(worldNormal + bump, 0.)).xyz);
        }
        #define SKY_OCCLUSION skin.cavity`)
      .replace('#include <emissivemap_fragment>', `
        // Retroreflective paint and a trace of glow keep the line readable at night.
        totalEmissiveRadiance += (edgePaint * edge * .030 + centrePaint * centre * .024 + vColor.rgb * vRoadFinish.z * .10) * (1. - climate.w * .9);
        totalEmissiveRadiance += vec3(1., .035, .010) * (lamp(tailLeft) + lamp(tailRight)) * tailLight * (.02 + .11 * film) * (.7 + fine.g);`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        if (hasMirror && wet > .001) {
          vec4 projected = mirrorMatrix * vec4(vRoad, 1.);
          vec2 uv = .5 + .5 * projected.xy / max(projected.w, .01);
          vec3 tilt = inverseTransformDirection(normal, viewMatrix) - vec3(0., 1., 0.);
          // Water in the pores of the asphalt draws lights out into long
          // streaks. Only a puddle shows a clean picture.
          uv += tilt.xz * vec2(.05, .16);
          float streak = mix(.075, .004, smoothstep(.80, .99, film)), jitter = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
          // Each tap reads the level that fills the gap to the next one, so
          // the jitter only has to hide the steps between them.
          float level = log2(max(1., streak * float(textureSize(mirror, 0).y) * .16));
          vec3 local = vec3(0.);
          for (int i = 0; i < 8; i++) {
            float along = (float(i) + .3 + .4 * jitter) / 8. - .45;
            local += min(textureLod(mirror, uv + vec2(.05 * tilt.z * along, streak * along * (1. + abs(along))), level).rgb, vec3(6.)) / 8.;
          }
          float error = abs(dot(mirrorPlane, vec4(vRoad, 1.)));
          float weight = (1. - smoothstep(.07, .55, error)) * (1. - smoothstep(45., 105., distanceToEye));
          radiance = mix(radiance, local, weight * smoothstep(.0, .5, film));
        }`);
  };
  return material;
}
