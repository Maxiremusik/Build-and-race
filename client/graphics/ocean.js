import * as T from 'three';
import { COAST_WATER_Y, sampleCourseTerrain, terrainForTrack } from '../../shared/course-terrain.js';
import { courseRoadPatches } from '../../shared/physics.js';
import { airFragment, airLighting, airUniforms } from './atmosphere.js';
import { randomSource } from './primitives.js';
import { weatherNoise } from './weather.js';

// Slopes of a tiling, wind-driven sea: a few dozen sine waves whose directions
// gather around the wind. Copies in several sizes drift through each other.
function waveMap(p) {
  if (p.textures.has('waves')) return p.textures.get('waves');
  const size = 256, steps = 2048, random = randomSource(611), sine = Float32Array.from({ length: steps }, (_, i) => Math.sin(i / steps * 2 * Math.PI));
  const slopeX = new Float32Array(size * size), slopeY = new Float32Array(size * size), height = new Float32Array(size * size);
  for (let n = 0; n < 52; n++) {
    const length = 2.4 * 1.062 ** n, angle = .5 + (random() + random() + random() - 1.5) * 1.5;
    const i = Math.round(length * Math.cos(angle)), j = Math.round(length * Math.sin(angle)), k = Math.hypot(i, j);
    if (!k) continue;
    const reach = k ** -1.55, phase = Math.floor(random() * steps);
    for (let y = 0, at = 0; y < size; y++) for (let x = 0; x < size; x++, at++) {
      const a = (i * x + j * y) * (steps / size) + phase, crest = sine[a & steps - 1], fall = sine[a + steps / 4 & steps - 1] * reach;
      height[at] += crest * reach;
      slopeX[at] += fall * i;
      slopeY[at] += fall * j;
    }
  }
  const spread = list => Math.sqrt(list.reduce((sum, v) => sum + v * v, 0) / list.length);
  const steep = 40 / Math.max(spread(slopeX), spread(slopeY)), tall = 40 / spread(height), pixels = new Uint8Array(size * size * 4);
  const byte = v => Math.max(0, Math.min(255, Math.round(128 + v)));
  for (let at = 0; at < size * size; at++) pixels.set([byte(slopeX[at] * steep), byte(slopeY[at] * steep), byte(height[at] * tall), 255], at * 4);
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  map.generateMipmaps = map.needsUpdate = true;
  p.textures.set('waves', map);
  return map;
}

// Squared distance to the nearest marked cell along one line (Felzenszwalb).
function sweep(line, n, out, seat, edge) {
  let k = 0;
  seat[0] = 0;
  edge[0] = -Infinity;
  edge[1] = Infinity;
  const meet = (a, b) => (line[a] + a * a - line[b] - b * b) / (2 * a - 2 * b);
  for (let q = 1; q < n; q++) {
    let s = meet(q, seat[k]);
    while (s <= edge[k]) s = meet(q, seat[--k]);
    seat[++k] = q;
    edge[k] = s;
    edge[k + 1] = Infinity;
  }
  for (let q = 0, i = 0; q < n; q++) {
    while (edge[i + 1] < q) i++;
    out[q] = (q - seat[i]) ** 2 + line[seat[i]];
  }
}
function distances(marked, w, h) {
  const field = Float32Array.from(marked, hit => hit ? 0 : 1e9), n = Math.max(w, h);
  const line = new Float32Array(n), out = new Float32Array(n), seat = new Int32Array(n), edge = new Float32Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) line[y] = field[y * w + x];
    sweep(line, h, out, seat, edge);
    for (let y = 0; y < h; y++) field[y * w + x] = out[y];
  }
  for (let y = 0; y < h; y++) {
    line.set(field.subarray(y * w, y * w + w));
    sweep(line, w, out, seat, edge);
    field.set(out.subarray(0, w), y * w);
  }
  return field.map(Math.sqrt);
}

// Metres to the waterline around the course: positive at sea. Shallows, surf
// and foam all follow from it.
const CELL = 2, MARGIN = 70, FAR = 90;
function shoreMap(tiles, theme, land = []) {
  // Courses of players have no terrain, only the islands around them.
  const known = terrainForTrack({ tiles, theme }, courseRoadPatches(tiles)), terrain = known ?? { x0: -300, z0: -300, w: 600, h: 600, step: 1 };
  if (!known && !land.length) return null;
  // Built land may lie outside the terrain. The last cells must be open sea,
  // because everything beyond the map repeats them.
  let x0 = terrain.x0, z0 = terrain.z0, x1 = x0 + terrain.w * terrain.step, z1 = z0 + terrain.h * terrain.step;
  for (const { x, z, w: wide, d, yaw = 0 } of land) {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), u = (wide * c + d * s) / 2, v = (wide * s + d * c) / 2;
    x0 = Math.min(x0, x - u);
    x1 = Math.max(x1, x + u);
    z0 = Math.min(z0, z - v);
    z1 = Math.max(z1, z + v);
  }
  x0 -= MARGIN;
  z0 -= MARGIN;
  const w = Math.ceil((x1 + MARGIN - x0) / CELL), h = Math.ceil((z1 + MARGIN - z0) / CELL);
  const dry = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i * CELL, z = z0 + j * CELL;
    dry[j * w + i] = +(!!known && sampleCourseTerrain(known, x, z) > COAST_WATER_Y || land.some(({ x: cx, z: cz, w: wide, d, yaw = 0 }) => {
      const u = x - cx, v = z - cz, c = Math.cos(yaw), s = Math.sin(yaw);
      return Math.abs(u * c - v * s) < wide / 2 && Math.abs(u * s + v * c) < d / 2;
    }));
  }
  const sea = distances(dry, w, h), shore = distances(dry.map(v => 1 - v), w, h), half = new Uint16Array(w * h);
  // A small blur removes the steps of the grid from the surf lines.
  const signed = sea.map((v, i) => Math.min(FAR, (v - shore[i]) * CELL));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let sum = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++)
      sum += signed[Math.min(h - 1, Math.max(0, j + a)) * w + Math.min(w - 1, Math.max(0, i + b))] * (2 - Math.abs(a)) * (2 - Math.abs(b));
    half[j * w + i] = T.DataUtils.toHalfFloat(sum / 16);
  }
  const map = new T.DataTexture(half, w, h, T.RedFormat, T.HalfFloatType);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return { map, area: new T.Vector4(x0 - CELL / 2, z0 - CELL / 2, 1 / (w * CELL), 1 / (h * CELL)) };
}

const openSea = { deep: [.012, .060, .078], murk: [.42, .075, .052], bed: [.62, .54, .40], swell: 1, fall: .085 };

export function waterSurface(p) {
  const uniforms = {
    ...airUniforms(),
    far: { value: new T.Color() },
    time: { value: 0 },
    lightDir: { value: new T.Vector3() },
    glint: { value: new T.Color() },
    coastalCourse: { value: 0 },
    mirror: { value: null },
    mirrorMatrix: { value: new T.Matrix4() },
    hasMirror: { value: false },
    waves: { value: waveMap(p) },
    grain: { value: weatherNoise(p) },
    shore: { value: null },
    shoreArea: { value: new T.Vector4() },
    deep: { value: new T.Vector3() },
    murk: { value: new T.Vector3() },
    bed: { value: new T.Vector3() },
    swell: { value: 1 },
    fall: { value: .085 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vWorld, vAirRay;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.);
        vWorld = at.xyz;
        vAirRay = at.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: `
      #define RECIPROCAL_PI .31830988618
      ${airFragment}
      ${airLighting}
      varying vec3 vWorld;
      uniform vec3 deep, murk, bed, glint;
      uniform float swell, fall;
      uniform sampler2D waves, grain, shore, mirror;
      uniform vec4 shoreArea;
      uniform mat4 mirrorMatrix;
      uniform bool hasMirror;
      mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
      vec3 wave(vec2 p, float angle, float size, vec2 drift) {
        vec2 uv = (turn(angle) * p) / size + drift * climate.z;
        vec3 s = texture(waves, uv).rgb * 2. - 1.;
        return vec3(s.xy * turn(angle), s.z);
      }
      float shoreAt(vec2 p) {
        if (shoreArea.z <= 0.) return 90.;
        return textureLod(shore, (p - shoreArea.xy) * shoreArea.zw, 0.).r;
      }
      void main() {
        vec2 p = vWorld.xz;
        float farther = length(vAirRay);
        vec3 view = vAirRay / farther;
        float gust = texture(grain, p * .0013 + climate.z * .0004).r, calm = gust;
        #ifndef LEAN
          calm = texture(grain, p * .0061 - climate.z * .0011).r;
        #endif
        float state = swell * (.55 + 1.1 * smoothstep(.32, .68, gust * .6 + calm * .4)) * (1. + .5 * climate.x);

        // Four copies of the wave map. The long ones carry to the horizon.
        vec3 long1 = wave(p, .35, 97., vec2(.012, .004)), long2 = wave(p, -.62, 41., vec2(.021, .013));
        vec3 short1 = wave(p, 1.15, 14.3, vec2(.047, -.021));
        float near = 1. - smoothstep(25., 130., farther);
        vec3 short2 = near > .01 ? wave(p, -1.4, 4.7, vec2(-.061, .093)) * near : vec3(0.);
        vec2 slope = (long1.xy * .055 + long2.xy * .075 + short1.xy * .085 + short2.xy * .075) * state;
        float crest = long1.z * .45 + long2.z * .35 + short1.z * .2;

        // Surf runs towards the land and stands up as the ground rises.
        float d = shoreAt(p), foam = 0., wide = 1. - smoothstep(6., 34., d);
        if (wide > .001 && shoreArea.z > 0.) {
          vec2 e = vec2(3., 0.), away = vec2(shoreAt(p + e.xy) - shoreAt(p - e.xy), shoreAt(p + e.yx) - shoreAt(p - e.yx)) / 6.;
          float ragged = texture(grain, p * .021 + climate.z * .003).r * 9. + calm * 8.;
          float phase = d * .62 + ragged + climate.z * .95, lift = wide * swell * smoothstep(-1., 5., d);
          float back = sin(phase), ridge = smoothstep(.45, .98, back);
          slope += away * cos(phase) * lift * .20;
          vec2 q = p * .32 + long2.xy * .22;
          float lace = texture(waves, q + climate.z * .012).b * .55 + texture(grain, p * .19 - climate.z * .015).r * .75;
          foam = ridge * smoothstep(.60, .86, lace + .22 * ridge) * lift * (1. - smoothstep(7., 24., d));
          // The last sheet of water washes over the sand and thins out.
          float wash = 1.6 + 1.1 * sin(climate.z * .62 + ragged * .8);
          foam = max(foam, (1. - smoothstep(wash - .9, wash + 1.7, d)) * smoothstep(.42, .74, lace + .18) * .92);
        }
        // A few caps break in the gusts far out.
        #ifndef LEAN
          foam = max(foam, smoothstep(.80, 1.05, crest * .9 + gust * .35 + texture(grain, p * .083).g * .30) * .55 * smoothstep(12., 40., d) * swell);
        #endif

        if (climate.y > .01 && farther < 60.) {
          vec2 cell = floor(p * 2.6), at = fract(p * 2.6) - .5;
          float seed = textureLod(grain, (cell * 13. + .5) / 256., 0.).b, age = fract(climate.z * 1.4 + seed);
          float ring = (length(at) - age * .5) * 16.;
          slope += normalize(at + 1e-4) * ring * exp(-ring * ring) * (1. - age) * .30 * climate.y * (1. - smoothstep(20., 60., farther));
        }

        // Waves too small for a pixel widen the highlight instead.
        float footprint = farther * farther / max(1., abs(vAirRay.y)) * .0016;
        float lost = 1. - exp(-footprint * .35), spread = state * (.045 + .115 * lost);
        slope *= 1. - .72 * lost;
        vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
        float facing = max(.02, dot(n, -view));
        // Mean Fresnel term over the hidden slopes (Bruneton 2010).
        float fresnel = .02 + .98 * pow(1. - facing, 5. * exp(-2.69 * spread)) / (1. + 22.7 * pow(spread, 1.5));

        vec3 sun = glint, up = vec3(0., 1., 0.);
        #ifndef LEAN
          if (farther < 260.) sun *= sunVisibility(vWorld, up);
        #endif
        vec3 light = skyIrradiance(up) + sun * max(0., sunRay.y) + lamplight(vWorld, up, 0.);

        // Light that comes back out of the water: sea bed below a filtering
        // column near the land, scattered light where it gets deep.
        float depth = max(.05, d * fall + d * d * .0016 + .25 * crest * swell);
        float path = depth * (1. + 1. / max(.35, sqrt(1. - .56 * (1. - facing * facing))));
        vec3 through = exp(-murk * path);
        vec3 ground = bed * .97;
        #ifndef LEAN
          ground = bed * (.72 + .5 * texture(grain, p * .047).g);
          float web = abs(texture(waves, p * .105 + slope * .6 + climate.z * vec2(.010, .013)).b - texture(waves, p.yx * .127 - climate.z * vec2(.012, .008)).b);
          ground *= .92 + .55 * exp(-web * 9.) * smoothstep(.1, .6, sunRay.y) * (1. - smoothstep(40., 120., farther)) * (1. - climate.x);
        #endif
        vec3 body = mix(deep, ground, through * (1. - climate.x * .3)) + deep * .30 * crest;
        // Thin crests glow against the light.
        body += deep * 1.6 * smoothstep(.1, .8, crest) * pow(max(0., dot(view, sunRay.xyz)), 3.) * swell;
        vec3 col = body * light * RECIPROCAL_PI;

        vec3 ray = reflect(view, n);
        ray.y = abs(ray.y) + .02;
        ray = normalize(ray);
        vec3 image = skyReflection(ray, .10 + .45 * spread);
        if (hasMirror) {
          vec4 projected = mirrorMatrix * vec4(vWorld, 1.);
          vec2 uv = .5 + .5 * projected.xy / max(.01, projected.w);
          float reach = 1. / (1. + farther * .010);
          uv += vec2(slope.x * .30, -abs(slope.y) * .9 - .01) * mix(.25, 1., reach);
          vec3 local = min(texture(mirror, clamp(uv, .002, .998)).rgb, vec3(12.));
          image = mix(image, local, .92);
        }
        col = mix(col, image, clamp(fresnel, 0., 1.));

        // Sun or moon on the facets.
        vec3 h = normalize(sunRay.xyz - view);
        float rough = .055 + spread * .75, a2 = rough * rough * rough * rough, nh = max(0., dot(n, h)), k = nh * nh * (a2 - 1.) + 1.;
        float shine = a2 * RECIPROCAL_PI / (k * k) * (.02 + .98 * pow(1. - max(0., dot(h, -view)), 5.)) * .25 / max(.06, facing);
        col += sun * min(shine, 40.) * step(0., dot(n, sunRay.xyz));

        col = mix(col, vec3(.74, .77, .77) * light * RECIPROCAL_PI, clamp(foam, 0., 1.));
        gl_FragColor = vec4(throughAir(col, vAirRay), 1.);
        #include <colorspace_fragment>
      }`,
  });
  if (p.store?.light) material.defines.LEAN = 1;
  // Wide enough for the horizon to lie in the haze, seen from any deck.
  const geometry = new T.PlaneGeometry(6400, 6400).rotateX(-Math.PI / 2);
  const water = new T.Mesh(geometry, material);
  water.position.y = COAST_WATER_Y;
  water.userData.ownsGeo = water.userData.ownsMat = true;
  material.addEventListener('dispose', () => uniforms.shore.value?.dispose());
  let islands;
  water.userData.settle = (tiles, theme, land, look = {}) => {
    // The islands around a course in the editor stay while its road changes.
    if (land && land === islands) return;
    islands = land;
    uniforms.shore.value?.dispose();
    const found = shoreMap(tiles, theme, land), { deep, murk, bed, swell, fall } = { ...openSea, ...look };
    uniforms.shore.value = found?.map ?? null;
    if (found) uniforms.shoreArea.value.copy(found.area); else uniforms.shoreArea.value.set(0, 0, 0, 0);
    uniforms.deep.value.fromArray(deep);
    uniforms.murk.value.fromArray(murk);
    uniforms.bed.value.fromArray(bed);
    uniforms.swell.value = swell;
    uniforms.fall.value = fall;
  };
  water.userData.settle([], 'coast');
  return water;
}
