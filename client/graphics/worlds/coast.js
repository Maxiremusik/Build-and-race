import * as T from 'three';
import { COAST_WATER_Y } from '../../../shared/course-terrain.js';

export const sea = COAST_WATER_Y;

// A continuous keel and flared bow. A hull is one instance regardless of the
// number of decks, and the same profile serves the freighter and the yachts.
export function hullGeometry(p) {
  if (p.geometries.has('hull')) return;
  const positions = [], indices = [];
  const outline = [[-.44, -.5], [-.5, -.38], [-.50, .19], [-.38, .33], [-.18, .45],
    [0, .5], [.18, .45], [.38, .33], [.5, .19], [.5, -.38], [.44, -.5]];
  const n = outline.length;
  for (const [y, width, length] of [[-.55, .64, .87], [0, .86, .94], [.5, 1, 1]]) {
    for (const [x, z] of outline)
      positions.push(x * width, y + (y === .5 ? Math.max(0, z) ** 2 * .8 : 0), z * length);
  }
  for (let i = 0; i < n; i++) {
    for (const row of [0, n]) {
      const a = row + i, c = row + (i + 1) % n;
      indices.push(a, c, c + n, a, c + n, a + n);
    }
    if (i > 0 && i < n - 1) indices.push(2 * n, 2 * n + i, 2 * n + i + 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  p.geometries.set('hull', geo);
}

export function floating(b, phase, draw, swell = 1) {
  b.moving((node, time) => {
    const wave = time * 1.32 + phase;
    node.position.y = Math.sin(wave) * .14 * swell;
    node.rotation.x = Math.cos(wave * .83) * .021 * swell;
    node.rotation.z = Math.sin(wave * .71) * .038 * swell;
  }, draw);
}

export function hills(b, color, shade) {
  for (let i = 0; i < 38; i++) {
    const angle = i * 2.4, r = 665 + b.random() * 140;
    b.site(Math.sin(angle) * r, sea - 9, Math.cos(angle) * r, angle);
    b.shape('rock', i % 3 ? color : shade, 0, 0, 0,
      170 + b.random() * 160, 88 + b.random() * 92, 160, b.random(), .04, .19, 'stone');
  }
}
