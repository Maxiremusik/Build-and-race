import { form, rounded } from './forms.js';

// Boats lie along z with the bow towards +z and float at y = 0.
const white = '#f7f5ee', teak = '#9a6a42', glass = '#15242e', chrome = '#c3c9cc', navy = '#1c3446';

// Shell from sheer to sheer. `beam`, `deck` and `keel` are half width, deck
// height and draught over t = 0 (stern) to 1 (bow), in metres.
export function hull(f, length, { beam, deck, keel, flare = .82, bulwark = 0, skin, bottom, deckSkin, stations = 13 }) {
  const rows = [], n = stations - 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, b = beam(t), s = deck(t), k = keel(t), z = (t - .5) * length, rake = t ** 6 * length * .045;
    const half = [[b, s + bulwark, rake], [b * (flare + .14), s * .45, rake * .6], [b * flare, .02, 0], [b * flare * .72, -k * .55, 0], [0, -k, 0]];
    rows.push([...half.map(([x, y, over]) => [-x, y, z + over]), ...half.slice(0, 4).reverse().map(([x, y, over]) => [x, y, z + over])]);
  }
  // Bow to stern, so that every strip faces outwards.
  const part = (from, to) => rows.map(row => row.slice(from, to + 1)).reverse(), ends = pick => rows.map(pick).reverse();
  skin();
  f.skinOver(part(0, 2), { closed: false, crease: .5 });
  f.skinOver(part(6, 8), { closed: false, crease: .5 });
  f.face([...rows[0]].reverse());
  bottom();
  f.skinOver(part(2, 6), { closed: false, crease: .5 });
  deckSkin();
  const edge = (row, side) => [row[side ? 8 : 0][0] * .985, row[0][1] - bulwark, row[0][2]];
  f.skinOver(ends(row => [edge(row, 1), edge(row, 0)]), { closed: false });
  if (bulwark) {
    skin();
    f.skinOver(ends(row => [edge(row, 0), row[0]]), { closed: false });
    f.skinOver(ends(row => [row[8], edge(row, 1)]), { closed: false });
  }
  return rows;
}

// One deck house: sill, raked band of glass, brow and a roof that hangs over.
function house(f, { z0, z1, w, y, h = 2.05, rake = 1.5, over = .5 }) {
  const ring = (up, front, inset) => rounded(w - 2 * inset, z1 - z0 - front, [.35, .35, 1.3, 1.3], 3, 0, (z0 + z1 - front) / 2).map(([x, z]) => [x, y + up, z]).reverse();
  const a = h * .34, b = h * .84;
  f.skin(white).skinOver([ring(0, 0, 0), ring(a, rake * .22, .05)], { caps: false });
  f.skin(glass, 'tinted').skinOver([ring(a, rake * .22 + .06, .09), ring(b, rake * .86, .16)], { caps: false });
  f.skin(white).skinOver([ring(b, rake * .86, .10), ring(h, rake, .08)], { caps: false });
  f.prism(rounded(w + .3, z1 - z0 - rake * .4 + over, [.4, .4, 1.5, 1.5], 3, 0, (z0 + z1 - rake * .4 - over) / 2), y + h, y + h + .16);
  for (let z = z0 + 1.6; z < z1 - rake - 1; z += 2.1) for (const s of [-1, 1]) f.box(s * (w / 2 - .10), y + h * .59, z, .1, h * .52, .16);
}

function yacht(f) {
  const length = 31;
  hull(f, length, {
    beam: t => 3.75 * (1 - Math.max(0, (t - .55) / .45) ** 2.3) ** .72 * (.93 + .07 * Math.min(1, t * 5)) + .02,
    deck: t => 1.9 + 1.25 * t ** 1.8, keel: t => .9 - .6 * t ** 4, bulwark: .32,
    skin: () => f.skin('#ffffff', 'glass', true), bottom: () => f.skin('#7c2f27'), deckSkin: () => f.skin(teak, 'planks'),
  });
  // Portholes, swim platform and rubbing strake.
  f.skin(white).box(0, .55, -length / 2 - .9, 6, .18, 1.9, .05);
  f.skin(glass, 'tinted');
  for (const z of [-7, -4.4, -1.8, .8, 3.4]) for (const s of [-1, 1]) f.box(s * 3.52, 1.25, z, .16, .42, 1.5, .06);
  house(f, { z0: -9.6, z1: 7.4, w: 6.5, y: 2.5, rake: 2.4, over: 1.6 });
  house(f, { z0: -7.8, z1: 3.4, w: 5.6, y: 4.72, rake: 2.0, over: 2.4 });
  // Flybridge: low coaming with a windscreen, an arch and the mast.
  f.skin(white).skinOver([rounded(4.8, 7, [.3, .3, 1.2, 1.2], 3, 0, -1.6), rounded(4.5, 6.4, [.3, .3, 1.2, 1.2], 3, 0, -1.7)].map((o, i) => o.map(([x, z]) => [x, 6.94 + i * .7, z]).reverse()), { caps: false });
  f.skin(teak, 'planks').box(0, 6.98, -2, 4.3, .06, 6);
  f.skin('#d8cdb6').box(0, 7.3, -3.9, 3.4, .5, .9, .1);
  f.skin(white);
  f.skinOver([[[-2.3, 7, -4.2], [-2.3, 7, -5.4]], [[-1.9, 9, -4.9], [-1.9, 9, -5.7]], [[1.9, 9, -4.9], [1.9, 9, -5.7]], [[2.3, 7, -4.2], [2.3, 7, -5.4]]], { closed: false });
  f.skinOver([[[-2.3, 7, -5.4], [-2.3, 7, -4.2]], [[-1.9, 8.8, -5.7], [-1.9, 8.8, -4.9]], [[1.9, 8.8, -5.7], [1.9, 8.8, -4.9]], [[2.3, 7, -5.4], [2.3, 7, -4.2]]], { closed: false });
  f.lathe(-1, 9, -5.3, [[.42, 0], [.42, .3], [0, .75]], 8).lathe(1, 9, -5.3, [[.42, 0], [.42, .3], [0, .75]], 8);
  f.skin(chrome, 'metal').tube([[0, 9, -5.3], [0, 12.2, -5.9]], [.09, .03], 5).box(0, 10, -5.5, 1.9, .1, .22);
  const rail = side => Array.from({ length: 7 }, (_, i) => {
    const t = .66 + i * .056, b = 3.75 * (1 - Math.max(0, (t - .55) / .45) ** 2.3) ** .72;
    return [side * b * .95, 1.9 + 1.25 * t ** 1.8 + 1.05, (t - .5) * length + t ** 6 * length * .04];
  });
  for (const s of [-1, 1]) {
    const path = rail(s);
    f.tube(path, .035, 4);
    for (const [x, y, z] of path) f.bar([x, y - .8, z], [x, y, z], .035);
  }
  f.tube([[-3.1, 3.6, -9.6], [-3.1, 3.6, -14.6], [3.1, 3.6, -14.6], [3.1, 3.6, -9.6]], .035, 4);
}

function sloop(f) {
  const length = 11.4;
  hull(f, length, {
    beam: t => 1.75 * Math.sin(Math.PI * (.24 + .76 * t) ** 1.05) ** .7 + .02, deck: t => .95 + .3 * t ** 2, keel: () => .5, stations: 9,
    skin: () => f.skin('#ffffff', 'glass', true), bottom: () => f.skin(navy), deckSkin: () => f.skin('#d9cfb8', 'planks'),
  });
  f.skin(white).skinOver([[1.9, 4.4, .95], [1.5, 3.6, 1.5]].map(([w, d, y]) => rounded(w, d, .4, 2, 0, .9).map(([x, z]) => [x, y, z]).reverse()));
  f.skin(glass, 'tinted').box(0, 1.3, .9, 1.84, .2, 2.6);
  f.skin(chrome, 'metal').tube([[0, 1, 1.4], [0, 14.4, 1.2]], [.085, .05], 5).bar([0, 1.9, 1.3], [0, 1.8, -3.6], .1);
  for (const x of [-1, 1]) f.bar([0, 8, 1.3], [x * .8, 8, 1.2], .05).bar([x * 1.6, 1.1, 1], [x * .8, 8, 1.2], .025).bar([x * .8, 8, 1.2], [0, 14, 1.2], .025);
  f.bar([0, 14.2, 1.2], [0, 1.35, 5.7], .03).bar([0, 14.2, 1.2], [0, 1.1, -5.6], .025);
  // Mainsail in its cover, genoa rolled around the forestay.
  f.skin('#ffffff', 'matte', true).tube([[0, 2.05, 1.1], [0, 2.08, -1.2], [0, 1.98, -3.4]], [.2, .24, .1], 6);
  f.tube([[0, 13, 1.6], [0, 7, 3.7], [0, 1.6, 5.55]], [.05, .11, .09], 5);
}

function runabout(f) {
  const length = 7.6;
  hull(f, length, {
    beam: t => 1.25 * (1 - Math.max(0, (t - .5) / .5) ** 2.2) ** .75 + .02, deck: t => .8 + .35 * t ** 1.6, keel: () => .35, stations: 9, bulwark: .12,
    skin: () => f.skin('#ffffff', 'glass', true), bottom: () => f.skin(white), deckSkin: () => f.skin(teak, 'planks'),
  });
  f.skin('#efe6d2').box(0, 1.0, -.6, 1.7, .4, .6, .08).box(0, 1.3, -.92, 1.7, .5, .14, .05).box(0, 1.0, -2.4, 1.9, .4, .7, .08);
  f.skin(glass, 'tinted').sheet([[-1.05, 1.0, .5], [0, 1.05, 1.05], [1.05, 1.0, .5]], [[-.9, 1.55, .1], [0, 1.62, .6], [.9, 1.55, .1]]);
  f.skin(navy, 'metal').box(0, .9, -3.95, .5, 1.1, .5, .1);
}

// Twelve metres of pier with piles, cleats and low lamps.
function jetty(f) {
  f.skin('#a07a58', 'planks');
  for (let i = 0; i < 6; i++) f.box(0, .98, -5 + i * 2, 2.7, .09, 1.95);
  f.skin('#6b4f3a', 'planks');
  for (const x of [-1.2, 1.2]) f.box(x, .82, 0, .16, .24, 12);
  for (const z of [-5.4, .6]) for (const x of [-1.5, 1.5]) f.lathe(x, -3, z, [[.17, 0], [.17, 4.75], [.02, 4.95]], 7);
  f.skin(white, 'matte');
  for (const z of [-5.4, .6]) for (const x of [-1.5, 1.5]) f.lathe(x, 1.6, z, [[.18, 0], [.18, .12]], 7);
  f.skin('#ffdf9e', 'light').box(1.1, 1.35, -2.4, .14, .3, .14);
  f.skin(chrome, 'metal').box(1.1, 1.16, -2.4, .12, .3, .12).box(-1.1, 1.08, 3, .12, .12, .4);
}

const shapes = { yacht, sloop, runabout, jetty };
export function boatForms(b, names) {
  for (const name of names) form(b, name, shapes[name]);
}
