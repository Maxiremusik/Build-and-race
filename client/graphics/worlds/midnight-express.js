import { getCourse } from '../../../shared/courses.js';
import { aprons, cityShapes, free, GROUND, lowerCity, Plots, roofClutter, sectorGates, skyline, squares, upTo, walkways, within } from './city-kit.js';
import { bogies, HALL, mast, overhead, railShapes, sodium, stationHall, trackBed, train, transmitter } from './railway.js';
import { sign } from './signs.js';

const cyan = '#58c8ff', stone = '#8d8479', girder = '#3a4c60';
const loop = (x, span) => x - span * Math.floor(x / span + .5);
const every = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

// Both lines run past the last visible pier, so trains turn round behind the
// halls at either end. `way` is the direction of travel.
function express(b, y, z, way, phases, cars, paint) {
  for (const phase of phases)
    b.moving((node, t) => { node.position.x = way * loop(phase + 27 * t, 960); },
      () => within(b, 0, y, z, () => train(b, 0, cars, paint, { way })));
}

// Two tracks on lattice girders above the lower city.
function skyway(b) {
  b.site(0, 18.85, 232);
  trackBed(b, 0, -.25, 0, 860, 9.2);
  b.box('#333d48', 0, -.95, 0, 860, .9, 8.6, 'concrete');
  for (const s of [-1, 1]) {
    // Lattice under the deck, walkway and rail beside it.
    b.box(girder, 0, -1.55, s * 3.9, 860, .42, .55, 'metal');
    b.box(girder, 0, -4.7, s * 3.9, 860, .42, .55, 'metal');
    upTo(b, 420, () => {
      for (let x = -324; x < 324; x += 6) b.beam('#4b6075', [x, (x / 6 & 1) ? -1.6 : -4.7, s * 3.9], [x + 6, (x / 6 & 1) ? -4.7 : -1.6, s * 3.9], .26, .30, 'metal');
    });
    b.box('#4a545f', 0, -.35, s * 5.0, 860, .5, 1.1, 'metal');
    b.box(sodium, 0, -.68, s * 5.4, 780, .09, .10, 'light');
    for (const y of [.35, .8]) b.box('#6f7f8c', 0, y, s * 5.45, 700, .06, .06, 'metal');
    b.detail(() => { for (let x = -330; x <= 330; x += 3) b.box('#6f7f8c', x, .3, s * 5.45, .07, 1.05, .07, 'metal'); }, 110);
    b.box('#6f4738', s * 386, 4, 0, 124, 26, 26, 'brickwork');
    b.box(stone, s * 386, 17.2, 0, 125, .9, 27, 'concrete');
    b.box(stone, s * 323.8, 6.9, 0, 1.2, .9, 15, 'concrete');
  }
  const piers = every(-306, 306, 36);
  for (const x of piers) {
    // Hammerhead piers on a plinth, lit from the foot of the head.
    b.box('#575c62', x, -27.6, 0, 3.2, 41, 4.4, 'concrete');
    b.box('#62676c', x, -6.1, 0, 3.0, 2.2, 10.2, 'concrete');
    for (const s of [-1, 1]) {
      b.beam('#575c62', [x, -11.6, s * 1.6], [x, -6.6, s * 4.4], 2.6, 1.3, 'concrete');
      b.box(sodium, x + s * 1.66, -8.2, 0, .10, .16, 2.6, 'light');
    }
    b.box('#4b4f54', x, -50, 0, 6.4, 5, 8, 'concrete');
    for (const s of [-1, 1]) mast(b, x, s * 4.9, [s * 2.3], x / 36 % 2 ? null : sodium);
    if (x / 36 % 2 === .5 || x / 36 % 2 === -1.5) b.lamp('#ffb06a', x, 6, 0, 40, 26);
  }
  for (const z of [-2.3, 2.3]) overhead(b, piers, z);
  express(b, 0, -2.3, -1, [31, 511], 4, '#27456f');
  express(b, 0, 2.3, 1, [250, 700], 4, '#b9b4a4');
}

const arches = ['BAHNHOFSBAR', 'KIOSK 7', 'KAFFEERÖSTER', 'UHREN', 'NACHTKÜCHE', 'BLUMEN', 'FUNDBÜRO', 'PLATTENLADEN'];
// The line east and west of the station runs on brick arches with bars and
// workshops. Local z points to the road, the track lies behind the parapet.
function arcade(b, from, to) {
  const mid = (from + to) / 2, long = to - from, rnd = b.random;
  b.box('#6b4639', mid, -11.7, -3.5, long, 42.6, 7, 'brickwork');
  b.box(stone, mid, 9.75, -3.4, long, .55, 7.6, 'concrete');
  for (const z of [-6.4, -.1]) {
    b.box(girder, mid, 11.0, z, long, 2.1, .34, 'metal');
    b.box('#55697e', mid, 12.1, z, long, .16, .62, 'metal');
    b.box('#55697e', mid, 10.08, z, long, .16, .62, 'metal');
    for (const y of [12.7, 13.15]) b.box('#6f7f8c', mid, y, z, long, .06, .06, 'metal');
  }
  trackBed(b, mid, HALL, -3.0, long, 5.4);
  for (const x of every(from + 6, to - 6, 12)) {
    if (Math.abs(x - 24) > 290) continue;
    b.box('#7d6a5c', x - 6, 4.4, .22, 1.15, 11.4, .62, 'concrete');
    const kind = Math.floor(rnd() * 5), name = arches[Math.floor(rnd() * arches.length)];
    if (kind < 4) {
      b.style = Math.floor(rnd() * 2);
      b.box('#4a4038', x, 2.2, .14, 10.6, 4.6, .56, 'shop');
      b.box(sodium, x, 4.42, 1.72, 9.6, .07, .09, 'light');
      b.lamp('#ffb873', x, 3.4, 2.6, 26, 17);
    } else {
      b.style = 4;
      b.box('#4b5660', x, 2.2, .10, 7.4, 4.4, .5, 'gadget');
      b.box('#ffc98a', x, 5.0, .7, .9, .2, .5, 'light');
      b.lamp('#ffb873', x, 4.4, 2, 16, 13);
    }
    b.style = 0;
    b.box('#333a42', x, 4.62, .95, 10.6, .16, 1.7, 'metal');
    if (kind < 3) {
      const w = Math.min(7.6, 1 + name.length * .72), glow = kind === 1;
      b.box('#20262e', x, 5.62, .32, w + .2, 1.42, .28, 'metal');
      sign(b, name, glow ? '#ffb45c' : '#f3ead6', glow ? '#26170d' : ['#2b4a6b', '#6b2f26', '#2f4a40'][Math.floor(rnd() * 3)], x, 5.62, .48, w, 1.2, 0, false, { kind: glow ? 'tube' : 'box', power: glow ? 1.6 : .7 });
    }
    b.detail(() => {
      for (const k of [-4.5, -1.5, 1.5, 4.5]) {
        b.box('#4c6076', x + k, 11.05, .16, .12, 1.9, .22, 'metal');
        b.box('#6f7f8c', x + k, 12.6, -.1, .07, 1.1, .07, 'metal');
      }
    }, 120);
  }
  const masts = every(from + 6, to - 6, 24).filter(x => Math.abs(x) < 330);
  if (masts.length < 2) return;
  within(b, 0, HALL, 0, () => {
    for (const x of masts) mast(b, x, -6.0, [-3.0]);
    overhead(b, masts, -3.0);
  });
}

function stationLine(b) {
  b.site(-90, 0, -204);
  stationHall(b, 144, { through: true });
  b.site(0, 0, -213.2);
  arcade(b, -430, -162.4);
  arcade(b, -17.6, 430);
  b.site(0, HALL, -216.2);
  express(b, 0, 0, 1, [60, 380, 700], 5, '#27456f');
}

// The raised road is a steel bridge like the railway beside it: girders along
// both edges and a riveted portal with sodium lamps between two street lamps.
function steelBridges(b, tiles) {
  for (const { type, x, z, h, rot } of tiles) {
    if (type !== 'bridge' || h < 2) continue;
    b.site(x * 12, h * 3, z * 12, rot * Math.PI / 2);
    const [px, pz] = rot % 2 ? [0, 1] : [1, 0], y = h * 3;
    const open = s => free(b, x * 12 + s * px * 6.45, z * 12 + s * pz * 6.45, rot % 2 ? 11.9 : .6, rot % 2 ? .6 : 11.9, y - 2.4, y + .2);
    for (const s of [-1, 1]) if (open(s)) {
      b.box(girder, s * 6.42, -1.25, 0, .5, 1.9, 11.98, 'metal');
      upTo(b, 360, () => {
        b.box('#55697e', s * 6.45, -.24, 0, .7, .14, 11.98, 'metal');
        b.box(sodium, s * 6.72, -.42, 0, .06, .08, 11.98, 'light');
      });
      b.detail(() => { for (const k of [-4.5, -1.5, 1.5, 4.5]) b.box('#55697e', s * 6.70, -1.25, k, .12, 1.7, .16, 'metal'); }, 120);
    }
    if ((x + z + 64) % 4 !== 1 || !open(1) || !open(-1) || !free(b, x * 12, z * 12, 13.8, 13.8, y + 7.3, y + 9.4)) continue;
    for (const s of [-1, 1]) {
      b.box(girder, s * 6.45, 3.5, 0, .42, 12.2, .62, 'metal');
      b.box('#d8a13a', s * 6.45, 1.1, 0, .46, .34, .66, 'metal');
      b.beam(girder, [s * 6.4, 7.4, 0], [s * 5.0, 8.8, 0], .26, .4, 'metal');
      b.box('#2c323d', s * 2.4, 7.56, 0, 1.9, .16, .5, 'metal');
      b.box(sodium, s * 2.4, 7.45, 0, 1.7, .06, .32, 'light');
    }
    for (const at of [7.8, 9.2]) b.box(girder, 0, at, 0, 13.3, .22, .5, 'metal');
    upTo(b, 380, () => {
      for (let i = 0; i < 10; i++) b.beam('#4b6075', [i * 1.29 - 6.45, i % 2 ? 9.2 : 7.8, 0], [i * 1.29 - 5.16, i % 2 ? 7.8 : 9.2, 0], .14, .16, 'metal');
    });
    b.lamp('#ffb06a', 0, 7, 0, 60, 24);
  }
}

const cargo = ['#7a3b2a', '#2f4f68', '#6d6a60', '#2f5a4a', '#8a6326'];
// Flat wagons with containers, tank wagons and a shunting engine in front.
function freight(b, x, count) {
  const rnd = b.random;
  for (let i = 0; i < count; i++) {
    const at = x + (i - (count - 1) / 2) * 13.4;
    b.box('#2a2e34', at, 1.0, 0, 12.6, .36, 2.7, 'metal');
    bogies(b, at, 4.4, .85);
    if (rnd() < .3) b.shape('pole', '#a9adac', at, 2.65, 0, 2.7, 11.6, 2.7, 0, 0, Math.PI / 2, 'metal');
    else if (rnd() < .5) b.box(cargo[Math.floor(rnd() * 5)], at, 2.5, 0, 12.2, 2.6, 2.45, 'container');
    else for (const s of [-1, 1]) if (rnd() < .85) b.box(cargo[Math.floor(rnd() * 5)], at + s * 3.1, 2.5, 0, 6.0, 2.6, 2.45, 'container');
  }
}

// The bare diagonals become a goods yard: tracks flush with the road, stabled
// trains on both sides and light gantries high above.
function goodsYard(b, plots) {
  const x0 = -66, x1 = 186, z0 = -119, z1 = -47, mid = (x0 + x1) / 2, top = 11.72;
  plots.take(mid, (z0 + z1) / 2, x1 - x0 + 4, z1 - z0 + 4);
  b.site(0, 0, 0);
  // The slab stays below the asphalt. The road brings its own bed.
  trackBed(b, mid, top, (z0 + z1) / 2, x1 - x0, z1 - z0, '#4b4744');
  b.box('#4c5259', mid, top - 1.4, (z0 + z1) / 2, x1 - x0 - .4, 1.8, z1 - z0 - .4, 'concrete');
  for (const z of [z0, z1]) {
    b.box(stone, mid, top - .7, z, x1 - x0 + .4, 1.7, .7, 'concrete');
    for (const y of [.5, 1.0]) b.box('#6f7f8c', mid, top + y, z, x1 - x0, .07, .07, 'metal');
    b.detail(() => { for (let x = x0; x <= x1; x += 3) b.box('#6f7f8c', x, top + .55, z, .08, 1.1, .08, 'metal'); }, 120);
    for (let x = x0 + 9; x < x1; x += 26) {
      b.box('#575c62', x, (GROUND + top - 2) / 2, z - Math.sign(z + 83) * 3, 2.6, top - 2 - GROUND, 2.6, 'concrete');
      if (x > x0 + 10 && x < x1 - 10) b.box('#575c62', x, (GROUND + top - 2) / 2, -83, 2.6, top - 2 - GROUND, 2.6, 'concrete');
    }
  }
  for (const x of [x0, x1]) b.box(stone, x, top - 1.6, (z0 + z1) / 2, .7, 1.6, z1 - z0, 'concrete');
  const lines = Array.from({ length: 16 }, (_, i) => z0 + (i + .5) * 4.5), on = (i, draw) => within(b, 0, top, lines[i], draw);
  on(0, () => { train(b, -6, 5, '#7c3429', { stripe: '#ffd9a0' }); freight(b, 128, 7); });
  on(15, () => { freight(b, -12, 7); train(b, 128, 6, '#b9b4a4', { way: -1, stripe: '#4aa3ff' }); });
  on(14, () => train(b, 66, 2, '#2d5648', { stripe: '#ffd9a0' }));
  // Between both diagonals the tracks are full.
  on(4, () => freight(b, 66, 4));
  on(6, () => train(b, 66, 4, '#27456f'));
  on(9, () => train(b, 64, 4, '#b9b4a4', { stripe: '#4aa3ff' }));
  on(11, () => freight(b, 68, 4));
  for (const x of [-30, 6, 114, 162]) gantry(b, x, z0 - .2, z1 + .2, top);
  signalBox(b, 36.5, top, -60.5);
}

// Lattice beam over the whole yard with lamps, well above the road.
function gantry(b, x, z0, z1, top) {
  const low = 20.4, high = 22.0;
  for (const z of [z0, z1]) {
    b.box(girder, x, (GROUND + high) / 2, z, .8, high - GROUND, .8, 'metal');
    b.box('#d8a13a', x, top + 1.2, z, .9, .5, .9, 'metal');
  }
  for (const y of [low, high]) for (const s of [-1, 1]) b.box(girder, x + s * .5, y, (z0 + z1) / 2, .16, .2, z1 - z0, 'metal');
  const n = 24, step = (z1 - z0) / n;
  upTo(b, 500, () => {
    for (let i = 0; i < n; i++) for (const s of [-1, 1])
      b.beam('#4b6075', [x + s * .5, i % 2 ? low : high, z0 + i * step], [x + s * .5, i % 2 ? high : low, z0 + (i + 1) * step], .10, .10, 'metal');
  });
  for (let i = 1; i < 6; i++) {
    const z = z0 + i * (z1 - z0) / 6;
    b.box('#2c323d', x, low - .3, z, .7, .2, 2.0, 'metal');
    b.box(sodium, x, low - .43, z, .5, .07, 1.8, 'light');
    b.lamp('#ffb06a', x, low - 1, z, 74, 34);
  }
}

// Brick tower with a glazed look-out, as every goods yard has one.
function signalBox(b, x, y, z) {
  within(b, x, y, z, () => {
    b.box('#6f4738', 0, 2.6, 0, 4.6, 5.2, 7, 'brickwork');
    b.box(stone, 0, 5.3, 0, 5.6, .35, 8, 'concrete');
    b.style = 1;
    b.box('#3a3f45', 0, 6.7, 0, 5.2, 2.6, 7.6, 'shop');
    b.style = 0;
    b.box('#3f4a52', 0, 8.2, 0, 6.6, .4, 9, 'metal');
    b.box('#c9d2d6', -2.42, 4.3, 0, .14, .8, 4.2, 'metal');
    sign(b, 'STELLWERK 3', '#1b2430', '#e9e3d2', -2.51, 4.3, 0, 4.0, .66, -Math.PI / 2, false, { kind: 'box', power: .5 });
  });
}

function motorway(b, length, level) {
  const accent = level ? '#aa7dff' : '#259cd4';
  b.box('#454b55', 0, -.73, 0, length, 1.4, 11, 'concrete');
  for (const s of [-1, 1]) b.box('#6d737a', 0, .42, s * 5.3, length, .9, .3, 'concrete');
  for (let x = -length / 2; x <= length / 2; x += 32) {
    b.box('#4a525c', x, -16.8, 0, 2.3, 32, 4, 'concrete');
    b.box('#565e68', x, -2.1, 0, 2.6, 1.4, 9.6, 'concrete');
    b.box(accent, x, .15, 0, 13, .18, .27, 'light');
  }
  const cars = b.p.store?.light ? 7 : 16;
  for (const dir of [-1, 1]) {
    b.box(accent, 0, -.2, dir * 5.55, length, .21, .17, 'light');
    for (let i = 0; i < cars; i++) {
      const phase = (i + b.random() * .63) * length / cars;
      const color = i % 2 ? '#464564' : '#6e849c';
      b.moving((node, t) => {
        node.position.set(loop(phase + t * dir * (15 + level * 6), length), 0, dir * 2.53);
      }, () => {
        b.box(color, 0, .71, 0, 4.5, 1.38, 1.99, 'metal');
        b.box('#f4f8ff', dir * 2.29, .71, 0, .35, .42, 1.91, 'light');
        b.box('#ff4141', -dir * 2.29, .74, 0, .35, .39, 1.89, 'light');
      });
    }
  }
}

const works = ['NACHTPOST', 'DEPOT NORD', 'SIGNALWERK', 'FRACHT 12', 'UHRENHAUS', 'LAGER 7', 'STELLWERK', 'GLEISBAU', 'KAFFEERÖSTER', 'BAHNHOFSBAR'];
const brick = ['#7a4636', '#6b4a3e', '#5f4338', '#80604c', '#6d5a50'];

// Brick warehouse beside the line: plinth, loading bays, cornice, signboard.
// The road runs at local y 0 towards +z.
function warehouse(b, w, d, floors, index) {
  const rnd = b.random, h = floors * 4.2, wall = brick[Math.floor(rnd() * brick.length)], z = -d / 2;
  b.box('#54504e', 0, GROUND / 2 - .2, z, w, -GROUND - .4, d, 'concrete');
  b.style = 0;
  b.box(wall, 0, h / 2 - .4, z, w - .2, h, d - .2, 'brickwork');
  b.box('#8b8177', 0, h - .1, z, w + .5, .7, d + .5, 'concrete');
  b.box('#3b4148', 0, 4.0, .75, w * .86, .16, 1.6, 'metal');
  b.box(sodium, 0, 3.88, 1.45, w * .84, .07, .10, 'light');
  b.lamp(sodium, 0, 3.4, 4, 26, 18);
  const name = works[index % works.length], long = Math.min(w * .7, 1.1 * name.length + 1.4);
  b.box('#20262e', 0, 5.35, .12, long + .24, 1.74, .30, 'metal');
  sign(b, name, index % 3 ? '#ffb45c' : '#7fd0ff', index % 3 ? '#26170d' : '#0f2231', 0, 5.35, .29, long, 1.5, 0, false, { kind: index % 2 ? 'tube' : 'box', power: index % 2 ? 2.2 : 1.1 });
  b.detail(() => within(b, 0, h + .25, z, () => roofClutter(b, w - 1, d - 1, { rich: b.p.store?.light ? 0 : 1 })), 150);
}

// Warehouses line the low streets. The Skyway stays open to the city.
function yards(b, plots, tiles) {
  let index = 0;
  for (const { type, x, z, h, rot } of tiles) {
    if (h > 4 || !['straight', 'boost', 'guardrail', 'bridge', 'checkpoint', 'start', 'finish'].includes(type)) continue;
    const alongZ = rot % 2 === 0, w = alongZ ? 13 : 23.4, d = alongZ ? 23.4 : 13;
    for (const s of [-1, 1]) {
      const px = x * 12 + (alongZ ? s * 17 : 0), pz = z * 12 + (alongZ ? 0 : s * 17);
      if (!b.clear(px, pz, w, d) || !plots.clear(px, pz, w, d, -.2)) continue;
      plots.take(px, pz, w, d);
      if (h > 2 && b.random() < .55) continue;
      b.site(px - (alongZ ? s * 6.5 : 0), h * 3, pz - (alongZ ? 0 : s * 6.5), alongZ ? -s * Math.PI / 2 : s > 0 ? Math.PI : 0);
      warehouse(b, 23.4, 13, 3 + Math.floor(b.random() * 3), index++);
    }
  }
}

const departures = 'ABFAHRT|ZIEL|GLEIS\n00:04|NORDHAFEN|7\n00:11|STERNWARTE|3\n00:19|ALTE WERFT|12\n00:26|GRENZBERG|5';
function departureBoard(b, x, y, z, yaw) {
  b.site(x, y, z, yaw);
  b.box('#1a1e24', 0, 6, 0, 13.4, 6.8, .7, 'metal');
  sign(b, departures, '#ffc46a', '#f2ead8', 0, 6, .38, 12.8, 6.2, 0, false, { kind: 'board', power: 1.2 });
  for (const s of [-1, 1]) b.box('#3b4148', s * 4, -15.2, -.1, .5, 35.6, .5, 'metal');
  b.lamp('#ffb060', 0, 2, 8, 40, 24);
}

export function midnightExpress(b) {
  cityShapes(b);
  const plots = new Plots(), { tiles } = getCourse('midnight-express');
  railShapes(b);
  // The station over the tunnel, its line and the foot of the transmitter.
  plots.take(-90, -204, 152, 42);
  plots.take(0, -216.9, 900, 8.4);
  plots.take(90, -144, 24, 24);
  goodsYard(b, plots);
  aprons(b, tiles, '#6a6866');
  const colours = { rail: '#6f7a84', lamp: '#d07a2c', base: '#716c68', mast: '#ffb265' };
  squares(b, plots, tiles, {
    base: '#85807c', inner: sodium, outer: '#5aa8ff', colours, variant: 1,
    sight: (x, y, z, yaw) => departureBoard(b, x, y, z, yaw),
  });
  walkways(b, plots, tiles, colours);
  steelBridges(b, tiles);
  // Corridors of the elevated line and of both motorways.
  plots.take(0, 232, 900, 26);
  plots.take(0, 144, 756, 18);
  plots.take(-148, 110, 18, 560);
  yards(b, plots, tiles);
  sectorGates(b, 'midnight-express', name => {
    for (const s of [-1, 1]) b.box('#39434d', s * 6.6, 4.4, 0, .4, 9.6, .6, 'metal');
    b.box('#39434d', 0, 9.4, 0, 13.6, .3, .5, 'metal');
    b.box('#10161d', 0, 8.35, 0, 9.4, 1.72, .30, 'metal');
    for (const f of [-1, 1]) sign(b, name, '#f4f8ff', '#17427a', 0, 8.35, f * .17, 9.2, 1.6, f < 0 ? Math.PI : 0, false, { kind: 'box', power: 1.3 });
    b.lamp('#ffc890', 0, 5, 3, 14, 14);
  });
  skyway(b);
  stationLine(b);
  b.site(90, 0, -144);
  transmitter(b, 21);
  b.site(0, -7, 144);
  motorway(b, 752, 0);
  b.site(-148, 3, 110, -Math.PI / 2);
  motorway(b, 540, 1);
  skyline(b, plots, { glass: ['#34506a', '#2f4a60', '#46566a', '#3a4a5c'], stone: brick, accent: [cyan, sodium], tall: [62, 150], density: .5, flats: .2, crown: 1 });
  lowerCity(b, plots, { walls: brick, neon: [sodium, cyan], finish: 'brickwork' });
}
