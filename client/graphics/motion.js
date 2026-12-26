import * as T from 'three';
import { airUniforms } from './atmosphere.js';
import { railScrape, sampleSurface, STEP, wheelFootprint } from '../../shared/physics.js';
import { driftStrength } from './tyre-marks.js';
import { Palette, randomSource } from './primitives.js';
import { weatherNoise } from './weather.js';

const { clamp, smoothstep } = T.MathUtils;

// Additional damped travel of the sprung body only. The contact solver still
// owns the wheel positions, and the headset follows its independent seat.
export function landingTravel(entry, tick) {
  const { spec: car } = entry;
  const prev = entry.suspension;
  if (!prev || prev.respawns !== car.respawns || tick < prev.tick || tick - prev.tick > 20) {
    entry.suspension = { respawns: car.respawns, tick, grounded: car.grounded, vy: car.vy };
    return 0;
  }
  if (!prev.grounded && car.grounded) {
    const impact = Math.max(car.vy - prev.vy, -(car.springVelocity || 0) / .12);
    prev.force = smoothstep(impact, 1.5, 10);
    prev.landed = tick;
  }
  prev.tick = tick;
  prev.grounded = car.grounded;
  prev.vy = car.vy;
  const age = (tick - prev.landed) * STEP;
  if (!prev.force || age > .65 || !car.grounded) return 0;
  return -.105 * prev.force * Math.exp(-6.2 * age) * Math.sin(23 * age);
}

// Thin tapered streaks accelerate outwards in the periphery. Keep the vanishing
// point and the middle of the road unobstructed, even on portrait screens.
function speedLines(random) {
  const geometry = new T.BufferGeometry();
  const seeds = new T.BufferAttribute(new Float32Array(64 * 3 * 3), 3);
  for (let i = 0; i < seeds.count; i += 3) {
    const y = random() * 2.35 - 1.2, phase = random(), length = random();
    for (let j = 0; j < 3; j++) seeds.setXYZ(i + j, y, phase, length);
  }
  geometry.setAttribute('position', seeds);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    side: T.DoubleSide, forceSinglePass: true,
    uniforms: { ...airUniforms(), phase: { value: 0 }, amount: { value: 0 } },
    vertexShader: `
      #include <common>
      uniform float phase, amount;
      varying vec4 streak;
      void main() {
        float side = (gl_VertexID / 3) % 2 == 0 ? -1. : 1.;
        int vertex = gl_VertexID % 3;
        float age = fract(position.y + phase * (.82 + .36 * position.z));
        float head = .62 + age * age * .65;
        float r = vertex == 0 ? head - (.08 + .30 * position.z) * amount : head;
        vec2 p = vec2(side, position.x) * r;
        p.y += .13 + (vertex == 2 ? .003 + .003 * position.z : 0.);
        gl_Position = vec4(p, 0., 1.);
        // Air catches the light of the sky, so the streaks fade into the night.
        streak.rgb = skyLight[2] * .34 + .03;
        streak.a = vertex == 0 ? 0. : .30 * amount * smoothstep(.62, .92, head);
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec4 streak;
      void main() {
        gl_FragColor = streak;
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(geometry, material);
}

// World-space particles stay behind on a bend. Only the birth records change
// on the CPU. Each pool has a fixed draw and memory budget for the whole field.
class ParticlePool {
  constructor({ capacity, vertices, life, uniforms, vertex, fragment, points }) {
    Object.assign(this, { capacity, vertices, life });
    const count = capacity * vertices, geometry = new T.BufferGeometry();
    const stream = size => new T.BufferAttribute(new Float32Array(count * size), size).setUsage(T.DynamicDrawUsage);
    this.origin = stream(3);
    this.motion = stream(4);
    this.look = stream(4);
    geometry.setAttribute('position', this.origin);
    geometry.setAttribute('motion', this.motion);
    geometry.setAttribute('look', this.look);
    this.step = vertices;
    if (!points) {
      const index = new Uint16Array(capacity * 6);
      for (let i = 0; i < capacity; i++) index.set([0, 1, 2, 2, 1, 3].map(v => v + i * 4), i * 6);
      geometry.setIndex(new T.BufferAttribute(index, 1));
      this.step = 6;
    }
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
      uniforms: { ...airUniforms(), now: { value: 0 }, height: { value: 0 }, ...uniforms },
      vertexShader: vertex, fragmentShader: fragment,
    });
    this.mesh = points ? new T.Points(geometry, material) : new T.Mesh(geometry, material);
    this.clear();
  }
  clear() {
    this.count = this.next = 0;
    this.mesh.visible = false;
  }
  emit(p, vx, vy, vz, now, age, dx, dz, r = 0, g = 0, b = 0, size = 1) {
    // Spread births over the distance travelled since the last rendered frame.
    for (let i = 0; i < this.vertices; i++) {
      const index = this.next * this.vertices + i;
      this.origin.setXYZ(index, p.x - dx * age, p.y + .09, p.z - dz * age);
      this.motion.setXYZW(index, vx, vy, vz, now - age);
      this.look.setXYZW(index, r, g, b, size);
    }
    this.next = (this.next + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
    this.last = now;
  }
  update(now, height) {
    if (now - this.last > this.life) this.clear();
    if (!this.count) return;
    this.mesh.visible = true;
    this.mesh.geometry.setDrawRange(0, this.count * this.step);
    if (this.last === now) this.motion.needsUpdate = this.origin.needsUpdate = this.look.needsUpdate = true;
    this.mesh.material.uniforms.now.value = now;
    this.mesh.material.uniforms.height.value = height;
  }
}

// Puffs of tyre smoke and dust, and the grit thrown up with the dust. A puff is
// a sphere of noise: the side towards the sun is bright, the other one takes
// the colour of the sky. `size` below zero marks a hard grain.
const smokePool = (grain, light) => new ParticlePool({
  capacity: 224, vertices: 1, life: 1.05, points: true,
  uniforms: { grain: { value: grain }, ...light },
  vertex: `
    #include <common>
    uniform float now, height, indoors;
    uniform vec3 sunColour;
    attribute vec4 motion, look;
    varying vec4 tint;
    varying vec3 glow;
    varying vec4 turn;
    varying vec3 sunSide;
    void main() {
      float age = max(0., now - motion.w), seed = fract(motion.w * 61.7 + position.x * 7.3);
      bool grit = look.w < 0.;
      // Air slows the smoke down, while grains keep flying and fall back.
      float t = grit ? age : (1. - exp(-2.6 * age)) / 2.6;
      vec3 p = position + motion.xyz * t;
      p.y += grit ? -4.9 * age * age : .35 * age * age;
      vec4 eye = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * eye;
      float wide = grit ? -look.w : (.42 + 2.7 * (1. - exp(-1.9 * age))) * look.w;
      gl_PointSize = clamp(height * projectionMatrix[1][1] * .5 * wide / max(1., -eye.z), 1., 300.);
      float fade = grit ? step(age, .7) * step(position.y - .05, p.y)
        : smoothstep(0., .05, age) * pow(max(0., 1. - age / 1.05), 1.6) * smoothstep(1.3, 3.4, -eye.z);
      tint = vec4(look.rgb, grit ? fade : fade * .62);
      glow = (skyLight[2] * .26 + (skyLight[0] + skyLight[1] + skyLight[4] + skyLight[5]) * .025) * mix(1., .16, indoors) + tunnelLight.rgb * indoors * .3;
      float a = seed * 6.28 + age * (seed - .5) * 1.7;
      turn = vec4(cos(a), sin(a), seed, grit ? 1. : 0.);
      sunSide.xy = normalize((viewMatrix * vec4(sunRay.xyz, 0.)).xy + 1e-4);
      // Height of the road inside the sprite, where the puff has to end softly.
      sunSide.z = (position.y - .09 - p.y) / wide;
      if (tint.a <= 0.) gl_Position = vec4(2., 2., 2., 1.);
    }`,
  fragment: `
    #include <fog_pars_fragment>
    uniform sampler2D grain;
    uniform vec3 sunColour;
    varying vec4 tint;
    varying vec3 glow;
    varying vec4 turn;
    varying vec3 sunSide;
    void main() {
      vec2 d = vec2(gl_PointCoord.x - .5, .5 - gl_PointCoord.y);
      float r = length(d) * 2.;
      float alpha = tint.a, lit = .5 + .5 * dot(d * 2., sunSide.xy);
      if (turn.w > .5) alpha *= step(r, .9);
      else {
        vec2 q = mat2(turn.x, turn.y, -turn.y, turn.x) * d;
        vec2 n = texture2D(grain, q * .21 + turn.z).rg;
        float billow = n.r * .7 + n.g * .3;
        alpha *= smoothstep(1., .22, r + (billow - .5) * 1.15) * (.55 + .9 * n.r) * smoothstep(sunSide.z - .04, sunSide.z + .3, d.y);
        lit = clamp(lit + (billow - .5) * 1.1, 0., 1.);
      }
      gl_FragColor = vec4(tint.rgb * (glow + sunColour * (.10 + .34 * lit * lit)), min(alpha, 1.));
      #include <colorspace_fragment>
    }`,
});

// Glowing steel: a streak along the flight path, far brighter than white, so
// bloom catches it. Sparks bounce once off the road and cool from yellow to red.
const sparkPool = () => new ParticlePool({
  capacity: 256, vertices: 4, life: .66,
  vertex: `
    uniform float now, height;
    attribute vec4 motion;
    varying vec4 tint;
    varying float across;
    vec3 at(float t) {
      vec3 p = position + motion.xyz * t;
      float fall = motion.y * t - 4.9 * t * t + .07;
      p.y = position.y - .07 + (fall < 0. ? -fall * .38 : fall);
      return p;
    }
    void main() {
      float age = max(0., now - motion.w), seed = fract(motion.w * 47.3 + motion.x * 3.1);
      float life = .22 + .40 * seed;
      int corner = gl_VertexID % 4;
      float tip = float(corner / 2);
      vec4 tail = viewMatrix * vec4(at(age), 1.), head = viewMatrix * vec4(at(age + .018 + .034 * seed), 1.);
      vec4 eye = mix(tail, head, tip);
      vec2 way = head.xy / min(head.z, -.1) - tail.xy / min(tail.z, -.1);
      vec2 side = normalize(vec2(-way.y, way.x) + 1e-5);
      across = float(corner % 2) * 2. - 1.;
      // Never thinner than about a pixel and a half on screen.
      float pixel = 2. * max(1., -eye.z) / (height * projectionMatrix[1][1]);
      eye.xy += side * across * max(.008, .8 * pixel);
      gl_Position = projectionMatrix * eye;
      float left = 1. - age / life;
      tint = vec4(mix(vec3(5., .55, .06), vec3(11., 6.2, 2.2), left * (.4 + .6 * tip)), smoothstep(0., .35, left) * (.25 + .75 * tip));
      if (left <= 0.) gl_Position = vec4(2., 2., 2., 1.);
    }`,
  fragment: `
    #include <fog_pars_fragment>
    varying vec4 tint;
    varying float across;
    void main() {
      gl_FragColor = vec4(tint.rgb, tint.a * (1. - across * across * .8));
      #include <colorspace_fragment>
    }`,
});

// Linear colour of the ground that the tyres tear up, by set of surfaces.
const loose = {
  coast: [.36, .30, .19], canyon: [.62, .33, .17], neon: [.30, .28, .26], 'summit-run': [.33, .28, .19],
  'palm-sprint': [.52, .42, .26], 'tidal-viaduct': [.42, .37, .26], 'caldera-rift': [.13, .115, .11], 'redrock-rally': [.62, .31, .15],
};
const gravel = [.46, .37, .27];

export class MotionEffects {
  constructor(scene, p = new Palette()) {
    this.random = randomSource(2381);
    this.light = { sunColour: { value: new T.Color() }, indoors: { value: 0 } };
    this.lines = speedLines(this.random);
    this.smoke = smokePool(weatherNoise(p), this.light);
    this.sparks = sparkPool();
    this.meshes = [this.smoke.mesh, this.sparks.mesh, this.lines];
    for (const mesh of this.meshes) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      scene.add(mesh);
    }
    this.clear();
  }
  clear() {
    this.smoke.clear();
    this.sparks.clear();
    this.lines.visible = false;
    this.tick = undefined;
  }
  update(view, world, tick, viewer, detail) {
    const target = viewer?.spec;
    if (tick < this.tick || tick - this.tick > 30 || target?.respawns !== this.respawns ||
        target?.id !== this.target) this.clear();
    this.respawns = target?.respawns;
    this.target = target?.id;
    const ticks = clamp(tick - (this.tick ?? tick - 1), 0, 4);
    const now = tick * STEP;
    const density = { low: .42, medium: .75, high: 1 }[detail];
    const amount = view.replayOrbit || target?.ghost ? 0 : smoothstep(target?.speed || 0, 18, 43);
    const uniforms = this.lines.material.uniforms;
    this.lines.visible = amount > 0;
    uniforms.phase.value += ticks * STEP * (1.35 + amount * 1.9);
    uniforms.amount.value = amount;
    this.lines.geometry.setDrawRange(0, Math.round(64 * density) * 3);

    const random = this.random;
    if (ticks) for (const { spec, car, rearPatches } of view.cars.values()) {
      if (spec.ghost || spec.finished || !car.visible || !(spec.speed > 5) ||
          view.eyeWorld.distanceToSquared(car.position) > 55 ** 2) continue;
      const rail = railScrape(world, spec);
      if (rail) {
        const count = Math.ceil(density * ticks * (2 + Math.min(rail.speed / 8, 5)));
        for (let i = 0; i < count; i++) {
          const push = random() * 5.5, carry = random() * .5 - .42;
          this.sparks.emit(rail, spec.vx * carry + rail.nx * push, random() * 5 - .6,
            spec.vz * carry + rail.nz * push, now, random() * ticks * STEP,
            rail.nx ? 0 : spec.vx, rail.nz ? 0 : spec.vz);
        }
      }
      const dry = view.sheltered && spec === target ? 1 : 1 - view.conditions.wet;
      const ground = this.looseGround(view, world, spec, tick);
      if (ground) this.dust(spec, car, ground, density * ticks, ticks, now, dry);
      const slip = driftStrength(spec);
      if (!slip || ground) continue;
      // These anchors are already checked against the rear wheel mask, road
      // height and surface type when the tyre ribbons are drawn.
      for (const patch of rearPatches ?? []) {
        if (!patch) continue;
        const count = Math.floor(random() + density * ticks * dry * slip * 1.65);
        for (let i = 0; i < count; i++) {
          const carry = random() * .5, shade = .74 + .12 * random();
          this.smoke.emit(patch, spec.vx * carry + random() * 2.4 - 1.2, .5 + random() * 1.9,
            spec.vz * carry + random() * 2.4 - 1.2, now, random() * ticks * STEP, spec.vx, spec.vz,
            shade, shade, shade * 1.02, .8 + .5 * random());
        }
      }
    }
    this.tick = tick;
    const height = view.renderer.domElement.height;
    if (view.sun) this.light.sunColour.value.copy(view.sun.color).multiplyScalar(view.sun.intensity * (view.sheltered ? 0 : .32));
    this.light.indoors.value = view.sheltered ? 1 : 0;
    this.smoke.update(now, height);
    this.sparks.update(now, height);
  }
  // What the rear tyres stir up: earth beside the road or the gravel of a tile.
  looseGround(view, world, spec, tick) {
    if (!((spec.wheelMask ?? 15) & 5) || spec.grounded === false) return null;
    if (spec.onTerrain) return loose[view.p?.stack?.key] ?? loose.coast;
    return sampleSurface(world, spec.x, spec.z, spec.y + .4, tick)?.tile.type === 'gravel' ? gravel : null;
  }
  dust(spec, car, colour, rate, ticks, now, dry) {
    const random = this.random, pace = smoothstep(spec.speed, 4, 26);
    for (const { knuckle, front } of car.levels?.[0].object.userData.wheels ?? []) {
      const { x, z } = knuckle.position;
      if (front || !((spec.wheelMask ?? 15) & (x > 0 ? 4 : 1))) continue;
      const at = wheelFootprint(spec, x, z);
      // Rain binds the dust. Wet clods still fly.
      for (let i = Math.floor(random() + rate * pace * 1.1 * dry); i > 0; i--) {
        const carry = .15 + random() * .35, shade = .85 + .3 * random();
        this.smoke.emit(at, spec.vx * carry + random() * 2 - 1, .5 + 1.5 * random(), spec.vz * carry + random() * 2 - 1,
          now, random() * ticks * STEP, spec.vx, spec.vz, ...colour.map(c => c * shade), 1 + .7 * random());
      }
      for (let i = Math.floor(random() + rate * pace * .55); i > 0; i--) {
        const carry = .35 + random() * .4;
        this.smoke.emit(at, spec.vx * carry + random() * 3 - 1.5, 1.2 + 3 * random(), spec.vz * carry + random() * 3 - 1.5,
          now, random() * ticks * STEP, spec.vx, spec.vz, ...colour.map(c => c * .42), -(.03 + .05 * random()));
      }
    }
  }
  dispose() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
  }
}
