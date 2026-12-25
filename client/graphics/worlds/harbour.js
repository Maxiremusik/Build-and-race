import { form } from './forms.js';
import { hull } from './boats.js';

// A working port: gantry cranes, container ships, tugs, silos, tanks, brick
// sheds and the concrete under the viaduct. Quays have their edge on +z.
const pale = '#cfcabd', dark = '#2a3036', steel = '#6b767d', concrete = '#aaa79b', rust = '#7d4527', glass = '#22414e', chrome = '#b9bfc1';
const signal = '#e5a42b', sodium = '#ffc27a', red = '#ff3b30', white = '#efece2', rubber = '#17191b', brick = '#9c5f45';

const chamfer = (w, d, c) => [[-w, -d + c], [-w, d - c], [-w + c, d], [w - c, d], [w, d - c], [w, -d + c], [w - c, -d], [-w + c, -d]];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Square lattice girder along z between two heights, x is half its width.
function girder(f, x, y, z0, z1, h, bays, w) {
  const at = t => z0 + (z1 - z0) * t;
  for (const s of [-1, 1]) {
    f.bar([s * x, y, z0], [s * x, y, z1], w * 1.5).bar([s * x, y + h, z0], [s * x, y + h, z1], w * 1.5);
    for (let i = 0; i <= bays; i++) f.bar([s * x, y, at(i / bays)], [s * x, y + h, at(i / bays)], w);
    for (let i = 0; i < bays; i++) f.bar([s * x, i % 2 ? y : y + h, at(i / bays)], [s * x, i % 2 ? y + h : y, at((i + 1) / bays)], w);
  }
  for (let i = 0; i <= bays; i += 2) f.bar([-x, y + h, at(i / bays)], [x, y + h, at(i / bays)], w).bar([-x, y, at(i / bays)], [x, y, at(i / bays)], w);
}

// Ship-to-shore crane. Rails run along x, the boom reaches over the water.
// The quay is y = 0, the boom hangs at 23 m, the apex at 42 m.
function crane(f) {
  const tint = finish => f.skin('#ffffff', finish ?? 'matte', true), leg = 6.4, gauge = 7.2;
  for (const z of [-gauge, gauge]) {
    f.skin(steel, 'metal').box(0, .06, z, 20, .1, .22);
    tint().box(0, 2.7, z, 2 * leg + 2.4, 1.3, 1.1, .12);
    for (const s of [-1, 1]) {
      f.skin(steel, 'metal').box(s * leg, 1.5, z, 3.8, .8, .8, .1);
      f.skin(rubber);
      for (const k of [-1.3, -.45, .45, 1.3]) f.at([s * leg + k, .5, z], [0, Math.PI / 2, 0], () => f.lathe(0, 0, 0, [[.4, -.2], [.4, .2]], 8));
      f.skin(signal).box(s * (leg + 2.3), 1.2, z, .5, 1, .7, .06);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * leg, top = s * 4.1;
    tint();
    // Tapered legs, portal tie, bracing and the raked struts of the apex.
    for (const z of [-gauge, gauge]) f.skinOver([[3.2, x, .72, .78], [13, x * .87, .62, .68], [23.4, top, .5, .56]].map(([y, at, w, d]) => chamfer(w, d, .14).map(([u, v]) => [at + u, y, z + v]).reverse()), { crease: .8 });
    f.box(x * .87, 13, 0, .9, 1.1, 2 * gauge, .1).box(top, 23.2, 0, .9, 1.2, 2 * gauge + 1, .1);
    f.tube([[x * .86, 13.4, -gauge + .5], [top, 22.6, gauge - .5]], .22, 6).tube([[x * .97, 3.4, gauge - .4], [x * .88, 12.5, -gauge + .6]], .2, 6);
    f.skinOver([[23.6, top, gauge, .5], [41.6, s * 1.3, 1.6, .34]].map(([y, at, z, w]) => chamfer(w, w, .1).map(([u, v]) => [at + u, y, z + v]).reverse()), { crease: .8 });
    f.tube([[top, 23.8, -gauge], [s * 1.35, 41, 1]], .24, 6);
    // Stays of the boom.
    f.skin(dark, 'metal');
    for (const [z, y] of [[19, 25.6], [35, 25.6], [-19, 25.6]]) f.tube([[s * 1.3, 41.4, 1.5], [s * 2.5, y, z]], .09, 4, { crease: -1 });
  }
  tint().box(0, 41.8, 1.5, 3.8, .7, 1.1, .1).box(0, 32.6, gauge * .56 + .4, 5.4, .5, .5).box(0, 13, -gauge, 2 * leg * .87, .8, .7, .1).box(0, 23.3, -gauge, 8.2, 1, .9, .1).box(0, 23.3, gauge, 8.2, 1, .9, .1);
  girder(tint('metal'), 2.6, 23.3, -21, 37, 2.2, 20, .16);
  f.skin(steel, 'metal').box(0, 23.2, 8, .5, .3, 57).box(3.3, 23.3, 8, 1.1, .08, 57);
  f.tube([[3.85, 24.4, -20], [3.85, 24.4, 36.5]], .04, 4);
  for (let z = -20; z < 37; z += 4) f.bar([3.85, 23.3, z], [3.85, 24.4, z], .05);
  // Machine house, ventilation and the electrical room below it.
  f.skin(white, 'container').box(0, 28, -13.6, 6.4, 4.4, 10.4);
  tint().box(0, 30.35, -13.6, 6.9, .3, 10.9, .06).box(0, 25.7, -13.6, 6.8, .3, 10.8);
  f.skin(steel, 'metal').box(-1, 31, -15, 1.6, 1.2, 2.4, .08).lathe(1.4, 30.4, -11, [[.5, 0], [.5, .8], [.7, .9], [.7, 1.1]], 8);
  for (const s of [-1, 1]) for (const z of [-16.6, -13.6, -10.6]) f.box(s * 3.24, 28.4, z, .08, 1.3, 1.9);
  f.skin(sodium, 'light').box(3.25, 29.7, -11.4, .1, .3, .5).box(-3.25, 29.7, -11.4, .1, .3, .5);
  // Stair tower at one leg.
  f.skin(steel, 'metal');
  for (let i = 0; i < 7; i++) {
    const y = 2.8 + i * 2.95, a = i % 2 ? 1.6 : -1.6, x = leg + 1.4 - i * .34;
    f.bar([x, y, -gauge + 1 - a], [x, y + 2.95, -gauge + 1 + a], .8, .12).box(x, y + 2.95, -gauge + 1 + a * 1.25, 1.1, .08, 1);
    f.bar([x + .45, y + 1, -gauge + 1 - a], [x + .45, y + 3.95, -gauge + 1 + a], .05);
  }
  // Floodlights under the girders and the red lamp on the apex.
  for (const z of [-6, 3, 13, 23, 33]) {
    f.skin(dark, 'metal').box(-2.9, 23, z, .6, .3, .7);
    f.skin('#fff0cf', 'light').box(-2.9, 22.83, z, .5, .06, .56);
  }
  f.skin(red, 'light').box(0, 42.5, 1.5, .5, .7, .5).box(0, 25.9, 37, .4, .4, .4);
}

function craneFar(f) {
  const tint = f.skin('#ffffff', 'matte', true);
  for (const s of [-1, 1]) {
    for (const z of [-7.2, 7.2]) tint.bar([s * 6.4, 0, z], [s * 4.1, 23.6, z], 1.3);
    tint.box(s * 5.6, 13, 0, .9, 1.1, 14.4).bar([s * 5.6, 13, -7], [s * 4.1, 23, 7], .4);
    tint.bar([s * 4.1, 23.6, 7.2], [s * 1.3, 42, 1.6], .8).bar([s * 4.1, 23.8, -7.2], [s * 1.3, 41, 1], .5);
  }
  for (const z of [-7.2, 7.2]) tint.box(0, 2.7, z, 15.4, 1.6, 1.4);
  for (const s of [-1, 1]) {
    tint.box(s * 2.6, 23.3, 8, .4, .4, 58).box(s * 2.6, 25.5, 8, .4, .4, 58);
    const bays = f.lean ? 6 : 10, bay = 58 / bays;
    for (let i = 0; i < bays; i++) tint.bar([s * 2.6, i % 2 ? 23.4 : 25.4, -21 + i * bay], [s * 2.6, i % 2 ? 25.4 : 23.4, -21 + (i + 1) * bay], .26);
  }
  tint.box(0, 41.8, 1.5, 3.8, .7, 1.1);
  f.skin(dark, 'metal');
  for (const [z, y] of [[35, 25.6], [-19, 25.6]]) f.bar([0, 41.4, 1.5], [0, y, z], .2);
  f.skin(white, 'container').box(0, 28, -13.6, 6.4, 4.4, 10.4);
  f.skin('#ffffff', 'matte', true).box(0, 30.35, -13.6, 6.9, .4, 10.9).box(0, 25.7, -13.6, 6.8, .4, 10.8);
  f.skin('#fff0cf', 'light').box(-2.9, 22.9, 13, .5, .14, 40);
  f.skin(red, 'light').box(0, 42.6, 1.5, .7, .9, .7);
}

// Trolley with the driver's cab, ropes and a container. It rides at z = 0.
function hoist(f) {
  f.skin(signal).box(0, 22.9, 0, 4.6, .6, 4, .08);
  f.skin(white).box(-1.3, 20.9, 3.4, 2, .24, 2.6, .05).box(-1.3, 22.5, 3.4, 2, .2, 2.6, .05);
  f.skin(glass, 'tinted').box(-1.3, 21.7, 3.4, 1.84, 1.5, 2.4);
  f.skin(white);
  for (const x of [-2.26, -.34]) for (const z of [2.2, 4.6]) f.box(x, 21.7, z, .12, 1.7, .12);
  f.skin(sodium, 'light').box(-1.3, 22.34, 3.4, 1.2, .05, 1.2);
  f.skin(dark, 'metal');
  for (const x of [-1.9, 1.9]) for (const z of [-.9, .9]) f.tube([[x * .8, 22.7, z], [x, 11.2, z]], .045, 4, { crease: -1 });
  f.skin(signal, 'metal').box(0, 10.9, 0, 6.1, .34, .5).box(0, 11.1, 0, 3.6, .5, 1.6, .06);
  for (const x of [-2.9, 2.9]) f.box(x, 10.85, 0, .34, .4, 2.5);
}

function hoistFar(f) {
  f.skin(signal).box(0, 22.9, 0, 4.6, .6, 4).box(0, 11, 0, 6.1, .5, 2.2);
  f.skin(white).box(-1.3, 21.7, 3.4, 2, 1.8, 2.6);
  f.skin(glass, 'tinted').box(-1.3, 21.7, 3.4, 2.04, 1.2, 2.2);
  f.skin(dark, 'metal').box(-1.7, 17, 0, .1, 11.6, .1).box(1.7, 17, 0, .1, 11.6, .1);
}

// Six metre box with corner posts and doors, colour from the instance.
function container(f) {
  f.skin('#ffffff', 'container', true).box(0, 0, 0, 5.92, 2.6, 2.86);
  f.skin('#ffffff', 'matte', true);
  for (const x of [-2.96, 2.96]) for (const z of [-1.42, 1.42]) f.box(x, 0, z, .17, 2.74, .17);
  for (const y of [-1.3, 1.3]) for (const s of [-1, 1]) f.box(0, y, s * 1.42, 5.8, .14, .13).box(s * 2.96, y, 0, .13, .14, 2.7);
  f.skin(chrome, 'metal');
  for (const z of [-.95, -.45, .45, .95]) f.box(3.0, 0, z, .05, 2.3, .06);
  f.skin(dark).box(3.0, 0, 0, .03, 2.4, .04);
  f.skin(white).box(3.0, .7, .7, .03, .3, .3);
}
const containerFar = f => f.skin('#ffffff', 'container', true).box(0, 0, 0, 6, 2.72, 2.96);

// Twelve metres of quay wall: fenders, ladder, bollards, kerb and crane rail.
// The top edge is y = 0 at z = 0, water 4 m below.
function berth(f) {
  f.skin('#8d8a7e', 'concrete').box(0, -.35, -.2, 12, .9, 1, .08);
  f.skin(signal).box(0, .12, -.05, 12, .06, .5);
  f.skin('#3a4136', 'concrete').box(0, -4.2, .12, 12, 2.6, .5);
  f.skin(rust).box(-1.6, -2, .32, .5, 2.6, .05).box(4.6, -1.9, .32, .3, 2.4, .05);
  for (const x of [-4, 2]) {
    f.skin(dark, 'metal').box(x, -1.7, .4, 1.5, 3.2, .3, .06);
    f.skin(rubber);
    for (const y of [-.8, -2.6]) f.at([x, y, .55], [0, Math.PI / 2, 0], () => f.lathe(0, 0, 0, [[.5, 0], [.62, .2], [.5, .5], [.2, .52]], 10));
  }
  f.skin(steel, 'metal');
  for (const x of [4.9, 5.5]) f.box(x, -2.2, .46, .07, 4.4, .07);
  for (let y = -4; y < 0; y += .45) f.box(5.2, y, .46, .6, .05, .05);
  f.skin(dark, 'metal').lathe(-1, .1, -.9, [[.42, 0], [.3, .15], [.26, .5], [.44, .62], [.4, .82], [0, .88]], 10);
}

// Container ship, bow +z, 78 m. Boxes stand on the deck at y = 6.4.
export const holds = { deck: 6.5, from: -13, rows: 7, step: 6.3 };
function freighterFar(f) {
  const beam = t => 8.4 * (1 - Math.max(0, (t - .72) / .28) ** 2.2) ** .8 * (.9 + .1 * Math.min(1, t * 7)) + .05;
  hull(f, 78, {
    beam, deck: t => 5.4 + 2.4 * Math.max(0, t - .8) ** 1.3 * 6, keel: t => 3.2 - 1.6 * t ** 8, bulwark: 1, stations: 8, flare: .86,
    skin: () => f.skin('#ffffff', 'matte', true), bottom: () => f.skin('#7f3327'), deckSkin: () => f.skin('#6f4a3a', 'metal'),
  });
  f.skin(steel, 'metal').box(0, 5.7, 9, 14, 1.1, 46);
  f.skin(white, 'windows').box(0, 9.95, -24, 15.2, 8.7, 9.5).box(0, 17.2, -24, 13.2, 5.8, 9);
  f.skin(white).box(0, 21.4, -21.6, 18.4, 1.7, 5).box(0, 24.05, -21.3, 18, .3, 5.4);
  for (const y of [8.5, 11.4, 14.3, 17.2]) f.box(0, y, -24, 16, .16, 10.8);
  f.skin(glass, 'tinted').box(0, 23.1, -21.3, 17.6, 1.7, 4.6);
  f.skin('#ffffff', 'matte', true).box(0, 23, -28.6, 4.6, 10, 4.2);
  f.skin(dark, 'metal').box(0, 28.4, -28.4, 4.5, 1.2, 4.1);
  f.skin(chrome, 'metal').box(0, 27.7, -21, .3, 7.4, .3).box(0, 11.3, 34, .3, 7.4, .3);
  f.skin('#ffeec4', 'light').box(0, 31.7, -21, .4, .5, .4).box(0, 15.2, 34, .4, .5, .4);
  f.skin(sodium, 'light').box(0, 21, -18.9, 13, .1, .2);
}

function freighter(f) {
  const length = 78, beam = t => 8.4 * (1 - Math.max(0, (t - .72) / .28) ** 2.2) ** .8 * (.9 + .1 * Math.min(1, t * 7)) + .05;
  hull(f, length, {
    beam, deck: t => 5.4 + 2.4 * Math.max(0, t - .8) ** 1.3 * 6, keel: t => 3.2 - 1.6 * t ** 8, bulwark: 1, stations: 17, flare: .86,
    skin: () => f.skin('#ffffff', 'matte', true), bottom: () => f.skin('#7f3327'), deckSkin: () => f.skin('#6f4a3a', 'metal'),
  });
  // Waterline band, draught marks, rust below the hawse pipes, anchors.
  f.skin(white);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) f.box(s * 7.5, 1 + i * .5, -33, .08, .2, .5);
  f.skin(rust);
  for (const s of [-1, 1]) f.box(s * 5.5, 4.1, 32.4, .5, 2.4, .5);
  f.skin(dark, 'metal');
  for (const s of [-1, 1]) f.box(s * 6, 4.8, 31.6, .9, 1.1, .9, .2);
  // Hatches and lashing bridges.
  f.skin(steel, 'metal').box(0, 5.7, 9, 14, 1.1, 46, .1);
  f.skin('#8a9298', 'metal');
  for (let i = 0; i <= 7; i++) {
    const z = holds.from + (i - .5) * holds.step;
    for (const x of [-7, -2.4, 2.4, 7]) f.box(x, 7.8, z, .22, 4, .22);
    f.box(0, 9.8, z, 14.4, .18, .4).box(0, 7.6, z, 14.4, .12, .3);
  }
  // Accommodation with bridge wings, funnel, masts and boats.
  const house = [[0, 15.4, 9.6], [2.9, 15, 9.4], [5.8, 13.6, 9.2], [8.7, 13.2, 9], [11.6, 12.8, 8.6]];
  for (const [y, w, d] of house) {
    f.skin(white, 'windows').box(0, 5.6 + y + 1.45, -24, w, 2.9, d);
    f.skin(white).box(0, 5.6 + y + 2.9, -24, w + 1, .16, d + 1.4);
    f.skin(chrome, 'metal');
    for (const s of [-1, 1]) f.box(s * (w / 2 + .45), 5.6 + y + 3.6, -24, .05, .06, d + 1.3);
    f.box(0, 5.6 + y + 3.6, -24 + d / 2 + .65, w + .9, .06, .05);
  }
  f.skin(white).box(0, 21.2, -21.6, 18.4, .3, 5, .08).box(0, 21.8, -21.4, 17.6, 1, 4.2, .06);
  f.skin(glass, 'tinted').skinOver([[22.3, 0], [23.9, .5]].map(([y, out]) => [[-8.7, y, -23.4], [8.7, y, -23.4], [8.7, y, -19.4 + out], [-8.7, y, -19.4 + out]]), { caps: false });
  f.skin(white).box(0, 24.05, -21.3, 18, .3, 5.4, .08);
  for (let x = -8.7; x <= 8.8; x += 1.74) f.box(x, 23.1, -19.12, .12, 1.6, .16);
  f.skin('#ffffff', 'matte', true).box(0, 24.6, -28.4, 4.4, 6.4, 4, .3).box(0, 19, -29.6, 5.4, 5, 3, .2);
  f.skin(dark, 'metal').box(0, 28.2, -28.4, 4.5, 1, 4.1, .2);
  for (const x of [-1, 0, 1]) f.lathe(x, 28.4, -28.4, [[.34, 0], [.34, 1.5]], 7);
  f.skin(white).box(0, 25.6, -28.4, 4.5, 1, 4.1);
  f.skin(chrome, 'metal').tube([[0, 24, -21], [0, 31.5, -21]], [.2, .1], 6).box(0, 28.6, -21, 3.6, .14, .2).box(0, 30, -20.7, 2.4, .3, .2).tube([[0, 7.6, 34], [0, 15, 34]], [.2, .1], 6);
  f.skin('#e4632c').box(-8, 14.4, -25, 2, 1.6, 5.4, .6).box(8, 14.4, -25, 2, 1.6, 5.4, .6);
  f.skin('#ffeec4', 'light').box(0, 31.7, -21, .3, .4, .3).box(0, 15.2, 34, .3, .4, .3);
  f.skin(sodium, 'light');
  for (const x of [-6, 0, 6]) f.box(x, 21, -18.9, .7, .1, .2);
  for (const s of [-1, 1]) for (const y of [8.2, 11.1, 14]) f.box(s * 7.6, y, -18.9, .3, .12, .3);
  f.skin('#ff4030', 'light').box(9.1, 22.4, -21, .2, .4, .5);
  f.skin('#3dff8a', 'light').box(-9.1, 22.4, -21, .2, .4, .5);
}

function tug(f) {
  hull(f, 21, {
    beam: t => 3.6 * (1 - Math.max(0, (t - .62) / .38) ** 2.4) ** .7 * (.86 + .14 * Math.min(1, t * 6)) + .04, deck: t => 1.5 + 1.5 * t ** 2.4, keel: () => 1.4, bulwark: .8, stations: 12,
    skin: () => f.skin('#ffffff', 'matte', true), bottom: () => f.skin('#7f3327'), deckSkin: () => f.skin('#5d6a5e', 'metal'),
  });
  f.skin(rubber);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) f.at([s * 3.75, 1.7 + i * .07, -7 + i * 2.6], [Math.PI / 2, Math.PI / 2, 0], () => f.lathe(0, 0, 0, [[.34, -.18], [.58, -.1], [.58, .1], [.34, .18]], 9));
  f.tube([[-2, 3.3, 9.3], [0, 3.6, 10.7], [2, 3.3, 9.3]], .4, 7);
  f.skin(white).box(0, 3.4, .8, 4.6, 2.6, 7.4, .16).box(0, 4.8, .8, 5, .16, 7.9);
  f.skin(glass, 'tinted').skinOver([[5.5, 0], [7, .35]].map(([y, out]) => [[-1.9 - out * .4, y, -1.4], [1.9 + out * .4, y, -1.4], [1.9 + out * .4, y, 3 + out], [-1.9 - out * .4, y, 3 + out]]), { caps: false });
  f.skin(white).box(0, 5.2, .8, 3.8, .7, 4.4, .06).box(0, 7.1, 1, 4.5, .24, 5.4, .06);
  for (const x of [-1.95, -.65, .65, 1.95]) f.box(x, 6.2, 3.15, .14, 1.6, .16);
  f.skin('#ffffff', 'matte', true).box(-1.2, 6.2, -2.6, .9, 3.2, 1.1, .2).box(1.2, 6.2, -2.6, .9, 3.2, 1.1, .2);
  f.skin(dark).box(-1.2, 7.7, -2.6, .94, .5, 1.14).box(1.2, 7.7, -2.6, .94, .5, 1.14);
  f.skin(chrome, 'metal').tube([[0, 7.2, 0], [0, 12, -.4]], [.14, .06], 5).box(0, 9.6, -.2, 1.8, .1, .12).lathe(0, 2.1, -7.4, [[.7, 0], [.7, .5], [1.1, .6], [1.1, .8]], 9);
  f.skin('#ffeec4', 'light').box(0, 12.1, -.4, .2, .3, .2).box(0, 7.3, 3.4, .8, .2, .2);
  f.skin(sodium, 'light').box(0, 4.55, -3.05, 1.6, .16, .1);
}

function tugFar(f) {
  hull(f, 21, {
    beam: t => 3.6 * (1 - Math.max(0, (t - .62) / .38) ** 2.4) ** .7 * (.86 + .14 * Math.min(1, t * 6)) + .04, deck: t => 1.5 + 1.5 * t ** 2.4, keel: () => 1.4, bulwark: .8, stations: 6,
    skin: () => f.skin('#ffffff', 'matte', true), bottom: () => f.skin('#7f3327'), deckSkin: () => f.skin('#5d6a5e', 'metal'),
  });
  f.skin(white).box(0, 3.5, .8, 4.6, 2.7, 7.4).box(0, 7.1, 1, 4.5, .24, 5.4).box(0, 5.2, .8, 3.8, .7, 4.4);
  f.skin(glass, 'tinted').box(0, 6.2, 1, 4, 1.5, 4.6);
  f.skin('#ffffff', 'matte', true).box(-1.2, 6.2, -2.6, .9, 3.2, 1.1).box(1.2, 6.2, -2.6, .9, 3.2, 1.1);
  f.skin(chrome, 'metal').box(0, 9.6, -.2, .2, 4.8, .2);
  f.skin('#ffeec4', 'light').box(0, 12.1, -.4, .2, .3, .2);
}

// Battery of grain silos, 62 m along x: ribbed drums, conveyor and lift tower.
function silo(f) {
  f.skin(concrete, 'concrete').box(0, .9, 0, 64, 1.8, 15, .1);
  for (let i = -2; i <= 2; i++) {
    const x = i * 11.6 - 3, r = 5.4;
    f.skin('#ffffff', 'metal', true).lathe(x, 5, 0, [[r, 0], [r, 17]], 22, { caps: false });
    f.skin('#cfd2cd', 'metal');
    for (const y of [7.6, 12, 16.4]) f.lathe(x, y, 0, [[r + .01, -.1], [r + .14, 0], [r + .01, .1]], 22, { caps: false });
    f.skin('#ffffff', 'metal', true).lathe(x, 22, 0, [[r + .1, 0], [r + .1, .3], [1.2, 3.1], [1.2, 3.7], [0, 3.9]], 22);
    f.skin(concrete, 'concrete').lathe(x, 1.6, 0, [[r - .5, 0], [r - .5, 3.5]], 14);
    f.skin(rust).lathe(x, 20.6, 0, [[r + .03, 0], [r + .03, .9]], 22, { caps: false });
    f.skin(dark).box(x, 2.8, 4.8, 1.6, 2.4, .5, .05);
    f.skin(steel, 'metal');
    for (const s of [-.25, .25]) f.box(x + 3.4 + s, 13, r - 1.2, .06, 17, .06);
    for (let y = 5; y < 22; y += 2.2) f.box(x + 3.4, y, r - 1.2, 1, .06, .5);
    f.skin(sodium, 'light').box(x, 4.4, 5.2, .6, .14, .3);
  }
  // Conveyor gallery on trestles, lift tower with a stair, chutes.
  f.skin('#a9aaa2', 'container').box(-1, 28.2, 0, 60, 2.6, 2.8);
  f.skin(steel, 'metal').box(-1, 29.6, 0, 60.4, .16, 3.4).box(-1, 26.8, 0, 60.4, .2, 3.6);
  for (let x = -26.2; x < 24; x += 11.6) {
    f.bar([x, 25.6, -1], [x, 26.8, -1.4], .2).bar([x, 25.6, 1], [x, 26.8, 1.4], .2);
    f.tube([[x + 2.4, 26.8, 0], [x + .6, 25.4, 0]], .35, 7);
  }
  f.skin(pale, 'concrete').box(28.4, 17, 0, 6.6, 34, 7.4, .12);
  f.skin(steel, 'metal').box(28.4, 34.3, 0, 7.4, .5, 8.2);
  f.skin(pale, 'windows').box(28.4, 31, 0, 6.8, 6, 7.6);
  f.skin(rust).box(26.4, 27, 3.74, .5, 6, .03).box(29.8, 25, 3.74, .3, 9, .03);
  f.skin(red, 'light').box(28.4, 35, 0, .4, .8, .4);
}

function siloFar(f) {
  for (let i = -2; i <= 2; i++) {
    const x = i * 11.6 - 3;
    f.skin('#ffffff', 'metal', true).lathe(x, 0, 0, [[5.4, 0], [5.4, 22], [1.2, 25], [0, 25.6]], 12);
    f.skin(rust).lathe(x, 20.6, 0, [[5.45, 0], [5.45, .9]], 12);
  }
  f.skin('#a9aaa2', 'container').box(-1, 28.2, 0, 60, 2.8, 3.2);
  f.skin(pale, 'concrete').box(28.4, 17, 0, 6.6, 35, 7.4);
  f.skin(sodium, 'light').box(-3, 4.4, 5.3, 48, .12, .1);
}

// Oil tank with a spiral stair, radius 9.
function tank(f) {
  const r = 9, h = 12, sides = 28;
  f.skin(concrete, 'concrete').lathe(0, 0, 0, [[r + .6, -.4], [r + .6, .3], [r, .3]], sides);
  f.skin('#ffffff', 'metal', true).lathe(0, .3, 0, [[r, 0], [r, h], [r * .5, h + 1.1], [0, h + 1.4]], sides);
  f.skin('#ffffff', 'matte', true);
  for (const y of f.lean ? [5.1, 9.9] : [2.7, 5.1, 7.5, 9.9]) f.lathe(0, y, 0, [[r + .01, 0], [r + .09, .06], [r + .01, .12]], sides, { caps: false });
  f.skin(rust);
  for (const a of [.4, 1.9, 2.3, 4.4, 5.6]) f.at([Math.sin(a) * (r + .02), 9.4, Math.cos(a) * (r + .02)], [a, 0, 0], () => f.box(0, 0, 0, .3 + .3 * (a % 1), 4.6, .04));
  f.skin(steel, 'metal');
  const steps = f.lean ? 11 : 22, turn = Array.from({ length: steps + 1 }, (_, i) => [i / steps * 2.6 - .6, .6 + i / steps * h]);
  for (const [a, y] of turn) f.at([Math.sin(a) * (r + .5), y, Math.cos(a) * (r + .5)], [a, 0, 0], () => f.box(0, 0, 0, 22 / steps, .07, .9));
  for (const up of f.lean ? [1.1] : [.6, 1.1]) f.tube(turn.map(([a, y]) => [Math.sin(a) * (r + .92), y + up, Math.cos(a) * (r + .92)]), .035, 4);
  f.tube(Array.from({ length: sides + 1 }, (_, i) => [Math.sin(i / sides * 6.2832) * (r - .1), h + 1.4, Math.cos(i / sides * 6.2832) * (r - .1)]), .04, 4);
  f.tube([[r + .4, .9, -2], [r + 3, .9, -2], [r + 3, .9, 8], [r + 6, .9, 8]], .24, 8).tube([[r + .4, .9, -3], [r + 4, .9, -3], [r + 4, .9, 7], [r + 6, .9, 7]], .16, 7);
  f.skin(sodium, 'light').box(Math.sin(2) * (r + .5), h + 2, Math.cos(2) * (r + .5), .4, .2, .4);
}

function tankFar(f) {
  f.skin('#ffffff', 'metal', true).lathe(0, 0, 0, [[9, 0], [9, 12.3], [4.5, 13.4], [0, 13.7]], 20);
  f.skin('#ffffff', 'matte', true).lathe(0, 7.5, 0, [[9.02, 0], [9.02, .3]], 20, { caps: false });
  f.skin(steel, 'metal').bar([7.4, .4, 6], [9.2, 6.6, -2.4], .2, .9).bar([9.2, 6.6, -2.4], [3.6, 12.8, -8.8], .2, .9);
}

// Brick shed with three gables, 36 × 20 m, loading doors on +z.
function shed(f) {
  const w = 36, d = 20, bay = 12, eaves = 7.4, peak = 11.4;
  f.skin(concrete, 'concrete').box(0, .5, .8, w + .8, 1.2, d + 2.4, .06);
  f.skin('#ffffff', 'brick', true).box(0, 1 + eaves / 2 - .5, 0, w, eaves, d);
  for (let i = -1; i <= 1; i++) {
    const x = i * bay, a = bay / 2, y = eaves + .5;
    f.skin('#ffffff', 'brick', true).face([[x - a, y, d / 2], [x + a, y, d / 2], [x, peak, d / 2]]).face([[x + a, y, -d / 2], [x - a, y, -d / 2], [x, peak, -d / 2]]);
    f.skin('#8a4a35', 'roof');
    f.face([[x - a - .1, y - .1, d / 2 + .5], [x, peak + .1, d / 2 + .5], [x, peak + .1, -d / 2 - .5], [x - a - .1, y - .1, -d / 2 - .5]]);
    f.face([[x + a + .1, y - .1, -d / 2 - .5], [x, peak + .1, -d / 2 - .5], [x, peak + .1, d / 2 + .5], [x + a + .1, y - .1, d / 2 + .5]]);
    // Coping, rooflight, round window, hoist beam, sliding door and lamp.
    f.skin(pale);
    for (const s of [-1, 1]) f.bar([x + s * (a + .1), y - .1, d / 2 + .3], [x, peak + .2, d / 2 + .3], .5, .22);
    f.skin(glass, 'glass');
    for (const z of [-5, 0, 5]) f.face([[x + a * .72, y + (peak - y) * .3 + .1, z - 1.6], [x + a * .3, y + (peak - y) * .72 + .1, z - 1.6], [x + a * .3, y + (peak - y) * .72 + .1, z + 1.6], [x + a * .72, y + (peak - y) * .3 + .1, z + 1.6]]);
    f.at([x, peak - 1.8, d / 2 + .06], [0, Math.PI / 2, 0], () => { f.skin(pale).lathe(0, 0, 0, [[1, -.1], [1, .1], [.74, .1]], 14); f.skin('#ffd08a', 'neon').lathe(0, 0, 0, [[.74, 0], [.74, .04]], 14); });
    f.skin(steel, 'metal').box(x, 5.7, d / 2 + .3, 9.6, .16, .3);
    f.skin('#ffffff', 'planks', true).box(x - 2.2, 3.4, d / 2 + .22, 4.2, 4.6, .16);
    f.skin('#2b2320').box(x + 2.2, 3.3, d / 2 + .03, 4, 4.4, .08);
    f.skin('#ffcf8e', 'neon').box(x + 2.2, 3.1, d / 2 + .06, 3.6, 3.8, .06);
    f.skin(dark).box(x + 1.6, 2.3, d / 2 + .1, 1.4, 2.2, .06).box(x + 3.2, 2, d / 2 + .1, 1, 1.6, .06);
    f.skin(steel, 'metal').tube([[x, 6.8, d / 2 + .1], [x, 7.1, d / 2 + .9], [x, 6.8, d / 2 + 1.2]], .06, 5);
    f.lathe(x, 6.4, d / 2 + 1.2, [[.5, 0], [.16, .4]], 8);
    f.skin(sodium, 'light').box(x, 6.42, d / 2 + 1.2, .34, .08, .34);
    f.skin(rubber).box(x - 2.2, .9, d / 2 + 2.02, 3.4, .5, .16).box(x + 2.2, .9, d / 2 + 2.02, 3.4, .5, .16);
  }
  // Arched windows with pilasters along both long walls.
  for (const s of [-1, 1]) for (let z = -7.5; z <= 7.6; z += 5) {
    f.skin('#ffffff', 'brick', true).box(s * (w / 2 + .12), 4.2, z + 2.5, .4, eaves - .2, .7);
    f.skin(pale).box(s * (w / 2 + .1), 3, z, .3, .2, 2.4);
    f.skin('#39454c', 'windows').box(s * (w / 2 + .05), 4.6, z, .2, 3, 2.05);
  }
  f.skin(steel, 'metal').lathe(-6, eaves + .4, -4, [[.45, 0], [.45, 3], [.7, 3.2], [.1, 3.7]], 8).lathe(6, eaves + .4, 4, [[.45, 0], [.45, 3], [.7, 3.2], [.1, 3.7]], 8);
}

function shedFar(f) {
  f.skin('#ffffff', 'brick', true).box(0, 3.9, 0, 35.9, 7.8, 19.9);
  for (let i = -1; i <= 1; i++) {
    f.skin('#ffffff', 'brick', true).face([[i * 12 - 6, 7.9, 10.02], [i * 12 + 6, 7.9, 10.02], [i * 12, 11.4, 10.02]]);
    f.skin('#8a4a35', 'roof').prism([[-6, -10.4], [6, -10.4], [6, 10], [-6, 10]].map(([x, z]) => [i * 12 + x, z]), 7.8, 7.9);
    f.face([[i * 12 - 6.1, 7.8, 10.4], [i * 12, 11.5, 10.4], [i * 12, 11.5, -10.4], [i * 12 - 6.1, 7.8, -10.4]]).face([[i * 12 + 6.1, 7.8, -10.4], [i * 12, 11.5, -10.4], [i * 12, 11.5, 10.4], [i * 12 + 6.1, 7.8, 10.4]]);
    f.skin('#ffcf8e', 'neon').box(i * 12 + 2, 3.2, 10.05, 3.6, 3.8, .08);
  }
  f.skin('#39454c', 'windows').box(0, 4.5, 0, 36.2, 3, 15);
}

// Gantry on rubber tyres that straddles four rows of the yard, rows along x.
function stacker(f, plain) {
  const tint = f.skin('#ffffff', 'matte', true), bevel = plain ? 0 : .08;
  for (const x of [-3.4, 3.4]) {
    for (const z of [-8, 8]) tint.box(x, 7.6, z, .7, 13, .7, bevel);
    tint.box(x, 14.6, 0, .9, 1.4, 18.4, bevel);
  }
  for (const z of [-8, 8]) {
    tint.box(0, 1.6, z, 9.4, .8, .9, bevel);
    f.skin(rubber);
    if (plain) f.box(-3.2, .8, z, 3, 1.4, .6).box(3.2, .8, z, 3, 1.4, .6);
    else for (const x of [-4, -2.4, 2.4, 4]) f.at([x, .8, z], [0, Math.PI / 2, 0], () => f.lathe(0, 0, 0, [[.6, -.34], [.8, -.22], [.8, .22], [.6, .34]], 10));
    f.skin('#ffffff', 'matte', true);
  }
  f.skin(signal).box(0, 15, 2.4, 5.6, .7, 2.8, bevel);
  f.skin(glass, 'tinted').box(-2.4, 13, 4.6, 1.6, 1.7, 1.9, bevel);
  f.skin(white).box(-2.4, 14, 4.6, 1.8, .2, 2.1).box(4.4, 2.8, -7.4, 1.2, 1.8, 3, bevel);
  f.skin(dark, 'metal');
  for (const x of [-1.7, 1.7]) for (const z of [1.6, 3.2]) f.bar([x, 14.6, z], [x, 10.6, z], .07);
  f.skin(signal, 'metal').box(0, 10.4, 2.4, 6, .3, 2.4);
  f.skin('#fff0cf', 'light').box(-3.4, 13.8, -5, .5, .1, .5).box(3.4, 13.8, 5, .5, .1, .5);
  f.skin(red, 'light').box(0, 15.7, -8.6, .3, .3, .3);
}

// Distant stand-in for the floodlight mast of the airport forms.
function mastFar(f) {
  f.skin('#8b9599', 'metal').box(0, 9.5, 0, .36, 19, .36).box(0, 18.3, .1, 3.6, .9, .3);
  f.skin('#fff0cf', 'light').box(0, 18.95, .3, 3.4, .36, .06).box(0, 18.05, .3, 2.4, .36, .06);
}

// Hammerhead of the viaduct. The deck rests on y = 0, the road runs along z.
// Twin columns stand 7 m apart and disappear in the pile cap at the waterline.
function bentFar(f, height) {
  for (const s of [-1, 1]) {
    f.skin('#c9c1ae', 'concrete').prism(chamfer(1.7, 2.1, .5).map(([u, v]) => [s * 3.4 + u, v]), -height, -3);
    f.skin('#d5682f').prism(chamfer(1.74, 2.14, .5).map(([u, v]) => [s * 3.4 + u, v]), -9.4, -8.2);
  }
  f.skin('#cdc5b2', 'concrete').skinOver([-7, -4.8, 4.8, 7].map(x => {
    const low = Math.abs(x) > 5 ? -1.9 : -3.7;
    return [[x, -.44, -2.5], [x, -.44, 2.5], [x, low, 2.3], [x, low, -2.3]].reverse();
  }), { crease: .8 });
  f.skin('#8d897c', 'concrete').box(0, 1 - height, 0, 13.2, 4, 7.8);
}

function bent(f, height) {
  const water = -height;
  for (const s of [-1, 1]) {
    f.skin('#c9c1ae', 'concrete').skinOver([[water - 1, 1.9, 2.3], [-7.4, 1.65, 2.05], [-3.6, 1.65, 2.05]].map(([y, w, d]) => chamfer(w, d, .5).map(([u, v]) => [s * 3.4 + u, y, v]).reverse()), { crease: .8 });
    f.skin('#4a4f3e', 'concrete').prism(chamfer(1.96, 2.36, .5).map(([u, v]) => [s * 3.4 + u, v]), water, water + 2.6);
    f.skin('#d5682f').prism(chamfer(1.74, 2.14, .5).map(([u, v]) => [s * 3.4 + u, v]), -9.4, -8.2);
    // Drain pipe, rust runs, bearings.
    f.skin(steel, 'metal').tube([[s * 5.3, water + 2, 1.2], [s * 5.2, -4, 1.2], [s * 6.2, -1.4, 1.2]], .13, 6);
    f.skin('#9b8264', 'concrete').box(s * 3.4 + .8, -5.4, 2.06, .22, 3.4, .02).box(s * 3.4 - .9, -6, -2.06, .26, 4.2, .02);
    f.skin(dark, 'metal').box(s * 4.6, -.28, 0, 1.4, .3, 2.6);
    f.skin(sodium, 'light').box(s * 7.03, -1.25, 0, .1, .16, 1.3);
  }
  f.skin('#cdc5b2', 'concrete').skinOver([-7, -4.8, 4.8, 7].map(x => {
    const low = Math.abs(x) > 5 ? -1.9 : -3.7;
    return [[x, -.44, -2.5], [x, -.44, 2.5], [x, low + .4, 2.5], [x, low, 2.1], [x, low, -2.1], [x, low + .4, -2.5]].reverse();
  }), { crease: .8 });
  f.skin('#8d897c', 'concrete').prism(chamfer(6.6, 3.9, 1).map(([u, v]) => [u, v]), water - 3, water + 1.1, { bevel: .2 });
  f.skin('#3a4136', 'concrete').prism(chamfer(6.66, 3.96, 1), water - 2, water + .5);
  f.skin(rubber);
  for (const x of [-4.4, 0, 4.4]) for (const s of [-1, 1]) f.box(x, water + .3, s * 4.1, .7, 2, .4, .08);
}

// Portal pylon of the cable bridge: one leg, its girder and stays. The road
// runs along z, x = 10.6 is the middle of the leg.
function pylon(f) {
  const at = [[-28, 1.9, 2.5], [-15, 1.5, 2.1], [0, 1.15, 1.6], [12, .92, 1.3], [24, .78, 1.1]];
  const ring = ([y, w, d]) => chamfer(w, d, .32).map(([u, v]) => [10.6 + u, y, v]).reverse();
  f.skin('#c9c1ae', 'concrete').skinOver(at.slice(0, 3).map(ring), { crease: .8 });
  f.skin('#e4dcc6', 'concrete').skinOver(at.slice(2).map(ring), { crease: .8 });
  f.skin('#d5682f').prism(chamfer(.86, 1.18, .32).map(([u, v]) => [10.6 + u, v]), 20.6, 24.1).prism(chamfer(1.2, 1.66, .32).map(([u, v]) => [10.6 + u, v]), .2, 1);
  f.skin('#8d897c', 'concrete').prism(chamfer(3.4, 4, .8).map(([u, v]) => [10.6 + u, v]), -30, -25, { bevel: .2 });
  f.skin(dark, 'metal');
  for (let k = 0; k < 5; k++) f.box(10.6, 21.6 - k * 1.8, 0, .5, .5, 2.7, .06);
  f.skin('#ded8c8');
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) f.tube([[10.6, 21.6 - k * 1.8, s * 1.1], [10.6, .3, s * (36 - k * 6.4)]], .09, 5, { crease: -1 });
  f.skin('#d5682f');
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) f.box(10.6, .15, s * (36.1 - k * 6.4), .5, .6, .8);
  f.skin(red, 'light').box(10.6, 24.5, 0, .4, .6, .4);
  f.skin(sodium, 'neon').box(9.7, 9, 0, .08, 14, .2);
}

function pylonbeam(f) {
  f.skin('#e4dcc6', 'concrete').skinOver([-9.9, -5, 0, 5, 9.9].map(x => {
    const drop = 1.3 + .012 * x * x;
    return [[x, 22.9, -.8], [x, 22.9, .8], [x, 22.9 - drop, .7], [x, 22.9 - drop, -.7]].reverse();
  }), { crease: .7 });
  f.skin(sodium, 'neon').box(0, 21.52, 0, 9, .06, .3);
}

// Thirteen metres of bridge girder beside the road, x = 0 its middle.
function girderbeam(f) {
  const outline = [[-.7, -.1], [.7, -.1], [.95, -.7], [.6, -1.7], [-.6, -1.7], [-.7, -.7]], row = z => outline.map(([x, y]) => [x, y, z]);
  f.skin('#a7b0b1', 'metal').skinOver([row(-6.5), row(6.5)], { crease: .9 });
  f.skin('#7d6f4e', 'planks').box(0, -.07, 0, 1.3, .06, 13);
  f.skin('#d5682f').box(-.97, -.62, 0, .05, .16, 13).box(.97, -.62, 0, .05, .16, 13);
  f.skin('#8b9598', 'metal');
  for (const z of f.lean ? [-6.4] : [-6.4, -3.2, 0, 3.2]) f.skinOver([-.06, .06].map(o => outline.map(([x, y]) => [x * 1.08, (y + .9) * 1.05 - .9, z + o])), { crease: .9 });
  for (let z = -5.7; z < 6.5; z += f.lean ? 3.24 : 1.62) f.bar([.3, -.1, z], [.3, 1, z], .07, .1);
  f.tube([[.3, 1.02, -6.5], [.3, 1.02, 6.5]], .06, 5);
  if (!f.lean) for (const y of [.3, .66]) f.tube([[.3, y, -6.5], [.3, y, 6.5]], .025, 3);
}

// Heap of four-legged breakwater blocks.
function dolosse(f) {
  const spots = [[0, 0, 0, 0, 0], [2.7, -.5, 1.2, 1.1, .7], [-2.4, -.4, 1.5, 2.3, -.6], [.6, -.6, 3.1, .4, 1.2], [.4, 1.9, 1.3, 1.8, .5]];
  f.skin('#a5a294', 'concrete');
  for (const [x, y, z, yaw, roll] of spots) f.at([x, y, z], [yaw, roll, roll * .6], () => {
    for (let k = 0; k < 4; k++) {
      const a = k * 2.0944, way = k < 3 ? [Math.sin(a) * .943, -.333, Math.cos(a) * .943] : [0, 1, 0];
      f.tube([[0, 0, 0], way.map(v => v * 1.85)], [.78, .5], 6);
    }
  });
}

// Harbour light on the end of a mole.
function molelight(f) {
  f.skin(concrete, 'concrete').lathe(0, 0, 0, [[2.4, -2], [2.4, .8], [2, 1]], 14);
  f.skin('#ffffff', 'matte', true).lathe(0, 1, 0, [[1.1, 0], [.8, 6.4]], 14);
  f.skin(white).lathe(0, 3, 0, [[1.03, 0], [.94, 1.8]], 14).lathe(0, 7.4, 0, [[.8, 0], [1.4, .2], [1.4, .4], [.6, .42]], 14);
  f.skin('#ffffff', 'light', true).lathe(0, 7.8, 0, [[.42, 0], [.42, .9]], 10);
  f.skin(dark, 'metal').lathe(0, 8.7, 0, [[.6, 0], [.1, .5], [0, 1]], 10);
  for (let i = 0; i < 8; i++) f.bar([Math.sin(i * .785) * 1.3, 7.8, Math.cos(i * .785) * 1.3], [Math.sin(i * .785) * 1.3, 8.7, Math.cos(i * .785) * 1.3], .05);
  f.tube(Array.from({ length: 13 }, (_, i) => [Math.sin(i * .5236) * 1.3, 8.7, Math.cos(i * .5236) * 1.3]), .04, 4);
}

// House of the pilots: lookout over a boat landing.
function pilots(f) {
  f.skin('#e9e2d0').box(0, 3, 0, 13, 6, 9, .1);
  f.skin('#e9e2d0', 'windows').box(0, 3, 0, 12.3, 6, 9.12).box(0, 3, 0, 13.12, 6, 8.2);
  f.skin('#d5682f').box(0, 6.1, 0, 13.6, .3, 9.6, .06);
  f.skin('#e9e2d0', 'concrete').box(3.4, 9, 0, 5, 6, 5, .1);
  f.skin(white).box(3.4, 12.1, 0, 8, .3, 8, .06);
  f.skin(glass, 'tinted').skinOver([[13, 0], [15.4, .7]].map(([y, o]) => [[-2.8 - o, y, -2.8 - o], [2.8 + o, y, -2.8 - o], [2.8 + o, y, 2.8 + o], [-2.8 - o, y, 2.8 + o]].map(([x, h, z]) => [x + 3.4, h, z])), { caps: false });
  f.skin(white).box(3.4, 12.7, 0, 5.8, .8, 5.8, .06).box(3.4, 15.6, 0, 8, .36, 8, .1);
  for (const x of [-1, 1]) for (const z of [-1, 1]) f.bar([3.4 + x * 2.8, 13, z * 2.8], [3.4 + x * 3.5, 15.5, z * 3.5], .2);
  f.skin(chrome, 'metal');
  for (const y of [12.8, 13.3]) for (const s of [-1, 1]) f.box(3.4, y, s * 3.9, 7.8, .05, .05).box(3.4 + s * 3.9, y, 0, .05, .05, 7.8);
  f.tube([[3.4, 15.7, 0], [3.4, 22, 0]], [.16, .07], 5).box(3.4, 18, 0, 3, .2, .4).box(3.4, 20, 0, 1.6, .1, .1);
  f.skin(red, 'light').box(3.4, 22.1, 0, .3, .4, .3);
  f.skin(sodium, 'light').box(-2, 5.4, 4.7, 2, .12, .2).box(3.4, 15.36, 0, 4, .06, 4);
  f.skin(dark).box(-2, 1.4, 4.56, 1.4, 2.6, .12);
}

// Stacked boxes in fixed colours: the deck load of a ship, or a block of the
// yard with its long side on x.
const paints = ['#b5482f', '#2c6f80', '#c99236', '#41608c', '#8f3a30', '#b8b09a', '#3f7a58', '#a34f63'];
function stack(f, rows, columns, step, seed, along, tall) {
  const height = (i, j) => i < 0 || j < 0 || i >= rows || j >= columns ? 0 : tall - (i * 5 + j * 3 + seed * 7) % 3;
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
    const layers = height(i, j);
    for (let k = 0; k < layers; k++) {
      // Boxes in the middle of the block are out of sight.
      if (k < layers - 1 && Math.min(height(i - 1, j), height(i + 1, j), height(i, j - 1), height(i, j + 1)) > k) continue;
      f.skin(paints[(i * 3 + j * 5 + k * 2 + seed) % paints.length], 'container');
      const u = (i - (rows - 1) / 2) * step, v = (j - (columns - 1) / 2) * 3.05, y = 1.36 + k * 2.76;
      if (along) f.box(v, y, u, 2.96, 2.72, 6); else f.box(u, y, v, 6, 2.72, 2.96);
    }
  }
}

const forms = {
  cargo0: f => stack(f, holds.rows, 5, holds.step, 0, true, 4), cargo1: f => stack(f, holds.rows, 5, holds.step, 3, true, 5),
  pile0: f => stack(f, 3, 4, 6.4, 1, false, 4), pile1: f => stack(f, 3, 4, 6.4, 4, false, 5),
  crane, 'crane-far': craneFar, hoist, 'hoist-far': hoistFar, container, 'container-far': containerFar, berth, freighter, 'freighter-far': freighterFar, tug, 'tug-far': tugFar, silo, 'silo-far': siloFar, tank, 'tank-far': tankFar, shed, 'shed-far': shedFar,
  stacker: f => stacker(f, f.lean), 'stacker-far': f => stacker(f, true), 'bent-high': f => bent(f, 25.6), 'bent-low': f => bent(f, 19.6), 'bent-high-far': f => bentFar(f, 25.6), 'bent-low-far': f => bentFar(f, 19.6), 'mast-far': mastFar, pylon, pylonbeam, girderbeam, dolosse, molelight, pilots,
};
export function harbourForms(b, names = Object.keys(forms)) {
  for (const name of names) form(b, name, forms[name]);
}
