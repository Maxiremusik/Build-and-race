import { form } from './forms.js';

// Airport buildings. Fronts face +z, floors start at y = 0. Halls repeat every
// four panes of the office shader, so that the real mullions sit on its frames.
export const BAY = 10.6;
const pane = BAY / 4, white = '#f2f1ea', pale = '#d3d5d1', frame = '#66717a', dark = '#262d33', concrete = '#c9c4b8', timber = '#b98a5c';
const glass = '#24404e', chrome = '#c3c9cc', warm = '#ffdca6', aqua = '#58f8ff', coral = '#e2533a';

// Height of the roof along the depth of the hall: it rises from the apron and
// dips again over the forecourt.
const ridge = [[-23, 12.6], [-17, 14.6], [-9, 16.5], [0, 17.8], [8, 18.3], [15, 18.0], [21, 17.0], [25, 15.8], [28, 14.5]];
const roofAt = z => {
  let i = 1;
  while (i < ridge.length - 1 && ridge[i][0] < z) i++;
  const [a, b] = [ridge[i - 1], ridge[i]], t = (z - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * t;
};
const vault = x => 1.15 * Math.cos(Math.PI * x / BAY) - .5;

function roof(f, across, along, lights) {
  const row = (z, drop) => Array.from({ length: across + 1 }, (_, i) => {
    const x = (i / across - .5) * BAY;
    return [x, roofAt(z) + vault(x) - drop, z];
  });
  const thick = z => .42 + .5 * Math.max(0, 1 - Math.abs(z - 4) / 26), top = along.map(z => row(z, 0)), under = along.map(z => row(z, thick(z)));
  f.skin(white, 'metal').skinOver(top, { closed: false });
  f.skin(timber, 'planks').skinOver([...under].reverse(), { closed: false });
  f.skin(white).skinOver([top.at(-1), under.at(-1)], { closed: false }).skinOver([under[0], top[0]], { closed: false });
  if (!lights) return;
  // Gutter ribs over the seams, light between the boards, a lit front edge.
  f.skin(pale, 'metal').tube(along.map(z => [-BAY / 2, roofAt(z) - .42, z]), .2, 5);
  f.skin(warm, 'neon');
  for (const x of [-2.6, 2.6]) {
    const at = z => [x, roofAt(z) + vault(x) - thick(z) - .06, z];
    f.face([at(20.8), [x + .22, at(20.8)[1], 20.8], [x + .22, at(26.6)[1], 26.6], at(26.6)].reverse());
  }
  f.skin(coral, 'neon').skinOver([row(28.03, .12), row(28.03, .3)], { closed: false });
}

const columns = (f, sides) => {
  for (const s of [-1, 1]) f.skin(white).tube([[0, -.5, 23.2], [s * 2.6, 7.8, 24.4], [s * BAY / 2, roofAt(25.4) - 1.0, 25.4]], [.24, .42, .2], sides);
};

// One bay of the terminal: open forecourt level under a leaning wall of glass.
function hall(f) {
  const b = BAY / 2, low = [4.6, 18.5], high = [14.3, 20.3], out = y => low[1] + (y - low[0]) / (high[0] - low[0]) * (high[1] - low[1]);
  f.skin(pale, 'office').prism([[-b, -21], [b, -21], [b, 11.5], [-b, 11.5]], 0, 12.4);
  // Forecourt: paving, shop fronts, ceiling and round columns.
  f.skin('#b9b2a4', 'paving').box(0, .06, 17.6, BAY, .12, 12.4);
  f.skin('#d9c8a8', 'matte').box(0, 2.2, 11.7, BAY, 4.4, .3);
  f.skin(dark).box(-2.9, 1.6, 11.92, 3.6, 3, .2).box(2.7, 1.6, 11.92, 4.2, 3, .2);
  f.skin('#ffe7c2', 'neon').box(-2.9, 1.55, 12.0, 3.3, 2.5, .12).box(2.7, 1.55, 12.0, 3.9, 2.5, .12);
  f.skin(coral, 'neon').box(-2.9, 3.4, 12.0, 3.6, .5, .2);
  f.skin('#2f7f96', 'neon').box(2.7, 3.4, 12.0, 4.2, .5, .2);
  f.skin(frame, 'metal');
  for (const x of [-4.1, -2.9, -1.7, 1.3, 2.7, 4.1]) f.box(x, 1.55, 12.1, .09, 2.6, .1);
  f.skin('#54483c').box(-3.4, .5, 14.4, 2.4, .12, .6).box(-3.4, .8, 14.1, 2.4, .5, .08).box(3.6, .55, 14.9, .5, .9, .5, .06);
  f.skin(white).lathe(0, 0, 17.4, [[.42, 0], [.36, .2], [.36, 3.9], [.7, 4.3]], 10);
  f.skin(timber, 'planks').box(0, 4.36, 16.4, BAY, .12, 10);
  f.skin(warm, 'neon').box(-2.6, 4.27, 16, .24, .08, 7).box(2.6, 4.27, 16, .24, .08, 7);
  f.skin(white, 'metal').box(0, 4.62, 21.2, BAY, .5, .7, .08);
  f.skin(white).box(0, 4.56, 16.4, BAY, .3, 9.6);
  // Glass, with mullions that stand proud of it.
  const line = ([y, z]) => [[-b, y, z], [b, y, z]];
  f.skin('#6d7a84', 'office').skinOver([line(high), line(low)], { closed: false });
  f.skin(glass, 'glass').skinOver([[[-b, roofAt(20.5) + .2, 20.6], [b, roofAt(20.5) + .2, 20.6]], line(high)], { closed: false });
  f.skin(white, 'metal');
  for (let i = -2; i < 2; i++) f.bar([i * pane, low[0], low[1] + .22], [i * pane, roofAt(21) - .5, 21], .13, .5);
  for (const y of [7.2, 10.8, 14.3]) f.box(0, y, out(y) + .16, BAY, .14, .34);
  roof(f, 6, ridge.map(r => r[0]), true);
  columns(f, 8);
  f.skin(chrome, 'metal').tube([[-b, roofAt(25.4) - .95, 25.4], [b, roofAt(25.4) - .95, 25.4]], .17, 6);
  f.skin(concrete, 'concrete').box(0, -.15, 23.2, 1.5, .7, 1.5, .1);
}

function hallFar(f) {
  const b = BAY / 2;
  f.skin(pale, 'office').prism([[-b, -21], [b, -21], [b, 14], [-b, 14]], 0, 12.4);
  f.skin('#6d7a84', 'office').skinOver([[[-b, 16.4, 20.6], [b, 16.4, 20.6]], [[-b, 4.4, 18.5], [b, 4.4, 18.5]]], { closed: false });
  f.skin(warm, 'neon').box(0, 1.8, 14.05, BAY - 1.4, 2.8, .1);
  f.skin(white).box(0, 4.5, 17.4, BAY, .4, 8);
  f.skin(white, 'metal');
  for (let i = -2; i < 2; i++) f.bar([i * pane, 4.6, 18.8], [i * pane, 16.4, 21], .22, .5);
  roof(f, 2, [-23, -9, 8, 21, 28], false);
  columns(f, 4);
}

// Glazed gable under the roof. It closes the row of bays at the +x end.
function gable(f, side) {
  const along = [-21, -16, -11, -6, -1, 4, 9, 14, 19];
  f.at([0, 0, 0], undefined, () => {
    f.skin('#6d7a84', 'office');
    for (let i = 1; i < along.length; i++) {
      const [a, b] = [along[i - 1], along[i]];
      f.face([[.05, 0, b], [.05, 0, a], [.05, roofAt(a) - .9, a], [.05, roofAt(b) - .9, b]]);
    }
    f.skin(white, 'metal');
    for (const z of along) f.box(.2, (roofAt(z) - .8) / 2, z, .4, roofAt(z) - .8, .18);
    for (const y of [3.6, 7.2, 10.8]) f.box(.16, y, -1, .22, .18, 40);
    f.skin(concrete, 'concrete').box(.2, .5, -1, .7, 1, 41);
    f.skin(warm, 'neon').box(.34, 3.3, -1, .06, .12, 38);
  }, [side, 1, 1]);
}

// Lower storeys of a terminal on a slope: arrivals behind a colonnade.
function arrivals(f) {
  const b = BAY / 2, h = 10.8;
  f.skin(pale, 'office').box(0, h / 2, -3, BAY, h, 36);
  f.skin(concrete, 'concrete');
  for (const x of [-b + .5, 0]) f.box(x, h / 2, 21.6, .9, h, 1.3, .16);
  f.skin(white);
  for (const y of [3.4, 7, 10.6]) f.box(0, y, 19, BAY, .42, 8.2);
  f.skin(chrome, 'metal');
  for (const y of [4.3, 4.7, 7.9, 8.3]) f.box(0, y, 22.8, BAY, .06, .06);
  f.skin(warm, 'neon');
  for (const y of [3.12, 6.72, 10.32]) f.box(0, y, 18.8, BAY - 2, .08, .2);
}

// One bay of the pier that carries passengers to the gates. Both long sides are
// glass over a service storey.
function concourse(f) {
  const b = BAY / 2, w = 7;
  f.skin(concrete, 'concrete').box(0, 1.9, 0, BAY, 3.8, 2 * w - 1.4);
  f.skin(white).box(0, 3.95, 0, BAY, .5, 2 * w + .8, .08);
  f.at([0, 0, 0], undefined, () => {
    for (const s of [-1, 1]) f.at([0, 0, 0], [s > 0 ? 0 : Math.PI, 0, 0], () => {
      f.skin(dark).box(-2.4, 1.5, w - .68, 3.6, 2.8, .16);
      f.skin('#e0a33a').box(2.3, 1.2, w - .66, 1.3, 2.4, .1);
      f.skin(frame, 'container').box(-2.4, 1.45, w - .6, 3.3, 2.6, .1);
      f.skin('#6d7a84', 'office').skinOver([[[-b, 9, w - .5], [b, 9, w - .5]], [[-b, 4.2, w], [b, 4.2, w]]], { closed: false });
      f.skin(white, 'metal');
      for (let i = -2; i < 2; i++) f.bar([i * pane, 4.2, w + .1], [i * pane, 9.2, w - .4], .12, .34);
      f.box(0, 7.2, w - .14, BAY, .12, .22);
      f.skin(warm, 'neon').box(0, 3.62, w - .1, BAY - 3, .08, .16);
    });
  });
  // Shallow barrel roof with an overhang on both sides.
  const line = (up, reach) => [-1, -.62, 0, .62, 1].map(t => [9.15 + up + 1.5 * (1 - t * t), t * reach]);
  const top = line(.25, w + 1.1).map(([y, z]) => [[-b, y, z], [b, y, z]]), under = line(-.1, w + 1.1).map(([y, z]) => [[-b, y, z], [b, y, z]]);
  f.skin(white, 'metal').skinOver(top, { closed: false }).skinOver([top.at(-1), under.at(-1)], { closed: false }).skinOver([under[0], top[0]], { closed: false });
  f.skin(timber, 'planks').skinOver([...under].reverse(), { closed: false });
  f.skin(frame, 'metal').box(2, 10.9, .8, 2.6, 1, 1.8, .08).lathe(-2.6, 10.6, -.6, [[.5, 0], [.5, .9], [.7, 1], [.7, 1.2]], 10);
}

function concourseFar(f) {
  const b = BAY / 2, w = 7;
  f.skin(concrete, 'concrete').box(0, 1.9, 0, BAY, 3.8, 2 * w - 1.4);
  f.skin('#6d7a84', 'office').box(0, 6.6, 0, BAY, 5.2, 2 * w - .5);
  for (const s of [-1, 1]) {
    f.skin(dark).box(-2.4 * s, 1.5, s * (w - .68), 3.6, 2.8, .16);
    f.skin(white).box(0, 3.95, s * w, BAY, .5, .5);
  }
  f.skin(white, 'metal').skinOver([[9, w + 1.1], [10.2, 4.5], [10.65, 0], [10.2, -4.5], [9, -w - 1.1]].reverse().map(([y, z]) => [[-b, y, z], [b, y, z]]), { closed: false });
}

// Passenger bridge from the wall at z = 0 to the front door of a jet that
// stands nose-in, 10 m out. The floor is 4 m up, like the pier.
function bridge(f) {
  const hinge = [-12.5, 2.6], door = [-4.3, 10.4], way = Math.atan2(door[0] - hinge[0], door[1] - hinge[1]), reach = Math.hypot(door[0] - hinge[0], door[1] - hinge[1]);
  f.skin(white).lathe(hinge[0], 3.7, hinge[1], [[2.3, 0], [2.3, .5]], 14).lathe(hinge[0], 6.9, hinge[1], [[2.45, 0], [2.45, .3], [0, .75]], 14);
  f.skin('#6d7a84', 'tinted').lathe(hinge[0], 4.2, hinge[1], [[2.15, 0], [2.15, 2.7]], 14);
  f.skin(concrete, 'metal').lathe(hinge[0], 0, hinge[1], [[.9, 0], [.55, .4], [.55, 3.7]], 10);
  f.skin(white).box(hinge[0], 5.4, .6, 2.6, 2.8, 2.4);
  f.at([hinge[0], 0, hinge[1]], [way, 0, 0], () => {
    const section = (from, to, w, h, colour) => {
      const z = (from + to) / 2, d = to - from;
      f.skin(colour, 'matte').box(0, 4.1, z, w, .36, d, .05).box(0, 4.1 + h, z, w, .22, d, .06);
      f.skin(glass, 'office').box(0, 4.1 + h / 2, z, w - .16, h, d - .1);
      f.skin(colour, 'metal');
      for (let k = from; k <= to + .01; k += d / Math.round(d / 1.7)) for (const s of [-1, 1]) f.box(s * w / 2, 4.1 + h / 2, k, .12, h, .16);
      for (const s of [-1, 1]) f.box(s * (w / 2 - .02), 4.62, z, .08, .7, d);
    };
    section(1.6, reach * .62, 2.5, 2.7, white);
    section(reach * .5, reach - 1.2, 2.9, 3.0, white);
    // Lift frame with its bogie.
    f.skin('#d9a021', 'metal');
    for (const s of [-1, 1]) f.box(s * 1.75, 2.6, reach * .74, .34, 4.4, .4, .05);
    f.box(0, 3.6, reach * .74, 3.6, .3, .4).box(0, .75, reach * .74, 3.8, .34, .6);
    f.skin('#17191b');
    for (const s of [-1, 1]) f.at([s * 1.2, .5, reach * .74], [0, 0, Math.PI / 2], () => f.lathe(0, 0, 0, [[.5, -.22], [.5, .22]], 9));
    // Service stair.
    f.skin(chrome, 'metal');
    f.bar([-2.2, 4, reach - 2.4], [-2.2, .2, reach - 6.4], .12, .3).bar([-3.1, 4, reach - 2.4], [-3.1, .2, reach - 6.4], .12, .3);
    for (let i = 0; i < 9; i++) f.box(-2.65, .5 + i * .42, reach - 6.1 + i * .44, .9, .05, .3);
    f.box(-2.3, 4, reach - 1.8, 1.8, .08, 1.3);
  });
  // Cab with a folding hood against the fuselage.
  f.at([door[0], 0, door[1]], [Math.PI / 2, 0, 0], () => {
    f.skin(white).box(0, 5.5, -.6, 3.4, 3.4, 2, .16);
    f.skin(dark);
    for (let i = 0; i < 3; i++) f.box(0, 5.5, .5 + i * .24, 3.3 - i * .1, 3.3 - i * .1, .16, .05);
    f.skin(warm, 'light').box(1.76, 6.2, -.6, .06, .5, 1);
  });
}

function hangar(f) {
  const w = 47, d = 38, eaves = 11, rise = 5.6, n = 10;
  const bow = (r, y) => Array.from({ length: n + 1 }, (_, i) => { const x = (i / n - .5) * r; return [x, y + rise * Math.max(0, Math.cos(Math.PI * x / r)) ** .8]; });
  const shell = (r, y, z0, z1) => [bow(r, y).map(([x, h]) => [x, h, z0]), bow(r, y).map(([x, h]) => [x, h, z1])];
  f.skin('#a9b4b8', 'matte', true).skinOver(shell(w + 1.6, eaves + .3, -d / 2 - .6, d / 2 + 1.6), { closed: false });
  // Standing ribs, two rows of rooflights and the vents on the ridge.
  const crown = bow(w + 1.6, eaves + .3);
  f.skin('#8d999e', 'matte', true);
  for (let z = -d / 2 - .4; z < d / 2 + 1.7; z += 3.2) f.skinOver([crown.map(([x, y]) => [x, y + .16, z - .12]), crown.map(([x, y]) => [x, y + .16, z + .12])], { closed: false })
    .skinOver([crown.map(([x, y]) => [x, y, z + .13]), crown.map(([x, y]) => [x, y + .16, z + .12])].reverse(), { closed: false }).skinOver([crown.map(([x, y]) => [x, y, z - .13]), crown.map(([x, y]) => [x, y + .16, z - .12])], { closed: false });
  for (const i of [3, 6]) for (let z = -d / 2 + 2.8; z < d / 2 - 2; z += 6.4) {
    const p = (t, at, up) => crown[i].map((v, a) => v + (crown[i + 1][a] - v) * t).map((v, a) => a ? v + up : v).concat(at);
    f.skin(white).face([p(.14, z - .18, .2), p(.14, z + 2.78, .2), p(.86, z + 2.78, .2), p(.86, z - .18, .2)]);
    f.skin(glass, 'glass').face([p(.2, z + .06, .26), p(.2, z + 2.54, .26), p(.8, z + 2.54, .26), p(.8, z + .06, .26)]);
  }
  f.skin(pale, 'metal');
  for (const z of [-12, 0, 12]) f.lathe(0, eaves + rise, z, [[.9, 0], [.9, .7], [1.3, .8], [1.3, 1.1], [.2, 1.5]], 10);
  f.skin(pale, 'container').skinOver(shell(w + 1, eaves - .1, -d / 2, d / 2 + 1.6).reverse(), { closed: false });
  const rim = shell(w + 1.6, eaves + .3, 0, d / 2 + 1.6)[1], sill = shell(w + 1, eaves - .1, 0, d / 2 + 1.6)[1];
  f.skin('#ffffff', 'matte', true).skinOver([rim, sill], { closed: false });
  // Side and rear walls, seen from inside through the open door as well.
  f.skin(pale, 'container');
  for (const s of [-1, 1]) f.box(s * w / 2, eaves / 2, 0, .5, eaves + .4, d);
  f.box(0, eaves / 2, -d / 2, w, eaves + .4, .5);
  const back = bow(w, eaves).map(([x, h]) => [x, h, -d / 2 + .2]);
  f.face([...back].reverse()).face([...back].map(([x, y, z]) => [x, y, z - .4]));
  f.skin('#8b8d8a', 'concrete').box(0, .05, 0, w, .1, d);
  f.skin('#d9a021').box(0, .12, 2, .3, .04, d - 6);
  // Header over the door, leaves parked at both sides on their rails.
  const front = bow(w, eaves).map(([x, h]) => [x, h, d / 2]);
  f.skin('#ffffff', 'matte', true).face([[-w / 2, eaves - .6, d / 2], [w / 2, eaves - .6, d / 2], ...[...front].reverse()]);
  f.face([[-w / 2, eaves - .6, d / 2], [w / 2, eaves - .6, d / 2], ...[...front].reverse()].map(([x, y]) => [x, y, d / 2 - .3]).reverse());
  f.skin(frame, 'metal').box(0, eaves - .5, d / 2 + .5, w, .5, 1).box(0, .1, d / 2 + .5, w, .12, 1);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const x = s * (w / 2 - 2.6 - k * 1.9), z = d / 2 + .16 + k * .3;
    f.skin('#ffffff', 'container', true).box(x, eaves / 2 - .3, z, 4.6, eaves - .8, .2);
    f.skin(glass, 'windows').box(x, eaves * .72, z + .06, 4, 2.0, .16);
  }
  // Roof trusses and lamps.
  for (let k = 0; k < 4; k++) {
    const z = -d / 2 + 4 + k * 10, path = bow(w - .6, eaves - 1);
    f.skin(frame, 'metal');
    for (let i = 1; i < path.length; i++) f.bar([...path[i - 1], z], [...path[i], z], .18);
    f.bar([-w / 2 + .3, eaves - .9, z], [w / 2 - .3, eaves - .9, z], .2);
    for (let i = 1; i < n; i++) f.bar([path[i][0], eaves - .9, z], [...path[i], z], .1);
    f.skin('#fff1d6', 'neon');
    for (const x of [-15, -5, 5, 15]) f.box(x, eaves - 1.1, z + 2.6, 5, .12, .5);
  }
  // Workshop along one side.
  f.skin(pale, 'office').box(-w / 2 - 4, 3.6, -4, 7.6, 7.2, 26);
  f.skin(white).box(-w / 2 - 4, 7.3, -4, 8.2, .3, 26.6, .06);
  f.skin(frame, 'metal').box(-w / 2 - 4, 8, -10, 2.6, 1.2, 2, .08).box(-w / 2 - 4, 7.9, 2, 1.6, 1, 1.6, .08);
}

function hangarFar(f) {
  const w = 47, d = 38, eaves = 11, bow = Array.from({ length: 7 }, (_, i) => { const x = (i / 6 - .5) * w; return [x, eaves + 5.6 * Math.max(0, Math.cos(Math.PI * x / w)) ** .8]; });
  f.skin('#a9b4b8', 'matte', true).skinOver([bow.map(([x, y]) => [x, y, -d / 2]), bow.map(([x, y]) => [x, y, d / 2 + 1])], { closed: false });
  f.skin(pale, 'container').prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2 - 8], [-w / 2, d / 2 - 8]], 0, eaves);
  for (const s of [-1, 1]) f.skin('#ffffff', 'container', true).box(s * (w / 2 - 4.5), eaves / 2, d / 2, 9, eaves, .5);
  f.skin('#ffffff', 'matte', true).face([[-w / 2, eaves - .6, d / 2], [w / 2, eaves - .6, d / 2], ...bow.map(([x, y]) => [x, y, d / 2]).reverse()]);
  f.skin('#fff1d6', 'neon').box(0, eaves - 1.3, d / 2 - 7.8, w - 20, .8, .2);
  f.skin(pale, 'office').box(-w / 2 - 4, 3.6, -4, 7.6, 7.2, 26);
}

// Shaft of the control tower, 10 m high and scaled to the wanted height.
function shaft(f) {
  f.skin(white, 'concrete').lathe(0, 0, 0, [[5.6, 0], [4.5, .8], [3.7, 3], [3.4, 6], [3.6, 8.6], [4.8, 10]], 20, { crease: .4 });
  const r = y => y < .8 ? 5.6 - y * 1.4 : y < 3 ? 4.5 - (y - .8) * .364 : y < 6 ? 3.7 - (y - 3) * .1 : y < 8.6 ? 3.4 + (y - 6) * .077 : 3.6 + (y - 8.6) * .857;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, p = (y, out, t) => [Math.sin(a + t) * (r(y) + out), y, Math.cos(a + t) * (r(y) + out)];
    const stops = [0, .8, 3, 6, 8.6];
    f.skin(glass, 'tinted');
    for (let k = 1; k < 5; k++) f.face([p(stops[k - 1], .02, -.12), p(stops[k - 1], .02, .12), p(stops[k], .02, .12), p(stops[k], .02, -.12)]);
    f.skin(white);
    for (const t of [-.15, .15]) f.tube(stops.map(y => p(y, .05, t)), .16, 4);
    f.skin(aqua, 'neon').tube(stops.map(y => p(y, .06, .0)), .05, 4);
  }
}

// Office ring, gallery and visual control room.
function control(f, sides = 16) {
  const ring = (profile, options) => f.lathe(0, 0, 0, profile, sides, { crease: .4, caps: false, ...options });
  f.skin(white); ring([[4.8, 0], [8.2, 1], [8.4, 1.3], [7.4, 1.32]]);
  f.skin('#6d7a84', 'office'); ring([[7.4, 1.3], [7.4, 3.7]]);
  f.skin(white); ring([[7.4, 3.7], [9.8, 3.8], [9.9, 4.2], [7, 4.22]]);
  f.skin(coral); ring([[9.92, 3.86], [9.98, 4.02], [9.92, 4.16]]);
  f.skin(aqua, 'neon'); ring([[8.42, 1.06], [8.5, 1.14], [8.42, 1.24]]);
  f.skin(chrome, 'metal');
  for (const y of [4.75, 5.25]) f.tube(Array.from({ length: sides + 1 }, (_, i) => [Math.sin(i / sides * 6.2832) * 9.6, y, Math.cos(i / sides * 6.2832) * 9.6]), .045, 4);
  for (let i = 0; i < sides; i++) f.bar([Math.sin(i / sides * 6.2832) * 9.6, 4.2, Math.cos(i / sides * 6.2832) * 9.6], [Math.sin(i / sides * 6.2832) * 9.6, 5.25, Math.cos(i / sides * 6.2832) * 9.6], .07);
  f.skin(white); ring([[6.5, 4.2], [6.6, 5.2]]);
  // Raked panes throw reflections of the panels at the ceiling.
  f.skin('#2f5262', 'glass'); ring([[6.6, 5.2], [7.9, 8.6]], { crease: .99 });
  f.skin(white, 'metal');
  for (let i = 0; i < sides; i++) {
    const a = i / sides * 6.2832;
    f.bar([Math.sin(a) * 6.62, 5.2, Math.cos(a) * 6.62], [Math.sin(a) * 7.94, 8.6, Math.cos(a) * 7.94], .13, .2);
  }
  f.skin(white); ring([[7.9, 8.6], [8.9, 8.7], [9, 9.1], [8.4, 9.5], [3, 10], [0, 10.05]]);
  f.skin('#ffce73', 'neon'); ring([[8.3, 8.62], [8.5, 8.58], [8.7, 8.66]]);
  // Radome, whips and the mast of the radar.
  f.skin(white).lathe(3.6, 9.8, -2.6, [[.9, 0], [.9, .5], [1.5, 1.3], [1.55, 2.1], [1.1, 3], [0, 3.4]], 12).lathe(-3.4, 9.8, 2.4, [[.6, 0], [.6, .9], [1, 1.5], [.9, 2.3], [0, 2.8]], 10);
  f.skin(chrome, 'metal').lathe(0, 10, 0, [[1.1, 0], [.8, .4], [.55, 3.4]], 8);
  for (const [x, z, h] of [[-5, -4, 6], [5.6, 3, 5], [-1, 6, 4.4], [-6, 1, 4]]) f.tube([[x, 9.6, z], [x, 9.6 + h, z]], [.07, .025], 4);
  f.skin('#ff3b30', 'light').box(-5, 15.7, -4, .3, .36, .3).box(5.6, 14.7, 3, .3, .36, .3);
}

// Rotating antenna, foot at y = 0.
function radar(f) {
  f.skin(white, 'metal').lathe(0, 0, 0, [[.5, 0], [.5, .5], [.2, .7]], 8);
  const row = (x, z) => [-1, -.5, 0, .5, 1].map(t => [x, 1.4 + t * 1.05, z + .5 * t * t]);
  f.skin(coral, 'matte').sheet(row(-5.6, .7), row(0, .1)).sheet(row(0, .1), row(5.6, .7));
  f.skin(white, 'metal').bar([-5.6, 1.4, .5], [0, 1.4, -.3], .16).bar([0, 1.4, -.3], [5.6, 1.4, .5], .16).bar([0, .6, 0], [0, 1.9, -.1], .3).bar([0, 1, 0], [0, 1, 1.7], .1).box(0, 1.2, 1.7, .7, .4, .3);
}

// Floodlight mast of the apron, light towards +z.
function mast(f) {
  f.skin(chrome, 'metal').lathe(0, 0, 0, [[.42, 0], [.42, .3], [.27, .5], [.13, 19]], 8);
  f.skin(frame, 'metal').box(0, 18.6, 0, 3.6, .14, .5).box(0, 17.7, 0, 3, .14, .5);
  for (const [y, xs] of [[18.95, [-1.5, -.5, .5, 1.5]], [18.05, [-1, 0, 1]]]) for (const x of xs) f.at([x, y, .3], [0, .75, 0], () => {
    f.skin(dark, 'metal').box(0, 0, -.1, .66, .5, .22, .04);
    f.skin('#fff3dc', 'light').box(0, 0, .03, .56, .4, .04);
  });
  f.skin('#ff3b30', 'light').box(0, 19.4, 0, .2, .3, .2);
}

const taper = (w, d, cut) => [[-w, -d + cut], [-w, d - cut], [-w + cut, d], [w - cut, d], [w, d - cut], [w, -d + cut], [w - cut, -d], [-w + cut, -d]];

// One leg of a bridge pylon with its stays. Two of them open like a V over the
// road, z along it.
function pylon(f) {
  const stations = [[-17, 10.6, 3.1, 4.2], [-6, 11, 2.5, 3.6], [0, 11.2, 1.9, 2.9], [14, 12.2, 1.6, 2.4], [30, 13.6, 1.3, 2.0], [46, 15.2, .95, 1.5]];
  const ring = ([y, x, w, d]) => taper(w, d, .5).map(([u, v]) => [x + u, y, v]).reverse();
  f.skin(concrete, 'concrete').skinOver(stations.slice(0, 3).map(ring), { crease: .8 });
  f.skin('#d9482f').skinOver(stations.slice(2, 5).map(ring), { crease: .8, caps: false });
  f.skin(white).skinOver(stations.slice(4).map(ring), { crease: .8 });
  f.skin('#a93422');
  for (const [y, x, w, d] of [[4, 11.5, 1.86, 2.8], [18, 12.55, 1.56, 2.35], [30, 13.6, 1.36, 2.08]]) f.prism(taper(w, d, .5).map(([u, v]) => [x + u, v]), y - .12, y + .12);
  // Light on the inner edge, anchors for the stays, a beacon.
  f.skin(aqua, 'neon').tube([[9.75, 3, 0], [10.6, 14, 0], [12.3, 30, 0], [14.24, 46, 0]], .09, 4);
  f.skin(dark, 'metal');
  for (let i = 1; i <= 8; i++) f.box(12.55 + i * .32 - .9, 19 + i * 3, 0, .7, .7, 3.6 - i * .12, .08);
  f.skin(chrome, 'metal').box(15.2, 46.4, 0, 1.2, .8, 1.6, .1);
  f.skin('#ff3b30', 'light').box(15.2, 47.1, 0, .44, .6, .44);
  f.skin(white, 'matte');
  for (let i = 1; i <= 8; i++) for (const way of [-1, 1]) f.tube([[8.25, .5, way * i * 7], [11.75 + i * .3, 19 + i * 3, way * 1.6]], .085, 4, { crease: -1 });
}

// Edge beam of the cable bridge, 14 m along z with the road at -x. The stays
// land on every seventh metre.
function edgebeam(f) {
  const outline = [[-.75, -.35], [-.75, -.05], [.95, -.05], [1.7, -.9], [1.1, -1.9], [-.55, -2.3], [-.75, -1.6]];
  const row = z => outline.map(([x, y]) => [x, y, z]);
  f.skin(pale, 'metal').skinOver([row(-7), row(7)], { crease: .9, caps: false });
  f.skin(frame, 'metal');
  for (const z of f.lean ? [-6.9] : [-6.9, -3.5, 0, 3.5]) f.skinOver([outline, outline].map((o, i) => o.map(([x, y]) => [x * 1.02 + (x > 0 ? .03 : 0), y - .03, z - .07 + i * .14])), { crease: .9 });
  f.skin(white, 'metal');
  for (let z = -6.3; z < 7; z += f.lean ? 3.5 : 1.75) f.bar([.3, -.05, z], [.42, 1.12, z], .07, .12);
  f.tube([[.42, 1.14, -7], [.42, 1.14, 7]], .06, 5);
  if (!f.lean) for (const y of [.35, .72]) f.tube([[.36, y, -7], [.36, y, 7]], .025, 3);
  f.skin(aqua, 'neon').box(-.6, .02, 0, .14, .1, 13.9);
  f.skin(frame, 'metal').skinOver([[.32, -.05], [.42, .46]].map(([x, y], i) => [[x, y, -.5 + i * .2], [x + .4 - i * .1, y, -.5 + i * .2], [x + .4 - i * .1, y, .5 - i * .2], [x, y, .5 - i * .2]]));
}

// Slim street lamp, arm towards -x.
function beacon(f) {
  f.skin(white, 'metal').box(0, .3, 0, .4, .6, .4, .06).tube([[0, .2, 0], [.02, 3, 0], [-.05, 4.7, 0], [-.5, 5.6, 0], [-1.35, 5.95, 0]], [.11, .085, .07, .06, .05], 6);
  f.box(-1.1, 5.95, 0, .95, .09, .26, .03);
  f.skin('#ffe9c4', 'light').box(-1.15, 5.89, 0, .7, .04, .18);
}

// Five ribs of the light gallery, 6 m apart, leaning in a wave: the feet on one
// side of the road, or the crowns above it.
function ribs(f, first, part) {
  const [from, to] = { left: [0, 3], crown: [3, 15], right: [15, 18] }[part];
  for (let i = first; i < first + 5; i++) {
    const z = (i - first) * 6, lean = Math.sin(i * .42) * 3, hue = i % 4 === 0 ? '#ffb943' : aqua, path = [], inner = [], radii = [];
    for (let k = from; k <= to; k++) {
      const a = Math.PI * k / 18, up = Math.max(0, Math.sin(a)), r = .62 - .30 * up;
      const x = Math.cos(a) * -10.2 + lean * up ** 1.5, y = up ** .62 * (15.6 + lean * .5 * Math.cos(a));
      path.push([x, y, z]);
      radii.push(r);
      inner.push([x + Math.cos(a) * (r + .02), y - up * (r + .02), z]);
    }
    f.skin(white).tube(path, radii, 9);
    f.skin(hue, 'neon').tube(inner, .075, 4);
    if (part !== 'crown') f.skin(concrete, 'concrete').box(part === 'left' ? -10.2 : 10.2, -.3, z, 2, 1.2, 1.9, .2);
  }
  if (part === 'crown') return;
  // Edge beam along the deck.
  const s = part === 'left' ? -1 : 1;
  f.skin(pale, 'metal').prism([[s * 8, -3], [s * 11.5, -3], [s * 11.5, 27], [s * 8, 27]], -1.5, -.12, { bevel: .3 });
  f.skin(aqua, 'neon').box(s * 7.9, -.3, 12, .12, .14, 30);
}

// Portal over the road, z along it: a splayed leg at +x, or the beam 13 m up.
function portalLeg(f, hue) {
  const leg = [[-24, 10.3, .95, .95], [-1, 10.1, .8, .85], [6, 8.6, .55, .7], [13.1, 7.05, .42, .62]];
  const ring = ([y, x, w, d]) => taper(w, d, .2).map(([u, v]) => [x + u, y, v]).reverse();
  f.skin(concrete, 'concrete').skinOver(leg.slice(0, 2).map(ring), { crease: .8 });
  f.skin(white).skinOver(leg.slice(1).map(ring), { crease: .8 });
  f.skin(hue, 'neon').tube([[9.26, 0, 0], [8.0, 6, 0], [6.6, 12.6, 0]], .08, 4);
  f.skin(frame, 'metal').prism(taper(.95, 1, .24).map(([u, v]) => [10.1 + u, v]), -1.3, -.8);
}

function portalBeam(f, hue) {
  f.skin(white).skinOver([-7.5, -4, 0, 4, 7.5].map(x => {
    const drop = .36 + .012 * x * x;
    return [[x, 13.7, -.75], [x, 13.95, 0], [x, 13.7, .75], [x, 13.7 - drop, .5], [x, 13.7 - drop, -.5]].reverse();
  }), { crease: .7 });
  f.skin(hue, 'neon').box(0, 13.27, 0, 7.6, .06, .3);
}

// Elevated shuttle: 18 m of track, one support, and the car body around the
// window band that the course adds. Track surface at y = 0.
function track(f) {
  f.skin(pale, 'metal').skinOver([-9, 9].map(z => [[-1.3, 0, z], [1.3, 0, z], [1.3, -.5, z], [.8, -1.5, z], [-.8, -1.5, z], [-1.3, -.5, z]]).map(r => [...r].reverse()).reverse(), { crease: .9 });
  f.skin(dark, 'metal').box(-.95, .12, 0, .3, .24, 18).box(.95, .12, 0, .3, .24, 18);
  f.skin(aqua, 'neon').box(-1.32, -.3, 0, .06, .12, 17.4).box(1.32, -.3, 0, .06, .12, 17.4);
  f.skin(frame, 'metal').box(0, -.75, 8.9, 2.7, 1.2, .2);
}

function trackpost(f) {
  const ring = (y, w, d) => taper(w, d, .28).map(([u, v]) => [u, y, v]).reverse();
  f.skin(concrete, 'concrete').skinOver([ring(-16, 1.15, 1.35), ring(-5, .85, 1), ring(-2.6, .85, 1), ring(-1.55, 1.7, 1.15), ring(-1.5, 1.7, 1.15)], { crease: .85 });
}

function traincar(f, end) {
  const l = 12.6;
  const profile = [[-1.75, .5], [-2.02, 1.1], [-2.06, 2.05], [-1.98, 4], [-1.7, 4.75], [-1.1, 5.05], [1.1, 5.05], [1.7, 4.75], [1.98, 4], [2.06, 2.05], [2.02, 1.1], [1.75, .5]];
  const row = (z, squeeze = 1, drop = 0) => profile.map(([x, y]) => [x * squeeze, .5 + (y - .5) * (1 - drop), z]);
  f.skin(white, 'metal').skinOver(end ? [row(-l / 2), row(l / 2 - 2.6), row(l / 2 - .8, .93, .1), row(l / 2 + .7, .74, .36), row(l / 2 + 1, .6, .5)] : [row(-l / 2), row(l / 2)], { crease: .75 });
  f.skin('#ffffff', 'matte', true);
  for (const s of [-1, 1]) f.box(s * 2.05, 1.5, end ? -1.2 : 0, .08, .6, end ? l - 2.6 : l);
  // Door leaves stand proud of the window band.
  for (const z of end ? [-3.2] : [-3.2, 3.2]) for (const s of [-1, 1]) {
    f.skin(white, 'metal').box(s * 2.08, 2.55, z - .75, .06, 3.4, .1).box(s * 2.08, 2.55, z + .75, .06, 3.4, .1).box(s * 2.08, 2.55, z, .06, 3.4, .08);
    f.skin('#ffe9c4', 'neon').box(s * 2.07, 4.3, z, .06, .12, 1.5);
  }
  f.skin(dark, 'metal').box(0, .4, 0, 2.6, .5, l - 1).box(0, 5.12, 0, 1.4, .22, l - 4, .08);
  f.skin(dark).box(0, 2.6, -l / 2 - .2, 2.6, 3, .5);
  if (!end) return;
  f.skin(glass, 'tinted').skinOver([[[-1.72, 3.05, l / 2 + .1], [1.72, 3.05, l / 2 + .1]], [[-1.62, 4.3, l / 2 - 1.05], [1.62, 4.3, l / 2 - 1.05]]].reverse(), { closed: false });
  f.skin(white, 'light').box(-1.05, 1.2, l / 2 + .98, .5, .16, .1).box(1.05, 1.2, l / 2 + .98, .5, .16, .1);
}

const forms = {
  track, trackpost, 'traincar-end': f => traincar(f, true), traincar: f => traincar(f, false),
  hall, 'hall-far': hallFar, 'gable-a': f => gable(f, 1), 'gable-b': f => gable(f, -1), arrivals, concourse, 'concourse-far': concourseFar, bridge, hangar, 'hangar-far': hangarFar,
  shaft, control, radar, mast, pylon, edgebeam, beacon, ...Object.fromEntries([0, 1, 2].flatMap(k => ['left', 'crown', 'right'].map(part => [`ribs-${part}${k}`, f => ribs(f, k * 5, part)]))),
  'leg-aqua': f => portalLeg(f, aqua), 'leg-gold': f => portalLeg(f, '#ffb943'), 'beam-aqua': f => portalBeam(f, aqua), 'beam-gold': f => portalBeam(f, '#ffb943'),
};
export function airportForms(b, names = Object.keys(forms)) {
  for (const name of names) form(b, name, forms[name]);
}
