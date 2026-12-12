import * as T from 'three';
import { sea, hullGeometry, floating, hills } from './coast.js';

const halfTurn = Math.PI, quarter = Math.PI / 2;
const ivory = '#ffefcf', white = '#fcf6e9', teak = '#a56746', blue = '#2b6376';

// Folded, split leaflets along a curved central rib. The crown pivots at
// the trunk so the moving shadow matches the fronds on the causeway.
function fronds(p) {
  if (p.geometries.has('frond')) return;
  const xyz = [];
  const spine = t => [0, t * (.93 - 1.16 * t), t];
  for (let i = 0; i < 6; i++) {
    const t = i / 6, next = t + 1 / 6;
    for (const side of [-1, 1]) {
      const width = (.07 + Math.sin(next * Math.PI) * .12) * side;
      xyz.push(...spine(t), ...spine(next), width, spine(next)[1] - .12, next + .077,
        ...spine(t), width, spine(next)[1] - .12, next + .077, width * .68, spine(t)[1] - .085, t + .06);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.computeVertexNormals();
  p.geometries.set('frond', geo);
}

function palm(b, x, y, z, h) {
  const angle = b.random() * Math.PI * 2;
  const lean = Math.sin(angle) * .84, bend = Math.cos(angle) * .94;
  b.site(x, y, z, 0);
  const elbow = [lean * .76, h * .55, bend * .77];
  b.beam('#845539', [0, -.6, 0], elbow, .48);
  b.beam('#ac7552', elbow, [lean, h, bend], .34);
  b.shape('rock', '#79503b', lean, h - .43, bend, .89, 1.6, .89);
  b.moving((node, t) => {
    const wind = Math.sin(t * 1.75 + x * .14) + .38 * Math.sin(t * 3 + angle);
    node.position.set(lean, h, bend);
    node.rotation.set(.052 * wind, angle + .055 * wind, .034 * Math.cos(t + z));
  }, () => {
    for (let i = 0; i < 9; i++) {
      const size = Math.min(4.25, h * .55) * (.78 + b.random() * .22);
      b.shape('frond', ['#276845', '#438c45', '#7baa47'][i % 3],
        0, 0, 0, size, size, size, i * 2.4, i % 3 === 0 ? .36 : i % 3 === 1 ? .04 : -.36);
    }
    b.detail(() => {
      for (let i = 0; i < 4; i++)
        b.shape('frond', '#599c42', 0, -.1, 0, 3, 3, 3, i * quarter, .76);
    });
  });
}

function hotel(b, x, z, yaw, width, floors, stucco) {
  b.site(x, 0, z, yaw);
  const h = floors * 3;
  b.box('#c6a991', 0, sea / 2, 0, width + 3, -sea, 18, 'concrete');
  b.box(stucco, 0, h / 2, -2.2, width, h, 9.9, 'concrete');
  b.box(blue, 0, h / 2, 4, width - 1, h, 3.8, 'windows');
  b.box(white, 0, h + .18, 0, width + 1.5, .48, 15.8);
  b.box(stucco, width * .16, h + 1, -.64, width * .55, 2.1, 8);
  for (const side of [-1, 1]) {
    b.box(ivory, side * (width / 2 - .42), h / 2, 4, .95, h, 5);
    b.box('#559299', side * (width / 2 + .02), h / 2, -1.45, .12, h, 6.7, 'windows');
  }
  for (let i = 0; i < floors; i++) {
    const y = i * 3;
    b.box(white, 0, y + .1, .8, width + 1.28, .28, 13.8);
    b.box('#63a7a9', 0, y + .67, 7.54, width - .4, .84, .12, 'glass');
    b.detail(() => {
      b.box(ivory, 0, y + 1.15, 7.54, width, .09, .14);
      for (let u = -width / 2 + 2; u < width / 2; u += 4) {
        b.box(white, u, y + .65, 7.54, .085, .98, .18);
        if ((i + Math.floor(u)) % 3 === 0) {
          b.box('#b85e45', u, y + .45, 6.97, 1.65, .5, .5);
          b.shape('rock', '#507846', u, y + .94, 6.98, 1.95, .94, .74);
        }
      }
    });
  }
  b.box(stucco, -width * .27, h * .5, 6.3, 1.98, h + 2, 2.9);
  b.box('#ffb96d', -width * .27, h * .52, 7.79, .14, h * .96, .09, 'light');
}

function promenade(b, x, z, length, y) {
  b.site(x, y, z, 0);
  b.box('#d9bf91', 0, -.33, 0, 7, .56, length, 'concrete');
  b.box(ivory, -3.3, .1, 0, .36, .48, length);
  for (let t = -length / 2 + 5; t < length / 2; t += 12) {
    b.box('#ceac8b', 0, -6, t, 1.2, 11.5, 1.2, 'concrete');
    b.box('#c18562', .7, .24, t, 2.4, .51, 2.4);
    b.shape('rock', '#638448', .7, .65, t, 2.54, .91, 2.58);
    b.detail(() => {
      b.box('#346270', -2.4, 1.9, t + 4, .12, 3.8, .12, 'metal');
      b.box('#fec46c', -2.4, 3.9, t + 4, .48, .76, .48, 'light');
      b.box('#346270', -2.4, 4.32, t + 4, .72, .1, .72, 'metal');
      b.box(teak, 1, .46, t + 5, .78, .13, 2.5);
      for (const end of [-1, 1]) b.box(blue, 1, .22, t + 5 + end, .58, .56, .18);
    });
  }
  for (let t = -length / 2 + 5; t < length / 2; t += 12)
    palm(b, x + .7, y + .57, z + t, 6.8 + b.random() * 5.8);
}

function marina(b) {
  promenade(b, -154, -91, 120, -.28);
  promenade(b, -232, 1, 112, -.45);
  for (const [i, floors] of [4, 7, 5, 9, 3].entries())
    hotel(b, -139, -144 + i * 25, -quarter, 21, floors, [ivory, '#ffad88', white][i % 3]);
  hotel(b, -197, -69, quarter, 23, 3, ivory);
  hotel(b, -254, -59, quarter, 26, 8, '#f3b896');
  hotel(b, -251, -19, quarter, 31, 4, white);
  hotel(b, -250, 24, quarter, 29, 11, ivory);
  hotel(b, -173, 114, halfTurn, 34, 5, '#ffa789');
  hotel(b, -133, 111, halfTurn, 24, 2, ivory);
  // Low villas, terracotta roofs and beach parasols on the return leg.
  for (let i = 0; i < 4; i++) {
    const x = 96 + i * 25;
    hotel(b, x, -177, 0, 18, 2, i % 2 ? '#ea9f75' : ivory);
    b.site(x, 0, -177, 0);
    for (const side of [-1, 1])
      b.shape('box', '#bf5a3e', 0, 7.2, side * 4, 20, .37, 8.6, 0, side * .24);
    b.box('#ead3a2', 0, -1.7, 14, 24, 1.7, 10, 'concrete');
    for (const offset of [-7, 0, 7]) {
      b.shape('pole', ivory, offset, .55, 14, .1, 3.4, .1);
      b.shape('cone', offset ? '#e36748' : '#22a5a6', offset, 2.5, 14, 4.5, 1.5, 4.5);
    }
  }
}

function avenue(b) {
  for (const sign of [-1, 1]) {
    const z = 204 + sign * 11.5;
    for (let x = -57; x <= 94; x += 13.65) {
      const y = x < -36 ? 3 : 6;
      b.site(x, y, z, 0);
      b.box('#c7b89d', 0, -1.14, 0, 13.65, 1.35, 6.1, 'concrete');
      b.box(white, 0, -.38, 0, 13.65, .16, 6.5);
      b.shape('pole', '#a49b83', 0, (sea - y) / 2, 0, 1.9, y - sea + 1, 1.9);
      b.box('#c98660', 0, .1, 0, 3.35, 1.05, 3.35);
      b.shape('rock', '#68944c', 0, .7, 0, 3.8, 1.35, 3.74);
      b.detail(() => {
        b.box(blue, 0, .55, sign * 2.86, 13.65, .13, .13, 'metal');
        for (const dx of [-5, 0, 5])
          b.box(blue, dx, .08, sign * 2.86, .11, 1, .11, 'metal');
      });
      const height = 6.7 + b.random() * 5.6;
      // Leave the approach to the sector board open on the left walkway.
      if (sign > 0 || x < -8 || x > 20) palm(b, x, y + .63, z, height);
    }
  }
  promenade(b, -83, 136, 68, 2.5);
  promenade(b, 58, -66, 60, 2.2);
}

function cliffs(b) {
  const bands = ['#98736b', '#d59067', '#b56e4b', '#dfa77f', '#d58b62', '#dbb58b', '#64804a'];
  for (let i = 0; i < 17; i++) {
    const z = 54 - i * 11;
    const h = 31 + Math.cos(i * .57) * 6 + b.random() * 5;
    const w = 19 + b.random() * 7;
    b.site((z < -95 ? 183 : 202) - b.random() * 5, sea - 1, z, b.random() * .25);
    let y = 0;
    for (const [j, portion] of [.26, .19, .06, .19, .13, .14, .03].entries()) {
      const size = w * (1 - j * .062);
      b.shape('taper', bands[j], -j * .44, y + h * portion / 2, 0,
        size, h * portion + .47, size * 1.2, 0, .04, -.04, 'stone');
      y += h * portion;
    }
  }
  // Low outcrops leave the outside of the bend open to the bay.
  for (let i = 0; i < 26; i++) {
    const w = 6 + b.random() * 24;
    b.site(258 + b.random() * 23, sea, 84 - b.random() * 255, b.random() * 2);
    b.shape('rock', '#ac8062', 0, .72, 0, w, w * .64, w * .84, 0, .04, .08, 'stone');
  }
}

function yacht(b, x, z, yaw, scale, paint) {
  b.site(x, sea, z, yaw);
  floating(b, x + z, () => {
    const box = (c, y, dz, w, h, d, finish) =>
      b.box(c, 0, y * scale, dz * scale, w * scale, h * scale, d * scale, finish);
    b.shape('hull', paint, 0, scale, 0, 8 * scale, 4 * scale, 31 * scale);
    box(white, 2.94, -1.9, 7.68, .5, 23.1);
    box(teak, 3.2, -1.9, 7.42, .09, 22.84);
    for (let i = 0; i < 3; i++) {
      const w = 6.9 - i * 1.16, d = 17 - i * 4.2, y = 4 + i * 2;
      box(white, y - .56, -1, w, .9, d);
      box('#102f44', y + .4, -1.15, w - .12, 1.07, d - .32, 'tinted');
      // Dark windscreen pillars and white window frames break up the wraparound glass.
      b.detail(() => {
        for (const side of [-1, 1]) {
          const dx = side * w * .18 * scale;
          b.box('#182c3c', dx, (y + .4) * scale, (-d / 2 - 1.01) * scale, .12, 1.07 * scale, .09);
          b.box('#182c3c', dx, (y + .4) * scale, (d / 2 - 1.29) * scale, .12, 1.07 * scale, .09);
          for (let k = -1; k <= 1; k++)
            b.box(white, side * (w / 2 - .06) * scale, (y + .4) * scale, (k * d * .26 - 1) * scale,
              .095, 1.06 * scale, .093);
        }
      }, 96);
      box(white, y + 1, -1.75, w + .45, .24, d + 1.88);
      for (const side of [-1, 1]) {
        const edge = scale * side * (w / 2 - .07);
        b.beam(white, [edge, (y - .24) * scale, (d / 2 - 1) * scale],
          [edge, (y + .93) * scale, (d / 2 - 2.2) * scale], .17);
        b.box(white, edge, (y + .22) * scale, (-d / 2 - 1) * scale, .18, 1.3 * scale, .19);
      }
    }
    box('#e7e5d7', 11.4, -2, .28, 5.3, .31, 'metal');
    box('#ffb14e', 14.1, -2, .28, .22, .35, 'light');
    box('#eb6644', 13.24, -3.12, .08, 1.1, 2.24);
    box(white, 11.6, -2, 3.4, .25, .38, 'metal');
    b.shape('rock', white, 0, 10.26 * scale, 1.5 * scale, 1.7 * scale, 1.7 * scale, 1.7 * scale);
    for (const side of [-1, 1]) {
      b.beam(ivory, [side * 3.64 * scale, 3.77 * scale, 9 * scale], [0, 4.52 * scale, 15 * scale], .1);
      b.beam(ivory, [side * 1.84 * scale, 9 * scale, -5 * scale], [0, 11.57 * scale, -2 * scale], .22);
    }
    b.detail(() => {
      for (const side of [-1, 1]) {
        b.box(ivory, side * 3.64 * scale, 3.9 * scale, -2 * scale, .075, .08, 23 * scale, 'metal');
        for (let k = -4; k <= 3; k++)
          b.box('#ffce80', side * 3.96 * scale, 2 * scale, k * 2.3 * scale, .09, .32, .8, 'light');
      }
    });
  });
}

function harbour(b) {
  for (const [x, z, length] of [[-12, -106, 134], [-106, -126, 80], [13, -57, 59]]) {
    b.site(x, sea, z, 0);
    b.box(teak, 0, .84, 0, 4, .66, length);
    for (let j = -length / 2; j < length / 2; j += 24) {
      b.box('#b2774c', -3, .88, j, 30, .56, 2.4);
      for (const dx of [-17, 0, 11]) {
        b.shape('pole', '#774533', dx, .61, j, .61, 3.3, .61);
        b.box('#ffba63', dx, 2.37, j, .52, .44, .52, 'light');
      }
    }
  }
  yacht(b, -30, -53, .1, .91, blue);
  yacht(b, -30, -102, -.18, 1.16, white);
  yacht(b, -24, -158, -.42, 1.29, '#183d56');
  yacht(b, 6, -132, .14, 1.55, white);
  yacht(b, -92, -133, .09, 1.08, '#2b536a');
  yacht(b, -107, -66, .98, .97, white);
  yacht(b, -33, 44, .74, 1.32, blue);
  hotel(b, -110, -242, 0, 34, 6, ivory);
  hotel(b, -33, -220, -.45, 27, 10, white);
  hotel(b, 4, -210, -.54, 33, 6, '#fdab82');
}

function skyline(b) {
  for (const [cx, cz, count] of [[242, -368, 21], [405, 177, 11], [-380, 60, 14], [-142, 393, 14]]) {
    for (let i = 0; i < count; i++) {
      const u = (i - count / 2) * 21;
      const h = 25 + (i === 5 ? 83 : b.random() * 55);
      const w = 15 + b.random() * 9;
      const vertical = Math.abs(cx) > 340;
      b.site(cx + (vertical ? 0 : u) + b.random() * 20, sea,
        cz + (vertical ? u : 0) + b.random() * 23, b.random() * .48);
      b.box('#cba186', 0, 2, 0, w + 15, 6, 46, 'concrete');
      b.box(i % 3 ? '#598798' : '#a18683', 0, h / 2, 0, w, h, 23, 'windows');
      b.box(ivory, 0, h + .26, 0, w + 1, 1.1, 24);
      b.box(ivory, w * .46, h / 2, 0, 1.65, h, 23.7);
      if (i % 3 === 2) b.box(blue, 0, h + 3, 0, w * .73, 6, 17, 'glass');
    }
  }
}

export function palmSprint(b) {
  hullGeometry(b.p);
  fronds(b.p);
  hills(b, '#538590', '#607e77');
  skyline(b);
  marina(b);
  avenue(b);
  cliffs(b);
  harbour(b);
}
