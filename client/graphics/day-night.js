import * as T from 'three';
import { weatherNoise, weatherAt } from './weather.js';

const color = (hex) => new T.Color(hex);
const night = {
  zenith: color('#111e3a'), horizon: color('#505d79'), fog: color('#414f67'),
  ambient: color('#b2c5ec'), bounce: color('#6d708c'), key: color('#bdd9ff'),
  ocean: color('#203a52'), shoal: color('#39596e'),
};
const twilight = {
  zenith: color('#62698e'), horizon: color('#f7ae89'), fog: color('#bc9393'),
  key: color('#ffaf78'),
};
const cloudTop = color('#506581'), cloudBase = color('#b3c4d3'), stormLight = color('#c2d8f7');
const ocean = color('#249a9d'), shoal = color('#76c8b5');
const citySky = color('#6988ae'), cityHorizon = color('#ccd4de');
const period = 180; // Seconds of visible animation per solar orbit.
const startPhase = { coast: 0.36, canyon: 0.42, neon: 0.78 };

export class DayNightCycle {
  constructor(theme, style) {
    this.theme = theme;
    this.elapsed = 0;
    this.setPalette(style);
  }
  setPalette(style) {
    this.day = {};
    this.azimuth = style.azimuth ?? 0;
    for (const key of ['zenith', 'horizon', 'fog', 'ambient', 'bounce', 'sun', 'key'])
      this.day[key] = color(style[key]);
    this.dark = night;
    if (this.theme === 'neon') {
      // The city courses' authored skies are their midnight colours.
      this.dark = { ...night, zenith: this.day.zenith.clone(), horizon: this.day.horizon.clone(), fog: this.day.fog.clone() };
      this.day.zenith.lerp(citySky, 0.85);
      this.day.horizon.lerp(cityHorizon, 0.78);
      this.day.fog.lerp(cityHorizon, 0.55);
    }
  }
  update({ scenery, scene, light, sun, p }, dt, conditions = weatherAt('clear'), time = 0) {
    const { cloud, rain, mist } = conditions;
    this.elapsed = (this.elapsed + dt) % period;
    const angle = (this.elapsed / period + startPhase[this.theme]) * Math.PI * 2;
    const sky = scenery.dome.material.uniforms;
    const east = Math.cos(angle), height = Math.sin(angle);
    const dir = sky.solarDirection.value.set(
      -0.8 * east + 0.24 * height, 0.9165 * height, 0.6 * east + 0.32 * height,
    ).normalize();
    if (this.azimuth) {
      const c = Math.cos(this.azimuth), s = Math.sin(this.azimuth);
      dir.set(dir.x * c + dir.z * s, dir.y, dir.z * c - dir.x * s);
    }
    const daylight = T.MathUtils.smoothstep(dir.y, -0.22, 0.28);
    const dusk = 1 - T.MathUtils.smoothstep(Math.abs(dir.y + 0.015), 0.025, 0.33);

    sky.top.value.lerpColors(this.dark.zenith, this.day.zenith, daylight).lerp(twilight.zenith, dusk * 0.75);
    sky.horizon.value.lerpColors(this.dark.horizon, this.day.horizon, daylight).lerp(twilight.horizon, dusk * 0.86);
    sky.sunColor.value.copy(this.day.sun).lerp(twilight.key, dusk * 0.7);
    sky.daylight.value = daylight;
    scene.fog.color.lerpColors(this.dark.fog, this.day.fog, daylight).lerp(twilight.fog, dusk * 0.85);
    sky.cloud.value = cloud;
    sky.time.value = time;
    sky.top.value.lerp(cloudTop, cloud * daylight * 0.9).multiplyScalar(1 - rain * 0.34);
    sky.horizon.value.lerp(cloudBase, cloud * daylight).multiplyScalar(1 - rain * 0.32);
    scene.fog.color.lerp(sky.horizon.value, 0.25 + 0.72 * mist);
    scene.fog.density = (this.theme === 'neon' ? 0.002 : 0.00165) + 0.007 * mist + 0.005 * mist ** 3;
    scene.background.copy(sky.horizon.value);
    if (p?.skyReflection) {
      const paint = p.skyReflection;
      paint.skyTop.value.copy(sky.top.value);
      paint.skyEdge.value.copy(sky.horizon.value);
      paint.skyTime.value = time;
      paint.skyWet.value = conditions.wet;
    }

    light.color.lerpColors(night.ambient, this.day.ambient, daylight);
    light.groundColor.lerpColors(night.bounce, this.day.bounce, daylight);
    light.color.lerp(stormLight, cloud * 0.65);
    light.intensity = 1.12 + daylight * 0.42 + cloud * 0.12;
    scene.environmentIntensity = (0.32 + 0.26 * daylight) * (1 - 0.25 * cloud);
    // One key light serves both bodies. Its strength fades to zero as they cross the horizon.
    sun.position.copy(dir).multiplyScalar(dir.y >= 0 ? 90 : -90);
    sun.color.lerpColors(night.key, this.day.key, daylight).lerp(twilight.key, dusk * daylight);
    sun.intensity = T.MathUtils.smoothstep(Math.abs(dir.y), 0, 0.25) * (0.72 + 1.73 * daylight);
    sun.color.lerp(stormLight, cloud);
    sun.intensity *= 1.2 - cloud * 0.90;
    if (scenery.water) {
      const water = scenery.water.material.uniforms;
      water.far.value.copy(scene.fog.color);
      water.time.value = time;
      water.density.value = scene.fog.density;
      water.ocean.value.lerpColors(night.ocean, ocean, daylight).lerp(scene.fog.color, cloud * .32);
      water.shoal.value.lerpColors(night.shoal, shoal, daylight).lerp(scene.fog.color, cloud * .48);
      water.lightDir.value.copy(sun.position).normalize();
      water.glint.value.copy(sun.color).multiplyScalar(sun.intensity * 0.65);
    }
  }
}

export function makeSky(p) {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      top: { value: new T.Color() },
      horizon: { value: new T.Color() },
      sunColor: { value: new T.Color() },
      solarDirection: { value: new T.Vector3() },
      daylight: { value: 1 },
      cloud: { value: 0 },
      time: { value: 0 },
      noiseMap: { value: weatherNoise(p) },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      uniform vec3 top, horizon, sunColor, solarDirection;
      uniform float daylight, cloud, time;
      uniform sampler2D noiseMap;
      varying vec3 vDirection;

      float hash(vec2 cell) {
        return fract(sin(dot(cell, vec2(42.2, 91.7))) * 43758.545);
      }
      float disc(float alignment, float radiusCos) {
        float edge = max(fwidth(alignment), .00005);
        return smoothstep(radiusCos - edge, radiusCos + edge, alignment);
      }
      void main() {
        vec3 ray = normalize(vDirection);
        float altitude = max(ray.y, 0.);
        float facing = dot(ray, solarDirection);
        float aboveHorizon = smoothstep(-.014, .012, ray.y);
        vec3 col = mix(horizon, top, smoothstep(-.04, .86, sqrt(altitude)));
        float sun = max(facing, 0.);
        float moon = max(-facing, 0.);
        col += sunColor * (.22 * pow(sun, 9.) + .42 * pow(sun, 105.)) * daylight;
        col = mix(col, sunColor * 1.35, disc(sun, .9995) * aboveHorizon);
        vec3 moonColor = vec3(.64, .79, 1.);
        col += moonColor * .11 * pow(moon, 44.) * (1. - daylight);
        col = mix(col, moonColor, disc(moon, .99972) * aboveHorizon * (1. - daylight));

        vec2 stars = ray.xz / max(.16, altitude) * 92.;
        float star = step(.985, hash(floor(stars))) * (1. - smoothstep(.05, .26, length(fract(stars) - .5)));
        col += moonColor * star * (1. - daylight) * smoothstep(.13, .48, altitude)
          * (1. - smoothstep(.2, 1., max(fwidth(stars.x), fwidth(stars.y))));

        // Two cloud layers move at different heights. Sample toward the sun
        // to shade the underside and pick out the thin, backlit rims.
        vec2 p = ray.xz * .083 / (.065 + altitude);
        vec2 wind = vec2(.0027, .0013) * time;
        vec2 drift = p + wind;
        float fringe = texture2D(noiseMap, p * 3.7 + wind * 1.5).r - .5;
        float bank = texture2D(noiseMap, drift).r + fringe * .32;
        float upstream = texture2D(noiseMap, drift + solarDirection.xz * .019).r;
        float base = .545 - cloud * .36;
        float cover = smoothstep(base, base + .15, bank) * smoothstep(.002, .07, altitude);
        float light = clamp(.52 + (bank - upstream) * 2.3 - (bank - base) * .7, 0., 1.);
        vec3 shade = mix(top, horizon, .52) * (.68 - cloud * .22);
        vec3 lit = mix(horizon * 1.16, sunColor, daylight * (.45 + .5 * pow(sun, 5.)));
        vec3 cloudColor = mix(shade, lit, light * (1. - .51 * cloud));
        cloudColor += sunColor * daylight * (1. - cloud) * pow(sun, 9.) * (1. - cover);
        col = mix(col, cloudColor, cover);
        col += sunColor * daylight * pow(sun, 32.) * .24 * (1. - cloud);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(1350, 28, 16), material);
  dome.renderOrder = -100;
  dome.frustumCulled = false;
  dome.userData.ownsGeo = dome.userData.ownsMat = true;
  return dome;
}
