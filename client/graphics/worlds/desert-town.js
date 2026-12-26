import { crate, drum, railing, tube } from './kit.js';
import { sign } from './signs.js';

const cream = '#efdcb8', chalk = '#f6ead2', scarlet = '#b8352a', mint = '#3f9b8e', teal = '#1d655e', brick = '#8e4a35';
const steel = '#8b9093', dark = '#2d2f33', rust = '#7a4630', gold = '#ffce63';
const ninety = Math.PI / 2;

// A levelled lot: rough flanks of red earth under a slab of worn concrete.
function lot(b, width, depth, slab, drop = 18) {
  const [w, d, x = 0, z = 0] = slab, back = depth - d / 2 - 2.6;
  b.shape('mound', '#ffffff', 0, -drop / 2, (d / 2 + 2.6 - back) / 2, width, drop, d / 2 + 2.6 + back);
  b.box('#b8a58c', x, -.10, z, w, .34, d, 'concrete');
  b.box('#8f8272', x, -.02, z + d / 2 - .1, w, .30, .24, 'concrete');
}

function coolers(b, y, places) {
  for (const [x, z, size = 1] of places) {
    b.box('#9a9c98', x, y + .55 * size, z, 1.7 * size, 1.1 * size, 1.3 * size, 'metal');
    b.detail(() => {
      b.shape('pole', '#3a3c3e', x, y + 1.13 * size, z, 1.0 * size, .08, 1.0 * size, 0, 0, 0, 'metal');
      for (const s of [-1, 1]) b.box('#4b4d4e', x + s * .6 * size, y + .06, z, .1, .2, 1.2 * size);
      for (let k = 0; k < 4; k++) b.box('#5f625f', x, y + (.28 + k * .2) * size, z + .66 * size, 1.4 * size, .06, .03);
    }, 130);
  }
}

function pump(b, x, z) {
  b.box('#e9e2d2', x, .98, z, .92, 1.56, .62, 'metal');
  b.box(scarlet, x, .46, z, .96, .56, .66, 'metal');
  b.box(scarlet, x, 1.86, z, 1.0, .24, .70, 'metal');
  b.shape('pole', '#ffeec4', x, 2.26, z, .56, .26, .56, 0, ninety, 0, 'light');
  b.detail(() => {
    for (const s of [-1, 1]) {
      b.box('#1c2a30', x, 1.42, z + s * .315, .66, .42, .03, 'tinted');
      b.box('#d9b54a', x, 1.04, z + s * .32, .66, .16, .03);
      b.box(dark, x + s * .49, 1.1, z, .08, .34, .16, 'metal');
      tube(b, '#1c1b1b', [x + s * .52, 1.0, z], [x + s * .74, .42, z + .1], .05, 'matte');
      tube(b, '#1c1b1b', [x + s * .74, .42, z + .1], [x + s * .56, 1.62, z + .16], .05, 'matte');
    }
  }, 95);
}

export function gasStation(b) {
  b.site(-217, 1.9, -153, -ninety);
  lot(b, 72, 46, [38.5, 23]);
  // Shop and workshop under one flat roof.
  b.box(cream, 0, 2.1, -7.6, 25, 4.2, 8.2);
  b.box(brick, 0, .4, -7.55, 25.15, .82, 8.34, 'brick');
  b.box('#38535a', -4.6, 0, -3.4, 15.7, 7.2, .3, 'office');
  b.box(cream, -4.6, 5.0, -3.4, 15.9, 2.9, .36);
  for (const x of [-12.5, 3.35]) b.box(chalk, x, 1.9, -3.32, .34, 3.7, .4);
  b.box(brick, -4.6, .22, -3.34, 15.8, .44, .46, 'brick');
  b.box('#c9c2ae', 8.2, 1.72, -3.42, 5.9, 3.4, .18, 'container');
  b.box(scarlet, 8.2, 2.5, -3.36, 5.92, .34, .18, 'container');
  b.box(chalk, 8.2, 3.52, -3.38, 6.5, .28, .34);
  for (const x of [5.05, 11.35]) b.box(chalk, x, 1.74, -3.38, .28, 3.5, .34);
  b.box('#b9ad97', 0, 4.32, -7.5, 25.9, .22, 9.1, 'concrete');
  b.box(scarlet, 0, 5.05, -3.18, 25.6, 1.42, .4);
  b.box(chalk, 0, 5.84, -3.14, 25.8, .18, .56, 'metal');
  b.box(chalk, 0, 4.28, -3.14, 25.8, .14, .56, 'metal');
  for (const x of [-12.72, 12.72]) b.box(scarlet, x, 4.85, -7.5, .3, 1.0, 8.7);
  b.box(scarlet, 0, 4.85, -11.7, 25.6, 1.0, .3);
  sign(b, 'COPPER GAS', '#fff2d0', '#b8352a', -4.8, 5.06, -2.96, 9.8, 1.24);
  sign(b, 'WERKSTATT', '#fff2d0', '#b8352a', 8.2, 5.06, -2.96, 5.6, .94);
  sign(b, 'KALTE GETRÄNKE', '#1f3d45', '#f0d9a4', -12.92, 2.6, -7.4, 5.6, 1.3, -ninety);
  coolers(b, 4.45, [[-7, -8.4, 1.25], [2, -9.2, 1], [8.6, -8]]);
  for (const x of [-3.2, 5.2]) b.shape('pole', steel, x, 5.0, -10.4, .22, 1.5, .22, 0, 0, 0, 'metal');
  tube(b, dark, [11.8, 4.4, -11], [11.8, 8.9, -11], .07);
  b.detail(() => { for (let k = 0; k < 4; k++) b.box(dark, 11.8, 7.2 + k * .42, -11, 1.5 - k * .24, .04, .04, 'metal'); }, 140);
  // Canopy on splayed columns, lit from below.
  b.box('#efe6d2', 0, 5.72, 4.7, 26, .34, 11.4, 'matte');
  b.box(scarlet, 0, 6.12, 4.7, 26.6, .66, 12.0);
  b.box(gold, 0, 5.80, 4.7, 26.72, .10, 12.12, 'light');
  b.box('#d7cbb4', 0, 6.48, 4.7, 26.2, .10, 11.6, 'concrete');
  for (const x of [-8.6, 0, 8.6]) for (const z of [1.8, 7.6]) b.box('#fff0c8', x, 5.53, z, 1.7, .06, .62, 'light');
  for (const x of [-6.6, 6.6]) {
    b.box('#b8ae9c', x, .14, 4.6, 1.9, .28, 8.4, 'concrete');
    b.box('#d8a638', x, .15, 4.6, 1.96, .12, 8.46);
    for (const s of [-1, 1]) {
      b.beam(chalk, [x, .2, 4.6 + s * .5], [x + s * 1.9, 5.6, 4.6 + s * .5], .30, .34, 'metal');
      b.shape('pole', '#e0b23c', x, .72, 4.6 + s * 3.8, .2, .95, .2, 0, 0, 0, 'metal');
      pump(b, x, 4.6 + s * 2.2);
    }
  }
  b.detail(() => {
    // What stands around a workshop.
    b.box('#dfe6e6', 1.6, .95, -2.7, 1.5, 1.8, .8, 'metal');
    b.box('#2f6f9a', 1.6, 1.5, -2.28, 1.3, .5, .04);
    b.box(scarlet, 2.9, .98, -2.75, .86, 1.86, .74, 'metal');
    b.box('#fbe3b2', 2.82, 1.22, -2.37, .5, .95, .04, 'light');
    for (const [x, n] of [[12.0, 4], [12.75, 3], [12.4, 2]]) for (let k = 0; k < n; k++)
      b.shape('wheel', '#201f1f', x, .13 + k * .23, -2.4 + (x === 12.4 ? .62 : 0), .72, .72, 1.9, 0, ninety, 0);
    b.box('#4d5a45', -15.2, .75, -8.5, 2.3, 1.4, 1.3, 'container');
    b.box('#3e4a38', -15.2, 1.5, -8.5, 2.4, .1, 1.4, 'metal');
  }, 120);
  for (const [x, z] of [[14.4, -3], [15.1, -3.4], [14.6, -4.1]]) drum(b, x < 14.5 ? '#3d6f7a' : rust, x, z);
  drum(b, scarlet, 15.6, -5.4, 0, true);
  crate(b, 14.8, -6.8, 1.1);
  crate(b, -14.3, -6.1, .9, 0, .5);
  // The tall sign by the road is read from both directions.
  for (const z of [3.4, 7.8]) b.box(chalk, -16.6, 5.1, z, .34, 10.4, .34, 'metal');
  b.box(scarlet, -16.6, 9.0, 5.6, .8, 3.5, 6.6, 'metal');
  b.box('#25343a', -16.6, 6.35, 5.6, .6, 1.25, 5.0, 'metal');
  for (const s of [-1, 1]) {
    const yaw = s * ninety;
    sign(b, 'COPPER', '#fff2cf', '#b8352a', -16.6 + s * .42, 9.75, 5.6, 6.2, 1.5, yaw);
    sign(b, 'GAS 24 H', '#ffce63', '#8d241c', -16.6 + s * .42, 8.1, 5.6, 6.2, 1.5, yaw);
    sign(b, 'OFFEN', '#ffd980', '#25343a', -16.6 + s * .32, 6.35, 5.6, 4.7, 1.05, yaw);
  }
  for (const y of [7.2, 10.8]) b.box(gold, -16.6, y, 5.6, .9, .1, 6.7, 'light');
  tube(b, gold, [-16.6, 10.9, 2.3], [-16.6, 13.2, 6.4], .16, 'light');
  tube(b, gold, [-16.6, 13.2, 6.4], [-16.6, 10.9, 8.9], .16, 'light');
}

export function motel(b) {
  b.site(-268, 2.72, -108, ninety);
  lot(b, 104, 50, [57, 24.5]);
  const units = 8, wide = 6.15, half = units * wide / 2;
  // The window finish draws two floors of rooms on this one wall.
  b.box('#e5c39a', 0, 3.1, -6.2, half * 2, 6, 10.6, 'windows');
  b.box(brick, 0, .32, -6.1, half * 2 + .16, .66, 10.7, 'brick');
  b.box('#d8b48a', 0, 6.4, -6.2, half * 2 + .1, .7, 10.7);
  b.box('#cdbfa4', 0, 6.92, -4.9, half * 2 + 2.6, .34, 15.2, 'concrete');
  b.box(mint, 0, 6.98, 2.78, half * 2 + 2.8, .62, .22, 'metal');
  for (const s of [-1, 1]) b.box(mint, s * (half + 1.36), 6.98, -4.9, .22, .62, 15.4, 'metal');
  b.box(gold, 0, 6.62, 2.72, half * 2 + 2.6, .07, .12, 'light');
  b.box('#c6b596', 0, 3.12, 1.0, half * 2, .24, 3.6, 'concrete');
  b.box(mint, 0, 3.10, 2.86, half * 2 + .1, .34, .12, 'metal');
  railing(b, chalk, -half, half, 3.24, 2.74, { posts: 1.03 });
  for (let i = 0; i <= units; i++) b.box(chalk, -half + i * wide, 3.4, 2.66, .17, 6.8, .17, 'metal');
  for (let i = 0; i < units; i++) for (const y of [.02, 3.24]) {
    const x = -half + (i + .5) * wide;
    b.box(teal, x, y + 1.10, -.86, 1.62, 2.24, .12, 'planks');
    b.box(chalk, x, y + 1.14, -.90, 1.86, 2.40, .10);
    b.box('#ffd9a0', x + 1.15, y + 2.0, -.80, .16, .30, .14, 'light');
    b.detail(() => {
      b.box(gold, x - .62, y + 1.08, -.78, .07, .07, .08, 'metal');
      b.box('#e8dcc0', x, y + 1.72, -.79, .34, .20, .03);
      b.box('#a9aaa5', x + 2.2, y + .42, -.70, .92, .46, .42, 'metal');
      b.box('#4d4f4f', x + 2.2, y + .42, -.48, .78, .34, .03);
    }, 120);
  }
  // Stairs climb along the end wall, in front of a chimney of field stone.
  b.box('#b7835f', half + 2.5, 4.3, -8.4, 3.4, 8.8, 5.2, 'stone');
  b.box('#8f8674', half + 2.5, 8.8, -8.4, 3.8, .3, 5.6, 'concrete');
  for (const x of [half + .5, half + 1.9]) b.beam(mint, [x, 3.1, 1.6], [x, .1, 6.6], .14, .34, 'metal');
  for (let k = 0; k < 10; k++) b.box('#a99c86', half + 1.2, .2 + k * .3, 6.4 - k * .5, 1.5, .07, .42, 'concrete');
  b.box('#c6b596', half + 1.2, 3.12, .5, 2.5, .24, 2.6, 'concrete');
  coolers(b, 7.1, [[-18, -8, 1.2], [-8, -9, 1.1], [3, -8, 1.2], [14, -9, 1.1]]);
  b.shape('pole', '#8c6a48', -21, 8.7, -8, 2.6, 2.7, 2.6, 0, 0, 0, 'planks');
  b.shape('cone', '#5e4632', -21, 10.5, -8, 3.0, 1.0, 3.0, 0, 0, 0, 'planks');
  // Parking bays.
  for (let i = 0; i <= units * 2; i++) b.detail(() => b.box('#e8dfca', -half + i * wide / 2, .08, 6.6, .11, .02, 4.6), 150);
  for (let i = 0; i < units * 2; i++) b.detail(() => b.box('#aaa08e', -half + (i + .5) * wide / 2, .17, 4.35, 1.7, .16, .2, 'concrete'), 120);
  b.detail(() => {
    b.box(scarlet, half - .8, .98, -.62, .9, 1.86, .74, 'metal');
    b.box('#fbe3b2', half - .84, 1.2, -.24, .52, .96, .04, 'light');
    b.box('#dfe6e6', half - 1.9, .8, -.62, 1.1, 1.5, .8, 'metal');
  }, 120);
  // Roadside pylon with a star, facing both ways.
  const x = half + 3.4, z = 9.4;
  for (const side of [-3.6, 2.6]) b.box('#c56140', x, 6.2, z + side, .5, 12.8, .5, 'metal');
  b.box(teal, x, 9.7, z, .9, 3.3, 9.6, 'metal');
  b.box('#a03a30', x, 6.95, z + .4, .7, 1.6, 7.2, 'metal');
  b.box('#e7c37e', x, 5.55, z + .9, .6, .9, 5.0, 'metal');
  for (const s of [-1, 1]) {
    sign(b, 'MOTEL', '#ffdf8c', '#1d655e', x + s * .47, 9.7, z, 9.2, 2.9, s * ninety);
    sign(b, 'ZIMMER FREI', '#ffd8a3', '#a03a30', x + s * .37, 6.95, z + .4, 6.9, 1.36, s * ninety);
    sign(b, 'POOL  TV', '#5c2f22', '#e7c37e', x + s * .32, 5.55, z + .9, 4.7, .72, s * ninety);
  }
  for (const y of [8.0, 11.4]) b.box(gold, x, y, z, 1.0, .1, 9.7, 'light');
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 8;
    b.shape('box', k % 2 ? '#ffe8b0' : '#ff8a5c', x, 13.4, z - 2.4, .10, k % 2 ? 2.2 : 3.3, .14, 0, a, 0, 'light');
  }
  tube(b, chalk, [x, 11.4, z - 2.4], [x, 13.4, z - 2.4], .16);
}
