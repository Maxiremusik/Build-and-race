import { sea, floating, hills, hullGeometry } from './coast.js';

const blueGlass = '#20506b';
const steel = '#43586a', amber = '#ffa536', orange = '#eb5d2d', pale = '#ded8ba';
const paint = ['#c04f35', '#297481', '#e59e37', '#496692', '#a73d33', '#c0b99d'];

function container(b, x, y, z, color) {
  b.box(color, x, y, z, 6, 2.75, 2.96, 'container');
  b.detail(() => {
    for (const s of [-1, 1]) {
      b.box('#998d78', x, y + s * 1.28, z, 6.04, .11, 3.04, 'metal');
      b.box(steel, x - 3, y, z + s * .57, .09, 2.53, .09, 'metal');
    }
  });
}

// The white wheelhouse, paired funnels and the yellow chevron on the bow
// identify one ship in the channel and again on the descent from the bridge.
function freighter(b, x, z, yaw, color) {
  b.site(x, sea, z, yaw);
  floating(b, z, () => {
    b.shape('hull', color, 0, .7, 0, 21, 13, 78, Math.PI / 2, 0, 0, 'metal');
    b.shape('hull', '#953c2c', 0, -.2, 0, 22.7, 5, 81, Math.PI / 2);
    b.box(pale, -3, 7.3, 0, 61, .55, 17.8);
    for (const side of [-1, 1]) {
      const dz = side * 10.21;
      b.box(pale, -6.5, 6.67, dz, 43, .31, .42);
      for (const shift of [0, 3.3]) {
        b.beam(amber, [7 + shift, 6.6, dz], [10 + shift, 3.3, dz], 1.16, .49);
        b.beam(amber, [10 + shift, 3.3, dz], [13 + shift, 6.6, dz], 1.16, .49);
      }
      b.shape('pole', yaw ? '#008b9c' : orange, -29, 15, side * 4, 3.7, 17, 3.7);
      b.shape('pole', steel, -29, 23.3, side * 4, 3.82, 3.3, 3.82);
      b.shape('pole', pale, -29, 20.5, side * 4, 3.83, 1.15, 3.83);
    }
    b.box('#ede6d2', -20, 14, 0, 11, 14, 16);
    b.box(steel, -20, 20, 0, 12.3, 2.33, 20);
    b.box(pale, -20, 21.27, 0, 13.6, .55, 21);
    b.box('#eff7ea', -20, 25, 0, .48, 8, .48, 'metal');
    b.box('#f98151', -20, 29, 0, .72, .72, .72, 'light');
    for (const y of [10, 13, 16]) {
      b.box(blueGlass, -20, y, 0, 11.1, 1.34, 16.1, 'windows');
      b.box(pale, -20, y - .94, 0, 11.87, .25, 16.93);
    }
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        const layers = 2 + (i + j) % 3;
        for (let k = 0; k < layers; k++) {
          const x = -10 + i * 6.26, y = 9 + k * 2.82, z = (j - 1.5) * 3.21;
          const c = paint[(i * 3 + j + k) % paint.length];
          if (j === 0 || j === 3) container(b, x, y, z, c);
          else b.box(c, x, y, z, 6, 2.75, 2.96, 'metal');
        }
      }
  }, .21);
}

function crane(b, x, z, yaw) {
  b.site(x, sea + 4, z, yaw);
  for (const dx of [-6, 6]) {
    for (const dz of [-5, 5]) {
      b.box(steel, dx, 1.26, dz, 2.25, 2.52, 6.3, 'metal');
      b.beam(orange, [dx, 2, dz], [dx * .68, 21, dz], 1.56, 1.31, 'metal');
      b.beam(amber, [dx, 6, dz], [dx * .68, 19, -dz], .58);
    }
    b.box(orange, dx, 21, 0, 1.63, 2.05, 14, 'metal');
    b.beam(orange, [dx, 21, 0], [dx * .45, 42, -2], 1.18);
    for (const end of [-18, 19, 36])
      b.beam(steel, [dx * .45, 41, -2], [dx * .46, 25, end], .22);
  }
  b.box(orange, 0, 41.7, -2, 6.9, 1.06, 1.8);
  b.box('#ff6e41', 0, 42.56, -2, .72, .72, .72, 'light');
  b.box(orange, 0, 22.44, 8, 6.5, 1.43, 58, 'metal');
  b.box(amber, 0, 25, 8, 6.5, .38, 58, 'metal');
  b.box(pale, 0, 25.5, -12, 8, 5, 11, 'concrete');
  b.box(blueGlass, 1.8, 20, 15, 3.4, 3.7, 5.4, 'glass');
  for (const sign of [-1, 1]) {
    b.box(steel, sign * 1.72, 16.65, 22, .135, 11, .135, 'metal');
    b.detail(() => {
      for (let i = 0; i < 19; i++)
        b.beam(orange, [sign * 3.14, i % 2 ? 23 : 25, -21 + i * 3],
          [sign * 3.14, i % 2 ? 25 : 23, -18 + i * 3], .33);
    });
  }
  b.box(amber, 0, 11.4, 22, 5.9, .78, 2.65, 'metal');
}

function terminal(b, x, z, yaw) {
  b.site(x, sea, z, yaw);
  b.box('#768287', 0, 1.85, 0, 76, 4.35, 38, 'concrete');
  b.box(amber, 0, 3.72, 19, 76, .61, .29);
  for (let i = 0; i < 9; i++) {
    const dx = (i - 4) * 7.75;
    b.box(steel, dx, 2.6, 19.22, 1.34, 4.88, .87, 'metal');
    for (const row of [-1, 0, 1]) {
      const count = 2 + (i + row + 3) % 4;
      for (let k = 0; k < count; k++) {
        const color = paint[(i + row + 3 * k + 3) % paint.length];
        if (k === count - 1 && row === 1) container(b, dx, 5.39 + k * 2.79, -5.8, color);
        else b.box(color, dx, 5.39 + k * 2.79, row * 3.2 - 9, 6, 2.75, 2.96, 'container');
      }
    }
  }
  for (const dx of [-22, 14]) {
    const a = Math.cos(yaw), s = Math.sin(yaw);
    crane(b, x + dx * a + 9 * s, z + 9 * a - dx * s, yaw);
  }
}

function piers(b) {
  // Caps meet the underside of the 15 m deck. The lower crossing at z=0
  // sits between two bents, with the full track width and camera boom free.
  for (const z of [-84, -52, -15, 15, 52, 88, 126, 160]) {
    b.site(-108, 0, z, 0);
    b.box('#838d8d', 0, 13.34, 0, 14.5, 2.54, 5.46, 'concrete');
    for (const side of [-1, 1]) {
      const x = side * 3.56;
      b.box('#d9c7a6', x, 1, 0, 3.88, 23, 4.67, 'concrete');
      b.box(orange, x, -1, 0, 3.97, 1.42, 4.78);
      b.box('#878f8b', x, sea + 1, 0, 6.36, 4.16, 7.49, 'concrete');
      b.beam('#b8b6ac', [x, 7, 0], [side * 6.43, 12, 0], 1.77, 4.29, 'concrete');
      b.box('#ffca72', side * 7.31, 13.49, 0, .21, .32, 3.3, 'light');
    }
  }
  for (const x of [-68, -35, 0]) {
    b.site(x, 0, 192, 0);
    b.box('#b1afa5', 0, 1.5, 0, 4.25, 26, 7.38, 'concrete');
  }
  for (const x of [24, 58, 94, 113, 144]) {
    b.site(x, 0, 108, 0);
    b.box('#a49a8a', 0, 1, 0, 4.25, 25.65, 7.4, 'concrete');
    b.box('#58616b', 0, 13.59, 0, 5.3, 2, 10.3, 'metal');
  }
}

function silos(b, x, z) {
  b.site(x, sea, z, 0);
  b.box(steel, 0, .72, 0, 66, 2.3, 29, 'concrete');
  for (let i = -2; i <= 2; i++) {
    const x = i * 12.53, h = 21 + Math.abs(i) * 4;
    b.shape('pole', pale, x, h / 2, 0, 12, h, 12, 0, 0, 0, 'metal');
    b.shape('pole', '#bb5d3e', x, h - 3.8, 0, 12.1, 2.08, 12.1);
    b.shape('cone', steel, x, h + 1.1, 0, 12.6, 3.3, 12.6);
    b.box('#fbab66', x, h + 2.9, 0, .48, .48, .48, 'light');
  }
  b.box(steel, 0, 18, 5.75, 60, .56, 2.8, 'metal');
}

export function tidalViaduct(b) {
  hullGeometry(b.p);
  hills(b, '#567585', '#6a807d');
  piers(b);
  freighter(b, -59, 44, 0, '#173952');
  freighter(b, 69, 143, Math.PI, '#b5412c');
  terminal(b, -56, 87, Math.PI);
  terminal(b, 168, -60, -Math.PI / 2);
  terminal(b, -290, -64, Math.PI / 2);
  terminal(b, 272, 49, -Math.PI / 2);
  terminal(b, 69, -194, 0);
  terminal(b, -43, 257, Math.PI);
  silos(b, -212, 83);
  silos(b, 6, -53);
  silos(b, -168, -186);
  silos(b, 161, -217);
  silos(b, 156, 248);
  silos(b, -165, 250);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, x = 373 * Math.cos(a), z = 366 * Math.sin(a);
    b.site(x, sea, z, -a - 1.57);
    b.box('#666f78', 0, 1.72, 0, 92, 4.54, 46, 'concrete');
    b.box('#7c7674', 21, 10.7, -6, 23, 13.4, 24);
    crane(b, x, z, -a - 1.57);
  }
}
