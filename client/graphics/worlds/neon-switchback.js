import { city } from './city.js';
import { sign } from './signs.js';

const cyan = '#6bf5ec', plum = '#382a44', red = '#fc4759', yellow = '#ffc961';
const menus = [
  ['RAMEN', 'ラーメン', '#ffdeb1', '#ba2441'],
  ['SUSHI', 'スシ', '#83fff4', '#123b57'],
  ['KISSA', 'カフェ', '#ff83bb', '#48225b'],
  ['YAKI', 'GRILL', '#fff09d', '#d24b32'],
];

function restaurant(b, i, floors) {
  const [name, kana, ink, paper] = menus[i % menus.length];
  const h = floors * 3, warm = i % 2 ? '#ffbb79' : '#fe9258';
  const wall = ['#534159', '#3c445e', '#3e3548'][i % 3];
  // Arcade on the street, individual rooms and service balconies above it.
  b.box('#32334b', 0, -17, 0, 16, 33.45, 20.5, 'concrete');
  b.box('#5c6373', 0, -.16, 0, 16, .36, 21.22, 'concrete');
  b.box(wall, 0, 2.42, -1.74, 15.78, 4.82, 12.2, 'concrete');
  b.box(warm, 0, 1.79, 4.46, 13.78, 2.63, .27, 'light');
  b.detail(() => {
    for (let k = -3; k <= 3; k++)
      b.box(plum, 2.15 * k, 1.8, 4.68, .14, 3.4, .19);
    b.box('#372738', 0, .52, 5, 13.94, 1, .88);
    b.box('#ac6047', 0, 1.08, 5.1, 14.11, .19, 1.21);
  }, 110);
  b.box(wall, 0, 4.77 + h / 2, -.59, 15.86, h, 14.38, 'windows');
  b.box('#47445b', 0, 5.04 + h, -.57, 16.03, .62, 14.97, 'concrete');
  b.detail(() => {
    b.box(plum, 2.9, h + 6, .6, 5.6, 2.1, 5.1);
    for (let y = 5; y < h; y += 6) {
      b.box('#5a5367', 0, y, 7.06, 15.87, .24, 1.55, 'metal');
      b.box('#574e6d', 0, y + .92, 7.7, 15.66, .14, .11, 'metal');
      b.detail(() => {
        for (const dx of [-6, -2, 2, 6])
          b.box('#80727a', dx, y + .42, 7.64, .085, .93, .09, 'metal');
        b.box('#83808a', i % 2 ? -4 : 2, y + .63, 7.04, 1.24, 1.09, .68, 'metal');
      }, 84);
    }
  }, 145);
  b.box(paper, 0, 4.2, 5.54, 15.83, 1.31, 2.16);
  b.box(ink, 0, 3.58, 6.65, 15.65, .14, .1, 'light');
  sign(b, name, ink, paper, 0, 4.27, 6.69, 6.45, 1.2);
  // Perpendicular blade signs are readable at speed, including their mirrored
  // image on wet asphalt. The two faces serve both directions of the block.
  b.box(paper, 6.19, 10.08, 8.45, .61, 8.35, 2.56, 'marquee');
  for (const side of [-1, 1])
    sign(b, kana, ink, paper, 6.19 + side * .32, 10.08, 8.45, 2.58, 8.29, side * Math.PI / 2, true);
  if (i % 3 === 0) {
    b.box(plum, -.5, 16.6, 7.92, 10.77, 3.42, .31);
    sign(b, 'YORU', ink, paper, -.5, 16.6, 8.1, 10.51, 3.17, 0, true);
  }
  b.detail(() => {
    for (const dx of [-6.2, 0, 6.2]) {
      b.box('#352831', dx, 3.22, 6.32, .18, .69, .18);
      b.shape('pole', i % 2 ? red : yellow, dx, 2.62, 6.32, .7, 1.09, .7, 0, 0, 0, 'light');
      b.box(plum, dx, 2.04, 6.32, .48, .13, .48);
    }
  }, 85);
  b.detail(() => {
    for (let k = 0; k < 6; k++) {
      const dx = k * 2.24 - 5.59;
      b.box('#3c303a', dx, .39, 5.94, .22, .78, .22);
      b.box('#a3383b', dx, .77, 5.94, .72, .17, .72);
      b.shape('taper', '#ebc6a5', dx, 1.32, 5.28, .37, .29, .37, 0, Math.PI);
    }
  }, 44);
}

function stall(b, i) {
  const c = i % 2 ? '#cb2241' : '#276180';
  b.box('#684031', -2.7, .6, 8.45, 5.82, 1.13, 1.63);
  b.box('#bc8556', -2.7, 1.24, 8.45, 6, .19, 1.83);
  for (const side of [-1, 1])
    b.box('#915b40', -2.7 + side * 2.65, 1.45, 8.33, .14, 2.95, .14);
  for (let k = 0; k < 9; k++)
    b.shape('box', k % 2 ? '#ffdda6' : c, -5.5 + k * .7, 3.01, 8.6, .7, .18, 2.95, 0, .23);
  b.box('#ffc083', -2.7, 2.74, 8.77, 5.1, .14, .21, 'light');
  b.detail(() => {
    for (let k = 0; k < 10; k++) {
      const dx = -5.04 + k * .51;
      b.shape('rock', k % 3 ? '#ee993d' : '#b4cb66', dx, 1.52, 8.91, .5, .53, .54);
    }
  }, 44);
}

function row(b, x, y, z, yaw, count, start, signIndex) {
  const sx = Math.sin(yaw), sz = Math.cos(yaw), runsAlongZ = Math.abs(sx) > .5;
  for (let i = 0; i < count; i++) {
    const px = x + i * 16 * sz, pz = z - i * 16 * sx;
    if (!b.clear(px, pz, 22)) continue;
    // Leave a recess behind the sector signs on the three shopping streets.
    const recess = signIndex !== undefined && Math.abs(i - signIndex) <= 1;
    const setback = recess ? 8 : 0;
    b.site(px - sx * setback, y, pz - sz * setback, yaw);
    const depth = 3.2 + setback, centre = 11.5 - setback / 2;
    if (b.clear(px + sx * centre, pz + sz * centre, runsAlongZ ? depth : 16, runsAlongZ ? 16 : depth))
      b.box('#645d70', 0, -.48, centre + setback, 16, .81, depth, 'concrete');
    const style = (i + start + Math.floor(i / 4)) % 4;
    restaurant(b, style, 4 + Math.floor(b.random() * 7));
    if (!recess && i % 3 !== 1) b.detail(() => stall(b, i + start), 115);
  }
}

function delivery(b) {
  // Two short posts instead of an overhead gantry. Keep the shutter itself
  // visible from the main avenue and the left turn open for the normal route.
  b.site(-24, 0, -97, Math.PI);
  for (const s of [-1, 1]) {
    const x = s * 8.2;
    b.box('#24354e', x, -14, 0, 1.1, 38, 1.15, 'metal');
    b.box(cyan, x, 2.27, .63, .35, 4.68, .13, 'light');
    b.box('#144758', x + s * 1.45, 4.98, 0, 4.4, 1.33, 1.18);
    sign(b, 'GASSE', '#9bfff2', '#0b5663', x + s * 1.45, 4.98, .61, 4.33, 1.23);
  }
}

export function neonSwitchback(b) {
  city(b, false);
  row(b, -226, 0, -223, 0, 12, 0);
  row(b, -60, 0, -185, Math.PI, 11, 3, 5);
  row(b, -5, 0, -188, -Math.PI / 2, 5, 2);
  row(b, -128, 0, -127, 0, 5, 3);
  row(b, -163, 0, -92, Math.PI / 2, 6, 1);
  row(b, -115, 3, -31, 0, 16, 0, 7);
  row(b, 110, 3, 7, Math.PI, 15, 2);
  row(b, 163, 3, -121, -Math.PI / 2, 7, 0);
  row(b, 247, 9, -84, -Math.PI / 2, 15, 1);
  row(b, 203, 6, 199, Math.PI, 8, 3);
  row(b, 65, 3, 65, Math.PI, 8, 0);
  row(b, -44, 0, 223, Math.PI, 11, 1, 5);
  row(b, -235, 0, 177, Math.PI / 2, 9, 2);
  delivery(b);
}
