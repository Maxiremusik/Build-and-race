// A fixed pool of road decals for all drivers. Physics and the network never need
// to track the decals themselves; every view draws them from the car's contacts.
import * as T from 'three';
import { airUniforms } from './atmosphere.js';
import { sampleSurface, STEP, wheelFootprint } from '../../shared/physics.js';

const LIFETIME = 24;
const HALF_WIDTH = 0.145;
const ROAD_LIFT = 0.024;
const clamp01 = (n) => Math.max(0, Math.min(1, n));

export function driftStrength(car) {
  if (!car.grounded || !((car.wheelMask ?? 15) & 5) || car.ghost || car.finished ||
      !(car.speed > 3.2) || !Number.isFinite(car.vx) || !Number.isFinite(car.vz)) return 0;
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw);
  const forward = car.vx * sin + car.vz * cos;
  const across = car.vx * cos - car.vz * sin;
  // The car center already moves sideways in an ordinary rolling turn. Only
  // the excess across the rear contact patch should register as scrubbing.
  const rearSlip = Math.abs(
    across - forward * 0.5 * Math.tan(car.steerAngle || 0),
  );
  return clamp01((rearSlip - Math.max(1.8, car.speed * 0.085)) / 4);
}

function tyreStress(car) {
  if (!car.grounded || car.ghost || car.finished || car.speed < 3.2) return 0;
  const braking = car.handbraking ? 0.88 : car.hardBraking ? 0.56 : 0;
  return Math.max(driftStrength(car), braking) * clamp01((car.speed - 3.2) / 3.5);
}

function contact(world, x, y, z, dx, dz, strength, tick) {
  const road = sampleSurface(world, x, z, y + 0.36, tick);
  if (!road || Math.abs(road.y - y) > 0.36) return null;
  // These surfaces slide, disappear, or have too little grip to deposit rubber.
  const type = road.tile.type;
  if (type === 'trapdoor' || type === 'conveyor' || type === 'ice') return null;
  return {
    x,
    y: road.y,
    z,
    dx,
    dz,
    dy: dx * road.sx + dz * road.sz,
    strength: strength * (type === 'gravel' ? 0.63 : 1),
    tick,
  };
}

export class TyreMarks {
  constructor(capacity = 3072) {
    this.capacity = capacity;
    this.anchors = new Map();
    const vertices = capacity * 4;
    this.positions = new T.BufferAttribute(
      new Float32Array(vertices * 3),
      3,
    ).setUsage(T.DynamicDrawUsage);
    this.ink = new T.BufferAttribute(
      new Float32Array(vertices * 2),
      2,
    ).setUsage(T.DynamicDrawUsage);
    const cross = new Float32Array(vertices);
    const indices = new Uint16Array(capacity * 6);
    for (let i = 0; i < capacity; i++) {
      const v = i * 4;
      cross[v + 1] = cross[v + 3] = 1;
      indices.set([v, v + 2, v + 1, v + 2, v + 3, v + 1], i * 6);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('imprint', this.ink);
    geometry.setAttribute('across', new T.BufferAttribute(cross, 1));
    geometry.setIndex(new T.BufferAttribute(indices, 1));
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: { ...airUniforms(), now: { value: 0 } },
      vertexShader: `
        attribute vec2 imprint;
        attribute float across;
        uniform float now;
        varying float alpha;
        varying float widthFraction;
        void main() {
          alpha = imprint.x * (1. - smoothstep(12., 24., now - imprint.y));
          widthFraction = across;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        varying float alpha;
        varying float widthFraction;
        void main() {
          float edge = smoothstep(0., .15, min(widthFraction, 1. - widthFraction));
          float groove = abs(abs(widthFraction - .5) - .18);
          float tread = mix(.58, 1., smoothstep(.01, .055, groove));
          gl_FragColor = vec4(.007, .008, .009, alpha * edge * tread);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new T.Mesh(geometry, material);
    this.mesh.name = 'Reifenspuren';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.clear();
  }
  clear() {
    this.anchors.clear();
    this.next = this.count = 0;
    this.lastTick = this.lastMark = -Infinity;
    this.mesh.geometry.setDrawRange(0, 0);
    this.mesh.visible = false;
  }
  beginFrame(tick) {
    if (
      tick < this.lastTick - 6 ||
      ((tick - this.lastMark) * STEP > LIFETIME && this.count)
    )
      this.clear();
    this.lastTick = tick;
    this.mesh.material.uniforms.now.value = tick * STEP;
  }
  forget(id) {
    this.anchors.delete(id);
  }
  sampleCar(id, car, wheels, world, tick) {
    const strength = tyreStress(car);
    if (!world?.grid || !(strength > 0.03)) {
      this.forget(id);
      return;
    }
    let trail = this.anchors.get(id);
    if (
      !trail ||
      trail.reset !== car.resetTick ||
      trail.respawns !== car.respawns
    ) {
      trail = {
        reset: car.resetTick,
        respawns: car.respawns,
        rear: [null, null],
      };
      this.anchors.set(id, trail);
    }
    const dx = Math.cos(car.yaw) * HALF_WIDTH,
      dz = -Math.sin(car.yaw) * HALF_WIDTH;
    for (const { knuckle, front } of wheels) {
      if (front) continue;
      const side = Number(knuckle.position.x > 0);
      const mask = side ? 4 : 1;
      if ((car.wheelMask & mask) === 0) {
        trail.rear[side] = null;
        continue;
      }
      const p = wheelFootprint(car, knuckle.position.x, knuckle.position.z);
      const next = contact(world, p.x, p.y, p.z, dx, dz, strength, tick);
      const prev = trail.rear[side];
      if (prev && next) {
        const elapsed = tick - prev.tick;
        const dist = Math.hypot(next.x - prev.x, next.z - prev.z);
        if (elapsed >= 0 && elapsed < 14) {
          if (dist < 0.4) continue;
          if (dist <= Math.min(12, 1 + car.speed * STEP * (elapsed + 1) * 1.6))
            this.connect(world, prev, next, strength, tick);
        }
      }
      trail.rear[side] = next;
    }
    return trail.rear;
  }
  connect(world, from, to, strength, tick) {
    // At low frame rates a ribbon may cross a crest or a gap in one frame.
    // Subdivide the chord and recheck the road underneath every intermediate patch.
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 1.0);
    let previous = from;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const p =
        i === steps
          ? to
          : contact(
              world,
              from.x + t * (to.x - from.x),
              from.y + t * (to.y - from.y),
              from.z + t * (to.z - from.z),
              from.dx + t * (to.dx - from.dx),
              from.dz + t * (to.dz - from.dz),
              strength,
              tick,
            );
      if (p && previous) this.write(previous, p);
      previous = p;
    }
  }
  write(from, to) {
    const index = this.next * 4;
    for (let i = 0; i < 4; i++) {
      const p = i < 2 ? from : to,
        sign = (i % 2) * 2 - 1;
      this.positions.setXYZ(
        index + i,
        p.x + sign * p.dx,
        p.y + ROAD_LIFT + sign * p.dy,
        p.z + sign * p.dz,
      );
      this.ink.setXY(index + i, p.strength, p.tick * STEP);
    }
    this.positions.addUpdateRange(index * 3, 12);
    this.ink.addUpdateRange(index * 2, 8);
    this.positions.needsUpdate = this.ink.needsUpdate = true;
    this.next = (this.next + 1) % this.capacity;
    this.count = Math.min(this.capacity, this.count + 1);
    this.lastMark = to.tick;
    this.mesh.geometry.setDrawRange(0, this.count * 6);
    this.mesh.visible = true;
  }
  dispose() {
    this.clear();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
