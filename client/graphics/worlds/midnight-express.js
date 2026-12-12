import * as T from 'three';
import { city } from './city.js';
import { sign } from './signs.js';

const cyan = '#58ecff', navy = '#253357', ivory = '#e5f0f5';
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
        b.box(ivory, x, 2.04, 0, 13.64, 3.56, 3.3, 'metal');
        b.box('#143363', x, 2.44, 0, 13.77, 1.64, 3.34, 'glass');
        b.box(cyan, x, 1.37, 0, 13.68, .19, 3.39, 'light');
        b.box('#7fd6ef', x, 2.49, 0, 12.4, .89, 3.37, 'light');
        for (let i = -3; i <= 3; i++)
          b.box(navy, x + i * 1.82, 2.46, 0, i === 2 ? .92 : .15, 1.56, 3.41, 'metal');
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
    b.box(navy, side * 386, 7, 0, 124, 20, 24, 'windows');
    b.box(cyan, side * 324, 6.45, 0, .3, .28, 22, 'light');
  }
  for (let x = -306; x <= 306; x += 36) {
    b.box('#31485f', x, -26, 0, 3.5, 51, 3.3, 'concrete');
    for (const side of [-1, 1])
      b.beam('#5c7e90', [x, -9, 0], [x + side * 8.5, -2, 0], .91, 2.4, 'metal');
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

export function midnightExpress(b) {
  city(b, true);
  skyway(b);
  b.site(0, -7, 144);
  motorway(b, 752, 0);
  b.site(-148, 3, 110, -Math.PI / 2);
  motorway(b, 540, 1);
  // Transit logo on both portals. The luminous bands inside are part of the
  // tunnel panels in buildCourse, shared with the mine and basalt tunnels.
  for (const side of [-1, 1]) {
    b.site(-90 + 72.5 * side, 0, -204, side * Math.PI / 2);
    b.box(navy, 0, 9.76, 0, 22.44, 3.64, .49);
    sign(b, 'METRO  07', '#9cfbfc', '#172a43', 0, 9.76, .3, 21.86, 3.4);
  }
}
