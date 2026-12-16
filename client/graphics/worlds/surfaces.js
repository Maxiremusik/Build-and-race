import * as T from 'three';
import { weatherNoise } from '../weather.js';

export const finishes = {
  matte: 0, concrete: 1, metal: 2, glass: 3, windows: 4, light: 5, marquee: 6, stone: 7, container: 8, office: 9,
  alpine: 10, lake: 11, falls: 12, tinted: 13,
};

// Use the same sky, sun, wetness and clock as the road, including in its
// mirrored camera. No cube capture, extra light or texture per building.
export function sceneryMaterial(p, theme) {
  // Only the open hulls and palm fronds along the coast show both faces.
  const key = 'course-scenery-' + theme;
  if (p.materials.has(key)) return p.materials.get(key);
  const material = new T.MeshLambertMaterial({
    side: theme === 'coast' ? T.DoubleSide : T.FrontSide, flatShading: true,
  });
  material.defines = { ['WORLD_' + theme.toUpperCase()]: 1 };
  p.sceneryLight ??= {
    grain: { value: weatherNoise(p) }, skyTop: { value: new T.Color() },
    horizon: { value: new T.Color() }, sunRay: { value: new T.Vector3() },
    sunlight: { value: new T.Color() }, daylight: { value: 1 },
    wet: { value: 0 }, clock: { value: 0 },
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, p.sceneryLight);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 surface;
        varying vec3 vSite;
        varying vec2 vPanel;
        flat varying float vRoomSeed;
        flat varying int vFinish;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFinish = int(surface.x);
        vRoomSeed = surface.y;
        vSite = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
        // Metres along the face. Windows keep their size on long, rotated blocks.
        vec3 span = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 local = position * span;
        vPanel = vec2(abs(normal.z) > .5 ? local.x : local.z, local.y);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSite;
        varying vec2 vPanel;
        flat varying float vRoomSeed;
        flat varying int vFinish;
        uniform sampler2D grain;
        uniform vec3 skyTop, horizon, sunRay, sunlight;
        uniform float wet, clock, daylight;

        // Box-filter a repeating pane over the pixel, including neighbouring
        // cells at grazing angles. The integral adds one pane per full cell.
        vec2 paneIntegral(vec2 p, vec2 size) {
          return floor(p) * size + clamp(fract(p) - .5 + .5 * size, vec2(0.), size);
        }
        float paneCoverage(vec2 p, vec2 size, vec2 span) {
          vec2 fill = (paneIntegral(p + .5 * span, size) - paneIntegral(p - .5 * span, size)) / span;
          return clamp(fill.x * fill.y, 0., 1.);
        }`)
      .replace('#include <opaque_fragment>', `
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        vec3 reflected = reflect(normalize(vSite - cameraPosition), n);
        vec3 sky = mix(horizon, skyTop, smoothstep(-.03, .8, reflected.y));
        float spec = max(0., dot(reflected, sunRay));
        float rim = pow(max(0., 1. - abs(dot(normal, normalize(vViewPosition)))), 3.);
        vec2 uv = vec2(vSite.x + vSite.z * .8, vSite.y + vSite.z * .31);
        if (vFinish == ${finishes.concrete} || vFinish == ${finishes.stone}) {
          vec3 grit = texture2D(grain, uv * .068).rgb;
          float stain = texture2D(grain, uv * vec2(.093, .011)).r;
          float weathering = .64 + .32 * stain + .29 * grit.r + .10 * grit.b;
          if (vFinish == ${finishes.concrete}) {
            vec2 slab = vPanel / vec2(3.6, 2.1);
            weathering *= .82 + .18 * paneCoverage(slab, vec2(.983), max(fwidth(slab), vec2(.017)));
          } else {
            float seam = sin(vSite.y * 3.5 + grit.r * 4. + uv.x * .15);
            weathering *= .92 + .1 * seam;
          }
          outgoingLight = outgoingLight * weathering * (1. - wet * .22)
            + wet * (.07 * sky * rim + .06 * sunlight * pow(spec, 24.));
        } else if (vFinish == ${finishes.metal} || vFinish == ${finishes.container}) {
          if (vFinish == ${finishes.container}) {
            float rib = smoothstep(.4, .7, sin(vPanel.x * 14.));
            outgoingLight *= 1. - .22 * rib * (1. - smoothstep(.06, .29, fwidth(vPanel.x)));
          }
          float scratches = texture2D(grain, uv * vec2(.08, .5)).g;
          outgoingLight *= .69 + .2 * scratches;
          outgoingLight += sky * (.055 + .22 * rim + .1 * wet)
            + sunlight * pow(spec, 48. + wet * 64.) * (.31 + .35 * wet);
        #ifdef WORLD_COAST
        } else if (vFinish == ${finishes.tinted}) {
          outgoingLight = diffuseColor.rgb * .59 + (.044 + rim * .13 + wet * .023) * sky
            + sunlight * .36 * pow(spec, 86.);
        #endif
        } else if (vFinish == ${finishes.glass} || vFinish == ${finishes.windows} || vFinish == ${finishes.office}) {
          float shine = .24 + rim * .45 + .08 * wet;
          float dusk = 1. - smoothstep(.035, .4, sunRay.y);
          vec3 reflection = sky + sunlight * .66 * pow(spec, 64.)
            + vec3(1., .32, .084) * dusk * daylight * (1. - wet) * (.52 + .7 * spec);
          outgoingLight = mix(.72 * outgoingLight, reflection, shine);
          #ifdef WORLD_NEON
          if (vFinish == ${finishes.office} && abs(n.y) < .6) {
            // Floor-to-ceiling curtain walls. Whole offices share a lamp
            // circuit, with a thinner mullion at each glass panel.
            vec2 panel = vPanel / vec2(2.65, 3.6);
            vec2 cell = floor(panel / vec2(3., 1.));
            vec3 room = textureLod(grain, (cell + vRoomSeed + .5) / 256., 0.).rgb;
            vec2 span = max(fwidth(panel), vec2(.05));
            float pane = paneCoverage(panel, vec2(.95, .67), span);
            float average = smoothstep(.18, .85, max(span.x / 3., span.y));
            vec3 lamps = mix(vec3(.10, .47, .83), vec3(.59, .49, .86), step(.61, room.g));
            float lit = mix(smoothstep(.56, .74, room.b), .35, average) * (1. - daylight * .88);
            outgoingLight = mix(diffuseColor.rgb * .37, outgoingLight * (.58 + mix(room.g, .5, average))
                + mix(lamps, vec3(.29, .48, .84), average) * lit * (.43 + .52 * mix(fract(panel.y), .5, average)), pane);
          }
          #endif
          if (vFinish == ${finishes.windows} && abs(n.y) < .6) {
            vec2 panel = vPanel / vec2(2.05, 3.);
            vec2 cell = floor(panel);
            vec3 room = textureLod(grain, (cell + vRoomSeed + .5) / 256., 0.).rgb;
            vec2 span = max(fwidth(panel), vec2(.06, .05));
            float pane = paneCoverage(panel, vec2(.84, .69), span);
            float average = smoothstep(.18, .85, max(span.x, span.y));
            float lit = smoothstep(.39 + .52 * daylight, .49 + .50 * daylight, room.b);
            vec3 lamps = mix(vec3(.36, .75, 1.), vec3(1., .56, .21), step(.33, room.g));
            vec3 glass = outgoingLight * (.56 + room.g * .65) + lamps * lit * (.78 - daylight * .5);
            vec3 meanGlass = outgoingLight * .885 + vec3(.79, .62, .47) * (.56 - .51 * daylight) * (.78 - daylight * .5);
            glass = mix(glass, meanGlass, average);
            outgoingLight = mix(diffuseColor.rgb * (.38 + daylight * .61), glass, pane);
          }
        } else if (vFinish == ${finishes.light} || vFinish == ${finishes.marquee}) {
          outgoingLight = diffuseColor.rgb * (1.28 - .39 * daylight);
          #ifdef WORLD_NEON
          if (vFinish == ${finishes.marquee}) {
            float scan = fract(vPanel.y * .24 + vPanel.x * .17 - clock * .38);
            outgoingLight *= .49 + .78 * smoothstep(.26, .42, scan);
          }
          #endif
        #ifdef WORLD_CANYON
        } else if (vFinish == ${finishes.alpine}) {
          vec3 rock = texture2D(grain, uv * .019).rgb;
          float line = vSite.y + (rock.r - .5) * 71. + n.y * 49.;
          float snow = smoothstep(66., 96., line);
          outgoingLight *= mix(vec3(.26, .32, .37), vec3(.93, 1., 1.09), snow) * (.78 + .43 * rock.g);
        } else if (vFinish == ${finishes.lake}) {
          vec3 ripple = texture2D(grain, vSite.xz * .055 + clock * vec2(.007, .021)).rgb;
          float flash = pow(clamp(spec + (ripple.r - .5) * .24, 0., 1.), 64.);
          outgoingLight = mix(outgoingLight, sky, .08 + rim * .29 + .17 * ripple.g) + sunlight * flash * .52;
        } else if (vFinish == ${finishes.falls}) {
          vec2 flow = vec2(vSite.x + vSite.z, vSite.y + clock * 10.) * vec2(.21, .038);
          float spray = texture2D(grain, flow).r + texture2D(grain, flow * .45).g;
          outgoingLight *= vec3(.41, .68, .78) + .54 * smoothstep(.55, 1.4, spray);
        #endif
        }
        #include <opaque_fragment>`);
  };
  p.materials.set(key, material);
  return material;
}

export function updateSceneryLight({ p, sun, scenery, conditions, weatherTime }) {
  const u = p.sceneryLight, sky = scenery.dome.material.uniforms;
  u.skyTop.value.copy(sky.top.value);
  u.horizon.value.copy(sky.horizon.value);
  u.sunRay.value.copy(sun.position).normalize();
  u.sunlight.value.copy(sun.color).multiplyScalar(sun.intensity);
  u.daylight.value = sky.daylight.value;
  u.wet.value = conditions.wet;
  u.clock.value = weatherTime;
  // The rails retain their obstacle meshes.
  p.mat('#ffffff', 'rail').roughness = .41 - .22 * conditions.wet;
}
