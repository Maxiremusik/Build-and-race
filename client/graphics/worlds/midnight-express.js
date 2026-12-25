import * as T from 'three';
import { getCourse } from '../../../shared/courses.js';
import { aprons, cable, cityShapes, GROUND, lowerCity, Plots, roofClutter, sectorGates, skyline, squares, walkways, within } from './city-kit.js';
import { sign } from './signs.js';

const cyan = '#58c8ff', sodium = '#ff9a3c', navy = '#253357', ivory = '#e5f0f5';
const loop = (x, span) => x - span * Math.floor(x / span + .5);

function cabGeometry(p) {
  if (p.geometries.has('cab')) return;
  // A low tapered cab at both ends of the articulated train. The cutting runs
  // past the last visible pier so the wrap takes place behind the end halls.
  const cab = new T.Shape();
  cab.moveTo(0, .41);
  cab.lineTo(6.4, .54);
  cab.quadraticCurveTo(6.9, 1.6, 4.7, 1.96);
  cab.lineTo(1.72, 3.78);
  cab.lineTo(0, 3.82);
  const nose = new T.ExtrudeGeometry(cab, { depth: 3.28, bevelEnabled: false, curveSegments: 4 });
  p.geometries.set('cab', nose.translate(0, 0, -1.64));
}

function express(b) {
  cabGeometry(b.p);
  for (const phase of [31, 350, 670]) {
    b.moving((node, t) => { node.position.x = loop(phase - 29 * t, 960); }, () => {
      for (const x of [-21, -7, 7, 21]) {
        b.box('#25406e', x, 2.04, 0, 13.64, 3.56, 3.3, 'carriage');
        b.box('#8f979d', x, 3.94, 0, 12.9, .30, 2.7, 'metal');
        b.box(sodium, x, .98, 0, 13.68, .10, 3.36, 'light');
        b.box(navy, x, .34, 0, 14.1, .58, 2.6);
      }
      for (const side of [-1, 1]) {
        b.shape('cab', ivory, side * 27.8, 0, 0, 1, 1, 1, side < 0 ? Math.PI : 0, 0, 0, 'metal');
        b.shape('box', '#133054', side * 31.04, 2.91, 0, 3.42, .25, 3.31, 0, 0, -side * .54, 'glass');
        b.box(side < 0 ? '#fff6bb' : '#ff4258', side * 34.15, 1.17, 0, .38, .33, 2.82, 'light');
      }
    });
  }
}

function skyway(b) {
  b.site(0, 18.85, 232);
  b.box('#3b4857', 0, -1.08, 0, 860, 1.6, 5.7, 'concrete');
  for (const side of [-1, 1]) {
    b.box('#7c929e', 0, -.21, side * 1.14, 857, .36, .25, 'metal');
    b.box(cyan, 0, -.69, side * 2.88, 850, .21, .12, 'light');
    b.box('#6f4436', side * 386, 7, 0, 124, 20, 24, 'brickwork');
    b.box('#4a4e55', side * 386, 17.4, 0, 125, .9, 25, 'concrete');
    b.box(cyan, side * 324, 6.45, 0, .3, .28, 22, 'light');
  }
  for (let x = -306; x <= 306; x += 36) {
    b.box('#31485f', x, -26, 0, 3.5, 51, 3.3, 'concrete');
    for (const side of [-1, 1])
      b.beam('#5c7e90', [x, -9, 0], [x + side * 8.5, -2, 0], .91, 2.4, 'metal');
    // Overhead line: a mast on every pier, wire and catenary between them.
    b.box('#46525d', x, 3.2, -2.5, .26, 7.2, .26, 'metal');
    b.box('#46525d', x, 6.3, -1.1, .12, .12, 2.9, 'metal');
    if (x < 306) {
      b.box('#1b1e22', x + 18, 5.1, 0, 36, .03, .03);
      cable(b, [x, 6.3, 0], [x + 36, 6.3, 0], 1.0);
    }
  }
  express(b);
}

function motorway(b, length, level) {
  const accent = level ? '#aa7dff' : '#259cd4';
  b.box('#2c3447', 0, -.73, 0, length, 1.4, 11, 'concrete');
  for (let x = -length / 2; x <= length / 2; x += 32) {
    b.box('#36445b', x, -16.8, 0, 2.3, 32, 4);
    b.box(accent, x, .15, 0, 13, .18, .27, 'light');
  }
  for (const dir of [-1, 1]) {
    b.box(accent, 0, -.2, dir * 5.55, length, .21, .17, 'light');
    for (let i = 0; i < 16; i++) {
      const phase = (i + b.random() * .63) * length / 16;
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
  sign(b, departures, '#ffc46a', '#0c1118', 0, 6, .38, 12.8, 6.2, 0, false, { kind: 'board', power: 1.2 });
  for (const s of [-1, 1]) b.box('#3b4148', s * 4, -15.2, -.1, .5, 35.6, .5, 'metal');
  b.lamp('#ffb060', 0, 2, 8, 40, 24);
}

export function midnightExpress(b) {
  cityShapes(b);
  const plots = new Plots(), { tiles } = getCourse('midnight-express');
  // The station over the tunnel and the foot of the transmitter.
  plots.take(-90, -204, 152, 42);
  plots.take(90, -144, 24, 24);
  aprons(b, tiles, '#6a6866');
  const colours = { rail: '#6f7a84', lamp: '#d07a2c', base: '#716c68', mast: '#ffb265' };
  squares(b, plots, tiles, {
    base: '#85807c', inner: sodium, outer: '#5aa8ff', colours, variant: 1,
    sight: (x, y, z, yaw) => departureBoard(b, x, y, z, yaw),
  });
  walkways(b, plots, tiles, colours);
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
  b.site(0, -7, 144);
  motorway(b, 752, 0);
  b.site(-148, 3, 110, -Math.PI / 2);
  motorway(b, 540, 1);
  skyline(b, plots, { glass: ['#34506a', '#2f4a60', '#46566a', '#3a4a5c'], stone: brick, accent: [cyan, sodium], tall: [62, 150], density: .5, flats: .2 });
  lowerCity(b, plots, { walls: brick, neon: [sodium, cyan], finish: 'brickwork' });
  // Transit sign on both portals. The luminous bands inside are part of the
  // tunnel panels in buildCourse, shared with the mine and basalt tunnels.
  for (const side of [-1, 1]) {
    b.site(-90 + 72.5 * side, 0, -204, side * Math.PI / 2);
    b.box(navy, 0, 9.76, 0, 22.44, 3.64, .49);
    sign(b, 'METRO  07', '#e8fbff', '#14406e', 0, 9.76, .3, 21.86, 3.4, 0, false, { kind: 'box', power: 1.3 });
  }
}
