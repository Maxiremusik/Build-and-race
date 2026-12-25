import { sign } from './signs.js';
import { Vector3 } from 'three';
import { getCourse } from '../../../shared/courses.js';
import { aprons, cable, cityShapes, condenser, free, GROUND, lowerCity, Plots, roofClutter, sectorGates, skyline, squares, walkways, within } from './city-kit.js';
import { plumes } from './plumes.js';

const cyan = '#46e6ff', pink = '#ff4fa8', red = '#ff3b4e', amber = '#ffb347', jade = '#4dffb0', violet = '#9a6bff', white = '#fff1da';
// Upright name, name over the door, letters, board, how it shines, shop light.
const shops = [
  ['ラーメン', 'RAMEN YORU', '#ff4056', '#5a1020', 'tube', 0], ['スシ∝', 'SUSHI KAI', '#143a5c', '#e9fbff', 'box', 1],
  ['カラオケ', 'KARAOKE 88', '#ffffff', '#c81e6a', 'box', 3], ['ホテル☾', 'HOTEL TSUKI', '#4fe3ff', '#0d3146', 'tube', 1],
  ['タコヤキ', 'TAKO TAKO', '#b3170f', '#ffd23c', 'box', 0], ['カフェ☕', 'KISSA AKARI', '#ff9a4d', '#3c1d10', 'tube', 0],
  ['ゲーム♣', 'ARCADE ZERO', '#59ffb4', '#0f3a33', 'tube', 2], ['クスリ', 'KUSURI 24', '#ffffff', '#11895a', 'box', 1],
  ['ネオンバー', 'NEON BAR', '#ff5fc4', '#3a1046', 'tube', 3], ['ヤキトリ', 'TORI HACHI', '#fff2d8', '#b8301c', 'box', 0],
  ['マンガ★', 'MANGA NEKO', '#201430', '#ffe14d', 'box', 2], ['夜市', 'NACHTMARKT', '#ffb340', '#3b1a08', 'tube', 0],
  ['ネコ☻', 'NEKO CAFE', '#fff6ee', '#e2577c', 'box', 3], ['酒', 'SAKE KURA', '#ffcf70', '#14251d', 'tube', 0],
  ['ソバ♨', 'SOBA NINE', '#2b1a12', '#f6e6c4', 'box', 0], ['レコード♪', 'VINYL ROOM', '#a98bff', '#1d1440', 'tube', 2],
  ['茶', 'HOSHI TEA', '#f7ffe9', '#2f7a46', 'box', 1], ['ランドリー', 'WASCHSALON', '#0f3d63', '#c9f1ff', 'box', 2],
];
const plaster = ['#8d8479', '#6f7780', '#94867f', '#5f6a6c', '#a39a8c', '#7c6a64', '#656077', '#877d86'];
const glass = ['#3c5468', '#4a4f68', '#35505a', '#53506a'];

const pickOf = (b, list) => list[Math.floor(b.random() * list.length)];

// One house of a street front. The street lies towards +z, the wall stands at
// z 6.5 and the pavement runs from there to the kerb at 12.9.
function house(b, x, w, floors, shop, { lean, far }) {
  const [upright, name, ink, paper, kind, light] = shops[shop], rnd = b.random;
  const h = floors * 3.1, wall = plaster[Math.floor(rnd() * plaster.length)], style = Math.floor(rnd() * 4);
  const setback = floors > 6 && rnd() < .5 ? 2 : 0, lower = setback ? Math.floor(floors * .55) * 3.1 : h;
  const glow = kind === 'tube' ? ink : paper;
  b.style = style;
  b.box('#5c5a60', x, GROUND / 2 - .3, -1.2, w, -GROUND - .6, 15, 'flats');
  b.style = light;
  b.box('#4b464a', x, 2.25, -.45, w - .1, 4.5, 13.3, 'shop');
  b.style = style;
  b.box(wall, x, 4.6 + lower / 2, -.35, w - .12, lower, 13.7, 'flats');
  if (setback) {
    b.box(wall, x, 4.6 + (lower + h) / 2, -1.6, w - .5, h - lower, 11, 'flats');
    b.box('#4d5054', x, 5.0 + lower, 6.1, w - .3, .8, .22, 'concrete');
  }
  // An oriel gives the block a second plane.
  if (w > 7 && rnd() < .55) {
    const ow = w * (.3 + .12 * rnd()), ox = x + (rnd() - .5) * (w - ow) * .7, up = lower - (rnd() < .4 ? 3.1 : 0);
    b.style = 1 + Math.floor(rnd() * 3);
    b.box(wall, ox, 4.7 + up / 2, 6.7, ow, up, 1.5, 'flats');
  }
  const roof = 4.6 + h;
  b.box('#575a5e', x, roof + .35, setback ? -1.6 : -.35, w - (setback ? .3 : -.08), .9, setback ? 11.2 : 13.9, 'concrete');
  // Canopy and fascia mark the pavement level.
  sign(b, name, ink, paper, x, 5.32, 7.17, Math.min(w * .86, 7.6), 1.15, 0, false, { kind, power: kind === 'tube' ? 1.55 : .48 });
  b.detail(() => {
    b.box('#33363c', x, 4.55, 7.2, w - .16, .18, 1.7, 'metal');
    b.box(glow, x, 4.43, 7.98, w - .3, .06, .07, 'light');
    b.box('#22252b', x, 5.32, 7.0, Math.min(w * .86, 7.6) + .16, 1.31, .28, 'metal');
  }, 170);
  // Blade signs hang over the pavement and speak to both directions.
  const side = rnd() < .5 ? -1 : 1, tall = Math.min(lower - 1.5, 5.2 + 5 * rnd()), wide = [...upright].length === 1 ? 2.3 : 1.75;
  const boards = [[side, tall, upright, ink, paper, kind, 6.4]];
  if (w > 7 && lower > 12 && rnd() < .7) {
    const other = shops[Math.floor(rnd() * shops.length)], size = 3.4 + 2.6 * rnd();
    boards.push([-side, size, other[0], other[2], other[3], other[4], 6.6 + rnd() * Math.max(0, lower - size - 5)]);
  }
  for (const [s, size, text, inks, board, how, low] of boards) {
    const bx = x + s * (w / 2 - .42), by = low + size / 2, bz = 7.0 + wide / 2;
    for (const f of [-1, 1])
      sign(b, text, inks, board, bx + f * .165, by, bz, wide, size, f * Math.PI / 2, rnd() < .25, { kind: how, power: how === 'tube' ? 1.55 : .48 });
    b.lamp(how === 'tube' ? inks : board, bx, 5.0, bz + 1.6, 7 + size * .8, 15);
    b.detail(() => {
      b.box('#1d2026', bx, by, bz, .30, size + .14, wide + .14, 'metal');
      for (const y of [-.42, .42]) b.box('#3a3e45', bx, by + y * size, 6.75, .07, .07, .8, 'metal');
    }, 170);
  }
  b.lamp(light === 0 ? '#ffb070' : light === 1 ? '#ffe9cc' : light === 2 ? '#9fe6ff' : '#ff8fc4', x, 2.6, 8.6, w * .8, 12);
  if (rnd() < .16) {
    // Neon tubes trace the edges of the block.
    const tube = pickOf(b, [cyan, pink, violet, amber]);
    for (const s of [-1, 1]) b.box(tube, x + s * (w / 2 - .12), 4.8 + lower / 2, 6.62, .09, lower - .4, .09, 'light');
    b.box(tube, x, 4.75 + lower, 6.62, w - .2, .09, .09, 'light');
  }
  b.detail(() => {
    // Condensers, ducts and cables grow over every facade.
    const n = Math.max(2, Math.round(w / 3.2));
    for (let i = 0; i < floors - 1; i++) for (let k = 0; k < n; k++) {
      if (rnd() > .34 || i * 3.1 > lower - 3) continue;
      const ax = x + (k + .5 - n / 2) * (w - 1.2) / n + .4, ay = 5.1 + i * 3.1;
      condenser(b, ax, ay, 6.75);
      if (!lean) b.box('#2a2c30', ax + .3, ay + 1.4, 6.55, .05, 2.4, .05);
    }
    if (rnd() < .6) {
      const dx = x + (rnd() < .5 ? -1 : 1) * w * .28;
      b.box('#8b9094', dx, 4.8 + lower * .5, 6.78, .52, lower, .5, 'metal');
      b.box('#8b9094', dx, 4.9 + lower, 6.2, .56, .56, 1.7, 'metal');
    }
  }, 85);
  b.detail(() => {
    within(b, x, roof + .8, setback ? -1.6 : -.35, () => roofClutter(b, w - 1, setback ? 10 : 13, { neon: rnd() < .15 ? pickOf(b, [cyan, pink, amber]) : null, rich: lean ? 0 : 1 }));
  }, 125);
  return roof;
}

// Things that stand on the pavement in front of a house.
const furniture = [
  // Two vending machines and a bin.
  (b, x) => {
    b.style = 1;
    b.box('#c9ccd0', x - .62, .98, 7.35, 1.08, 1.9, .78, 'gadget');
    b.box('#b52b32', x + .62, .98, 7.35, 1.08, 1.9, .78, 'gadget');
    b.box('#3f4a50', x + 1.62, .5, 7.3, .5, .95, .5, 'metal');
    b.lamp('#d8f2ff', x, 1.5, 9, 4, 8);
  },
  // Noodle cart with cloth roof, lantern row and steam pots.
  (b, x, tone) => {
    b.style = 4;
    b.box('#6c4227', x, .56, 9.3, 3.1, 1.04, 1.35, 'planks');
    b.box('#b9b3a6', x, 1.12, 9.3, 3.4, .10, 1.65, 'metal');
    for (const i of [-1, 1]) for (const j of [-1, 1]) b.box('#51301d', x + i * 1.5, 1.45, 9.3 + j * .72, .09, 2.7, .09, 'planks');
    b.style = 0;
    b.shape('box', tone, x, 2.78, 9.3, 3.9, .07, 2.5, 0, .16, 0, 'cloth');
    b.style = 2;
    b.box(tone, x, 2.36, 10.42, 3.7, .52, .05, 'cloth');
    b.box('#ffd9a0', x, 2.55, 9.2, 2.7, .06, .10, 'light');
    for (const i of [-1, 0, 1]) b.shape('lantern', i ? '#ff5a3c' : '#ffd08a', x + i * 1.25, 2.12, 10.62, .46, .56, .46, 0, 0, 0, 'lantern');
    for (const i of [-.8, .1]) b.shape('pole', '#a9adb0', x + i, 1.34, 9.15, .52, .36, .52, 0, 0, 0, 'metal');
    for (const i of [.55, .9, 1.25]) b.shape('pole', '#dcd3c2', x + i, 1.24, 9.6, .22, .14, .22, 0, 0, 0);
    b.lamp('#ffb468', x, 2.2, 9.6, 9, 11);
    b.steam(x, 1.3, 9.2);
  },
  // Beer crates as seats around low tables, under a lantern line.
  (b, x, tone) => {
    for (const i of [-1.3, 1.3]) {
      b.box('#8f5c35', x + i, .72, 9.2, 1.15, .06, .75, 'planks');
      b.box('#3b3e43', x + i, .36, 9.2, .10, .70, .10, 'metal');
      for (const j of [-1, 1]) { b.style = 4; b.box(j > 0 ? tone : '#c9a13a', x + i + j * .2, .22, 9.2 + j * .85, .42, .42, .42, 'gadget', .2 * j); }
      b.shape('pole', '#ffe2ae', x + i, .86, 9.2, .10, .22, .10, 0, 0, 0, 'light');
    }
  },
  // Switch box with posters, planter next to it.
  (b, x) => {
    b.style = 2;
    b.box('#7f8a86', x - .7, .72, 7.35, 1.3, 1.42, .6, 'gadget');
    sign(b, '', pickOf(b, [red, amber, '#30d0c0', '#ffe0a0']), pickOf(b, ['#152040', '#301040', '#102a2c']), x - .7, .95, 7.66, .56, .82, 0, false, { kind: 'poster', power: .12, seed: Math.floor(b.random() * 4) });
    b.box('#55504a', x + .9, .30, 7.6, 1.5, .58, .6, 'concrete');
    for (let i = 0; i < 4; i++) b.shape('rock', i % 2 ? '#2f5230' : '#3d6a3a', x + .42 + i * .32, .82, 7.6, .55, .7 + .2 * (i % 2), .5, i, 0, 0);
  },
  // Menu stand, crates and a rolled out awning.
  (b, x, tone) => {
    b.shape('box', '#2b2622', x - .8, .62, 9.6, .74, 1.2, .07, .3, -.16, 0, 'planks');
    sign(b, '', '#b02030', '#f4ead0', x - .8 + .02, .66, 9.67, .64, 1.0, .3, false, { kind: 'menu', power: .35, seed: Math.floor(b.random() * 4), tilt: -.16 });
    b.style = 4;
    b.box('#a8743f', x + .7, .24, 7.4, .72, .46, .5, 'gadget');
    b.box('#8d6a44', x + .8, .70, 7.38, .66, .44, .48, 'gadget', .14);
    b.box('#4c7d8c', x + 1.5, .22, 7.45, .62, .42, .46, 'gadget', -.1);
    b.style = 0;
    b.shape('box', tone, x, 3.72, 8.0, 3.6, .06, 1.9, 0, .30, 0, 'cloth');
  },
];

function pole(b, x, { lean }) {
  const z = 12.35;
  b.shape('pole', '#6f6a64', x, 5.4, z, .34, 10.8, .34, 0, 0, 0, 'concrete');
  b.box('#3b3a3a', x, 10.0, z, .14, .14, 2.4, 'metal');
  b.box('#3b3a3a', x, 9.2, z, .14, .14, 1.9, 'metal');
  b.shape('pole', '#83898c', x, 8.0, z - .52, .66, 1.25, .66, 0, 0, 0, 'metal');
  if (lean) return;
  b.style = 2;
  b.box('#8f9593', x, 1.9, z - .30, .42, .75, .28, 'gadget');
  b.box('#d6d8d4', x + .2, 6.9, z, 1.0, .10, .14, 'metal');
  b.box('#ffdcaa', x + .9, 6.86, z - .2, .5, .08, .62, 'light');
}

function pavement(b, slots) {
  // Slabs, kerb, guide strip and a gutter that closes the gap to the road.
  b.box('#8f8c8a', 0, -.55, 9.6, slots, 1.2, 6.5, 'paving');
  b.box('#a7a5a0', 0, -.50, 12.78, slots, 1.24, .30, 'concrete');
  b.box('#c39a35', 0, .055, 11.75, slots, .012, .36, 'paving');
  b.box('#4a4a4f', 0, -2.6, 9.0, slots, 3, 5.2, 'concrete');
}

const crowd = ['#ff5a3c', '#ffd08a', '#ff7a4a'];
function garland(b, { base, seed = 0 }) {
  // Lanterns across the street, high above every camera.
  const y = 10.4 + base, from = [0, y, 6.7], to = [0, y, 13 + 12 + 6.3], sag = 1.15;
  cable(b, from, to, sag, '#1b1a1c');
  const n = 9;
  for (let i = 1; i < n; i++) {
    const t = i / n, u = 2 * t - 1;
    b.shape('lantern', crowd[(i + seed) % 3], 0, y - sag * (1 - u * u) - .48, from[2] + t * (to[2] - from[2]), .74, .86, .74, 0, 0, 0, 'lantern');
  }
}

function row(b, plots, { x, y, z, yaw, count, start = 0, open = [], low = 4, high = 10, deco = null }) {
  const sx = Math.round(Math.sin(yaw)), sz = Math.round(Math.cos(yaw)), alongZ = sx !== 0, lean = b.p.store?.light, rnd = b.random;
  let last = -9;
  const recent = [], pick = () => {
    // No name comes back within the next few doors.
    let shop = Math.floor(rnd() * shops.length);
    while (recent.includes(shop)) shop = (shop + 5) % shops.length;
    recent.push(shop);
    if (recent.length > 7) recent.shift();
    return shop;
  };
  for (let i = 0; i < count; i++) {
    const px = x + i * 16 * sz, pz = z - i * 16 * sx;
    if (open.includes(i) || !b.clear(px, pz, 20.6)) continue;
    const w = alongZ ? 26 : 16, d = alongZ ? 16 : 26;
    if (!plots.clear(px, pz, w - 7, d - 7, -.6)) continue;
    plots.take(px, pz, alongZ ? 22 : 16, alongZ ? 16 : 22);
    b.site(px, y, pz, yaw);
    // The outer pavement only where it stays clear of a crossing road.
    if (free(b, px + sx * 9.6, pz + sz * 9.6, alongZ ? 6.6 : 16, alongZ ? 16 : 6.6, y - 1.2, y + 3)) pavement(b, 16);
    if (free(b, px + sx * 13.9, pz + sz * 13.9, alongZ ? 2 : 16, alongZ ? 16 : 2, y - 1.28, y - .28)) b.box('#3b3c40', 0, -.78, 13.9, 16, 1, 2, 'concrete');
    const options = { lean }, plan = rnd();
    const storeys = () => low + Math.floor(rnd() * (high - low));
    const lots = plan < .34 ? [[0, 16]] : plan < .58 ? [[-3.4, 9.2], [4.6, 6.8]] : plan < .82 ? [[-4.6, 6.8], [3.4, 9.2]] : [[-5.35, 5.3], [0, 5.4], [5.35, 5.3]];
    for (const [dx, wide] of lots) house(b, dx, wide, storeys(), pick(), options);
    b.detail(() => {
      const tone = pickOf(b, ['#b3202c', '#1f5f7a', '#c46a1e', '#2d6a52']);
      const spots = lean ? [-3] : [-5.4, 0, 5.2];
      for (const dx of spots) if (rnd() < .82) furniture[Math.floor(rnd() * furniture.length)](b, dx + (rnd() - .5), tone);
      for (let k = -6.8; k < 7; k += 2.3) if (rnd() < .5)
        b.shape('lantern', crowd[Math.floor(rnd() * 3)], k, 3.92, 7.9, .40, .52, .40, 0, 0, 0, 'lantern');
      if (rnd() < .7) sign(b, '', '#b02030', '#f4ead0', (rnd() - .5) * 11, 1.75, 6.24, .9, 1.2, 0, false, { kind: 'menu', power: .7, seed: Math.floor(rnd() * 4) });
    }, 95);
    // Overhead lines run from pole to pole along the kerb.
    if (i % 2 === 0) {
      const px2 = px - 7.7 * sz + sx * 12.35, pz2 = pz + 7.7 * sx + sz * 12.35;
      if (free(b, px2, pz2, 2.6, 2.6, y, y + 11)) {
        b.detail(() => pole(b, -7.7, options), 200);
        if (last === i - 2 && free(b, px2 - 16 * sz, pz2 + 16 * sx, alongZ ? 2.4 : 32, alongZ ? 32 : 2.4, y + 6, y + 11)) b.detail(() => {
          const span = 32;
          for (const [dy, dz, sag] of lean ? [[10, .8, .9]] : [[10.05, 1.1, .8], [10.05, -1.1, 1.0], [9.25, .8, 1.1], [9.25, -.8, .95], [7.6, .1, 1.3]])
            cable(b, [-7.7 - span, dy, 12.35 + dz * .9], [-7.7, dy, 12.35 + dz * .9], sag);
        }, 170);
        last = i;
      }
    }
    if (deco === 'lanterns' && i % 2 === 1 && free(b, px + sx * 19, pz + sz * 19, alongZ ? 24 : 1, alongZ ? 1 : 24, y + 8.2, y + 11))
      b.detail(() => garland(b, { base: 0, seed: i }), 235);
  }
}

// Gate of the night market: two lacquered posts, a beam and a tiled roof.
function marketGate(b, x, z) {
  b.site(x, 0, z, -Math.PI / 2);
  for (const s of [-1, 1]) {
    b.box('#5d5a57', s * 7.0, .35, 0, 1.5, 1.2, 1.5, 'stone');
    b.shape('pole', '#a11d1f', s * 7.0, 5.2, 0, .82, 9.6, .82, 0, 0, 0, 'metal');
    b.box('#d9a441', s * 7.0, 9.3, 0, 1.05, .34, 1.05, 'metal');
    b.shape('lantern', '#ff5a3c', s * 8.1, 6.9, 0, 1.15, 1.5, 1.15, 0, 0, 0, 'lantern');
    b.lamp('#ff8050', s * 6, 3, 0, 16, 15);
  }
  b.box('#8f1a1c', 0, 8.35, 0, 17.4, .62, .62, 'metal');
  b.box('#8f1a1c', 0, 10.5, 0, 16.4, .5, .56, 'metal');
  b.box('#241a18', 0, 9.42, 0, 11.6, 1.62, .34, 'metal');
  for (const f of [-1, 1]) {
    sign(b, 'NACHTMARKT', '#ffb340', '#3b1a08', 1.2, 9.42, f * .19, 8.4, 1.42, f < 0 ? Math.PI : 0, false, { kind: 'tube', power: 1.8 });
    sign(b, '夜市', '#ff4056', '#3b0a12', f * -4.4, 9.42, f * .19, 2.6, 1.42, f < 0 ? Math.PI : 0, false, { kind: 'tube', power: 1.9 });
  }
  b.shape('eaves', '#2f4a4a', 0, 11.7, 0, 19.6, 2.1, 4.4, 0, 0, 0, 'roof');
  b.box('#d9a441', 0, 12.75, 0, 7.6, .26, .4, 'metal');
  for (let i = -3; i <= 3; i++) b.shape('lantern', i % 2 ? '#ffd08a' : '#ff5a3c', i * 1.75, 7.55, 0, .62, .74, .62, 0, 0, 0, 'lantern');
}

// The canyon of light: frames of tubes stand over the street, their colour
// travels from cyan to pink.
function lightCanyon(b, y, z) {
  const colours = ['#35e8ff', '#3fb4ff', '#6b8bff', '#a56bff', '#e055f0', '#ff4fb0', '#ff4f6a'];
  colours.forEach((colour, i) => {
    b.site(-6 + i * 18, y, z, Math.PI / 2);
    for (const s of [-1, 1]) {
      b.box('#23262d', s * 6.55, 4.9, 0, .42, 9.9, .7, 'metal');
      for (const f of [-1, 1]) b.box(colour, s * 6.30, 4.9, f * .28, .07, 9.3, .10, 'light');
    }
    b.box('#23262d', 0, 9.95, 0, 13.5, .42, .7, 'metal');
    for (const f of [-1, 1]) b.box(colour, 0, 9.70, f * .28, 12.6, .07, .10, 'light');
    b.lamp(colour, 0, 4, 0, 16, 14);
  });
}

function videoWall(b, x, y, z, yaw, w, h, style, foot = 0) {
  b.site(x, y, z, yaw);
  b.box('#191b20', 0, h / 2, 0, w + .7, h + .7, .7, 'metal');
  b.style = style;
  b.box('#ffffff', 0, h / 2, .30, w, h, .3, 'screen');
  b.style = 0;
  if (foot) for (const s of [-1, 1]) b.box('#2c2f35', s * w * .3, -foot / 2, -.3, .5, foot, .5, 'metal');
  b.lamp(style < 4 ? '#c070ff' : '#ff9050', 0, 0, 8, w * h * .5, 26);
}

function pagoda(b, plots) {
  plots.take(42, -164, 32, 32);
  b.site(42, -1, -164);
  b.style = 0;
  b.box('#6a625c', 0, -16, 0, 28, 32, 28, 'flats');
  b.box('#8d8a84', 0, .3, 0, 29, .9, 29, 'paving');
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) if (i % 2) b.box('#a11d1f', -13.6 + i * 1.43, 1.3, s * 13.9, .16, 1.2, .16);
  for (const s of [-1, 1]) b.box('#a11d1f', 0, 1.8, s * 13.9, 28, .14, .18);
  b.box('#a7a097', 0, 1.7, 0, 18, 2.4, 18, 'stone');
  let y = 2.9;
  for (let i = 0; i < 5; i++) {
    const w = 12.4 - i * 1.55, tier = 4.5 - i * .28;
    b.style = 2;
    b.box('#7b2320', 0, y + tier / 2, 0, w, tier, w, 'flats');
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.box('#8e1f1d', s * w * .5, y + tier / 2, t * w * .5, .5, tier, .5, 'metal');
    b.box('#ffc36a', 0, y + tier - .5, 0, w + 1.6, .10, w + 1.6, 'light');
    b.shape('eaves', '#35524f', 0, y + tier + .75, 0, w * 1.75, 2.9, w * 1.75, 0, 0, 0, 'roof');
    for (const s of [-1, 1]) for (const t of [-1, 1])
      b.shape('lantern', '#ff6a3c', s * w * .84, y + tier - .1, t * w * .84, .62, .86, .62, 0, 0, 0, 'lantern');
    y += tier + 1.15;
  }
  b.shape('pole', '#d9a441', 0, y + 3.2, 0, .36, 7, .36, 0, 0, 0, 'metal');
  for (let i = 0; i < 5; i++) b.shape('disc', '#d9a441', 0, y + 1.6 + i * .8, 0, 1.7 - i * .24, .14, 1.7 - i * .24, 0, 0, 0, 'metal');
  b.shape('lantern', '#ffd27a', 0, y + 6.9, 0, .8, 1.0, .8, 0, 0, 0, 'lantern');
}

function observationWheel(b, plots) {
  const r = 21, hub = 26, n = 16;
  plots.take(-181, 35, 48, 16);
  b.site(-181, -2, 35);
  b.style = 1;
  b.box('#5c5f66', 0, -16, 0, 46, 31, 15, 'flats');
  b.box('#8f8c8a', 0, -.3, 0, 47, .6, 16, 'paving');
  for (const z of [-3.4, 3.4]) for (const s of [-1, 1]) b.beam('#c9d2da', [s * 11, 0, z * 1.5], [0, hub, z * .55], .8, .8, 'metal');
  b.shape('disc', '#aab4bd', 0, hub, 0, 2.6, 5.2, 2.6, 0, Math.PI / 2, 0, 'metal');
  const turn = t => t * .06;
  b.moving((node, t) => { node.position.set(0, hub, 0); node.rotation.z = turn(t); }, () => {
    for (const z of [-1.5, 1.5]) {
      b.shape('hoop', z < 0 ? pink : cyan, 0, 0, z, r * 2, r * 2, 12, 0, 0, 0, 'light');
      b.shape('hoop', '#cfd6dc', 0, 0, z, r * 1.86, r * 1.86, 12, 0, 0, 0, 'metal');
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n;
        b.shape('box', '#c4ccd4', Math.sin(a) * r * .5, Math.cos(a) * r * .5, z, .14, r, .14, 0, 0, -a, 'metal');
        if (i % 2) b.shape('box', i % 4 === 1 ? violet : cyan, Math.sin(a) * r * .62, Math.cos(a) * r * .62, z * 1.08, .16, r * .62, .10, 0, 0, -a, 'light');
      }
    }
  });
  for (let i = 0; i < n; i++) b.moving((node, t) => {
    const a = i * Math.PI * 2 / n - turn(t);
    node.position.set(Math.sin(a) * r, hub + Math.cos(a) * r, 0);
  }, () => {
    b.box(i % 2 ? '#d8dde2' : '#d23f58', 0, -1.35, 0, 2.3, 1.0, 2.5, 'metal');
    b.box('#20303c', 0, -.5, 0, 2.15, .9, 2.35, 'glass');
    b.box('#ffe6b8', 0, -.08, 0, 1.9, .06, 2.1, 'light');
    b.box(i % 2 ? '#d8dde2' : '#d23f58', 0, .04, 0, 2.35, .16, 2.55, 'metal');
  });
  b.site(-181, -2, 43.2);
  sign(b, 'MONDRAD☾', '#46e6ff', '#0d2a3a', 0, 3.4, .3, 11, 2.2, 0, true, { kind: 'tube', power: 2.4 });
  b.box('#1b1e24', 0, 3.4, 0, 11.3, 2.5, .4, 'metal');
}

function delivery(b) {
  // Two short posts instead of an overhead gantry. Keep the shutter itself
  // visible from the main avenue and the left turn open for the normal route.
  b.site(-24, 0, -97, Math.PI);
  for (const s of [-1, 1]) {
    const x = s * 8.2;
    b.box('#24354e', x, 1.6, 0, .8, 6.8, .8, 'metal');
    b.box(cyan, x - s * .28, 2.27, .43, .12, 4.68, .08, 'light');
    b.box('#144758', x + s * 1.45, 4.98, 0, 4.4, 1.33, .6, 'metal');
    sign(b, 'GASSE', '#9bfff2', '#0b5663', x + s * 1.45, 4.98, .32, 4.2, 1.2, 0, false, { kind: 'tube', power: 2.2 });
  }
}

export function neonSwitchback(b) {
  cityShapes(b);
  const plots = new Plots(), half = Math.PI / 2, { tiles } = getCourse('neon-switchback');
  const steam = [];
  b.steam = (x, y, z) => steam.push([...new Vector3(x, y, z).applyMatrix4(b.frame.matrix), 2.4, 4.2]);
  pagoda(b, plots);
  observationWheel(b, plots);
  aprons(b, tiles, '#6f6d70');
  // Fronts face the street at local +z, thirteen metres from the road cell.
  for (const front of [
    { x: -226, y: 0, z: -223, yaw: 0, count: 12, deco: 'lanterns' },
    { x: -60, y: 0, z: -185, yaw: Math.PI, count: 11 },
    { x: -5, y: 0, z: -188, yaw: -half, count: 5 },
    { x: -43, y: 0, z: -130, yaw: half, count: 3 },
    { x: -128, y: 0, z: -127, yaw: 0, count: 5 },
    { x: -163, y: 0, z: -92, yaw: half, count: 6 },
    { x: -163, y: 0, z: -28, yaw: half, count: 4 },
    { x: -125, y: 0, z: -86, yaw: -half, count: 3 },
    { x: -5, y: 0, z: -84, yaw: -half, count: 2 },
    { x: -43, y: 0, z: -68, yaw: half, count: 2 },
    { x: -115, y: 3, z: -31, yaw: 0, count: 16, high: 9 },
    { x: 110, y: 3, z: 7, yaw: Math.PI, count: 15, high: 9 },
    { x: 163, y: 3, z: -121, yaw: -half, count: 7 },
    { x: 125, y: 3, z: -58, yaw: half, count: 5 },
    { x: 150, y: 6, z: -175, yaw: 0, count: 5 },
    { x: 247, y: 9, z: -84, yaw: -half, count: 15, high: 8 },
    { x: 203, y: 6, z: 199, yaw: Math.PI, count: 8, high: 8 },
    { x: 65, y: 3, z: 157, yaw: half, count: 3 },
    { x: 103, y: 3, z: 102, yaw: -half, count: 4 },
    { x: -40, y: 3, z: 65, yaw: 0, count: 8 },
    { x: 53, y: 3, z: 103, yaw: Math.PI, count: 4 },
    { x: -55, y: 0, z: 172, yaw: half, count: 3 },
    { x: -44, y: 0, z: 223, yaw: Math.PI, count: 11, deco: 'lanterns' },
    { x: -190, y: 0, z: 185, yaw: 0, count: 7, open: [2] },
    { x: -235, y: 0, z: 177, yaw: half, count: 9 },
    { x: -197, y: 0, z: 74, yaw: -half, count: 6, open: [3] },
  ]) row(b, plots, front);
  marketGate(b, -186, -204);
  lightCanyon(b, 3, -12);
  delivery(b);
  sectorGates(b, 'neon-switchback', (name, i) => {
    const [tube, dark] = [[pink, '#2a0a20'], [cyan, '#08222c'], [amber, '#2c1a08'], [jade, '#08281c']][i % 4];
    for (const s of [-1, 1]) b.box('#262a31', s * 6.6, 4.4, 0, .34, 9.6, .5, 'metal');
    b.box('#262a31', 0, 9.35, 0, 13.6, .22, .3, 'metal');
    b.box('#14161b', 0, 8.35, 0, 9.4, 1.72, .30, 'metal');
    for (const f of [-1, 1]) sign(b, name, tube, dark, 0, 8.35, f * .17, 9.2, 1.6, f < 0 ? Math.PI : 0, false, { kind: 'tube', power: 1.8 });
    b.lamp(tube, 0, 5, 3, 16, 14);
  });
  const colours = { rail: '#7d858d', lamp: '#2aa7c4', base: '#77757a', mast: '#d6e6ff' };
  squares(b, plots, tiles, {
    base: '#8b8890', inner: pink, outer: cyan, colours,
    sight: (x, y, z, yaw, i) => videoWall(b, x, y + 2.2, z, yaw, 13, 7.6, i % 7, 36 + y),
  });
  walkways(b, plots, tiles, colours);
  skyline(b, plots, { glass, stone: plaster, accent: [cyan, pink, violet, amber], tall: [58, 104], density: .5 });
  lowerCity(b, plots, { walls: plaster, neon: [cyan, pink, amber, jade, violet] });
  if (!b.p.store?.light) plumes(b, steam, 'mist');
}
