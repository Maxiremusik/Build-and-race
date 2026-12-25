import { air } from './atmosphere.js';

// Fixed studio light for the garage: soft key from the front left, cool fill
// from the right. The reflection probe draws the matching softboxes.
export function studioLight({ sun, scene }) {
  sun.position.set(-34, 74, 38);
  sun.color.setRGB(1, .93, .84);
  sun.intensity = 1.9;
  air.sunRay.set([-.38, .826, .424, 1]);
  air.haze.set([.018, .022, .028, .004]);
  air.hazeGlow.fill(0);
  air.hazeShape.set([.01, 0, 1, 1]);
  air.skyLight.set([
    .62, .70, .82, .72, .66, .60, 1.05, 1.06, 1.10, .16, .15, .15, .80, .79, .80, .46, .50, .58,
  ]);
  air.climate.fill(0);
  air.climate[3] = .5;
  air.present.set([2, 1.05, 1.06, 1.06]);
  air.gradeLow.set([.95, .98, 1.06]);
  air.gradeHigh.set([1.02, 1, .98]);
  scene.background.setRGB(.018, .022, .028);
  scene.fog.color.copy(scene.background);
}

export const studioCode = `
  float panel(vec3 ray, vec3 at, vec3 x, vec3 y, vec2 size) {
    vec3 n = normalize(cross(x, y));
    float t = dot(at, n) / dot(ray, n);
    if (t < 0.) return 0.;
    vec3 p = ray * t - at;
    vec2 d = abs(vec2(dot(p, x), dot(p, y))) - size;
    return smoothstep(.10, -.04, max(d.x, d.y));
  }
  vec3 studio(vec3 ray) {
    vec3 col = mix(vec3(.05, .055, .065), vec3(.16, .17, .19), smoothstep(-.2, .9, ray.y));
    col = mix(col, vec3(.045, .046, .05), smoothstep(.02, -.1, ray.y));
    // Two long ceiling strips, a tall side softbox and a warm back light.
    for (int i = 0; i < 2; i++)
      col += vec3(6.2, 6.0, 5.8) * panel(ray, vec3(float(i) * 3.4 - 1.7, 3.2, 0.), vec3(1., 0., 0.), vec3(0., 0., 1.), vec2(.42, 3.6));
    col += vec3(2.1, 2.3, 2.7) * panel(ray, vec3(5.2, 1.4, 1.), vec3(0., 0., 1.), vec3(0., 1., 0.), vec2(2.4, .7));
    col += vec3(2.9, 2.2, 1.5) * panel(ray, vec3(-1., 1.2, -6.), vec3(1., 0., 0.), vec3(0., 1., 0.), vec2(3.2, .22));
    col += vec3(1.5, 1.5, 1.6) * panel(ray, vec3(-5.4, 1.1, -.6), vec3(0., 0., 1.), vec3(0., 1., 0.), vec2(1.6, .35));
    return col;
  }`;
