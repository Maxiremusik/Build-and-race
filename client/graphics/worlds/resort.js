import { form, rounded } from './forms.js';

// Beach town in the manner of the thirties: rounded corners, eyebrows over the
// windows, stepped crowns, porches. Walls take the colour of the instance.
// Fronts face +z, the ground floor starts at y = 0, storeys are 3 m so that
// the windows of the shader sit in them.
const trim = '#f6f0e2', glass = '#2b4a57', shade = '#8d8577', steel = '#aab1b3', teak = '#8a5a3b';

const slab = (f, w, d, r, y, thick, x = 0, z = 0, steps = 5) => f.prism(rounded(w, d, r, steps, x, z), y, y + thick);

// Wall, ribbon of glass, wall: one storey of a rounded corner.
function cornerBands(f, x, z, r, side, floors, from = 0) {
  for (let i = from; i < floors; i++) {
    const y = i * 3, start = side > 0 ? 0 : -Math.PI / 2, turn = { from: start, turn: Math.PI / 2, crease: .7 };
    f.skin('#ffffff', 'matte', true);
    f.lathe(x, y, z, [[r, 0], [r, .92]], 6, turn);
    f.lathe(x, y, z, [[r, 2.32], [r, 3]], 6, turn);
    f.skin(trim).lathe(x, y, z, [[r, .92], [r + .07, .92], [r + .07, 1.0], [r - .14, 1.0]], 6, turn);
    f.skin(glass, 'glass').lathe(x, y, z, [[r - .14, 1.0], [r - .14, 2.32]], 6, turn);
    f.skin(trim).lathe(x, y, z, [[r - .14, 2.32], [r, 2.32]], 6, turn);
    for (let k = 1; k < 4; k++) {
      const a = start + k * Math.PI / 8, u = Math.sin(a) * (r - .10), v = Math.cos(a) * (r - .10);
      f.bar([x + u, y + 1, z + v], [x + u, y + 2.32, z + v], .07);
    }
  }
}

function rooftop(f, w, d, h) {
  f.skin(shade, 'concrete').box(0, h + .02, 0, w - .5, .06, d - .5);
  f.skin('#ffffff', 'matte', true).box(-w * .2, h + 1.35, -d * .2, 4.4, 2.7, 3.6);
  f.skin(trim).box(-w * .2, h + 2.76, -d * .2, 4.8, .14, 4.0);
  f.skin(steel, 'metal');
  for (const [x, z] of [[.12, -.28], [.22, -.28], [.32, -.12]]) f.box(x * w, h + .62, z * d, 1.5, 1.1, 1.1, .06);
  f.skin(steel, 'planks').lathe(w * .36, h, -d * .3, [[1.1, 1.0], [1.1, 3.0], [.05, 3.7]], 10);
  f.skin(shade, 'metal');
  for (const a of [.8, 2.4, 3.9, 5.5]) f.bar([w * .36 + Math.sin(a) * .8, h, -d * .3 + Math.cos(a) * .8], [w * .36 + Math.sin(a) * .8, h + 1, -d * .3 + Math.cos(a) * .8], .12);
}

// Kitchen side: service stair behind perforated blocks, balconies, a porch.
function rear(f, w, d, floors) {
  const h = floors * 3, z = -d / 2;
  f.skin(trim).box(w * .08, h / 2 + .6, z - .5, 3.4, h + 1.2, 1.2, .06);
  f.skin(glass, 'glass');
  for (let y = 1.6; y < h; y += 1.5) for (const x of [-.8, 0, .8]) f.box(w * .08 + x, y, z - 1.1, .5, .9, .08);
  for (const x of [-w * .3, w * .34]) {
    f.skin('#ffffff', 'matte', true).box(x, h / 2, z - .16, .5, h, .5).box(x + 4.4 * Math.sign(-x), h / 2, z - .16, .5, h, .5);
    for (let i = 1; i < floors; i++) {
      f.skin(trim).box(x + 2.2 * Math.sign(-x), i * 3, z - .75, 4.4, .18, 1.6);
      f.skin('#7fa9ab', 'tinted').box(x + 2.2 * Math.sign(-x), i * 3 + .6, z - 1.5, 4.4, .9, .06);
    }
  }
  f.skin(trim).box(0, 3.1, z - 1.1, w * .94, .22, 2.4);
  for (let x = -w * .45; x <= w * .46; x += w * .18) f.box(x, 1.5, z - 2.1, .3, 3, .3);
}

// Café terrace: raised floor, round columns, thin roof with a neon edge.
function porch(f, w, d, z, neon) {
  f.skin('#d8c9ac', 'paving').prism(rounded(w, d, [.2, .2, 1.6, 1.6], 4, 0, z + d / 2), -.6, .42, { bevel: .05 });
  f.skin(trim);
  slab(f, w - .8, d - .3, [.2, .2, 1.5, 1.5], 3.12, .26, 0, z + d / 2 - .1);
  f.skin(neon, 'neon').tube([[-w / 2 + 1.2, 3.25, z + d - .19], [w / 2 - 1.2, 3.25, z + d - .19]], .05, 4);
  f.skin(trim);
  for (let x = -w / 2 + 1.7; x <= w / 2 - 1.6; x += (w - 3.4) / 5) f.lathe(x, .42, z + d - 1, [[.26, 0], [.2, .25], [.18, 2.4], [.3, 2.7]], 8);
}

// Symmetrical, four storeys, three fins through the crown.
function lido(f, neon) {
  const w = 22.55, d = 14, floors = 4, h = floors * 3, r = 2.9;
  f.skin('#ffffff', 'windows', true).prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2 - r], [w / 2 - r, d / 2], [-w / 2 + r, d / 2], [-w / 2, d / 2 - r]], 0, h);
  for (const s of [-1, 1]) cornerBands(f, s * (w / 2 - r), d / 2 - r, r + .02, s, floors, 1);
  for (let i = 1; i < floors; i++) {
    f.skin(trim);
    slab(f, w + 1.0, d - 1, [.3, .3, r + .4, r + .4], i * 3 + 2.44, .13, 0, 1);
    if (i % 2) f.skin(neon, 'neon').tube([[-w / 2 + r, i * 3 + 2.62, d / 2 + .44], [-2.7, i * 3 + 2.62, d / 2 + .44]], .045, 4)
      .tube([[2.7, i * 3 + 2.62, d / 2 + .44], [w / 2 - r, i * 3 + 2.62, d / 2 + .44]], .045, 4);
  }
  f.skin('#ffffff', 'matte', true);
  slab(f, w + .1, d + .1, [.1, .1, r, r], h, .85);
  f.skin(trim);
  slab(f, w + .4, d + .4, [.1, .1, r, r], h + .85, .14);
  f.skin('#ffffff', 'matte', true).box(0, h + .9, d / 2 - 1, 11, 1.9, 2.2, .1).box(0, h + 1.5, d / 2 - .9, 7, 3.2, 2.2, .1);
  f.skin(trim).box(0, h + 1.92, d / 2 - 1, 11.2, .16, 2.4).box(0, h + 3.18, d / 2 - .9, 7.2, .16, 2.4);
  f.skin(trim).box(0, h / 2 + 2.5, d / 2 + .05, 4.9, h - 1.2, .5, .08);
  f.skin('#ffffff', 'matte', true);
  for (const x of [-1.5, 0, 1.5]) f.box(x, h / 2 + 3.2 + (x ? 0 : .8), d / 2 + .3, .62, h + (x ? .2 : 1.8), 1.2, .07);
  f.skin(glass, 'glass');
  for (const x of [-.75, .75]) f.box(x, h / 2 + 2.3, d / 2 + .16, .82, h - 2.2, .5);
  f.skin(neon, 'neon');
  for (const x of [-1.5, 0, 1.5]) f.box(x, h / 2 + 3.4 + (x ? 0 : .8), d / 2 + .92, .10, h - 1.4, .06);
  porch(f, w - 1.4, 4.4, d / 2 - .1, neon);
  rear(f, w, d, floors);
  rooftop(f, w, d - 3, h);
}

// Long balconies swing around one corner, a stair tower with portholes closes
// the other end.
function marlin(f, neon) {
  const w = 26.65, d = 14, floors = 6, h = floors * 3, stair = 5.2, left = -w / 2 + stair;
  f.skin('#ffffff', 'windows', true).prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2 - 3], [w / 2 - 3, d / 2 - .2], [-w / 2, d / 2 - .2]], 0, h);
  for (let i = 1; i <= floors; i++) {
    const outline = rounded(w - stair + 1.4, d - .4, [.2, .2, 4.4, .3], 9, (left + w / 2 + 1.4) / 2, 1.75), y = i * 3 - .22;
    f.skin(trim).prism(outline, y, y + .22);
    if (i === floors) continue;
    // Solid lower half, open rail above it.
    const front = outline.slice(1, -1).filter(([, z]) => z > -d / 2 + 3), row = (at, out = 0) => front.map(([x, z]) => [x + out, at, z + out * .6]);
    f.skin('#ffffff', 'matte', true).sheet(row(y + .22, -.05), row(y + .84, -.05));
    f.skin(trim).tube(row(y + .87, -.05), .06, 4).tube(row(y + 1.18, -.05), .035, 4);
  }
  f.skin('#ffffff', 'matte', true).box(left - stair / 2 - .06, h / 2 + 1.9, d / 2 - 2.2, stair + .12, h + 3.8, 7, .12);
  f.skin(trim).box(left - stair / 2, h + 3.86, d / 2 - 2.2, stair + .5, .2, 7.5, .05).box(left - stair / 2, h + 3.1, d / 2 - 2.2, stair + .24, .14, 7.24);
  for (let i = 1; i < floors + 1; i++) {
    f.at([left - stair / 2 - 1.1, i * 3 + .9, d / 2 + 1.32], [0, Math.PI / 2, 0], () => {
      f.skin(trim).lathe(0, 0, 0, [[.92, -.1], [.92, .1], [.7, .1], [.66, 0]], 14);
      f.skin(glass, 'glass').lathe(0, 0, 0, [[.7, -.1], [.7, .02], [0, .02]], 14);
    });
  }
  f.skin(glass, 'glass').box(left - stair / 2 + 1.35, h / 2 + 2.2, d / 2 + 1.2, 1.1, h - .6, .3);
  f.skin(trim);
  for (let y = 3; y < h + 1; y += 1.1) f.box(left - stair / 2 + 1.35, y, d / 2 + 1.32, 1.2, .09, .16);
  f.skin(neon, 'neon').box(left - .12, h / 2 + 2.6, d / 2 + 1.42, .1, h + 1.2, .1);
  f.skin('#ffffff', 'matte', true);
  slab(f, w - .2, d - .6, [.2, .2, 3, .2], h, .7);
  f.skin(trim);
  slab(f, w, d - .4, [.2, .2, 3, .2], h + .7, .12);
  // Shop front with a striped awning.
  f.skin(glass, 'glass').box(left + 9, 1.45, d / 2 - .1, 17.5, 2.5, .3);
  f.skin(trim);
  for (let x = left + .8; x < w / 2 - 2.4; x += 2.9) f.box(x, 1.5, d / 2 + .02, .22, 3, .36);
  for (let k = 0; k < 18; k++) {
    const x = left + .4 + k * .98;
    f.skin(k % 2 ? trim : '#cf5a48').sheet([[x, 2.62, d / 2 + .1], [x + .98, 2.62, d / 2 + .1]], [[x, 1.98, d / 2 + 3.2], [x + .98, 1.98, d / 2 + 3.2]])
      .sheet([[x, 1.98, d / 2 + 3.2], [x + .98, 1.98, d / 2 + 3.2]], [[x, 1.68, d / 2 + 3.2], [x + .98, 1.68, d / 2 + 3.2]]);
  }
  f.skin('#d8c9ac', 'paving').box(0, -.25, d / 2 + 2, w, .8, 5.4, .05);
  rear(f, w, d, floors);
  rooftop(f, w - 4, d - 2, h);
}

// Modern beach tower. The balcony edge waves from floor to floor.
function breaker(f) {
  const w = 24.6, d = 15, floors = 12, h = floors * 3;
  f.skin('#f4efe4', 'windows').box(0, h / 2, -.6, w, h, d - 1.2);
  for (const s of [-1, 1]) {
    f.skin('#ffffff', 'windows', true).box(s * (w / 2 + .1), h / 2, -1, 1.6, h, d - 3);
    f.skin('#ffffff', 'matte', true).box(s * (w / 2 + .1), h + 1, -1, 1.7, 2, d - 2.9, .1).box(s * (w / 2 + .2), h / 2 + 1, d / 2 - 2.4, 1.8, h + 2, .7, .08).box(s * (w / 2 + .2), h / 2 + 1, -d / 2 + .4, 1.8, h + 2, .7, .08);
    f.skin(trim).box(s * (w / 2 + .5), h / 2 + 1.2, -1, 1.5, h + 2.4, 2.6, .08);
    f.skin(glass, 'glass');
    for (let i = 1; i < floors; i++) f.box(s * (w / 2 + 1.26), i * 3 + 1.4, -1, .06, 1.7, 1.5);
  }
  for (let i = 1; i <= floors; i++) {
    const y = i * 3 - .2, edge = Array.from({ length: 13 }, (_, k) => {
      const t = k / 12 * 2 - 1;
      return [t * (w / 2 + 1), d / 2 + .7 + 1.15 * Math.sin(t * 4.2 + i * .52) * (1 - t ** 6)];
    });
    f.skin(trim).prism([[-w / 2 - 1, -d / 2 + 1], [w / 2 + 1, -d / 2 + 1], ...[...edge].reverse()], y, y + .2);
    if (i === floors) continue;
    f.skin('#7fa9ab', 'tinted').sheet(edge.map(([x, z]) => [x, y + .2, z - .08]), edge.map(([x, z]) => [x, y + 1.18, z - .08]));
    f.skin(trim).tube(edge.map(([x, z]) => [x, y + 1.2, z - .08]), .045, 4);
  }
  rear(f, w, d, floors);
  f.skin(trim).box(0, h + 2.6, -1, w * .62, 3.4, d * .5, .1).box(0, h + 4.5, -.4, w * .7, .3, d * .66, .08);
  f.skin(glass, 'glass').box(0, h + 2.4, -.8, w * .56, 2.4, d * .52);
  f.skin('#d8c9ac', 'paving').box(0, -.4, 1.4, w + 5, 1.1, d + 6, .05);
  f.skin(glass, 'glass').box(0, 1.3, .1, w - .6, 2.7, d - .8);
}

// Mediterranean villa: loggia with round arches under tiled roofs.
function villa(f) {
  const roof = (x, z, w, d, y, rise) => {
    const a = w / 2 + .7, b = d / 2 + .7, c = Math.max(.1, a - b);
    f.skin('#b9654a', 'roof');
    f.face([[x - a, y, z + b], [x + a, y, z + b], [x + c, y + rise, z], [x - c, y + rise, z]]);
    f.face([[x + a, y, z - b], [x - a, y, z - b], [x - c, y + rise, z], [x + c, y + rise, z]]);
    f.face([[x + a, y, z + b], [x + a, y, z - b], [x + c, y + rise, z]]);
    f.face([[x - a, y, z - b], [x - a, y, z + b], [x - c, y + rise, z]]);
    f.skin(trim).box(x, y - .1, z, 2 * a - .2, .22, 2 * b - .2);
  };
  f.skin('#ffffff', 'windows', true).box(0, 3, -1, 16.4, 6, 9);
  roof(0, -1, 16.4, 9, 6.1, 2.6);
  f.skin('#ffffff', 'matte', true).box(5.2, 4.6, 1.2, 4.6, 9.2, 5, .08);
  roof(5.2, 1.2, 4.6, 5, 9.3, 1.5);
  for (const x of [4.1, 5.2, 6.3]) {
    f.skin(glass, 'glass').box(x, 7.7, 3.72, .62, 1.5, .1);
    f.skin(trim).box(x, 6.86, 3.8, .84, .12, .3);
  }
  // Loggia: piers carry a wall with arched openings.
  const arches = 4, span = 2.7, z = 5.6;
  for (let i = 0; i < arches; i++) {
    const x = -8 + span / 2 + i * span, r = span / 2 - .28, rows = [[], []];
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI - k * Math.PI / 8;
      rows[0].push([x + Math.cos(a) * r, 1.9 + Math.sin(a) * r, z]);
      rows[1].push([x + (k - 4) / 4 * span / 2, 3.5, z]);
    }
    f.skin('#ffffff', 'matte', true);
    f.skinOver([rows[0], rows[1]], { closed: false });
    f.skinOver([rows[0].map(([u, v]) => [u, v, z - .5]), rows[0]], { closed: false });
    for (const s of [-1, 1]) f.skinOver([[[x + s * r, 1.9, z], [x + s * span / 2, 1.9, z]], [[x + s * r, 1.9, z], [x + s * span / 2, 3.5, z]]], { closed: false });
  }
  for (let i = 0; i <= arches; i++) f.skin('#ffffff', 'matte', true).box(-8 + i * span, .95, z - .24, .56, 1.9, .5);
  f.skin(trim).box(-8 + arches * span / 2, 3.62, z - 1, arches * span + .6, .26, 2.8, .05);
  f.skin(glass, 'glass').box(-8 + arches * span / 2, 1.3, 3.56, arches * span - .8, 2.3, .12);
  f.skin('#cdbb99', 'paving').box(0, -.5, 3.2, 21, 1, 14, .06);
}

// Distant high-rises: long proportions, few triangles.
function highrise(f, kind) {
  if (kind === 0) {
    f.skin('#ffffff', 'office', true).prism(rounded(22, 17, 4, 3), 0, 72);
    f.skin(trim, 'concrete').box(-11.2, 40, 0, 1.8, 82, 10).box(0, 73.4, 0, 16, 3, 12);
    f.skin(glass, 'glass').box(0, 77, 0, 11, 5, 8);
  } else {
    f.skin('#ffffff', 'windows', true).box(0, 24, 0, 26, 48, 18).box(0, 58, 0, 19, 24, 14).box(0, 76, 0, 11, 15, 10);
    f.skin(trim).box(0, 48.4, 0, 27, 1, 19).box(0, 70.4, 0, 20, 1, 15).box(0, 84, 0, 12, 1, 11);
    f.skin(steel, 'metal').tube([[0, 84, 0], [0, 99, 0]], [.7, .1], 5);
  }
}

// Twelve metres of seafront: paving, kerb, white railing on the water side (+x).
function seafront(f) {
  f.skin('#e4d6ba', 'paving').box(0, -.28, 0, 7, .56, 12);
  f.skin(trim, 'concrete').box(3.32, .06, 0, .5, .34, 12, .04).box(-3.38, -.06, 0, .3, .34, 12, .03);
  f.skin('#cbb793', 'concrete').box(3.1, -6.2, 0, .6, 12, 12);
  f.skin(trim);
  for (const z of [-6, -3, 0, 3]) f.lathe(3.32, .2, z + .02, [[.16, 0], [.09, .16], [.075, .84], [.13, .92], [.0, 1.05]], 6);
  for (const y of [.5, .8, 1.06]) f.tube([[3.32, y, -6], [3.32, y, 6]], .035, 4);
}

// Lamp with two globes, a slatted bench and a round planter.
function furniture(f) {
  f.skin('#e9e2d0', 'concrete').lathe(0, 0, 0, [[1.25, 0], [1.45, .5], [1.45, .62], [1.2, .62], [1.2, .5], [0, .5]], 16);
  f.skin('#27505a', 'metal').lathe(-2.5, 0, 3.6, [[.24, 0], [.2, .4], [.08, .6], [.06, 3.9]], 8);
  f.tube([[-2.5, 3.7, 2.9], [-2.5, 3.95, 3.15], [-2.5, 3.8, 3.6], [-2.5, 3.95, 4.05], [-2.5, 3.7, 4.3]], .045, 5);
  f.skin('#ffe6b4', 'light');
  for (const z of [2.9, 4.3]) f.lathe(-2.5, 3.72, z, [[.05, 0], [.24, .16], [.24, .36], [.05, .5]], 8);
  f.skin(teak, 'planks');
  for (const u of [-.18, 0, .18]) f.box(1.9 + u, .46, -3.6, .13, .05, 2.2);
  for (const y of [.68, .86]) f.box(1.6, y, -3.6, .05, .13, 2.2);
  f.skin('#27505a', 'metal');
  for (const z of [-4.5, -2.7]) f.bar([2.1, 0, z], [2.1, .44, z], .07).bar([1.68, 0, z], [1.56, .95, z], .07);
}

// Parasol with alternating panels, two loungers and a small table.
function parasol(f) {
  f.skin(trim).tube([[0, -.4, 0], [0, 2.5, 0]], .04, 5);
  for (let k = 0; k < 10; k++) {
    const a = k * Math.PI / 5, e = a + Math.PI / 5, at = (r, y, t) => [Math.sin(t) * r, y, Math.cos(t) * r];
    f.skin(k % 2 ? '#fbf6ea' : '#ffffff', 'matte', !(k % 2));
    f.tri(at(0, 2.72, a), at(1.75, 2.1, a), at(1.75, 2.1, e));
    f.tri(at(0, 2.68, a), at(1.75, 2.06, e), at(1.75, 2.06, a));
    f.sheet([at(1.75, 2.1, a), at(1.75, 2.1, e)], [at(1.77, 1.92, a), at(1.77, 1.92, e)]);
  }
  for (const s of [-1, 1]) {
    f.skin(trim).box(s * 1.15, .26, .3, .7, .07, 1.35).at([s * 1.15, .43, -.66], [0, -.75, 0], () => f.box(0, 0, 0, .7, .07, .75));
    for (const z of [-.3, .85]) f.box(s * 1.15, .1, z, .6, .24, .06);
    f.skin('#ffffff', 'matte', true).box(s * 1.15, .33, .3, .6, .08, 1.3, .03);
  }
}

// Thirteen metres of the raised avenue: walkway, planter and
// balustrade on a round arch. The sea side is +z.
function walkway(f, plain) {
  const bay = 13.65, half = bay / 2, r = half - 1.05, foot = -8.4, steps = plain ? 6 : 12;
  f.skin('#c6b693', 'paving').box(0, -.16, 0, bay, .32, 5.9);
  f.skin(trim, 'concrete').box(0, -.5, 0, bay, .4, 6.3, .06);
  f.skin('#d9c8a6', 'concrete');
  // Spandrel walls with the arch cut out, front and back, and the soffit.
  const under = Array.from({ length: steps + 1 }, (_, k) => {
    const a = Math.PI - k * Math.PI / steps;
    return [Math.cos(a) * r, foot + 1.2 + Math.sin(a) * r];
  });
  for (const z of [2.7, -2.7]) {
    const low = under.map(([x, y]) => [x, y, z]), high = under.map(([x]) => [x, -.7, z]);
    f.skinOver(z > 0 ? [low, high] : [high, low], { closed: false });
    for (const s of [-1, 1]) f.box(s * (half - .52), (-20 - .7) / 2, z * .94, 1.06, 19.3, .34);
  }
  f.skinOver([under.map(([x, y]) => [x, y, -2.7]), under.map(([x, y]) => [x, y, 2.7])], { closed: false });
  for (const s of [-1, 1]) f.box(s * (half - .52), -10.35, 0, 1.06, 19.3, 5.2);
  f.skin(trim, 'concrete');
  for (const s of [-1, 1]) f.box(s * half, foot + 1.1, 0, .9, .34, 5.9, .06).box(s * half, -10.6, 0, 1.2, 2.2, 6.3, .1);
  f.skin(trim);
  for (let k = 0; k < 9; k++) if (plain) f.box(-half + .75 + k * 1.52, .43, 2.72, .2, .86, .2);
    else f.lathe(-half + .75 + k * 1.52, 0, 2.72, [[.15, 0], [.08, .14], [.13, .42], [.06, .74], [.12, .86]], 6);
  f.box(0, .93, 2.72, bay, .14, .34, .03).box(-half, .55, 2.72, .46, 1.1, .46, .04);
  f.skin(trim, 'concrete').lathe(0, 0, 0, [[1.35, 0], [1.6, .55], [1.6, .7], [1.32, .7], [1.32, .52], [0, .52]], plain ? 7 : 16);
}

// Twin lamp on a slim mast with a pennant.
function lantern(f) {
  f.skin('#27505a', 'metal').lathe(0, 0, 0, [[.26, 0], [.22, .45], [.09, .7], [.065, 6]], 8);
  f.tube([[0, 5.7, -1.0], [0, 6.05, -.6], [0, 5.95, 0], [0, 6.05, .6], [0, 5.7, 1.0]], .05, 5);
  f.skin('#c4965a', 'light');
  for (const z of [-1, 1]) f.lathe(0, 5.12, z, [[.05, 0], [.27, .18], [.27, .4], [.06, .58]], 8);
  f.skin('#ffffff', 'matte', true).sheet([[.1, 4.9, 0], [.95, 4.8, .06]], [[.1, 3.1, 0], [.95, 3.35, .1]]);
  f.skin('#27505a', 'metal').bar([0, 4.94, 0], [1, 4.84, .06], .045);
}

// Raked sand from the foot of a bank into the water. The sea is at +z.
function strand(f) {
  const rows = [], wave = (x, z) => .22 * Math.sin(x * .21 + z * .4) + .12 * Math.sin(x * .57 - z * .3);
  for (let j = 0; j <= 7; j++) {
    const z = -15 + j * 4.4, t = j / 7, row = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 9 - 1, bow = 1 - .28 * u * u, edge = Math.abs(u) ** 7;
      row.push([u * 43, 3.1 - 5.0 * t ** .8 - 2.6 * edge + wave(u * 43, z) * (1 - edge), z * bow]);
    }
    rows.push(row);
  }
  f.skin('#efdcb0', 'sand').skinOver(rows, { closed: false });
}

function lifeguard(f) {
  f.skin(trim, 'planks');
  for (const x of [-1.3, 1.3]) for (const z of [-1.2, 1.2]) f.bar([x * 1.25, -1.2, z * 1.25], [x, 2.2, z], .16);
  f.bar([-1.6, 0, 1.45], [1.4, 1.9, 1.25], .09).bar([1.6, 0, 1.45], [-1.4, 1.9, 1.25], .09);
  f.box(0, 2.28, .3, 3.6, .14, 4.2);
  f.skin('#ffffff', 'planks', true).box(0, 3.45, -.35, 2.6, 2.2, 2.3);
  f.skin(glass, 'glass').box(0, 3.7, .82, 1.9, .95, .06).box(1.32, 3.7, -.35, .06, .95, 1.4).box(-1.32, 3.7, -.35, .06, .95, 1.4);
  f.skin('#e8604a', 'matte').skinOver([[[-1.9, 4.5, -1.9], [-1.9, 4.5, 1.8], [1.9, 4.5, 1.8], [1.9, 4.5, -1.9]], [[-1.9, 4.66, -1.9], [-1.9, 4.66, 1.8], [1.9, 4.66, 1.8], [1.9, 4.66, -1.9]], [[-.3, 5.35, -.4], [-.3, 5.35, .3], [.3, 5.35, .3], [.3, 5.35, -.4]]]);
  f.skin(trim);
  for (const x of [-1.7, 1.7]) f.bar([x, 2.35, 2.3], [x, 3.2, 2.3], .07);
  f.bar([-1.7, 3.2, 2.3], [1.7, 3.2, 2.3], .07).bar([-.9, -.9, 4.2], [-.9, 2.3, 2.4], .1).bar([.1, -.9, 4.2], [.1, 2.3, 2.4], .1);
  for (let k = 1; k < 6; k++) f.bar([-.9, -.9 + k * .54, 4.2 - k * .3], [.1, -.9 + k * .54, 4.2 - k * .3], .07);
  f.tube([[0, 5.3, 0], [0, 7.4, 0]], .03, 4);
  f.skin('#ffc93f').sheet([[0, 7.35, 0], [1.1, 7.25, .1]], [[0, 6.7, 0], [1.1, 6.62, .18]]);
}

// Slender tapering tower with a gallery, lantern room and keeper's house.
function lighthouse(f) {
  const at = y => 3.05 - y * .055;
  f.skin('#cfc4ad', 'stone').lathe(0, -4, 0, [[6.2, 0], [5.6, 4.6], [5.4, 5], [0, 5]], 20);
  for (let i = 0; i < 5; i++) f.skin(i % 2 ? '#d5513a' : trim, 'concrete').lathe(0, 1, 0, [[at(i * 4.6), i * 4.6], [at(i * 4.6 + 4.6), i * 4.6 + 4.6]], 24);
  f.skin(trim).lathe(0, 24, 0, [[at(23), 0], [2.9, .9], [2.9, 1.15], [0, 1.15]], 24);
  f.skin('#30505a', 'metal').lathe(0, 25.1, 0, [[1.55, 0], [1.55, .9], [1.7, .9], [1.7, 1.05], [0, 1.05]], 12);
  f.skin('#cfe3df', 'glass').lathe(0, 26.1, 0, [[1.45, 0], [1.45, 2.3]], 12);
  f.skin('#ffeebb', 'light').lathe(0, 26.3, 0, [[.1, 0], [.62, .4], [.62, 1.4], [.1, 1.8]], 10);
  f.skin('#30505a', 'metal');
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6, x = Math.sin(a), z = Math.cos(a);
    f.bar([x * 1.5, 26, z * 1.5], [x * 1.5, 28.5, z * 1.5], .09).bar([x * 2.78, 25.1, z * 2.78], [x * 2.78, 26.2, z * 2.78], .06);
  }
  for (const y of [25.65, 26.2]) f.tube(Array.from({ length: 17 }, (_, k) => [Math.sin(k * Math.PI / 8) * 2.78, y, Math.cos(k * Math.PI / 8) * 2.78]), .04, 4);
  f.skin('#b23f2d', 'metal').lathe(0, 28.4, 0, [[1.85, 0], [1.75, .35], [.9, 1.3], [.22, 1.75], [.22, 2.1], [0, 2.2]], 16);
  f.skin(glass, 'glass');
  for (const [y, a] of [[7, .5], [13, 1.9], [19, .2]]) f.at([Math.sin(a) * (at(y) - .1), y, Math.cos(a) * (at(y) - .1)], [a, 0, 0], () => f.box(0, 0, 0, .7, 1.3, .4));
  f.at([-5.6, 1, 3.4], [.5, 0, 0], () => {
    f.skin(trim).box(0, 1.7, 0, 7, 3.4, 4.6);
    f.skin('#b9654a', 'roof').skinOver([[[-3.9, 3.3, -2.8], [-3.9, 3.3, 2.8], [3.9, 3.3, 2.8], [3.9, 3.3, -2.8]], [[-3.9, 5, 0], [-3.9, 5, .02], [3.9, 5, .02], [3.9, 5, 0]]]);
    f.skin(glass, 'glass').box(-1.8, 1.9, 2.32, 1.1, 1.3, .1).box(1.9, 1.9, 2.32, 1.1, 1.3, .1);
    f.skin('#d5513a', 'planks').box(0, 1.2, 2.34, 1, 2.2, .12);
  });
}

// The same hotels from the other side of the bay.
function plainHotel(f, w, d, floors, step, ledge) {
  const h = floors * 3;
  f.skin('#ffffff', 'windows', true).box(0, h / 2, 0, w, h, d);
  f.skin(trim);
  for (let i = 1; i <= floors; i += step) f.box(0, i * 3 - .1, .6, w + ledge, .24, d + ledge);
  f.skin('#ffffff', 'matte', true).box(0, h + 1.1, 1, w * .4, 2.6, d * .5);
  f.skin(trim).box(w * .08, h / 2 + .6, -d / 2 - .6, 3.4, h + 1.2, 1.2).box(0, 3.1, -d / 2 - 1.1, w * .94, .3, 2.4);
  f.skin(glass, 'glass').box(w * .08, h / 2, -d / 2 - 1.2, 2, h - 2, .1);
  for (const s of [-1, 1]) f.skin('#ffffff', 'matte', true).box(s * w * .3, h / 2, -d / 2 - .4, .5, h, .9).box(s * w * .3 - 4.4 * s, h / 2, -d / 2 - .4, .5, h, .9);
}
const plain = {
  'lido-far': f => {
    plainHotel(f, 22.6, 14, 4, 1, 1);
    f.skin(trim).box(0, 8.6, 7.2, 4.6, 12, .8);
    f.skin(trim).box(0, 3.2, 9.2, 21, .3, 4.2);
  },
  'marlin-far': f => {
    plainHotel(f, 26, 14, 6, 1, 1.6);
    f.skin('#ffffff', 'matte', true).box(-10.7, 10.8, 5, 5.2, 21.8, 7);
  },
  'breaker-far': f => plainHotel(f, 24.6, 15, 12, 1, 2.6),
};

const shapes = {
  lido: f => lido(f, '#ff5fa8'), marlin: f => marlin(f, '#46d6ff'), breaker, villa, seafront, furniture, parasol,
  walkway: f => walkway(f, false), 'walkway-far': f => walkway(f, true), lantern, strand, lifeguard, lighthouse, highrise0: f => highrise(f, 0), highrise1: f => highrise(f, 1), ...plain,
};
export function resortForms(b, names) {
  for (const name of names) form(b, name, shapes[name]);
}
