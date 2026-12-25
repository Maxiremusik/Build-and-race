import * as T from 'three';
import { air } from './atmosphere.js';
import { SkyModel, SUN } from './sky-model.js';
import { weatherNoise, weatherAt } from './weather.js';
import { courseLook } from './worlds/looks.js';

const period = 180; // Seconds of visible animation per solar orbit.
const { smoothstep, lerp, clamp } = T.MathUtils;

// Sky radiance over view height, angle to the sun and sun height. The moon
// stands opposite the sun and reads the same table mirrored.
const ROWS = 40, SIDES = 16, HOURS = 26, LOWEST = -.24;
const tables = new Map();
function skyTable(turbidity) {
  let table = tables.get(turbidity);
  if (table) return table;
  const model = new SkyModel(), rgb = new Float32Array(3);
  model.setTurbidity(turbidity);
  const values = new Float32Array(ROWS * SIDES * HOURS * 3), half = new Uint16Array(ROWS * SIDES * HOURS * 4);
  for (let k = 0, i = 0; k < HOURS; k++) {
    const sun = LOWEST + (k / (HOURS - 1)) ** 2 * (1 - LOWEST);
    for (let j = 0; j < ROWS; j++) for (let n = 0; n < SIDES; n++, i++) {
      model.radiance((j / (ROWS - 1)) ** 2 * .9999, Math.cos(n / (SIDES - 1) * Math.PI), sun, 0, rgb);
      for (let c = 0; c < 3; c++) {
        values[i * 3 + c] = rgb[c];
        half[i * 4 + c] = T.DataUtils.toHalfFloat(rgb[c]);
      }
      half[i * 4 + 3] = 15360;
    }
  }
  const texture = new T.Data3DTexture(half, SIDES, ROWS, HOURS);
  Object.assign(texture, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  texture.needsUpdate = true;
  const sunlight = Float32Array.from({ length: 64 * 3 }, () => 0);
  for (let i = 0; i < 64; i++) sunlight.set(model.sunlight((i / 63) ** 2), i * 3);
  table = { values, texture, sunlight };
  tables.set(turbidity, table);
  return table;
}
function sampleSky({ values }, height, azimuth, sun, out) {
  const x = Math.acos(clamp(azimuth, -1, 1)) / Math.PI * (SIDES - 1), y = Math.sqrt(clamp(height, 0, 1)) * (ROWS - 1);
  const z = Math.sqrt(clamp((sun - LOWEST) / (1 - LOWEST), 0, 1)) * (HOURS - 1);
  const i = Math.min(SIDES - 2, x | 0), j = Math.min(ROWS - 2, y | 0), k = Math.min(HOURS - 2, z | 0);
  const u = x - i, v = y - j, w = z - k, row = SIDES * 3, slab = row * ROWS, o = k * slab + j * row + i * 3;
  for (let c = 0; c < 3; c++) {
    const at = p => (values[p] * (1 - u) + values[p + 3] * u) * (1 - v) + (values[p + row] * (1 - u) + values[p + row + 3] * u) * v;
    out[c] = at(o + c) * (1 - w) + at(o + c + slab) * w;
  }
  return out;
}
function keyLight({ sunlight }, height, out) {
  const x = Math.sqrt(clamp(height, 0, 1)) * 63, i = Math.min(62, x | 0), u = x - i;
  for (let c = 0; c < 3; c++) out[c] = sunlight[i * 3 + c] * (1 - u) + sunlight[i * 3 + 3 + c] * u;
  return out;
}

// Even directions over the sphere for the six-sided ambient light.
const probes = Array.from({ length: 128 }, (_, i) => {
  const y = 1 - (2 * i + 1) / 128, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  return [r * Math.cos(a), y, r * Math.sin(a)];
});
const moonTint = [.72, .88, 1.16], moonlight = .105;
const blueTop = [.018, .042, .112], blueLow = [.060, .062, .092];

export class DayNightCycle {
  constructor(theme, style) {
    this.theme = theme;
    this.elapsed = 0;
    this.up = new Float32Array(3);
    this.setPalette(style);
  }
  // The tables outlive a view, their copies on the graphics card do not.
  dispose() {
    for (const { texture } of tables.values()) texture.dispose();
  }
  // Keeps the clock. The start hour only applies while nothing has moved yet.
  setPalette(style = {}) {
    this.look = courseLook(this.theme, style.mapId);
    if (!this.elapsed || this.start === undefined) this.start = this.look.start;
    this.table = skyTable(this.look.turbidity);
  }
  update({ scenery, scene, sun }, dt, conditions = weatherAt('clear'), time = 0) {
    const { cloud, rain, mist, wet } = conditions, { look, table, up } = this;
    this.elapsed = (this.elapsed + dt) % period;
    const angle = (this.elapsed / period + this.start) * Math.PI * 2;
    const sky = scenery.dome.material.uniforms;
    const east = Math.cos(angle), height = Math.sin(angle);
    const dir = sky.solarDirection.value.set(
      -0.8 * east + 0.24 * height, 0.9165 * height, 0.6 * east + 0.32 * height,
    ).normalize();
    if (look.azimuth) {
      const c = Math.cos(look.azimuth), s = Math.sin(look.azimuth);
      dir.set(dir.x * c + dir.z * s, dir.y, dir.z * c - dir.x * s);
    }
    const daylight = smoothstep(dir.y, -0.22, 0.28);
    const night = 1 - smoothstep(dir.y, -.20, look.nightfall ?? .06);
    // The blue hour: the sun is gone, but the high air still glows.
    const evening = smoothstep(-dir.y, -.16, .03) * (1 - smoothstep(-dir.y, .08, .26));
    const nightTop = look.nightTop.map((v, c) => v * night + blueTop[c] * evening);
    const nightLow = look.nightLow.map((v, c) => v * night + blueLow[c] * evening);
    const flat = Math.max(1e-4, Math.hypot(dir.x, dir.z)), sunX = dir.x / flat, sunZ = dir.z / flat;

    // One key light serves both bodies and fades as they cross the horizon.
    const key = keyLight(table, Math.abs(dir.y), new Float32Array(3));
    const veil = 1 - .965 * smoothstep(cloud, .12, .95);
    const solar = dir.y >= 0;
    for (let c = 0; c < 3; c++) key[c] *= solar ? 1 : moonlight * moonTint[c];
    const steady = smoothstep(Math.abs(dir.y), 0, .05);

    // Light above the clouds spreads evenly below a closed deck.
    const clear = new Float32Array(3), mirror = new Float32Array(3), total = new Float32Array(3);
    const deck = sky.deck.value, dim = .55 - .22 * rain;
    // Ash in the air can hide part of the blue moonlit sky.
    const moonSky = moonlight * (look.moonSky ?? 1);
    const radiance = (x, y, z, out) => {
      const side = Math.max(1e-4, Math.hypot(x, z)), facing = (x * sunX + z * sunZ) / side;
      sampleSky(table, y, facing, dir.y, clear);
      sampleSky(table, y, -facing, -dir.y, mirror);
      const low = (1 - Math.max(0, y)) ** 3;
      for (let c = 0; c < 3; c++) out[c] = look.tint[c] * (clear[c] + mirror[c] * moonSky * moonTint[c]) +
        lerp(nightTop[c], nightLow[c], low);
      return out;
    };
    const l = new Float32Array(3);
    up.fill(0);
    for (const [x, y, z] of probes) if (y > 0) {
      radiance(x, y, z, l);
      for (let c = 0; c < 3; c++) up[c] += l[c] * y * 4 * Math.PI / probes.length;
    }
    for (let c = 0; c < 3; c++) total[c] = up[c] + key[c] * steady * Math.abs(dir.y);
    const grey = .3 * total[0] + .59 * total[1] + .11 * total[2];
    for (let c = 0; c < 3; c++) deck[c] = lerp(grey, total[c], .35) * [.97, 1, 1.05][c] * dim / Math.PI + night * (look.cityGlow?.[c] ?? 0);

    const { skyLight } = air, ground = sky.ground.value;
    const mix = smoothstep(cloud, .05, .95), fill = 1.28;
    const under = c => lerp(total[c], deck[c] * Math.PI * 1.1, mix);
    for (let c = 0; c < 3; c++) ground[c] = look.ground[c] * under(c) / Math.PI;
    skyLight.fill(0);
    for (const [x, y, z] of probes) {
      if (y > 0) {
        radiance(x, y, z, l);
        for (let c = 0; c < 3; c++) l[c] = lerp(l[c] + total[c] * .045 * look.clouds, deck[c] * (.7 + .6 * y), mix);
      } else l.set(ground);
      const weight = 4 * Math.PI / probes.length * fill;
      for (let c = 0; c < 3; c++) {
        skyLight[(x > 0 ? 0 : 3) + c] += l[c] * Math.abs(x) * weight;
        skyLight[(y > 0 ? 6 : 9) + c] += l[c] * Math.abs(y) * weight;
        skyLight[(z > 0 ? 12 : 15) + c] += l[c] * Math.abs(z) * weight;
      }
    }

    // The eye adapts part of the way to dusk, moonlight and heavy cloud.
    const adapt = lerp(look.exposure[0], look.exposure[1], night) * (1 + .28 * mix * (1 - night) + .10 * rain);
    const dusk = 1 - smoothstep(Math.abs(dir.y - .02), .03, .30);
    air.present[1] = adapt * (1 + .32 * dusk);

    // Lit surroundings throw light back into the shade. The road must stay
    // readable there and in the dusk between sun and moon, so the ambient light
    // eases towards a floor that is set in brightness on screen.
    const bright = .2126 * skyLight[6] + .7152 * skyLight[7] + .0722 * skyLight[8];
    const floor = lerp(look.shade[0], look.shade[1], night) * (1 + .7 * evening) / air.present[1];
    const extra = Math.cbrt(bright ** 3 + floor ** 3) - bright;
    for (let i = 0; i < 6; i++) {
      const share = i === 2 ? 1 : i === 3 ? .45 : .8;
      for (let c = 0; c < 3; c++) skyLight[i * 3 + c] += extra * share * lerp(1, skyLight[6 + c] / Math.max(bright, 1e-6), .6);
    }

    // Haze takes the colour of the sky just above the horizon.
    const away = new Float32Array(3), towards = new Float32Array(3), { haze, hazeGlow, hazeShape } = air;
    radiance(-sunX, .035, -sunZ, away);
    radiance(sunZ, .035, -sunX, l);
    radiance(sunX, .035, sunZ, towards);
    const fog = Math.max(mix, mist);
    for (let c = 0; c < 3; c++) {
      const base = (away[c] + l[c]) / 2 * look.hazeTint[c], dull = lerp(base, deck[c] * 1.02, fog);
      haze[c] = dull;
      hazeGlow[c] = Math.max(0, towards[c] * look.hazeTint[c] - base) * (1 - fog);
    }
    haze[3] = look.haze * (1 + .8 * cloud + .9 * night) + .0052 * mist + .0062 * mist ** 3;
    hazeGlow[3] = 9;
    hazeShape[0] = look.fall * (1 - .8 * mist);
    hazeShape[1] = look.base;
    hazeShape[2] = .28 + .6 * mist;
    hazeShape[3] = 1;
    scene.fog.color.setRGB(haze[0], haze[1], haze[2]);
    scene.fog.density = haze[3];
    scene.background.copy(scene.fog.color);

    sun.position.copy(dir).multiplyScalar(solar ? 90 : -90);
    const strength = Math.max(1e-4, ...key);
    sun.color.setRGB(key[0] / strength, key[1] / strength, key[2] / strength);
    sun.intensity = strength * steady * veil;
    air.sunRay[0] = sun.position.x / 90;
    air.sunRay[1] = sun.position.y / 90;
    air.sunRay[2] = sun.position.z / 90;
    air.sunRay[3] = solar ? 1 : 0;
    air.climate[0] = wet;
    air.climate[3] = daylight;

    air.present[2] = look.saturation * (1 - .16 * mix - .10 * night);
    air.present[3] = look.contrast * (1 + .03 * night - .05 * mist);
    for (let c = 0; c < 3; c++) {
      air.gradeLow[c] = lerp(look.low[c], [.90, .98, 1.13][c], .55 * night);
      air.gradeHigh[c] = lerp(look.high[c], [.985, 1, 1.02][c], .6 * Math.max(mix, night));
    }

    sky.daylight.value = daylight;
    sky.cloud.value.set(look.clouds * (1 - .5 * mist), mix, rain, night);
    sky.time.value = time;
    sky.skyTable.value = table.texture;
    sky.tint.value.fromArray(look.tint);
    sky.nightTop.value.fromArray(nightTop);
    sky.nightLow.value.fromArray(nightLow);
    sky.keyColour.value.setRGB(key[0], key[1], key[2]).multiplyScalar(Math.max(.25, steady));
    sky.upColour.value.setRGB(up[0], up[1], up[2]);
    sky.skyline.value = look.skyline;
    sky.moonSky.value = look.moonSky ?? 1;
    if (scenery.water) {
      const water = scenery.water.material.uniforms;
      water.far.value.copy(scene.fog.color);
      water.time.value = time;
      water.lightDir.value.copy(sun.position).normalize();
      water.glint.value.copy(sun.color).multiplyScalar(sun.intensity);
    }
  }
}

// Shared by the visible dome and the reflection probe.
export const skyCode = `
  uniform highp sampler3D skyTable;
  uniform sampler2D noiseMap, cloudMap;
  uniform vec3 solarDirection, tint, nightTop, nightLow, keyColour, upColour, deck, ground;
  uniform vec4 cloud;
  uniform float daylight, time, cloudReady, skyline, moonSky;
  float hash(vec2 cell) { return fract(sin(dot(cell, vec2(42.2, 91.7))) * 43758.545); }
  vec3 table(float height, float facing, float sun) {
    vec3 at = vec3(acos(clamp(facing, -1., 1.)) / 3.14159, sqrt(clamp(height, 0., 1.)), sqrt(clamp((sun + .24) / 1.24, 0., 1.)));
    return texture(skyTable, at * vec3(${SIDES - 1}., ${ROWS - 1}., ${HOURS - 1}.) / vec3(${SIDES}., ${ROWS}., ${HOURS}.)
      + .5 / vec3(${SIDES}., ${ROWS}., ${HOURS}.)).rgb;
  }
  vec3 skyRadiance(vec3 ray, float detail) {
    float altitude = max(ray.y, 0.);
    vec2 side = normalize(ray.xz + vec2(1e-5));
    float facing = dot(side, normalize(solarDirection.xz + vec2(1e-5)));
    vec3 moonColour = vec3(.72, .88, 1.16) * ${moonlight} * moonSky;
    // The table is black for a light more than 14 degrees below the horizon.
    vec3 scattered = vec3(0.);
    if (solarDirection.y > -.24) scattered = table(altitude, facing, solarDirection.y);
    if (solarDirection.y < .24) scattered += table(altitude, -facing, -solarDirection.y) * moonColour;
    vec3 col = tint * scattered;
    float low = 1. - altitude;
    col += mix(nightTop, nightLow, low * low * low);
    vec3 keyRay = solarDirection.y >= 0. ? solarDirection : -solarDirection;
    float align = dot(ray, keyRay), near = max(align, 0.);

    if (cloud.w > .01 && detail > 0.) {
      vec3 cell = ray * 170.;
      vec2 grid = abs(ray.y) > .6 ? cell.xz : vec2(atan(ray.z, ray.x) * 150., cell.y);
      vec2 id = floor(grid);
      float pick = hash(id), size = fwidth(grid.x) + fwidth(grid.y);
      vec2 offset = vec2(hash(id + 7.), hash(id + 19.)) * .6 + .2;
      float star = step(.968, pick) * smoothstep(.16 + size * .3, 0., length(fract(grid) - offset));
      col += vec3(.75, .86, 1.) * star * (.12 + 1.1 * fract(pick * 733.)) * cloud.w * smoothstep(.04, .4, altitude) * detail;
    }

    // Photographed cumulus cover, lit by the current sun or moon.
    vec2 uv = vec2(atan(ray.x, ray.z) / 6.28319 + time * .00035 + .31, sqrt(altitude));
    float lod = log2(max(1., length(fwidth(ray)) * 4096. / (6.28319 * max(.2, sqrt(1. - altitude * altitude)))));
    vec4 photo = textureLod(cloudMap, uv, min(lod, 7.));
    float bank = .5;
    if (cloud.y > .001 || cloudReady < 1.) {
      vec2 plane = ray.xz / (altitude + .11);
      bank = texture(noiseMap, plane * .11 + time * vec2(.0011, .0006)).r * .72 +
        texture(noiseMap, plane * .43 + time * vec2(.0017, .0004)).r * .28;
    }
    float cover = mix(smoothstep(.55, .66, bank), photo.a, cloudReady);
    float shade = mix(.35 + 1.1 * (bank - .5), photo.r, cloudReady);
    cover *= cloud.x * smoothstep(.0, .06, altitude) * (1. - .55 * smoothstep(.75, 1., altitude));
    float forward = .55 * pow(near, 5.) + 2.2 * pow(near, 60.);
    vec3 lit = keyColour * (.045 + .23 * shade * shade * (1. + forward)) + upColour * (.10 + .22 * shade);
    col = mix(col, lit, clamp(cover, 0., 1.));

    // The closed rain deck keeps slow structure instead of turning flat grey.
    vec3 closed = deck * (.66 + .62 * altitude) * (.70 + .62 * smoothstep(.30, .72, bank));
    float gate = smoothstep(.62 - .75 * cloud.y, .92 - .75 * cloud.y, bank + .15);
    col = mix(col, closed, gate * smoothstep(0., .2, cloud.y));

    float clearView = (1. - cloud.y) * (1. - .92 * clamp(cover, 0., 1.));
    float edge = max(fwidth(align), 1e-5);
    if (solarDirection.y >= -.03) {
      col += keyColour * (.10 * pow(near, 64.) + .9 * pow(near, 900.)) * clearView;
      col = mix(col, keyColour * 34., smoothstep(.99985 - edge, .99985 + edge, align) * clearView * detail);
    } else {
      col += keyColour * .28 * pow(near, 90.) * clearView;
      float moon = smoothstep(.99958 - edge, .99958 + edge, align) * clearView * detail;
      if (moon > 0.) col = mix(col, vec3(1.0, .97, .90) * (.55 + .9 * textureLod(noiseMap, (ray.xy - keyRay.xy) * 9. + .4, 2.).r), moon);
    }
    return col;
  }`;

export function makeSky(p) {
  const colour = () => ({ value: new T.Color() }), vector = () => ({ value: new T.Vector3() });
  p.clouds ??= p.store?.image('clouds', { srgb: true, fill: () => [128, 128, 128, 0], wrap: T.RepeatWrapping })
    ?? { value: null };
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: T.UniformsUtils.merge([]),
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      varying vec3 vDirection;
      #include <fog_pars_fragment>
      ${skyCode}
      void main() {
        vec3 ray = normalize(vDirection);
        vec3 col = skyRadiance(ray, 1.);
        // The same haze that covers distant ground, integrated to the edge of the air.
        float thick = haze.w / hazeShape.x * mix(1., 2.2, hazeShape.z) / max(ray.y + .012, .0025);
        vec3 fade = exp(-min(thick, 60.) * vec3(.80, 1., 1.24));
        float towards = max(0., dot(ray, sunRay.xyz));
        vec3 veil = haze.rgb + hazeGlow.rgb * (.22 * towards * towards + .78 * pow(towards, hazeGlow.w));
        col = mix(veil, col, ray.y > 0. ? fade : vec3(0.));
        // Half a grey level of noise hides the steps of a slow gradient.
        col *= 1. + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5) * .018;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  });
  Object.assign(material.uniforms, {
    ...p.airUniforms(),
    solarDirection: vector(), tint: vector(), nightTop: vector(), nightLow: vector(),
    keyColour: colour(), upColour: colour(),
    deck: { value: new Float32Array(3) }, ground: { value: new Float32Array(3) },
    cloud: { value: new T.Vector4() }, daylight: { value: 1 }, time: { value: 0 }, skyline: { value: 0 }, moonSky: { value: 1 },
    cloudReady: { value: 0 },
    skyTable: { value: null }, noiseMap: { value: weatherNoise(p) }, cloudMap: p.clouds,
  });
  const dome = new T.Mesh(new T.SphereGeometry(1350, 28, 16), material);
  dome.renderOrder = -100;
  dome.frustumCulled = false;
  dome.onBeforeRender = () => { material.uniforms.cloudReady.value = p.clouds.loaded ? 1 : 0; };
  dome.userData.ownsGeo = dome.userData.ownsMat = true;
  return dome;
}
export { SUN };
