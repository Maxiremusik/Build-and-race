import * as T from 'three';
import { hills, sea, hullGeometry } from './coast.js';
import { sign } from './signs.js';

const white = '#fff4da', navy = '#162e4b', glass = '#286780', coral = '#ff542f';
const aqua = '#58f8ff', gold = '#ffb943', half = Math.PI / 2;

// Profile along the aircraft's longitudinal axis, from tail cone to radome.
function airliner(b, paint) {
  if (!b.p.geometries.has('fuselage')) {
    const rings = [[.1, -23], [1.3, -18], [2.55, -11], [2.55, 15],
      [2.32, 18], [1.55, 20], [.8, 21], [0, 21.3]];
    const geo = new T.LatheGeometry(rings.map(([r, z]) => new T.Vector2(r, z)), 16);
    b.p.geometries.set('fuselage', geo.rotateX(half));
  }
  b.shape('fuselage', white, 0, 0, 0, 1, 1, 1, 0, 0, 0, 'metal');
  b.shape('box', paint, 0, 4.4, -18.7, .64, 9, 5, 0, -.43);
  b.shape('box', white, 0, 6.8, -19.7, .68, .8, 5.1, 0, -.43);
  for (const s of [-1, 1]) {
    b.box(navy, s * 1.12, .86, 18.65, 2.1, .94, 1.4, 'glass', s * .55);
    b.box(paint, s * 2.43, -.62, 2, .18, .49, 26);
    for (let i = -9; i <= 14; i++)
      b.box(navy, s * 2.52, .24, i, .1, .52, .36, 'glass');
    b.shape('box', white, s * 10, -.31, -3, 21, .64, 4.1, s * .47, 0, s * .08, 'metal');
    b.shape('box', paint, s * 19.35, 1.45, -7.9, .34, 2.6, 2.2, 0, -.35, -s * .33);
    b.box(s > 0 ? aqua : coral, s * 19.8, 2.7, -8.3, .55, .32, .56, 'light');
    b.box(paint, s * 4.3, 1, -18.4, 10, .42, 2.42, s * .45);
    b.box(navy, s * 7.3, -1.4, -.9, .55, 2.2, 2.8);
    for (const [z, d, len, color] of [[0, 3.3, 4.7, paint], [2.3, 3.36, .42, white],
      [2.53, 2.96, .1, navy], [-2.65, 2.43, 1.1, navy]])
      b.shape('disc', color, s * 7.3, -2.54, z, d, len, d, 0, half, 0, 'metal');
  }
}

function flights(b) {
  // The first crossing is low over the start straight. Climb before the
  // upper deck. Both ends of the loop are beyond the coastal backdrop.
  b.site(0, 0, -40, half);
  b.moving((node, time) => {
    const x = ((time + 8) % 36) * 44 - 900;
    node.position.set(0, 17 + Math.max(0, x + 230) * .155, x);
    node.rotation.x = -.155 * T.MathUtils.smoothstep(x, -270, -190);
  }, () => airliner(b, coral));

  // A low pass along the ocean runway, pulling up over the far threshold.
  b.site(315, 0, 0, Math.PI);
  b.moving((node, time) => {
    const distance = ((time + 20) % 42) * 44 - 924;
    node.position.set(0, 9 + Math.max(0, Math.abs(distance) - 125) * .12, distance);
    node.rotation.x = -.12 * Math.sign(distance) * T.MathUtils.smoothstep(Math.abs(distance), 95, 155);
    node.rotation.z = .12 * Math.sin(time * .45);
  }, () => airliner(b, glass));
}

function tower(b, x, z, height) {
  b.site(x, 0, z);
  b.shape('taper', white, 0, (height - 16) / 2, 0, 12, height + 16, 12, 0, 0, 0, 'concrete');
  for (const [y, d, h, c, finish] of [
    [-4, 13, 2, coral], [-1, 19, 2, navy], [0, 20, .44, aqua, 'light'],
    [3, 18, 5.8, glass, 'windows'], [6, 22, .88, white], [6.6, 21, .44, gold, 'light'],
    [8, 8, 3, navy], [11, 1, 6, white],
  ]) b.shape('disc', c, 0, height + y, 0, d, h, d, 0, 0, 0, finish);
  b.moving((node, t) => { node.rotation.y = t * 1.65; }, () => {
    b.box(coral, 0, height + 14, 0, 14, 2.4, .85, 'container');
    b.box(white, 0, height + 14, .47, 13.7, .55, .12);
    for (const side of [-1, 1]) b.box(coral, side * 7, height + 15.3, 0, .62, .62, .62, 'light');
  });
}

function terminal(b, x, z, yaw) {
  b.site(x, 0, z, yaw);
  b.box(navy, 0, -6, 0, 136, 20, 44, 'concrete');
  b.box(glass, 0, 10, 0, 132, 12, 42, 'office');
  b.box(aqua, 0, 4.25, 0, 133, .38, 43, 'light');
  for (let i = -5; i <= 5; i++) {
    const dx = i * 12, y = 17 + 2 * Math.cos(i * .84);
    b.shape('box', white, dx, y, 1, 12.3, 1.2, 53, 0, -.09, -.13 * Math.sin(i * .84), 'metal');
    b.beam(white, [dx, 0, 23], [dx + 5, y + 2, 26], .8);
    b.beam(white, [dx, 0, 23], [dx - 5, y + 2, 26], .8);
    b.box(coral, dx, y + 1.95, 27.45, 12, .53, .6, 'light');
    b.detail(() => {
      for (let k = -2; k <= 2; k++) b.box(navy, dx + k * 2.4, 10, 21.1, .18, 12, .4);
      b.box(gold, dx, 8.4, 21.24, 11.9, .17, .36, 'light');
    });
  }
  sign(b, 'SKYPORT', white, navy, 0, 14, 28, 30, 6, 0, true);
  for (const s of [-1, 1]) sign(b, s < 0 ? 'A 01' : 'A 02', navy, gold, 48 * s, 10, 28, 11, 3);
}

// Elevated airport shuttle alongside the launch grid.
function shuttle(b) {
  b.site(-220, 0, -86);
  b.box(navy, 0, 5, 0, 5, 1.3, 306, 'metal');
  for (let z = -144; z <= 144; z += 18) {
    b.box(white, 0, -5.1, z, 2, 20, 2, 'concrete');
    b.box(aqua, -2.51, 5, z, .12, .32, 16, 'light');
  }
  b.moving((node, t) => { node.position.z = 116 * Math.sin((t - 6) * .22); }, () => {
    for (let i = -2; i <= 2; i++) {
      const z = i * 13;
      b.box(white, 0, 7.8, z, 4, 4.2, 12.7, 'metal');
      b.box(glass, 0, 8.24, z, 4.13, 1.88, 12.8, 'windows');
      b.box(coral, 0, 6.64, z, 4.16, .59, 12.83);
      for (const s of [-1, 1]) b.box(white, s * 1.5, 6.6, z + Math.sign(i) * 6.43, .42, .42, .18, 'light');
    }
  });
}

function reefBridge(b) {
  b.site(36, 6, 240, half);
  for (const s of [-1, 1]) {
    b.box(navy, s * 8, -1.2, 0, 1.6, 2.2, 252, 'metal');
    for (const z of [-67, 67]) {
      b.box(white, s * 10, -11, z, 6, 23, 7, 'concrete');
      b.beam(coral, [s * 10, 0, z], [s * 14, 46, z], 3, 3, 'metal');
      b.beam(white, [s * 12, 0, z], [s * 16, 46, z], .68);
      b.box(gold, s * 14, 46, z, 1, 1, 1, 'light');
      for (let i = 1; i <= 8; i++) {
        for (const dir of [-1, 1])
          b.beam(white, [s * 8, 0, z + dir * i * 7], [s * (12 + i * .25), 19 + i * 3, z], .23);
      }
    }
    for (let z = -120; z <= 120; z += 8) {
      b.box(white, s * 7.8, 1, z, .37, 3.7, .4);
      b.box(aqua, s * 7.8, 2.9, z, .39, .45, 1.6, 'light');
    }
  }
}

function windFarm(b) {
  for (let i = 0; i < 8; i++) {
    const x = -265 + i * 75, z = 340 + 24 * Math.sin(i);
    b.site(x, sea, z, Math.PI + .38);
    b.shape('taper', white, 0, 32, 0, 4.6, 64, 4.6);
    b.shape('pole', coral, 0, 4, 0, 5, 8, 5);
    b.box(white, 0, 64, 0, 5, 5, 9);
    b.moving((node, t) => {
      node.position.set(0, 64, 5);
      node.rotation.z = i * 2.37 + t * (.66 + i * .014);
    }, () => {
      for (let k = 0; k < 3; k++) {
        const a = k * Math.PI * 2 / 3;
        const blade = (color, mid, length, width) =>
          b.shape('box', color, -mid * Math.sin(a), mid * Math.cos(a), 0,
            width, length, .65, 0, 0, a);
        blade(white, 15, 30, 2.3);
        blade(coral, 31, 2, 2.1);
      }
    });
  }
}

function regatta(b) {
  hullGeometry(b.p);
  for (let i = 0; i < 3; i++) {
    b.site(0, sea, 288 + 12 * i, half);
    b.moving((node, t) => {
      node.position.z = (t * (19 + i) + 250 - 31 * i) % 1600 - 800;
      node.position.y = .45 + .21 * Math.sin(t * 3 + i);
      node.rotation.x = -.09 + .042 * Math.cos(t * 3 + i);
    }, () => {
      b.shape('hull', [coral, gold, glass][i], 0, 0, 0, 5, 2.6, 16);
      b.box(white, 0, 1.2, -1, 4, 1.2, 9);
      b.box(navy, 0, 2.2, -1, 3.4, 1.3, 5, 'glass');
      for (const s of [-1, 1]) b.box('#b6fff2', 5 * s, -.03, -17, 1.6, .18, 25, 'light', -s * .27);
    });
  }
}

// Apron between the last two flyovers. Leave both upper roads and the
// lower checkpoint lane clear, including the path of the service vehicles.
function apron(b) {
  b.site(-40, 0, -164);
  b.box('#71747f', 0, -6.6, 0, 58, 18, 56, 'concrete');
  b.box(gold, 0, 2.45, 0, .34, .08, 53);
  for (const s of [-1, 1]) {
    b.box(white, s * 23, 2.45, 0, .48, .08, 49);
    b.box(navy, s * 12, 3.2, 23, 12, 1.6, 1.3);
    b.box(gold, s * 12, 4, 23, 12, .13, 1.3, 'light');
  }
  b.site(-40, 7.8, -164);
  airliner(b, glass);
  for (const s of [-1, 1]) {
    b.box(navy, s * 3, -3.7, -3, .54, 3.4, .63);
    b.shape('pole', navy, s * 3, -4.5, -3, 1.8, 1.4, 1.8, 0, 0, half);
  }
  b.box(navy, 0, -3.7, 14, .45, 3.4, .45);
  b.shape('pole', navy, 0, -4.7, 14, 1.4, 1, 1.4, 0, 0, half);

  b.site(-31, 3, -99, half);
  b.box('#606574', 0, -8, 0, 12, 16, 190, 'concrete');
  for (let z = -90; z <= 90; z += 9) {
    b.box(white, 0, .03, z, .2, .06, 4);
    b.box(gold, -5.6, .34, z, .34, .74, .34, 'light');
  }
  for (const s of [-1, 1]) {
    b.moving((node, t) => {
      node.position.set(2.6 * s, 0, 86 * Math.sin(t * .16 + s));
    }, () => {
      b.box(white, 0, 2, 0, 3.2, 3.1, 11, 'metal');
      b.box(navy, 0, 2.4, 0, 3.3, 1.5, 11.1, 'windows');
      b.box(s > 0 ? gold : coral, 0, 1.2, 0, 3.36, .62, 11.2);
      for (const z of [-3.6, 3.6])
        b.shape('pole', navy, 0, .65, z, 1.3, 3.38, 1.3, 0, 0, half);
    });
  }
}

function runway(b) {
  b.site(315, 0, 0);
  b.box('#454961', 0, -7, 0, 68, 14, 590, 'concrete');
  for (const side of [-1, 1]) {
    b.box(white, side * 26, .04, 0, .5, .08, 580);
    for (let z = -280; z <= 280; z += 14) {
      b.box(z % 28 ? aqua : gold, side * 28, .38, z, 1, .76, .75, 'light');
      if (side > 0) b.box(white, 0, .04, z, .6, .08, 7);
    }
  }
  for (const z of [-210, -124, -38, 48, 134, 220]) {
    b.box(navy, -33, 9, z, .85, 18, .85);
    b.box(white, -33, 18, z, 1, 2, 6, 'light');
  }
}

// A wave of illuminated ribs traces the straight between the two diagonals.
// Rotate the crowns in sequence while the feet stay on the bridge beams.
function lightGallery(b) {
  b.site(-12, 18, 48, half);
  for (const s of [-1, 1]) {
    b.box(navy, s * 9.6, -.62, 42, 4, 1.34, 89, 'metal');
    b.box(aqua, s * 7.6, .12, 42, .22, .28, 89, 'light');
  }
  for (let i = 0; i < 15; i++) {
    const z = i * 6, lean = Math.sin(i * .42) * 3;
    const light = i % 4 === 0 ? gold : aqua;
    for (const side of [-1, 1]) {
      const foot = [side * 10, 0, z];
      const bend = [side * 10, 12 + side * lean, z];
      const crown = [side * 5 + lean, 17 + side * lean, z];
      b.beam(navy, foot, bend, 1.04, .86, 'metal');
      b.beam(navy, bend, crown, 1.04, .86, 'metal');
      b.beam(light, [side * 9.4, 0, z], [side * 9.4, bend[1], z], .22, .36, 'light');
      b.beam(light, [side * 9.4, bend[1], z], [crown[0], crown[1] - .64, z], .24, .36, 'light');
    }
    b.beam(white, [lean - 5, 17 - lean, z], [lean + 5, 17 + lean, z], .8, .92);
  }
}

function approach(b, x, y, z, yaw, count) {
  b.site(x, y, z, yaw);
  for (const s of [-1, 1]) b.box(navy, 6.8 * s, 12.56, (count - 1) * 5, .48, .52, count * 10);
  // A pair of running lights leads the driver towards the next opening.
  b.moving((node, t) => { node.position.z = (t * 31) % (count * 10) - 5; }, () => {
    for (const s of [-1, 1]) b.box(white, 6.8 * s, 12.12, 0, .45, .45, 3, 'light');
  });
  for (let i = 0; i < count; i++) {
    const dz = i * 10, light = i % 3 ? aqua : gold;
    for (const side of [-1, 1]) {
      b.box(navy, side * 10, -12, dz, 1.3, 24, 1.4, 'concrete');
      b.beam(white, [side * 10, 0, dz], [side * 7, 13, dz], .94, 1, 'metal');
      b.beam(light, [side * 9.4, 0, dz], [side * 6.4, 13, dz], .18, .26, 'light');
    }
    b.box(navy, 0, 13.2, dz, 15, .74, 1.3);
    b.box(light, 0, 12.78, dz, 13, .16, 1.24, 'light');
  }
}

export function skyportRush(b) {
  hills(b, '#47697f', '#727a91');
  terminal(b, -287, -155, half);
  terminal(b, 83, -278, 0);
  tower(b, -194, 64, 38);
  tower(b, 44, -171, 53);
  shuttle(b);
  flights(b);
  runway(b);
  apron(b);
  reefBridge(b);
  lightGallery(b);
  windFarm(b);
  regatta(b);
  approach(b, 158, 18, 0, half, 6);
  approach(b, -84, 15, -73, Math.PI, 4);
  approach(b, -84, 15, -136, Math.PI, 5);
}
