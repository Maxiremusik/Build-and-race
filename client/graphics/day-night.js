import * as T from 'three';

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
  update({ scenery, scene, light, sun }, dt) {
    this.elapsed = (this.elapsed + dt) % period;
    const angle = (this.elapsed / period + startPhase[this.theme]) * Math.PI * 2;
    const sky = scenery.dome.material.uniforms;
    const east = Math.cos(angle), height = Math.sin(angle);
    const dir = sky.solarDirection.value.set(
      -0.8 * east + 0.24 * height, 0.9165 * height, 0.6 * east + 0.32 * height,
    ).normalize();
    const daylight = T.MathUtils.smoothstep(dir.y, -0.22, 0.28);
    const dusk = 1 - T.MathUtils.smoothstep(Math.abs(dir.y + 0.015), 0.025, 0.33);

    sky.top.value.lerpColors(this.dark.zenith, this.day.zenith, daylight).lerp(twilight.zenith, dusk * 0.75);
    sky.horizon.value.lerpColors(this.dark.horizon, this.day.horizon, daylight).lerp(twilight.horizon, dusk * 0.86);
    sky.sunColor.value.copy(this.day.sun).lerp(twilight.key, dusk * 0.7);
    sky.daylight.value = daylight;
    scene.fog.color.lerpColors(this.dark.fog, this.day.fog, daylight).lerp(twilight.fog, dusk * 0.85);
    scene.background.copy(sky.horizon.value);

    light.color.lerpColors(night.ambient, this.day.ambient, daylight);
    light.groundColor.lerpColors(night.bounce, this.day.bounce, daylight);
    light.intensity = 1.35 + 0.45 * daylight;
    // One key light serves both bodies. Its strength fades to zero as they cross the horizon.
    sun.position.copy(dir).multiplyScalar(dir.y >= 0 ? 90 : -90);
    sun.color.lerpColors(night.key, this.day.key, daylight).lerp(twilight.key, dusk * daylight);
    sun.intensity = T.MathUtils.smoothstep(Math.abs(dir.y), 0, 0.25) * (0.72 + 1.73 * daylight);
    if (scenery.water) {
      const water = scenery.water.material.uniforms;
      water.far.value.copy(scene.fog.color);
      water.ocean.value.lerpColors(night.ocean, ocean, daylight);
      water.shoal.value.lerpColors(night.shoal, shoal, daylight);
      water.lightDir.value.copy(sun.position).normalize();
      water.glint.value.copy(sun.color).multiplyScalar(sun.intensity * 0.65);
    }
  }
}

export function makeSky() {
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
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 top, horizon, sunColor, solarDirection;
      uniform float daylight;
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
        vec3 col = mix(horizon, top, smoothstep(-.04, .85, altitude));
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

        // Layer wisps into the sky dome without additional transparent geometry.
        vec2 p = ray.xz / (.08 + altitude) + solarDirection.xz * .23;
        float bank = sin(p.x * .76 + sin(p.y * 1.8) * .8) + sin(p.x * .42 + p.y * .65)
          + sin(p.y * 4.1 + p.x * 1.33) * .34;
        float cloud = smoothstep(1.14, 1.92, bank) * smoothstep(.012, .11, altitude)
          * (1. - smoothstep(.38, .79, altitude));
        vec3 cloudColor = mix(top, horizon, .64);
        cloudColor = mix(cloudColor, sunColor, daylight * (.29 + .55 * pow(sun, 4.)));
        col = mix(col, cloudColor, cloud * .76);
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
