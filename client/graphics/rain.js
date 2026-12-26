import * as T from 'three';
import { airUniforms } from './atmosphere.js';
import { CELL, GRID_LIMIT, LEVEL } from '../../shared/tiles.js';
import { randomSource } from './primitives.js';
import { weatherNoise } from './weather.js';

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
      },
      vertexShader: `
        #include <common>
        uniform sampler2D roofs;
        uniform float time, amount;
        varying vec4 drop;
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
          float alpha = amount * fade * mix(.045, .34, tip);
          if (roof > 0. && p.y < roof + .5 && all(equal(tile, clamp(tile, 0., ${side - 1}.)))) alpha = 0.;
          // Drops mirror the sky, and more of it against the sun.
          float towards = max(0., dot(normalize(delta), sunRay.xyz));
          drop = vec4(skyLight[2] * .42 + hazeGlow.rgb * pow(towards, 6.) * .5 + .012, alpha);
          p += velocity * tip * (.009 + .012 * position.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        varying vec4 drop;
        void main() {
          gl_FragColor = drop;
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new T.LineSegments(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  update(tiles, detail, time, rain) {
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

// Water thrown up by the rear tyres, in the frame of the car: heavy drops in a
// short arc and a veil of mist that hangs behind for longer. A fixed set of
// seeds drives the entire effect; no particle objects are allocated per frame.
export function makeSpray(p, wheels) {
  const rng = randomSource(91827);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(Float32Array.from({ length: 260 * 3 }, rng), 3));
  const { x, z } = wheels[0].knuckle.position;
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...airUniforms(),
      grain: { value: weatherNoise(p) },
      rear: { value: new T.Vector2(Math.abs(x), z) },
      contact: { value: new T.Vector2() },
      time: { value: 0 },
      speed: { value: 0 },
      height: { value: 0 },
    },
    vertexShader: `
      #include <common>
      uniform vec2 rear, contact;
      uniform float time, speed, height;
      varying vec4 tint;
      varying vec4 turn;
      varying float road;
      void main() {
        bool left = gl_VertexID % 2 == 0, mist = gl_VertexID % 5 < 3;
        float side = left ? -1. : 1., pace = mist ? 1.9 + .8 * position.z : 2.8 + position.z;
        float turnOver = position.x + time * pace, age = fract(turnOver), t = age / pace;
        // Another path on every pass, so no drop is seen to repeat itself.
        vec3 seed = fract(position + floor(turnOver) * vec3(.618, .414, .732));
        vec3 p = vec3(side * rear.x, .085, rear.y - .19);
        if (mist) {
          p.x += side * (seed.y - .35) * (.35 + t * 3.4);
          p.y += .06 + t * (1.2 + 1.7 * seed.z);
          // The wake pulls the mist along before it is left behind.
          p.z -= speed * t * (.22 + .9 * t) * (.8 + .4 * seed.y);
        } else {
          p.x += side * (seed.y - .37) * (t * 3.7 + .17);
          p.y += t * (1.4 + seed.z * 3.4 - 4.9 * t);
          p.z -= t * speed * (.42 + .3 * seed.y);
        }
        vec4 source = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * source;
        float wide = mist ? .40 + age * 1.8 : .012 + .030 * seed.z * seed.z;
        gl_PointSize = clamp(height * projectionMatrix[1][1] * .5 * wide / max(1., -source.z), 1., 240.);
        road = -p.y / wide;
        float force = left ? contact.x : contact.y;
        tint.a = force * (mist ? .155 * (1. - age) * smoothstep(0., .06, age) * smoothstep(1.8, 5., -source.z)
          : .55 * (1. - age) * smoothstep(1.2, 3., -source.z));
        tint.rgb = (skyLight[2] * .27 + (skyLight[0] + skyLight[1] + skyLight[4] + skyLight[5]) * .03) * (mist ? 1. : 1.35);
        turn = vec4(cos(seed.x * 6.28), sin(seed.x * 6.28), seed.y, mist ? 0. : 1.);
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform sampler2D grain;
      varying vec4 tint;
      varying vec4 turn;
      varying float road;
      void main() {
        vec2 d = gl_PointCoord - .5;
        float r = length(d) * 2., alpha = tint.a;
        if (turn.w > .5) alpha *= 1. - smoothstep(.3, 1., r);
        else {
          float n = texture2D(grain, mat2(turn.x, turn.y, -turn.y, turn.x) * d * .22 + turn.z).r;
          alpha *= smoothstep(1., .1, r + (n - .5) * .9) * smoothstep(road - .04, road + .3, -d.y);
        }
        gl_FragColor = vec4(tint.rgb, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const spray = new T.Points(geometry, material);
  spray.frustumCulled = false;
  spray.visible = false;
  spray.renderOrder = 2;
  spray.userData.ownsMat = spray.userData.ownsGeo = true;
  return spray;
}
