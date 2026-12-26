import { form } from './forms.js';

// Aircraft and everything that serves them. Jets lie along z with the nose
// towards +z and their axis at y = 0. The livery is the colour of the instance.
const white = '#f1f1ec', grey = '#ccd1d3', dark = '#1d2327', chrome = '#d3d7d9', rubber = '#17191b', glass = '#1b2f3a';

// z, half width, half height, height of the axis, slant of the section.
const sections = [
  [-23, .14, .16, 1.32], [-20.6, .72, .78, 1.08], [-17, 1.42, 1.5, .74, .8], [-13, 2.1, 2.14, .34, 1.9], [-9.4, 2.47, 2.48, .06, 1.9],
  [-5, 2.55, 2.55, 0], [13.2, 2.55, 2.55, 0], [15.6, 2.47, 2.48, -.05], [17.4, 2.22, 2.2, -.2], [18.8, 1.83, 1.78, -.4],
  [20, 1.3, 1.26, -.6], [20.9, .72, .7, -.76], [21.3, .1, .1, -.84],
];

// Point on the skin at a position along the axis and an angle above the side.
function skinPoint(z, angle, out = 0) {
  let i = 1;
  while (i < sections.length - 1 && sections[i][0] < z) i++;
  const a = sections[i - 1], b = sections[i], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  const mix = k => a[k] + (b[k] - a[k]) * t;
  return [Math.cos(angle) * (mix(1) + out), mix(3) + Math.sin(angle) * (mix(2) + out), z];
}

// Paint on the starboard skin between two angles.
function band(f, from, to, stops, out = .045) {
  for (let i = 1; i < stops.length; i++)
    f.face([skinPoint(stops[i], from, out), skinPoint(stops[i - 1], from, out), skinPoint(stops[i - 1], to, out), skinPoint(stops[i], to, out)]);
}

function fuselage(f, sides) {
  const rows = sections.map(([z, w, h, y, slant = 0]) => Array.from({ length: sides }, (_, k) => {
    const a = -k / sides * 2 * Math.PI + Math.PI / 2;
    return [w * Math.cos(a), y + h * Math.sin(a), z - slant * Math.sin(a)];
  }));
  // The rear is painted, with a clean slanted edge. The belly stays grey.
  for (let j = 1; j < rows.length; j++) for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides, low = Math.sin(-(k + .5) / sides * 2 * Math.PI + Math.PI / 2) < -.62;
    if (j < 5) f.skin('#ffffff', 'matte', true); else f.skin(low ? grey : white);
    f.skinOver([[rows[j - 1][k], rows[j - 1][n]], [rows[j][k], rows[j][n]]], { closed: false });
  }
}

// Lifting surface through [x, y, leading edge, chord, thickness].
function wing(f, stations, points = 6) {
  const rows = stations.map(([x, y, lead, chord, thick]) => points === 6
    ? [[x, y, lead - chord], [x, y - thick * .35, lead - chord * .55], [x, y - thick * .42, lead - chord * .16], [x, y, lead], [x, y + thick * .5, lead - chord * .18], [x, y + thick * .5, lead - chord * .5]]
    : [[x, y, lead - chord], [x, y - thick * .4, lead - chord * .3], [x, y, lead], [x, y + thick * .5, lead - chord * .3]]);
  return f.skinOver(rows, { crease: .35 });
}

function engine(f, sides) {
  f.at([6.3, -2.4, 1.6], [0, Math.PI / 2, 0], () => {
    f.skin('#ffffff', 'matte', true).lathe(0, 0, 0, [[.98, -1.9], [1.26, -.9], [1.44, .5], [1.45, 1.6], [1.34, 2.3]], sides);
    f.skin(chrome, 'metal').lathe(0, 0, 0, [[1.34, 2.3], [1.25, 2.52], [1.14, 2.42]], sides);
    f.skin(grey, 'metal').lathe(0, 0, 0, [[1.14, 2.42], [1.08, 1.7]], sides);
    f.skin(dark, 'metal').lathe(0, 0, 0, [[1.08, 1.7], [.3, 1.72]], sides);
    f.skin(grey, 'metal');
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, p = (r, t, y) => [Math.sin(a + t) * r, y, Math.cos(a + t) * r];
      f.face([p(.3, 0, 1.76), p(1.06, .02, 1.84), p(1.06, .22, 1.76), p(.3, .3, 1.74)]);
    }
    f.skin(white).lathe(0, 0, 0, [[.32, 1.74], [.2, 2.05], [0, 2.22]], 8);
    f.skin(dark, 'metal').lathe(0, 0, 0, [[0, -2.9], [.36, -2.3], [.62, -1.9], [.98, -1.9]], 10);
  });
  f.skin(grey, 'matte').skinOver([[-1.3, .30, 3.2, -2.6], [-.75, .34, 3.9, -3.2]].map(([y, w, fore, aft]) => [[6.3, y, fore], [6.3 - w / 2, y, fore - 1], [6.3 - w / 2, y, aft + 1], [6.3, y, aft], [6.3 + w / 2, y, aft + 1], [6.3 + w / 2, y, fore - 1]].reverse()), { caps: false });
}

function jet(f) {
  fuselage(f, 20);
  f.skin(grey, 'matte').box(0, -2.25, 1.2, 3.9, 1.3, 11.5, .5);
  f.both(side => {
    f.skin(white, 'metal');
    wing(f, [[1.2, -1.5, 6.4, 10.2, 1.35], [6.6, -1.08, 2.7, 5.9, .74], [18.4, .02, -4.3, 2.0, .24]]);
    f.skin('#ffffff', 'matte', true);
    wing(f, [[18.4, .02, -4.3, 2.0, .24], [19.3, .55, -5.0, 1.7, .18], [19.8, 2.7, -6.7, .8, .09]]);
    f.skin(grey, 'metal');
    for (const [x, z] of [[4.4, -4.2], [8.8, -4.0], [13.2, -5.0]]) f.tube([[x, -1.25, z + 2.2], [x, -1.45, z + .5], [x, -1.05, z - 1.4]], [.05, .2, .03], 5);
    engine(f, 14);
    f.skin(white, 'matte');
    wing(f, [[.7, 1.2, -15.2, 4.2, .42], [7.6, 1.65, -19.4, 1.7, .16]]);
    // Cabin windows, doors, cheat line and the cockpit glazing.
    f.skin('#26333b', 'office');
    for (let z = -9.6; z < 14.2; z += .92) if (Math.abs(z - 2.3) > .5) band(f, .16, .34, [z, z + .4]);
    f.skin('#d7d9d5', 'matte');
    for (const z of [-11.2, 14.3]) band(f, -.36, .42, [z, z + .95], .03);
    f.skin('#ffffff', 'matte', true);
    band(f, -.17, -.02, [-13, -9.4, -5, 13.2, 15.6, 17.4]);
    f.skin(glass, 'tinted');
    band(f, .44, .80, [17.2, 17.75]);
    band(f, .42, .84, [17.85, 18.55]);
    band(f, .56, 1.50, [18.75, 19.5]);
    // Moon on the fin.
    f.at([.26, 6.2, -17.6], [0, 0, 0], () => {
      f.skin(white).face(Array.from({ length: 14 }, (_, i) => [.02, Math.cos(i / 7 * Math.PI) * 1.25, Math.sin(i / 7 * Math.PI) * -1.25]).reverse());
      f.skin('#ffffff', 'matte', true).face(Array.from({ length: 14 }, (_, i) => [.05, .25 + Math.cos(i / 7 * Math.PI) * .98, .42 + Math.sin(i / 7 * Math.PI) * -.98]).reverse());
    });
    f.skin(side > 0 ? '#3dff8a' : '#ff4030', 'light').box(19.3, .6, -4.95, .3, .16, .3);
  });
  f.skin('#ffffff', 'matte', true);
  f.at([0, 1.6, 0], [0, 0, Math.PI / 2], () => wing(f, [[0, 0, -11.6, 8.6, .62], [1.7, 0, -14.6, 5.6, .56], [8.3, 0, -19.6, 2.9, .3]]));
  f.skin(white).box(0, 2.72, -3, .12, .5, .9).box(0, -3.0, 6.2, .1, .5, .8);
  f.skin('#ff3b30', 'light').box(0, 2.66, 1, .22, .24, .36);
  f.skin(white, 'light').box(0, 1.32, -23.1, .16, .16, .16);
}

function jetFar(f) {
  fuselage(f, 8);
  f.both(() => {
    f.skin(white, 'metal');
    wing(f, [[1.2, -1.4, 6.4, 10.2, 1.2], [6.6, -1.05, 2.7, 5.9, .7], [18.4, .02, -4.3, 2.0, .24]], 4);
    f.skin('#ffffff', 'matte', true);
    wing(f, [[18.4, .02, -4.3, 2.0, .24], [19.8, 2.7, -6.7, .8, .09]], 4);
    f.at([6.3, -2.4, 1.6], [0, Math.PI / 2, 0], () => f.lathe(0, 0, 0, [[.7, -2.4], [1.44, .5], [1.34, 2.4]], 8));
    f.skin(white, 'matte');
    wing(f, [[.7, 1.2, -15.2, 4.2, .42], [7.6, 1.65, -19.4, 1.7, .16]], 4);
    f.skin('#26333b', 'office');
    band(f, .16, .34, [-9.4, -5, 13.2, 14.4], .09);
    f.skin(glass, 'tinted');
    band(f, .4, 1.2, [17.5, 18.8, 19.5], .09);
  });
  f.skin('#ffffff', 'matte', true);
  f.at([0, 1.6, 0], [0, 0, Math.PI / 2], () => wing(f, [[0, 0, -11.6, 8.6, .62], [8.3, 0, -19.6, 2.9, .3]], 4));
}

const wheel = (f, x, y, z, r, w, sides = 9) => f.at([x, y, z], [0, 0, Math.PI / 2], () => {
  f.skin(rubber).lathe(0, 0, 0, [[r, -w / 2], [r, w / 2]], sides);
  f.skin(chrome, 'metal');
  for (const s of [-1, 1]) f.face(Array.from({ length: 6 }, (_, i) => [Math.sin(s * i * 1.047) * r * .55, s * (w / 2 + .01), Math.cos(s * i * 1.047) * r * .55]));
});

// Undercarriage of a parked jet, wheels on y = -4.6.
function gear(f) {
  f.skin(chrome, 'metal').tube([[0, -2.2, 14.6], [0, -4.1, 14.9]], .11, 6);
  for (const x of [-.32, .32]) wheel(f, x, -4.17, 14.9, .43, .26);
  f.both(() => {
    f.skin(chrome, 'metal').tube([[3.6, -1.6, -1.2], [3.6, -4, -1.2]], .16, 6).bar([3.6, -2.8, -1.2], [2, -2.2, -1.2], .13);
    f.skin(white).box(3.95, -2.55, -1.2, .06, 1.5, 1.2);
    for (const x of [3.22, 3.98]) for (const z of [-1.75, -.65]) wheel(f, x, -4.05, z, .55, .36);
  });
  // Chocks and cones.
  f.skin('#e5a52c').box(0, -4.5, 15.5, 1.3, .2, .24).box(0, -4.5, 14.3, 1.3, .2, .24);
  f.skin('#e8562a');
  for (const [x, z] of [[19.6, -6], [-19.6, -6], [6.3, 5.6], [-6.3, 5.6], [0, -22]]) f.lathe(x, -4.6, z, [[.26, 0], [.26, .05], [.16, .06], [.04, .72]], 6);
}

// Cab with a raked windscreen, front towards +z.
function cab(f, w, y, h, z0, z1, rake = .5) {
  const ring = (up, front) => [[-w / 2, up, z0], [w / 2, up, z0], [w / 2, up, front], [-w / 2, up, front]];
  const a = y + h * .46, b = y + h * .92;
  f.skin('#ffffff', 'matte', true).skinOver([ring(y, z1), ring(a, z1 - .06)], { caps: false });
  f.skin(glass, 'tinted').skinOver([ring(a, z1 - .06), ring(b, z1 - rake)], { caps: false });
  f.skin('#ffffff', 'matte', true).skinOver([ring(b, z1 - rake), ring(y + h, z1 - rake - .1)]);
  for (const x of [-w / 2, w / 2]) f.box(x, (a + b) / 2, z0 + (z1 - z0) * .38, .05, b - a, .14);
  f.skin(white, 'light').box(-w * .36, y + .24, z1, .3, .18, .08).box(w * .36, y + .24, z1, .3, .18, .08);
}

function fueller(f) {
  f.skin(dark, 'metal').box(0, .82, -.6, 1.6, .3, 9.4);
  cab(f, 2.4, .7, 2.1, 2.9, 5);
  f.skin(white, 'metal').at([0, 2.05, -1.2], [0, Math.PI / 2, 0], () => f.lathe(0, 0, 0, [[.2, -3.9], [1.14, -3.6], [1.2, 0], [1.14, 3.6], [.2, 3.9]], 12));
  f.skin('#ffffff', 'matte', true).box(0, 1.42, -1.2, 2.5, .34, 7.6, .06).box(0, 3.2, -1.2, .6, .12, 6);
  f.skin('#d9a021').box(-1.22, .72, -1.4, .16, .7, 2.4, .04).box(1.22, .72, -1.4, .16, .7, 2.4, .04);
  f.skin('#ffb52e', 'light').box(0, 2.96, 3.6, .7, .14, .24);
  for (const z of [3.8, -2.9, -4.2]) for (const x of [-1.04, 1.04]) wheel(f, x, .5, z, .5, .36, 9);
}

// Tractor with four carts of luggage.
function baggage(f) {
  f.skin('#ffffff', 'matte', true).box(0, .72, 0, 1.5, .7, 2.9, .12).box(0, 1.2, -.9, 1.4, .5, .5, .08);
  f.skin(dark).box(0, 1.35, .3, .5, .06, .5).box(0, 1.2, -.3, 1.0, .14, .6, .04);
  f.skin(white).box(0, 2.02, -.3, 1.4, .07, 1.7, .03);
  for (const x of [-.62, .62]) for (const z of [-1.05, .45]) f.bar([x, 1, z], [x, 2, z], .05);
  for (const x of [-.7, .7]) for (const z of [-.95, .95]) wheel(f, x, .36, z, .36, .24, 8);
  const bags = ['#7d3b34', '#2d4a63', '#46505a', '#a27a3c', '#3c5b4c', '#1f2429'];
  for (let i = 0; i < 4; i++) {
    const z = -3.6 - i * 3.1;
    f.skin(grey, 'metal').box(0, .58, z, 1.6, .1, 2.5).box(0, .5, z + 1.55, .07, .07, .7);
    f.skin('#ffffff', 'matte', true).box(0, 2.05, z, 1.7, .08, 2.6, .03).box(0, 1.3, z - 1.25, 1.6, 1.45, .05);
    for (const x of [-.8, .8]) f.bar([x, .6, z + 1.22], [x, 2, z + 1.22], .05);
    for (let k = 0; k < 5; k++) f.skin(bags[(i * 3 + k) % 6]).box((k % 2 - .5) * .72, .92 + Math.floor(k / 4) * .5, z - .8 + (k >> 1) * .72, .66, .55 + .1 * (k % 3), .6);
    for (const x of [-.72, .72]) wheel(f, x, .3, z, .3, .2, 7);
  }
}

// Low bus for the apron.
function shuttlebus(f) {
  const l = 13, w = 2.9;
  f.skin('#ffffff', 'matte', true).box(0, .82, 0, w, .9, l, .12);
  f.skin(glass, 'tinted').box(0, 1.94, 0, w - .08, 1.4, l - .1, .1);
  f.skin(white).box(0, 2.82, 0, w, .4, l, .16).box(0, 3.06, -1, 1.9, .24, 5, .08);
  for (let z = -5.3; z <= 5.4; z += 2.65) for (const x of [-1, 1]) f.box(x * w / 2, 1.94, z, .05, 1.4, .16);
  f.skin('#cfd9d6', 'neon');
  for (const x of [-1, 1]) f.box(x * (w / 2 - .02), 2.46, 0, .05, .12, l - 1.4);
  f.skin('#ffb52e', 'neon').box(0, 2.52, l / 2 - .02, 1.5, .26, .06);
  f.skin(white, 'light').box(-1.05, .78, l / 2, .34, .2, .06).box(1.05, .78, l / 2, .34, .2, .06);
  f.skin('#ff3524', 'light').box(-1.15, .92, -l / 2, .2, .4, .05).box(1.15, .92, -l / 2, .2, .4, .05);
  for (const z of [-3.9, 4.1]) for (const x of [-1.24, 1.24]) wheel(f, x, .48, z, .48, .3, 10);
}

function stairs(f) {
  cab(f, 2.2, .6, 1.7, 2.1, 3.9);
  f.skin(dark, 'metal').box(0, .7, -.4, 1.7, .26, 7.4);
  f.skin(grey, 'metal');
  for (let i = 0; i < 11; i++) f.box(0, .95 + i * .3, 2 - i * .5, 1.7, .08, .5);
  f.box(0, 4.0, -4.2, 2.1, .1, 1.9);
  for (const x of [-.95, .95]) {
    f.skin('#ffffff', 'matte', true).skinOver([[[x, .7, 2.3], [x, 3.95, -3.3], [x, 3.95, -5.1]], [[x, 2.0, 2.3], [x, 5.1, -3.3], [x, 5.1, -5.1]]].map(r => x > 0 ? r : [...r].reverse()), { closed: false });
    f.skinOver([[[x * .97, .7, 2.3], [x * .97, 3.95, -3.3], [x * .97, 3.95, -5.1]], [[x * .97, 2.0, 2.3], [x * .97, 5.1, -3.3], [x * .97, 5.1, -5.1]]].map(r => x < 0 ? r : [...r].reverse()), { closed: false });
    f.skin(chrome, 'metal').bar([x, .9, -3.2], [x, 3.9, -3.6], .12);
  }
  for (const z of [2.7, -2.9]) for (const x of [-.95, .95]) wheel(f, x, .42, z, .42, .3, 9);
}

// Pushback tractor: low and heavy.
function pushback(f) {
  f.skin('#ffffff', 'matte', true).box(0, .82, 0, 2.7, .8, 6.6, .16).box(0, 1.34, -1.9, 2.4, .3, 2.4, .1);
  f.skin(dark).box(0, 1.52, -1.9, 1.5, .06, 1.7);
  cab(f, 1.9, 1.2, 1.35, .7, 2.6, .3);
  f.skin('#d9a021').box(0, .7, 3.34, 2.7, .4, .1).box(0, .7, -3.34, 2.7, .4, .1);
  f.skin('#ffb52e', 'light').box(0, 2.66, 1.4, .26, .2, .26);
  for (const z of [-2.1, 2.1]) for (const x of [-1.2, 1.2]) wheel(f, x, .58, z, .58, .42, 10);
}

const shapes = { jet, 'jet-far': jetFar, gear, fueller, baggage, shuttlebus, stairs, pushback };
export function aircraftForms(b, names) {
  for (const name of names) form(b, name, shapes[name]);
}
