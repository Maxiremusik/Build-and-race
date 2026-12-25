import { sea } from './coast.js';

// Built ground on a sea wall. Everything that stands beside the banks needs
// one. The sea learns about it too, so that surf breaks along the wall. Less
// `rubble` means fewer and larger rocks, `seen` is their range in metres.
export function quay(b, x, z, w, d, top, yaw = 0, { wall = '#cdbb99', floor = '#dfd0b2', foot = '#8f866f', rock = '#a08f7c', finish = 'paving', rubble = 1, seen = 190 } = {}) {
  b.site(x, 0, z, yaw);
  const base = sea - 3;
  b.box(wall, 0, (top - .3 + base) / 2, 0, w, top - .3 - base, d, 'concrete');
  b.box(floor, 0, top - .16, 0, w + .5, .32, d + .5, finish);
  b.box(foot, 0, sea + .5, 0, w + .9, 2.4, d + .9, 'stone');
  (b.shores ??= []).push({ x, z, w: w + 1, d: d + 1, yaw });
  if (!rubble) return;
  // Rubble breaks the waves at the foot of the wall.
  const c = Math.cos(yaw), s = Math.sin(yaw), around = 2 * (w + d);
  for (let t = 0; t < around; t += (4.6 + 2 * b.random()) / rubble) {
    const [u, v] = t < w ? [t - w / 2, d / 2] : t < w + d ? [w / 2, d / 2 - (t - w)] : t < 2 * w + d ? [w / 2 - (t - w - d), -d / 2] : [-w / 2, -d / 2 + (t - 2 * w - d)];
    const px = x + 1.04 * u * c + 1.04 * v * s, pz = z - 1.04 * u * s + 1.04 * v * c, size = (3 + 4.5 * b.random()) / Math.sqrt(rubble);
    if (b.ground(px, pz) > sea + 1 || !b.clear(px, pz, size + 2)) continue;
    b.site(px, sea + size * .1, pz, b.random() * 6.28);
    b.detail(() => b.shape('boulder' + Math.floor(b.random() * 4), rock, 0, 0, 0, size * 1.2, size * .8, size, 0, .2, .1, 'stone'), b.p.store?.light ? seen * .6 : seen);
  }
}
