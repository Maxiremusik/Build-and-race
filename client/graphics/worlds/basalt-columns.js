import * as T from 'three';
import { randomSource } from '../primitives.js';

// A stand of six-sided columns, cooled from one flow and broken at different
// heights. Unit cube. `rings` columns lie around the middle one, `drop` says
// how far the outer ones have crumbled.
export function columnGeometry(seed, rings, drop) {
  const random = randomSource(seed), position = [], shade = [], pitch = 1 / (2 * rings + 1.25);
  const push = (tone, ...points) => { for (const p of points) { position.push(...p); shade.push(tone(p)); } };
  for (let q = -rings; q <= rings; q++) for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) {
    const out = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) / rings;
    const x = (q + r / 2) * pitch, z = r * .866 * pitch, wide = pitch * (.50 + .07 * random());
    const top = .5 - out * out * drop * (.35 + .65 * random()) - .10 * random();
    const lean = (random() - .5) * .05, tilt = [(random() - .5) * .9, (random() - .5) * .9], tint = .72 + .28 * random();
    const corner = (i, y) => {
      const a = (i + .5) * Math.PI / 3 + .12 * Math.sin(q * 5 + r * 3), c = Math.cos(a) * wide, s = Math.sin(a) * wide;
      return [x + c + lean * (y + .5), y + (y > -.5 ? (c * tilt[0] + s * tilt[1]) * .35 : 0), z + s];
    };
    // The joints between the columns stay dark, the broken heads catch light.
    const side = p => tint * Math.min(1, .34 + .8 * Math.max(0, p[1] + .5) ** 1.5);
    for (let i = 0; i < 6; i++) {
      const a = corner(i, -.5), b = corner(i + 1, -.5), c = corner(i + 1, top), d = corner(i, top);
      push(side, a, d, c, a, c, b);
      if (i > 0 && i < 5) push(() => tint, corner(0, top), corner(i + 1, top), corner(i, top));
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('shade', new T.Float32BufferAttribute(shade, 1));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2);
  geometry.scale(1 / (max.x - min.x), 1 / (max.y - min.y), 1 / (max.z - min.z));
  geometry.computeVertexNormals();
  return geometry;
}
