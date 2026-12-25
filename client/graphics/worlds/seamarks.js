import { form } from './forms.js';

// Offshore wind turbines, buoys and the foam that boats leave behind.
const white = '#f1f2ee', signal = '#e2a72a', steel = '#8f999e', red = '#d5402c';

// Waterline at y = 0, hub at y = 64 in front of the tower.
function turbine(f) {
  f.skin(white).lathe(0, 0, 0, [[2.05, 9], [1.75, 30], [1.35, 62.4]], 18);
  f.skin(signal).lathe(0, 0, 0, [[2.35, -4], [2.35, 9], [1.9, 9.1]], 18);
  f.skin(steel, 'metal').lathe(0, 0, 0, [[2.35, 8.6], [3.9, 8.7], [3.9, 8.95], [2.0, 9]], 18);
  f.skin(signal, 'metal');
  if (!f.lean) for (const y of [9.6, 10.15]) f.tube(Array.from({ length: 19 }, (_, i) => [Math.sin(i / 9 * Math.PI) * 3.8, y, Math.cos(i / 9 * Math.PI) * 3.8]), .05, 4);
  if (!f.lean) for (let i = 0; i < 12; i++) f.bar([Math.sin(i / 6 * Math.PI) * 3.8, 8.9, Math.cos(i / 6 * Math.PI) * 3.8], [Math.sin(i / 6 * Math.PI) * 3.8, 10.2, Math.cos(i / 6 * Math.PI) * 3.8], .07);
  for (const x of [-.55, .55]) f.tube([[x, -3, 3.1], [x, 8.8, 3.1]], .12, 5);
  if (!f.lean) for (let y = -1; y < 8.6; y += .8) f.box(0, y, 3.1, 1.1, .07, .07);
  f.skin('#6d7378').box(0, 10.6, 1.98, 1, 2.1, .16, .05);
  // Machine house with a cooler at the back.
  const ring = (z, w, h) => [[-w, -h + .5], [-w + .5, -h], [w - .5, -h], [w, -h + .5], [w, h - .6], [w - .6, h], [-w + .6, h], [-w, h - .6]].map(([x, y]) => [x, 64 + y, z]);
  f.skin(white).skinOver([ring(-6.4, 1.5, 1.4), ring(-5.6, 1.9, 1.9), ring(2.4, 1.9, 1.9), ring(3.6, 1.5, 1.5)].map(r => [...r].reverse()), { crease: .75 });
  f.lathe(0, 61.6, 0, [[1.5, 0], [1.5, .9]], 14);
  f.skin(steel, 'metal').box(0, 66.4, -4.4, 3.2, 1.2, .5);
  f.skin(red, 'light').box(0, 66.3, -1, .44, .5, .44);
}

// Three twisted blades around z, hub at the origin.
function rotor(f) {
  f.skin(white).at([0, 0, 0], [0, Math.PI / 2, 0], () => f.lathe(0, 0, 0, [[1.4, -1.5], [1.55, -.4], [1.3, .7], [.7, 1.6], [0, 1.9]], 14));
  const sections = [[1, .62, .62, 1.4], [3.4, .8, .5, 1.1], [7, 1.45, .3, .5], [16, 1.05, .18, .22], [25, .7, .11, .08], [29.4, .52, .08, .03], [32.4, .16, .03, 0]];
  for (let k = 0; k < 3; k++) f.at([0, 0, 0], [0, 0, k * 2 * Math.PI / 3], () => {
    const rows = sections.map(([r, half, thick, twist]) => Array.from({ length: 6 }, (_, i) => {
      const a = -i / 6 * 2 * Math.PI, u = Math.cos(a) * half - half * .35, v = Math.sin(a) * thick;
      return [v * Math.sin(twist) - u * Math.cos(twist), r, u * Math.sin(twist) + v * Math.cos(twist)];
    }));
    const turned = rows.map(row => [...row].reverse());
    f.skin(white).skinOver(turned.slice(0, 6), { crease: .3 });
    f.skin(red).skinOver(turned.slice(5), { crease: .3 });
  });
}

function buoy(f) {
  f.skin('#ffffff', 'matte', true).lathe(0, 0, 0, [[.7, -.6], [1.15, -.3], [1.15, .45], [.8, .7], [.4, .75]], 12);
  f.skin(steel, 'metal');
  for (let i = 0; i < 4; i++) f.bar([Math.sin(i * 1.571) * .8, .7, Math.cos(i * 1.571) * .8], [Math.sin(i * 1.571) * .22, 3.3, Math.cos(i * 1.571) * .22], .08);
  f.skin('#ffffff', 'matte', true).lathe(0, 1.5, 0, [[.62, 0], [.45, .9]], 8).lathe(0, 3.3, 0, [[.4, 0], [.4, .12]], 8);
  f.skin('#fff1c4', 'light').lathe(0, 3.42, 0, [[.15, 0], [.15, .3], [0, .36]], 6);
}

// Open racing boat, bow towards +z, and its wake.
function racer(f) {
  const ring = (z, w, low, high) => [[0, low, z], [-w * .8, low + (high - low) * .35, z], [-w, high, z], [w, high, z], [w * .8, low + (high - low) * .35, z]].reverse();
  f.skin('#ffffff', 'matte', true).skinOver([ring(-7.4, 1.9, -.5, 1), ring(-2, 2.1, -.5, 1.15), ring(3, 1.8, -.35, 1.35), ring(6.4, .95, .2, 1.6), ring(8.4, .06, 1.2, 1.8)], { crease: .8 });
  f.skin(white).skinOver([ring(-6.9, 1.3, .9, 1.45), ring(-2.4, 1.35, .9, 2.1), ring(1, 1.05, 1, 2.05), ring(4.8, .3, 1.2, 1.7)], { crease: .6 });
  f.skin('#142530', 'tinted').skinOver([ring(-2.2, 1.0, 1.6, 2.75), ring(-.4, .95, 1.6, 2.7), ring(2.2, .5, 1.6, 2.02)], { crease: .6 });
  f.skin('#20262a', 'metal');
  for (const x of [-.75, .75]) f.box(x, .8, -7.7, .5, 1.3, .8, .12);
  f.skin('#ffffff', 'matte', true).box(0, 3.1, -6.3, 3.6, .1, .8).box(-1.7, 2.1, -6.3, .1, 2, .7).box(1.7, 2.1, -6.3, .1, 2, .7);
}

function wake(f) {
  f.skin('#eef6f4');
  const strip = (inner, outer, stops) => f.skinOver([stops.map(([z, a]) => [a, inner, z]), stops.map(([z, , b]) => [b, outer, z])], { closed: false });
  for (const s of [-1, 1]) {
    const edge = [[-6, 1.4, 2.3], [-12, 2.0, 3.6], [-20, 3.4, 5.4], [-30, 5.4, 7.1], [-42, 8.4, 8.8]];
    strip(.05, .02, edge.map(([z, a, b]) => s > 0 ? [z, a, b] : [z, -b, -a]));
  }
  strip(.05, .05, [[-7, -1.1, 1.1], [-13, -1.5, 1.5], [-24, -1.0, 1.0], [-34, -.1, .1]]);
}

const forms = { turbine, rotor, buoy, racer, wake };
export function seaForms(b, names) {
  for (const name of names) form(b, name, forms[name]);
}
