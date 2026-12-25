import * as T from 'three';
import { airUniforms } from './atmosphere.js';
import { railScrape, STEP } from '../../shared/physics.js';
import { driftStrength } from './tyre-marks.js';
import { randomSource } from './primitives.js';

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
      uniform float phase, amount;
      varying float alpha;
      void main() {
        float side = (gl_VertexID / 3) % 2 == 0 ? -1. : 1.;
        int vertex = gl_VertexID % 3;
        float age = fract(position.y + phase * (.82 + .36 * position.z));
        float head = .62 + age * age * .65;
        float r = vertex == 0 ? head - (.06 + .22 * position.z) * amount : head;
        vec2 p = vec2(side, position.x) * r;
        p.y += .13 + (vertex == 2 ? .004 + .005 * position.z : 0.);
        gl_Position = vec4(p, 0., 1.);
        alpha = vertex == 0 ? 0. : .45 * amount * smoothstep(.62, .88, head);
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying float alpha;
      void main() {
        gl_FragColor = vec4(.83, .94, 1., alpha);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(geometry, material);
}

// World-space particles stay behind on a bend. Only the birth records change
// on the CPU. Each pool has a fixed draw and memory budget for the whole field.
class ParticlePool {
  constructor(sparks) {
    this.vertices = sparks ? 2 : 1;
    this.capacity = sparks ? 256 : 160;
    const count = this.capacity * this.vertices;
    const geometry = new T.BufferGeometry();
    this.origin = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
    this.motion = new T.BufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', this.origin);
    geometry.setAttribute('motion', this.motion);
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      defines: sparks ? { SPARK: 1 } : {},
      uniforms: { ...airUniforms(), now: { value: 0 }, height: { value: 0 } },
      vertexShader: `
        uniform float now, height;
        attribute vec4 motion;
        varying vec4 tint;
        void main() {
          float age = max(0., now - motion.w);
          #ifdef SPARK
            float tip = float(gl_VertexID % 2);
            float t = age + tip * .035;
            vec3 p = position + motion.xyz * t;
            p.y -= 9. * t * t;
            tint = vec4(1., .08 + .62 * tip, .09 * tip, (.62 + .38 * tip) * (1. - smoothstep(.06, .31, age)));
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
          #else
            vec3 p = position + motion.xyz * age;
            vec4 eye = viewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * eye;
            gl_PointSize = clamp(height * (.44 + age * 3.3) / max(1., -eye.z), 1., 210.);
            float fade = (1. - smoothstep(.06, .66, age)) * smoothstep(1.3, 3.1, -eye.z);
            tint = vec4(.71, .74, .77, .39 * fade);
          #endif
          if (tint.a <= 0.) gl_Position = vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        varying vec4 tint;
        void main() {
          gl_FragColor = tint;
          #ifndef SPARK
            vec2 d = gl_PointCoord - .5;
            float r = length(d) + .028 * sin(21. * d.x) * cos(14. * d.y);
            gl_FragColor.a *= 1. - smoothstep(.04, .5, r);
          #endif
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = sparks ? new T.LineSegments(geometry, material) : new T.Points(geometry, material);
    this.clear();
  }
  clear() {
    this.count = this.next = 0;
    this.mesh.visible = false;
  }
  emit(p, vx, vy, vz, now, age, dx, dz) {
    // Spread births over the distance travelled since the last rendered frame.
    for (let i = 0; i < this.vertices; i++) {
      const index = this.next * this.vertices + i;
      this.origin.setXYZ(index, p.x - dx * age, p.y + .09, p.z - dz * age);
      this.motion.setXYZW(index, vx, vy, vz, now - age);
    }
    this.next = (this.next + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
    this.last = now;
  }
  update(now, height) {
    if (now - this.last > .66) this.clear();
    if (!this.count) return;
    this.mesh.visible = true;
    this.mesh.geometry.setDrawRange(0, this.count * this.vertices);
    if (this.last === now) this.motion.needsUpdate = this.origin.needsUpdate = true;
    this.mesh.material.uniforms.now.value = now;
    this.mesh.material.uniforms.height.value = height;
  }
}

export class MotionEffects {
  constructor(scene) {
    this.random = randomSource(2381);
    this.lines = speedLines(this.random);
    this.smoke = new ParticlePool(false);
    this.sparks = new ParticlePool(true);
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
      const slip = driftStrength(spec);
      if (!slip || spec.onTerrain) continue;
      const dry = view.sheltered && spec === target ? 1 : 1 - view.conditions.wet;
      // These anchors are already checked against the rear wheel mask, road
      // height and surface type when the tyre ribbons are drawn.
      for (const patch of rearPatches ?? []) {
        if (!patch) continue;
        const count = Math.floor(random() + density * ticks * dry * slip * 1.65);
        for (let i = 0; i < count; i++) {
          const carry = random() * .28;
          this.smoke.emit(patch, spec.vx * carry + random() * 2 - 1, 1 + random() * 2.2,
            spec.vz * carry + random() * 2 - 1, now, random() * ticks * STEP, spec.vx, spec.vz);
        }
      }
    }
    this.tick = tick;
    const height = view.renderer.domElement.height;
    this.smoke.update(now, height);
    this.sparks.update(now, height);
  }
  dispose() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
  }
}
