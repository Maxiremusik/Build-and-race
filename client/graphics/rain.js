import * as T from 'three';
import { airUniforms } from './atmosphere.js';
import { CELL, GRID_LIMIT, LEVEL } from '../../shared/tiles.js';
import { randomSource } from './primitives.js';

const drops = { low: 900, medium: 3200, high: 7000 };
const side = GRID_LIMIT * 2 + 1;

// Keep the drops in world space, wrapping a small volume around the eye.
// A tile-sized height mask clips precipitation under tunnel roofs even when
// the chase camera and the car are on opposite sides of a portal.
export class Rain {
  constructor() {
    const rng = randomSource(6502);
    const points = new Float32Array(drops.high * 6);
    for (let i = 0; i < points.length; i += 6) {
      const x = rng(), y = rng(), z = rng();
      points.set([x, y, z, x, y, z], i);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(points, 3));
    this.roofs = new T.DataTexture(new Uint8Array(side * side), side, side, T.RedFormat);
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...airUniforms(),
        roofs: { value: this.roofs },
        time: { value: 0 },
        amount: { value: 0 },
        tint: { value: new T.Color() },
      },
      vertexShader: `
        uniform sampler2D roofs;
        uniform float time, amount;
        varying float alpha;
        void main() {
          vec3 span = vec3(36., 16., 36.);
          vec3 velocity = vec3(2.3, -14. - 7. * position.x, 1.2);
          vec3 delta = mod(position * span + velocity * time - cameraPosition, span) - span * .5;
          vec3 p = cameraPosition + delta;
          vec2 tile = floor(p.xz / ${CELL}. + .5) + ${GRID_LIMIT}.;
          float roof = texture2D(roofs, (tile + .5) / ${side}.).r * 255.;
          float dist = length(delta);
          float fade = smoothstep(2.4, 5., dist) * (1. - smoothstep(10., 18., dist));
          float tip = float(gl_VertexID % 2);
          alpha = amount * fade * mix(.045, .34, tip);
          if (roof > 0. && p.y < roof + .5 && all(equal(tile, clamp(tile, 0., ${side - 1}.)))) alpha = 0.;
          p += velocity * tip * (.009 + .012 * position.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        uniform vec3 tint;
        varying float alpha;
        void main() {
          gl_FragColor = vec4(tint, alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new T.LineSegments(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  update(tiles, detail, time, rain, sky) {
    if (this.tiles !== tiles) {
      const heights = this.roofs.image.data;
      heights.fill(0);
      for (const tile of tiles) {
        if (tile.type !== 'tunnel') continue;
        const i = (tile.z + GRID_LIMIT) * side + tile.x + GRID_LIMIT;
        heights[i] = Math.max(heights[i], tile.h * LEVEL + 4);
      }
      this.roofs.needsUpdate = true;
      this.tiles = tiles;
    }
    const uniforms = this.mesh.material.uniforms;
    uniforms.time.value = time;
    uniforms.amount.value = Math.sqrt(rain);
    uniforms.tint.value.copy(sky).addScalar(0.28);
    this.mesh.geometry.setDrawRange(0, 2 * Math.ceil(drops[detail] * Math.sqrt(rain)));
    this.mesh.visible = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.roofs.dispose();
  }
}

// A short ballistic plume in each rear tyre's local frame. A fixed set of
// seeds drives the entire effect; no particle objects are allocated per frame.
export function makeSpray(wheels) {
  const rng = randomSource(91827);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(Float32Array.from({ length: 112 * 3 }, rng), 3));
  const { x, z } = wheels[0].knuckle.position;
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...airUniforms(),
      rear: { value: new T.Vector2(Math.abs(x), z) },
      contact: { value: new T.Vector2() },
      time: { value: 0 },
      speed: { value: 0 },
      height: { value: 0 },
      tint: { value: new T.Color() },
    },
    vertexShader: `
      uniform vec2 rear, contact;
      uniform float time, speed, height;
      varying float alpha;
      void main() {
        bool left = gl_VertexID % 2 == 0;
        float side = left ? -1. : 1.;
        float age = fract(position.x + time * (2.8 + position.z));
        float t = age * .32;
        vec3 p = vec3(side * rear.x, .085, rear.y - .19);
        p.x += side * (position.y - .37) * (t * 3.7 + .17);
        p.y += t * (1.1 + position.z * 2.7 - 4.9 * t);
        p.z -= t * speed * (.6 + .3 * position.y);
        vec4 source = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * source;
        gl_PointSize = clamp(height * (.06 + age * .41) * (.45 + position.z) / max(1., -source.z), 1., 115.);
        alpha = (left ? contact.x : contact.y) * .15 * (1. - age) * smoothstep(2., 4., -source.z);
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying float alpha;
      uniform vec3 tint;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(tint, alpha * (1. - smoothstep(.035, .5, r)));
        #include <colorspace_fragment>
      }`,
  });
  const spray = new T.Points(geometry, material);
  spray.frustumCulled = false;
  spray.renderOrder = 2;
  spray.userData.ownsMat = spray.userData.ownsGeo = true;
  return spray;
}
