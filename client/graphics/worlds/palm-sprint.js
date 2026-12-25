import { sea, floating } from './coast.js';
import { resortForms } from './resort.js';
import { boatForms } from './boats.js';
import { sign } from './signs.js';

const half = Math.PI, quarter = half / 2;
const ivory = '#f6ecd6', peach = '#f3bd9c', mint = '#bcdccb', rose = '#eda9a4', sky = '#b9d0dc', lemon = '#f2dc9d', navy = '#1d3c52';
const depths = { lido: 14, marlin: 14, breaker: 15 };

// Paved ground on a sea wall. Everything built beside the banks stands on one.
function terrace(b, x, z, w, d, top, yaw = 0) {
  b.site(x, 0, z, yaw);
  const foot = sea - 3;
  b.box('#cdbb99', 0, (top - .3 + foot) / 2, 0, w, top - .3 - foot, d, 'concrete');
  b.box('#dfd0b2', 0, top - .16, 0, w + .5, .32, d + .5, 'paving');
  b.box('#8f866f', 0, sea + .5, 0, w + .9, 2.4, d + .9, 'stone');
  (b.shores ??= []).push({ x, z, w: w + 1, d: d + 1, yaw });
  // Rubble breaks the waves at the foot of the wall.
  const c = Math.cos(yaw), s = Math.sin(yaw), around = 2 * (w + d);
  for (let t = 0; t < around; t += 4.6 + 2 * b.random()) {
    const [u, v] = t < w ? [t - w / 2, d / 2] : t < w + d ? [w / 2, d / 2 - (t - w)] : t < 2 * w + d ? [w / 2 - (t - w - d), -d / 2] : [-w / 2, -d / 2 + (t - 2 * w - d)];
    const px = x + 1.04 * u * c + 1.04 * v * s, pz = z - 1.04 * u * s + 1.04 * v * c, size = 3 + 4.5 * b.random();
    if (b.ground(px, pz) > sea + 1 || !b.clear(px, pz, size + 2)) continue;
    b.site(px, sea + size * .1, pz, b.random() * 6.28);
    b.detail(() => b.shape('boulder' + Math.floor(b.random() * 4), '#a08f7c', 0, 0, 0, size * 1.2, size * .8, size, 0, .2, .1, 'stone'), 190);
  }
}

function hotel(b, kind, x, y, z, yaw, stucco, name, ink = '#ffe9c9', paper = '#1b3743') {
  b.site(x, y, z, yaw);
  b.levels(150, () => b.shape(kind, stucco, 0, 0, 0), () => b.shape(kind + '-far', stucco, 0, 0, 0));
  if (!name) return;
  const front = depths[kind] / 2;
  if (kind === 'lido') {
    b.box(paper, 0, 4.05, front + 3.6, 8.4, 1.26, .16);
    sign(b, name, ink, paper, 0, 4.05, front + 3.7, 8.2, 1.1);
  } else if (kind === 'marlin') {
    // Blade sign on the stair tower, legible along the road.
    b.box(paper, -13.1, 13.4, front + 2.6, .34, 11.4, 2.3);
    for (const side of [-1, 1]) sign(b, name, ink, paper, -13.1 + side * .19, 13.4, front + 2.6, 2.0, 11, side * quarter);
  } else {
    b.box(paper, 0, 38.6, 3.2, 12.4, 2.3, .2);
    sign(b, name, ink, paper, 0, 38.6, 3.32, 12, 2);
  }
}

function palm(b, x, y, z, height = 8 + 5 * b.random()) {
  b.plant('palm', x, y, z, height, { variants: 2 });
}

// Planters with palms, benches and globe lamps every twelve metres along z.
function promenade(b, x, z, length, y, yaw = 0) {
  for (let t = -length / 2 + 6; t < length / 2 - 3; t += 12) {
    b.site(x, y, z + t, yaw);
    b.detail(() => b.shape('furniture', ivory, 0, 0, 0), 150);
    b.lamp('#ffd9a0', -2.5, 4, 3.6, 7, 15);
    palm(b, x, y + .4, z + t);
  }
}

function seafront(b, x, z, length, y, yaw = 0) {
  for (let t = -length / 2 + 6; t < length / 2; t += 12) {
    b.site(x, y, z + t, yaw);
    b.shape('seafront', ivory, 0, 0, 0);
  }
  promenade(b, x, z, length, y, yaw);
}

function town(b) {
  terrace(b, -139.5, -92.5, 38, 136, -.3);
  promenade(b, -154.4, -92.5, 136, -.3);
  hotel(b, 'lido', -138, -.3, -146.5, -quarter, mint, 'AZURO');
  hotel(b, 'marlin', -138, -.3, -119.5, -quarter, ivory, 'CORALINA', '#ffd7e6', '#a83b5a');
  hotel(b, 'lido', -138, -.3, -92.5, -quarter, peach, 'SOLANA', '#fff2cf', '#b4552f');
  hotel(b, 'marlin', -138, -.3, -65.5, -quarter, sky, 'TIDEWAY', '#d8fbff', '#1c6272');
  hotel(b, 'lido', -138, -.3, -38.5, -quarter, lemon, 'PELICAN');

  terrace(b, -246, -10, 36, 142, -.45);
  promenade(b, -232.6, -10, 142, -.45, half);
  hotel(b, 'breaker', -250, -.45, -63, quarter, ivory, 'MIRADOR');
  hotel(b, 'lido', -250, -.45, -36, quarter, rose, 'BELMAR', '#fff2cf', '#8d3447');
  hotel(b, 'marlin', -250, -.45, -9, quarter, mint, 'LAGUNA', '#eafff4', '#1f6b5b');
  hotel(b, 'breaker', -250, -.45, 19.5, quarter, peach, 'ATLANTA BAY');
  hotel(b, 'lido', -250, -.45, 46.5, quarter, ivory, 'CORSO');

  terrace(b, -199, -69, 32, 31, -.3);
  hotel(b, 'marlin', -197, -.3, -69, quarter, rose, 'FLAMENCO', '#ffe1ec', '#99324f');

  terrace(b, -158, 115, 66, 28, -.2);
  hotel(b, 'marlin', -175, -.2, 115, half, lemon, 'PARADISO', '#fff2cf', '#b4552f');
  hotel(b, 'lido', -140, -.2, 115, half, sky, 'SEABREEZE');

  terrace(b, -110, -244, 66, 32, -.3);
  hotel(b, 'breaker', -126, -.3, -246, 0, sky, 'HORIZON');
  hotel(b, 'lido', -96, -.3, -246, 0, peach, 'RIVIERA');
  for (let x = -140; x < -78; x += 9) palm(b, x, -.3, -230.5);

  terrace(b, -14, -218, 62, 30, -.3, -.5);
  hotel(b, 'marlin', -28.5, -.3, -227, -.5, ivory, 'LUMIERE', '#ffd7e6', '#a83b5a');
  hotel(b, 'breaker', -1, -.3, -212, -.5, mint, 'OCEANO');

  // Villas step down towards the sea behind the return leg.
  terrace(b, 133.5, -177, 106, 25, 2.4);
  for (const [i, wall] of [ivory, peach, lemon, rose].entries()) {
    const x = 96 + i * 25;
    b.site(x, 2.4, -178, 0);
    b.shape('villa', wall, 0, 1, 0);
    palm(b, x + 11.8, 2.3, -169);
    palm(b, x - 7, 2.3, -186.5, 9);
  }
}

function beach(b, x, z, yaw, count, seed = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), y = sea + 1.55;
  b.site(x, y, z, yaw);
  b.shape('strand', ivory, 0, 0, 0);
  for (const [u, v, w, d] of [[0, -4, 62, 26], [-31, -5, 14, 18], [31, -5, 14, 18]])
    (b.shores ??= []).push({ x: x + u * c + v * s, z: z - u * s + v * c, w, d, yaw });
  const height = v => .85 - 2.2 * Math.max(0, (v + 6) / 22);
  b.shape('lifeguard', seed ? '#7cc4bd' : '#f0c25a', seed ? -14 : 16, .1, 2.6);
  for (let i = 0; i < count; i++) {
    const u = -31 + (i % 8) * 8.6 + b.random() * 2.4, v = -3 + Math.floor(i / 8) * 6 + b.random() * 1.6;
    if (Math.abs(u - (seed ? -14 : 16)) < 5) continue;
    b.detail(() => b.shape('parasol', ['#e0604a', '#2c9aa0', '#efb23f', '#3f6fa3'][(i * 7 + seed) % 4], u, height(v), v, 1, 1, 1, (b.random() - .5) * .5));
  }
  for (let i = 0; i < 9; i++) {
    const u = -34 + i * 8.5 + b.random() * 3, v = -9 + b.random() * 2.5;
    palm(b, x + u * c + v * s, y + 1.2, z - u * s + v * c);
  }
}

function avenue(b) {
  for (const side of [-1, 1]) for (let i = 0; i < 12; i++) {
    const x = -57 + i * 13.65, y = x < -36 ? 3 : 6;
    b.site(x, y, 204 + side * 11.5, side > 0 ? 0 : half);
    b.levels(75, () => b.shape('walkway', ivory, 0, 0, 0), () => b.shape('walkway-far', ivory, 0, 0, 0));
    b.detail(() => b.shape('lantern', ['#e0604a', '#2c9aa0', '#efb23f'][i % 3], 5.6, 0, 1.2, 1, 1, 1, quarter));
    b.lamp('#ffd9a0', 5.6, 5.3, 1.2, 8, 16);
    // Leave the approach to the sector board open on the left walkway.
    if (side > 0 || x < -8 || x > 20) palm(b, x, y + .5, 204 + side * 11.5, 9 + 4 * b.random());
  }
  seafront(b, -83, 136, 72, 2.4);
  seafront(b, 58, -66, 60, 2.2, half);
}

function cliffs(b) {
  // Scanned rock faces towards the road, boulders close the gaps and the foot.
  for (const [i, [x, z, h, w]] of [[198, 56, 26, 26], [199, 38, 37, 34], [202, 11, 45, 38], [198, -18, 36, 34], [201, -46, 48, 38], [197, -74, 39, 34], [185, -98, 30, 26]].entries()) {
    b.site(x, h / 2 - 7, z, quarter + (i % 2 ? .12 : -.10));
    b.shape(i % 2 ? 'crag1' : 'crag0', '#b9977a', 0, 0, 0, w * 1.16, h, 19, 0, 0, 0, 'stone');
    b.site(x - 19, h * .42 - 9, z + 5, -quarter + (i % 2 ? .2 : -.15));
    b.shape(i % 2 ? 'crag0' : 'crag1', '#ad8d72', 0, 0, 0, w * 1.2, h * .9, 17, 0, 0, 0, 'stone');
    b.site(0, 0, 0);
    b.shape('boulder' + i % 4, '#ad8d72', x - 9, h * .42 - 11, z, 23, h * .98, w * 1.02, i * 1.3, 0, 0, 'stone');
    for (const k of [-1, 0, 1]) b.shape('boulder' + (i + k + 5) % 4, '#b08f74', x + 6 + 2 * b.random(), 1.6, z + k * 11, 10, 9 + 5 * b.random(), 12, i + k, 0, .1, 'stone');
    for (let k = 0; k < 4; k++) palm(b, x - 7 - 4 * b.random(), h * .84 - 11, z + (k - 1.5) * 5, 7 + 5 * b.random());
    for (let k = 0; k < 5; k++) b.plant('bush', x - 6 - 6 * b.random(), h * .80 - 11, z + (k - 2) * 4.4, 2 + 1.4 * b.random(), { variants: 4 });
  }
  // Both ends of the ridge.
  for (const [x, z, h, w, yaw] of [[190, 69, 29, 30, .05], [172, 58, 22, 22, -.7], [176, -105, 27, 25, half - .2]]) {
    b.site(x, h / 2 - 8, z, yaw);
    b.shape('crag1', '#b9977a', 0, 0, 0, w, h, 13, 0, 0, 0, 'stone');
  }
  // Low outcrops leave the outside of the bend open to the bay.
  for (let i = 0; i < 34; i++) {
    const size = 5 + 15 * b.random() ** 1.6, x = 262 + b.random() * 26, z = 92 - b.random() * 262;
    b.site(x, sea + size * .12, z, b.random() * 6.28);
    b.shape('boulder' + i % 4, '#a98a70', 0, 0, 0, size * 1.3, size * .8, size, 0, .1, .1, 'stone');
  }
  for (const [x, z, h] of [[296, 34, 30], [306, 14, 19], [287, -96, 24], [150, -243, 13], [198, -226, 12]]) {
    b.site(x, sea + h * .36, z, h);
    b.shape('boulder' + h % 4, '#ad8d72', 0, 0, 0, h * .9, h, h * .8, 0, 0, 0, 'stone');
    b.shape('boulder' + (h + 1) % 4, '#a98a70', h * .5, -h * .28, h * .2, h * .7, h * .5, h * .7, 1, 0, 0, 'stone');
    for (let k = 0; k < 3; k++) b.plant('bush', x + k * 2 - 2, sea + h * .82, z + k - 1, 2.6, { variants: 4 });
  }
  b.site(180, sea + 4.6, -214, .3);
  b.shape('lighthouse', ivory, 0, 0, 0);
  b.site(0, 0, 0);
  for (let i = 0; i < 12; i++) {
    const a = i * .523, r = 6 + 3 * (i % 2);
    b.shape('boulder' + i % 4, '#a98a70', 179 + Math.sin(a) * r, sea + .6, -213 + Math.cos(a) * r, 11, 9, 9, a * 3, 0, 0, 'stone');
  }
}

function boat(b, kind, x, z, yaw, paint, scale = 1) {
  b.site(x, sea - .12, z, yaw);
  const draw = () => floating(b, x + z, () => b.shape(kind, paint, 0, 0, 0, scale, scale, scale), kind === 'yacht' ? .6 : 1);
  if (kind === 'yacht') draw(); else b.detail(draw, 190);
}

function harbour(b) {
  const paints = ['#f6f4ec', navy, '#f6f4ec', '#8f2f2b', '#f6f4ec', '#2d6d74'];
  for (const [x, from, count, sides] of [[-12, -167, 12, [-1, 1]], [-106, -160, 7, [1]], [16, -80, 5, [1]]]) for (let i = 0; i < count; i++) {
    const z = from + i * 12;
    b.site(x, sea, z, 0);
    b.shape('jetty', ivory, 0, 0, 0);
    if (i % 2) continue;
    for (const side of sides) {
      b.shape('jetty', ivory, side * 7.4, 0, 0, 1, 1, 1, quarter);
      if (x === -12 && side > 0 && i < 7) continue;
      for (const k of [1, 2]) {
        const kind = (i + k + side) % 4 ? 'sloop' : 'runabout';
        boat(b, kind, x + side * 7.9, z + k * 4.1 - .4, side * quarter, paints[(i + k * 2 + side + 1) % 6], kind === 'sloop' ? .95 + .1 * b.random() : 1);
      }
    }
  }
  for (const [i, z] of [-161, -137, -113].entries()) boat(b, 'yacht', 7.2, z, quarter, ['#f6f4ec', navy, '#f6f4ec'][i], 1);
  boat(b, 'yacht', -33, 46, .74, '#f6f4ec', 1.15);
  boat(b, 'yacht', 22, 122, 2.3, navy, 1.1);
  boat(b, 'yacht', -290, -120, .5, '#f6f4ec', 1.2);
  for (const [i, [x, z]] of [[-44, 92], [8, 64], [58, 112], [40, 34], [150, 20], [128, -40], [-120, 30], [-10, 262], [86, 268], [270, 170]].entries())
    boat(b, 'sloop', x, z, i * 1.7, paints[i % 6], 1.15);
}

// Towers on the far shore, a low front row before them.
function skyline(b) {
  for (const [from, to, count, tall] of [[[-60, -640], [330, -470], 20, 1], [[610, -330], [735, 30], 11, .7], [[-740, 180], [-735, -80], 10, .8], [[-250, 610], [60, 625], 13, .75]]) {
    const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]) + quarter;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1), out = [Math.sin(yaw), Math.cos(yaw)];
      const place = back => [from[0] + (to[0] - from[0]) * t + out[0] * back, from[1] + (to[1] - from[1]) * t + out[1] * back];
      let [x, z] = place(-30 - 34 * b.random());
      b.site(x, -7, z, yaw + .3 * (b.random() - .5));
      const h = tall * (.45 + .75 * b.random() * (1 - (2 * t - 1) ** 2) + .15 * b.random());
      b.shape(i % 3 ? 'highrise0' : 'highrise1', ['#7f9dab', ivory, '#c8b7a4', '#8fa6a8'][i % 4], 0, 0, 0, 1 + .3 * b.random(), h, 1.1);
      if (i % 4 === 1) continue;
      [x, z] = place(8 + 8 * b.random());
      b.site(x, -8, z, yaw + half * (Math.hypot(x + out[0], z + out[1]) > Math.hypot(x, z)));
      b.shape(['lido-far', 'marlin-far', 'breaker-far'][i % 3], [ivory, peach, mint, rose, lemon][i % 5], 0, 0, 0, 1.1, 1.1, 1.1);
    }
  }
}

function greenery(b) {
  for (let i = 0; i < 620; i++) {
    const x = b.random() * 560 - 280, z = b.random() * 530 - 270, y = b.ground(x, z);
    if (y < sea + 2.4 || !b.clear(x, z, 2.4) || b.shores.some(s => !s.yaw && Math.abs(x - s.x) < s.w / 2 + 1 && Math.abs(z - s.z) < s.d / 2 + 1)) continue;
    if (i % 5) b.plant('bush', x, y - .05, z, .7 + 1.1 * b.random(), { variants: 4 });
    else if (b.clear(x, z, 7)) palm(b, x, y - .1, z, 7 + 6 * b.random());
  }
}

export function palmSprint(b) {
  resortForms(b, ['lido', 'marlin', 'breaker', 'villa', 'seafront', 'furniture', 'parasol', 'walkway', 'walkway-far', 'lantern', 'strand',
    'lifeguard', 'lighthouse', 'highrise0', 'highrise1', 'lido-far', 'marlin-far', 'breaker-far']);
  boatForms(b, ['yacht', 'sloop', 'runabout', 'jetty']);
  skyline(b);
  town(b);
  avenue(b);
  beach(b, -148, 47, half, 18);
  cliffs(b);
  harbour(b);
  greenery(b);
}
