import * as T from 'three';
import { layerCode, layerStack } from '../layers.js';
import { weatherNoise } from '../weather.js';
import { growing } from './growing.js';
import { cityBranch, cityFinishes, cityFunctions } from './city-shader.js';

export const finishes = {
  matte: 0, concrete: 1, metal: 2, glass: 3, windows: 4, light: 5, marquee: 6, stone: 7, container: 8, office: 9,
  alpine: 10, lake: 11, falls: 12, tinted: 13, planks: 14, roof: 15, brick: 16, paving: 17, lawn: 18, earth: 19,
  ...cityFinishes, sand: 31, neon: 32,
};

// One material for every building, boat, train and rock beside a course. Each
// instance names its finish, so a whole town stays a handful of draws. Boxes
// get rounded, worn edges and dirt from their own size, not from more geometry.
// `sculpted` shapes from forms.js carry paint and finish in every vertex and
// are drawn as one batch.
export function sceneryMaterial(p, theme, sculpted = false) {
  const stack = p.stack ??= layerStack(p, theme), key = 'course-scenery-' + theme + '/' + stack.key + (sculpted ? '/sculpted' : '');
  if (p.materials.has(key)) return p.materials.get(key);
  // Only the open hulls and palm fronds along the coast show both faces.
  const material = new T.MeshStandardMaterial({ side: theme === 'coast' && !sculpted ? T.DoubleSide : T.FrontSide });
  material.defines = { STANDARD: '', ['WORLD_' + theme.toUpperCase()]: 1 };
  if (p.store?.light) material.defines.LEAN = 1;
  if (sculpted) material.defines.SCULPTED = 1;
  const f = finishes, layer = name => stack.names.includes(name) ? stack.layer(name) : stack.layer('concrete');
  const layerOf = {
    [f.matte]: layer('plaster'), [f.concrete]: layer('concrete'), [f.stone]: layer(stack.names.includes('cliff') ? 'cliff' : 'granite'),
    [f.alpine]: layer('cliff'), [f.planks]: layer('planks'), [f.roof]: layer(theme === 'coast' ? 'tiles' : 'slate'),
    [f.brick]: layer(stack.names.includes('brick') ? 'brick' : 'plaster'), [f.paving]: layer('paving'), [f.lawn]: layer('grass'), [f.earth]: layer('redearth'), [f.sand]: layer('sand'),
    [f.container]: layer('plaster'), [f.metal]: layer('plaster'), [f.windows]: layer('plaster'), [f.office]: layer('concrete'),
  };
  if (theme === 'neon') Object.assign(layerOf, { [f.flats]: layer('plaster'), [f.tower]: layer('concrete'), [f.brickwork]: layer('brick'),
    [f.streets]: layer('asphalt') });
  const table = Array.from({ length: 33 }, (_, i) => layerOf[i] ?? layer('plaster'));
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, stack.uniforms, { grain: { value: weatherNoise(p) }, skinOf: { value: table } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        #ifdef SCULPTED
          attribute vec4 paint;
        #else
          attribute vec4 surface;
          attribute float reach;
        #endif
        varying vec3 vSite, vLocal, vFace;
        flat varying vec3 vHalf;
        flat varying mat3 vFrame;
        flat varying ivec4 vTag;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef SCULPTED
          int skinCode = int(paint.a * 255. + .5);
          vTag = ivec4(skinCode & 127, int(getIndirectIndex(gl_DrawID)) * 37 & 255, 0, 0);
          vColor.rgb = mix(vec3(1.), vColor.rgb, float(skinCode > 127)) * pow(paint.rgb, vec3(2.2));
          mat4 siteMatrix = modelMatrix * batchingMatrix;
          float reach = vColor.a;
          vColor.a = 1.;
        #else
          vTag = ivec4(surface);
          mat4 siteMatrix = modelMatrix * instanceMatrix;
        #endif
        ${growing}
        mat3 pose = mat3(siteMatrix);
        // Metres along the object. Windows keep their size on long, rotated blocks.
        vec3 span = vec3(length(pose[0]), length(pose[1]), length(pose[2]));
        vFrame = mat3(pose[0] / span.x, pose[1] / span.y, pose[2] / span.z);
        vHalf = span * .5;
        vLocal = position * span;
        vFace = normal / span;
        vSite = (siteMatrix * vec4(position, 1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSite, vLocal, vFace;
        flat varying vec3 vHalf;
        flat varying mat3 vFrame;
        flat varying ivec4 vTag;
        uniform sampler2D grain;
        ${layerCode(stack.count)}
        uniform int skinOf[33];

        // Box-filter a repeating pane over the pixel, including neighbouring
        // cells at grazing angles. The integral adds one pane per full cell.
        vec2 paneIntegral(vec2 p, vec2 size) {
          return floor(p) * size + clamp(fract(p) - .5 + .5 * size, vec2(0.), size);
        }
        float paneCoverage(vec2 p, vec2 size, vec2 span) {
          vec2 fill = (paneIntegral(p + .5 * span, size) - paneIntegral(p - .5 * span, size)) / span;
          return clamp(fill.x * fill.y, 0., 1.);
        }
        // A furnished room behind each pane, found by tracing the view ray
        // into a box. It moves correctly past the frame without any geometry.
        vec3 roomBehind(vec2 at, vec3 ray, vec3 seed, vec2 size, float depth) {
          vec3 p = vec3(fract(at) * size, 0.), room = vec3(size, depth);
          vec3 inverse = 1. / (sign(ray) * max(abs(ray), 1e-4));
          vec3 hit = (step(0., ray) * room - p) * inverse;
          float t = min(hit.x, min(hit.y, hit.z));
          vec3 q = p + ray * t, u = q / room;
          vec3 wall = mix(vec3(.52, .46, .38), vec3(.42, .47, .50), step(.5, seed.r));
          vec3 col = wall * (.55 + .45 * u.y);
          if (t == hit.y) col = ray.y > 0. ? vec3(.62) : vec3(.20, .14, .10);
          if (t == hit.z) {
            // Shelves, a picture or a doorway on the back wall.
            float shape = step(.18, u.x) * step(u.x, .30 + seed.g * .5) * step(u.y, .30 + .45 * seed.b);
            col = mix(col, vec3(.13, .10, .08) + .25 * seed.grb * seed.r, shape * .85);
          }
          vec3 lampAt = vec3(size.x * (.3 + .4 * seed.b), size.y * .86, depth * .5);
          float reach = length(q - lampAt);
          col *= 2.6 / (1. + reach * reach * .32);
          float curtain = step(fract(at.x), .06 + .20 * seed.g) + step(.94 - .20 * seed.r, fract(at.x));
          return mix(col, vec3(.55, .50, .43) * (.5 + .3 * sin(at.x * 90.)), min(curtain, 1.) * step(.35, seed.b));
        }
        ${theme === 'neon' ? cityFunctions : ''}`)
      .replace('#include <map_fragment>', `
        int kind = vTag.x;
        bool boxy = vTag.z == 1;
        vec3 face = normalize(vFace), dx = dFdx(vLocal), dy = dFdy(vLocal);
        float seed = float(vTag.y);
        vec3 shift = vec3(seed * .731, seed * .317, seed * .523);
        float farther = length(vAirRay);
        vec3 paint = vColor.rgb, light = vec3(0.);
        float rough = .8, metal = 0., cavity = 1.;
        vec3 bump = face;
        #ifdef WORLD_COAST
          if (!gl_FrontFacing) { face = -face; bump = face; }
        #endif

        // Rain washes dust down: dirtier at the foot and below the eaves.
        vec3 grime = texture(grain, vec2((vSite.x + vSite.z) * .071, vSite.y * .018)).rgb;
        vec3 blot = texture(grain, (vSite.xz + vSite.y * .7) * .031).rgb;
        float dirt = .74 + .42 * grime.r * (.6 + .8 * blot.g);

        bool textured = kind != ${f.light} && kind != ${f.marquee} && kind != ${f.glass} && kind != ${f.lake} && kind != ${f.falls} && kind != ${f.tinted} && kind != ${f.neon};
        if (textured) {
          int id = skinOf[kind];
          ${theme === 'neon' ? `if (kind >= ${f.flats} && abs(face.y) > .5) id = ${layer('screed')};` : ''}
          float scale = kind == ${f.stone} || kind == ${f.alpine} ? .16 : kind == ${f.roof} ? .34 : .42;
          vec3 at = vLocal + shift;
          // Smoothed scan normals would pick the wrong side and smear the rock.
          vec3 plane = kind == ${f.stone} ? normalize(cross(dx, dy) + face * 1e-6) : face;
          plane *= sign(dot(plane, face) + 1e-6);
          Skin skin = skinAt(id, at, dx, dy, plane, scale, kind == ${f.matte} || kind == ${f.metal} || kind == ${f.container} ? .45 : 1.1);
          vec3 relative = skin.albedo / layerMean[id];
          rough = skin.rough;
          cavity = skin.cavity;
          bump = skin.normal;
          if (kind == ${f.stone} || kind == ${f.alpine}) {
            // Rock keeps its photographed colour, only leaning towards the tint.
            #ifdef LEAN
              Skin wide = Skin(layerMean[id], face, .5, .8, 1.);
            #else
              Skin wide = skinAt(id, vSite, dFdx(vSite), dFdy(vSite), normalize(vFrame * face), .045, 1.2);
            #endif
            // Keep the relief of the scan, add the bump of the photograph.
            bump = normalize(face + (skin.normal - plane) * 1.1);
            #ifdef SCULPTED
              // Hill-sized boulders need folds that are larger than their stones.
              bump = normalize(bump + (wide.normal - normalize(vFrame * face)) * vFrame * .9 * smoothstep(3., 12., vHalf.x));
            #endif
            float tone = dot(vColor.rgb, vec3(.33)) / dot(layerMean[id], vec3(.33));
            paint = mix(skin.albedo * tone, vColor.rgb * relative, .55) * (.55 + .65 * wide.albedo / layerMean[id]);
            float up = (vFrame * bump).y;
            #ifdef WORLD_CANYON
              if (kind == ${f.alpine}) paint = mix(paint, vec3(.78, .83, .9), smoothstep(.35, .62, up + (blot.r - .5) * .5) * smoothstep(40., 80., vSite.y + blot.g * 40.));
            #else
              paint = mix(paint, vec3(.075, .095, .03) * (.5 + relative), smoothstep(.55, .85, up + (blot.r - .5) * .6) * .7);
            #endif
          } else if (kind == ${f.matte}) {
            paint = vColor.rgb * mix(vec3(1.), relative, .55) * mix(1., dirt, .55);
          } else if (kind == ${f.metal} || kind == ${f.container}) {
            float scratch = texture(grain, vec2(vLocal.x + vLocal.z, vLocal.y * 5.) * .13 + seed).g;
            paint = vColor.rgb * mix(1., dirt, .35);
            rough = kind == ${f.metal} ? .30 + .22 * scratch : .52 + .15 * scratch;
            metal = kind == ${f.metal} ? .72 : .05;
            if (kind == ${f.container}) {
              float along = abs(face.x) > .5 ? vLocal.z : vLocal.x, wave = along * 14.;
              float fade = 1. - smoothstep(.06, .29, fwidth(along));
              vec3 way = abs(face.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
              if (abs(face.y) < .5) bump = normalize(face + way * cos(wave) * .55 * fade);
              paint *= 1. - .22 * smoothstep(.2, -.8, sin(wave)) * fade * step(abs(face.y), .5);
              paint = mix(paint, vec3(.16, .055, .025), smoothstep(.62, .80, blot.r * .6 + grime.b * .5) * .8);
            }
          } else {
            float keep = kind == ${f.brick} || kind == ${f.planks} || kind == ${f.roof} ? .30 : .55;
            paint = mix(vColor.rgb * relative, skin.albedo * dot(vColor.rgb, vec3(.33)) / dot(layerMean[id], vec3(.33)), keep) * dirt;
            if (kind == ${f.concrete}) {
              // Formwork joints and tie holes at a believable size.
              vec2 slab = vec2(abs(face.x) > .5 ? vLocal.z : vLocal.x, abs(face.y) > .5 ? vLocal.z : vLocal.y) / vec2(3.6, 2.4);
              float joint = paneCoverage(slab, vec2(.985), max(fwidth(slab), vec2(.012)));
              paint *= .66 + .34 * joint;
            }
          }
        }
        float worn = 0.;
        if (boxy) {
          // Bend the normal round the last centimetres of every edge.
          vec3 rest = vHalf - abs(vLocal);
          float radius = min(.075, .22 * min(vHalf.x, min(vHalf.y, vHalf.z)));
          vec3 near = (1. - smoothstep(0., radius, rest)) * (1. - abs(face)) * (1. - smoothstep(.4, 1.6, length(dx) / radius));
          bump = normalize(bump + sign(vLocal) * near * .75);
          worn = max(near.x, max(near.y, near.z));
          if (textured) paint *= 1. + .28 * worn * blot.g;
        }
        diffuseColor.rgb = paint;`)
      .replace('#include <color_fragment>', `
        vec3 toFace = abs(face.x) > .5 ? vec3(0., 0., -sign(face.x)) : vec3(sign(face.z) + step(abs(face.z), .01), 0., 0.);
        vec2 facade = vec2(abs(face.x) > .5 ? vLocal.z * -sign(face.x) : vLocal.x * sign(face.z), vLocal.y);
        vec3 viewLocal = normalize(vAirRay) * vFrame;
        bool walls = abs(face.y) < .55;
        if (kind == ${f.glass}) {
          diffuseColor.rgb = vColor.rgb * .30;
          rough = .06; metal = .0;
        } else if (kind == ${f.tinted}) {
          diffuseColor.rgb = vColor.rgb * .8; rough = .08;
        } else if ((kind == ${f.windows} || kind == ${f.office}) && walls) {
          bool office = kind == ${f.office};
          vec2 pitch = office ? vec2(2.65, 3.6) : vec2(2.05, 3.);
          vec2 fill = office ? vec2(.955, .80) : vec2(.62, .60);
          vec2 at = facade / pitch, cell = floor(at);
          vec2 span = max(fwidth(at), vec2(.012));
          float pane = paneCoverage(at, fill, span);
          float average = smoothstep(.22, .9, max(span.x, span.y));
          vec2 circuit = office ? floor(cell / vec2(3., 1.)) : cell;
          vec3 room = textureLod(grain, (circuit + seed + .5) / 256., 0.).rgb;
          vec3 room2 = textureLod(grain, (cell.yx + seed + 91.5) / 256., 0.).rgb;
          float threshold = office ? .58 : .36 + .56 * climate.w;
          float lit = smoothstep(threshold, threshold + .08, room.b) * (1. - (office ? .75 : .3) * climate.w);
          vec3 lamp = office ? mix(vec3(.95, .88, .76), vec3(.66, .82, 1.), step(.55, room.g))
            : mix(vec3(1., .66, .34), vec3(.98, .84, .64), step(.6, room.g));
          vec3 inside = vec3(0.);
          #ifndef LEAN
          if (average < .98) {
            vec3 ray = vec3(dot(viewLocal, toFace), viewLocal.y, max(.05, -dot(viewLocal, face)));
            inside = roomBehind(at, ray, vec3(room.r, room2.g, room2.r), pitch, office ? 6. : 4.2);
          }
          #endif
          #ifdef LEAN
            average = 1.;
          #endif
          inside = mix(inside, vec3(.46, .42, .36), average);
          float meanLit = office ? .40 * (1. - .75 * climate.w) : .55 * (1. - .85 * climate.w);
          float glow = mix(lit, meanLit, smoothstep(.4, 1.2, max(span.x, span.y)));
          float day = climate.w * .10;
          light = pane * inside * (lamp * glow * (office ? 1.15 : 1.5) + day);
          // Reveal and sill around the opening give the wall some thickness.
          vec2 local = abs(fract(at) - .5) - fill * .5;
          float rim = smoothstep(.0, .03, max(local.x, local.y)) * smoothstep(.09, .04, max(local.x, local.y)) * (1. - average);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .35 * rim), vec3(.020, .024, .028), pane);
          if (office) diffuseColor.rgb = mix(vColor.rgb * .55, vec3(.018, .024, .030), pane);
          rough = mix(office ? .45 : rough, .05, pane);
          // Panes never sit perfectly flat, so reflections break from window to window.
          vec3 lean = vec3(room.r - .5, room2.r - .5, room2.g - .5) * .028;
          bump = normalize(mix(bump, face + lean, pane));
        } else if (kind == ${f.light} || kind == ${f.marquee}) {
          float pulse = 1.;
          #ifdef WORLD_NEON
            if (kind == ${f.marquee}) pulse = .30 + 1.1 * smoothstep(.26, .42, fract(vLocal.y * .24 + facade.x * .17 - climate.z * .38));
          #endif
          #ifdef WORLD_NEON
            // A tube thinner than a pixel would break into bright dots.
            float bore = 2. * min(vHalf.x, min(vHalf.y, vHalf.z)) / max(length(fwidth(vLocal)), 1e-4);
            pulse *= boxy ? mix(.30, 1., smoothstep(.15, 1.6, bore)) : 1.;
          #endif
          light = vColor.rgb * mix(2.4, .9, climate.w) * pulse;
          diffuseColor.rgb = vColor.rgb * .4;
          rough = .4;
        } else if (kind == ${f.neon}) {
          // Frosted tubes by day, the light of the street after sunset.
          light = vColor.rgb * mix(3.4, .10, climate.w);
          diffuseColor.rgb = mix(vColor.rgb, vec3(.75), .55);
          rough = .25;
        } else if (kind == ${f.lake}) {
          vec2 q = vSite.xz * .11;
          vec3 a = texture(grain, q + climate.z * vec2(.006, .010)).rgb, b = texture(grain, q.yx * 2.7 - climate.z * vec2(.013, .004)).rgb;
          vec2 slope = (vec2(a.r + b.g, a.g + b.r) - 1.) * mix(.10, .02, smoothstep(30., 260., farther));
          bump = normalize(vec3(slope.x, 1., slope.y));
          float fresnel = pow(1. - max(0., dot(-normalize(vAirRay), bump)), 5.);
          diffuseColor.rgb = vec3(.006, .052, .060) * (1. - .6 * fresnel);
          rough = .04 + .05 * smoothstep(50., 400., farther);
        } else if (kind == ${f.falls}) {
          vec2 flow = vec2(vSite.x + vSite.z, vSite.y + climate.z * 10.) * vec2(.21, .038);
          float spray = texture(grain, flow).r * .6 + texture(grain, flow * vec2(2.3, 1.7)).g * .5;
          diffuseColor.rgb = mix(vec3(.16, .30, .36), vec3(.86, .92, .96), smoothstep(.40, .72, spray));
          rough = .55;
        }
        ${theme === 'neon' ? cityBranch(f) : ''}
        // Standing water on flat tops, a darker film on walls.
        float upwards = max(0., (vFrame * bump).y), film = climate.x * (.35 + .65 * upwards);
        if (textured) {
          diffuseColor.rgb *= 1. - .34 * film * (1. - metal);
          rough = mix(rough, .16 + .25 * blot.r, film * .75);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', `
        normal = normalize((viewMatrix * vec4(vFrame * bump, 0.)).xyz);
        #define SKY_OCCLUSION cavity`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += light;');
  };
  // Goes with the textures of its course, see releaseStacks().
  material.userData.stack = stack;
  p.materials.set(key, material);
  return material;
}
