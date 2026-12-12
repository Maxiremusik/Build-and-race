import { sign } from './signs.js';
import { plumes } from './plumes.js';

const chalk = '#ffe1ae', scarlet = '#c43c2a', mint = '#37a598';
const rust = '#894527', iron = '#604443', shale = '#8b4133';
const ninety = Math.PI / 2;
const layers = ['#8d4131', '#c76039', '#9c402d', '#db8049', '#ae4d2e', '#d79059'];

function mesa(b, x, z, width, height, yaw) {
  b.site(x, -18, z, yaw);
  const wide = b.random() < .46;
  const ledges = wide ? [.22, .07, .39, .08, .19, .05] : [.38, .17, .06, .08, .27, .04];
  const widths = wide ? [1, .89, .86, .68, .65, .53] : [1, .83, .69, .65, .46, .36];
  let y = 0;
  for (const [i, thickness] of ledges.entries()) {
    const h = thickness * height, w = width * widths[i];
    b.shape('taper', layers[i], 0, y + h / 2, 0, w, h + .32, .83 * w, yaw * .1, 0, 0, 'stone');
    y += h;
  }
  const spires = b.random() < .42 ? [-1, 1] : [1];
  for (const side of spires) {
    const h = (.27 + .78 * b.random()) * height;
    b.shape('taper', '#ba583a', side * width * .3, h / 2, 0,
      width * .22, h, width * .43, .24, 0, 0, 'stone');
    b.shape('taper', '#eea664', side * width * .3, h, 0,
      width * .19, h * .05, width * .36, .24, 0, 0, 'stone');
  }
  // Broken talus at the toe of the bluff, away from the racing line.
  for (let i = 0; i < 6; i++) {
    const angle = i * 2.4;
    const dx = Math.sin(angle) * width * .46, dz = Math.cos(angle) * width * .42;
    const r = width * (.19 + b.random() * .32);
    if (!b.clear(x + dx, z + dz, 1.6 * r)) continue;
    b.site(x + dx, -11, z + dz, angle);
    b.shape('rock', layers[i], 0, 0, 0, r, height * (.31 + .59 * b.random()), r,
      0, 0, 0, 'stone');
  }
}

function badlands(b) {
  b.shape('plane', '#ba7847', 0, -15, 0, 2600, 1, 2600, 0, 0, 0, 'stone');
  for (let i = 0; i < 33; i++) {
    const a = i * 2.4, r = 448 + b.random() * 190;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (i % 3 === 0) mesa(b, x, z, 69 + b.random() * 154, 83 + b.random() * 97, a);
    else {
      b.site(x, -27, z, a);
      b.shape('rock', i % 2 ? shale : '#a85835', 0, 0, 0,
        207, 117 + b.random() * 141, 165, 0, 0, .23, 'stone');
    }
  }
  for (const [x, z, w, h] of [
    [-304, -20, 70, 79], [-330, 47, 79, 54], [-271, 128, 94, 125], [-161, -5, 63, 72],
    [-135, 293, 124, 111], [-50, 119, 84, 64], [18, 93, 65, 122], [55, 78, 39, 70],
    [174, 237, 78, 86], [215, 227, 47, 53], [317, 164, 96, 101], [298, -70, 66, 89],
    [147, -37, 68, 60], [233, -240, 98, 118], [14, -176, 87, 84], [-78, -219, 66, 79],
  ]) mesa(b, x, z, w, h, b.random() * Math.PI);
}

// Saguaro arms and a low fan of yucca leaves grow on the actual bank.
function cactus(b, x, z, size) {
  if (!b.clear(x, z, 4)) return;
  const h = size, y = b.ground(x, z), sage = b.random() < .4 ? '#598247' : '#506d3c';
  b.site(x, y, z, b.random() * Math.PI);
  b.shape('pole', sage, 0, h * .43, 0, .57, h * 1.14, .57);
  b.shape('rock', sage, 0, h, 0, .63, .59, .63);
  for (const s of [-1, 1]) {
    const a = h * (s < 0 ? .42 : .27), arm = h * (.19 + .21 * b.random());
    b.beam(sage, [0, a, 0], [s * 1.04, a + .4, 0], .43);
    b.shape('pole', sage, s, a + .39 + arm / 2, 0, .44, arm + .23, .44);
    b.detail(() => b.shape('rock', sage, s, a + .49 + arm, 0, .48, .47, .48));
  }
  b.detail(() => {
    for (let i = -3; i <= 3; i++)
      b.shape('crystal', i % 2 ? '#a3a35c' : '#b7af6a', -1.7 - i * .17, .25, .2, .25, 1.4, .3, 0, .2, i * .38);
    b.shape('rock', '#a85835', 1.44, .18, -.8, 1.8, 1.22, 1.42, .37);
  }, 85);
}

function forecourt(b, width, depth) {
  b.box('#b36b45', 0, -10.1, 0, width, 19.65, depth, 'stone');
  b.box('#d3965d', 0, -.23, 0, width + .3, .43, depth + .25, 'concrete');
}

function gas(b) {
  b.site(-217, 1.9, -153, -ninety);
  forecourt(b, 40, 24);
  b.box(chalk, 0, 2.4, -7.2, 24, 4.8, 8.75, 'concrete');
  b.box('#296872', 0, 2.6, -2.77, 18, 2.87, .22, 'glass');
  b.box(scarlet, 0, 5, -7, 25, .53, 9.52);
  for (const dx of [-7, 0, 7]) {
    b.box('#e0c392', dx, .15, 4.1, 2.42, .35, 6.9, 'concrete');
    b.shape('pole', scarlet, dx, 2.8, 1.87, .48, 5.68, .48);
    for (const front of [-1, 1]) {
      const z = 4.61 + front * 1.19;
      b.box(scarlet, dx, 1, z, 1.15, 1.76, .91, 'metal');
      b.box(chalk, dx, 1.86, z, 1.27, 1.11, 1.07);
      b.box('#1c3744', dx, 1.93, z, 1.32, .46, 1.09);
      b.detail(() => {
        b.beam(iron, [dx + .64, 1.6, z], [dx + .89, .8, z], .072);
        b.beam(iron, [dx + .89, .8, z], [dx + .71, 2.15, z], .071);
      });
    }
  }
  b.box(scarlet, 0, 5.95, 4.6, 24.76, 1.14, 10.6);
  b.box('#ffc346', 0, 5.76, 4.6, 24.89, .29, 10.77, 'light');
  for (const dx of [-8, 0, 8]) b.box('#ffefa1', dx, 5.35, 4.6, 4.8, .08, .42, 'light');
  b.shape('pole', scarlet, -16, 5.2, 7, .57, 10.6, .57);
  b.box(scarlet, -16, 9.4, 7, .75, 3.39, 7.31, 'metal');
  sign(b, 'GAS', '#ffedaa', '#b43224', -16.41, 9.4, 7, 7.27, 3.27, -ninety);
  sign(b, 'OPEN', '#ffc837', '#344654', -16.38, 6.91, 7, 4.89, 1.45, -ninety);
}

function motel(b) {
  b.site(-268, 2.72, -108, ninety);
  forecourt(b, 59, 27);
  b.box('#e7b487', 0, 3.7, -6, 49, 7.4, 11, 'concrete');
  b.box(mint, 0, 7.78, -5.1, 51, .69, 15, 'metal');
  for (const y of [0, 3.62]) {
    b.box('#ce7748', 0, y + .09, .72, 49.2, .3, 3.16);
    for (let i = -3; i <= 3; i++) {
      const x = 6.84 * i;
      b.box(mint, x - 2.07, y + 1.56, -.42, 1.57, 2.81, .15);
      b.box('#325569', x + 1, y + 1.93, -.4, 3.29, 1.83, .23, 'windows');
      b.box('#ffcb71', x - .84, y + 2.37, -.27, .24, .44, .19, 'light');
      b.detail(() => {
        b.box(chalk, x - 3.2, y + 1.95, 2.16, .15, 3.79, .15);
        for (const h of [.68, 1.07]) b.box(chalk, x, y + h, 2.16, 6.9, .093, .11);
      });
    }
  }
  b.shape('pole', '#ca6842', 21, 6.3, 10, .62, 12.6, .62);
  b.box('#1a7164', 21, 10, 9.3, .75, 4.08, 10.82);
  sign(b, 'MOTEL', '#ffdc7b', '#137867', 21.4, 10, 9.3, 10.7, 4.04, ninety);
  b.box('#ab4236', 21, 6.74, 10, .52, 1.8, 7.1);
  sign(b, 'VACANCY', '#ffd8a3', '#9b3538', 21.3, 6.74, 10, 7, 1.75, ninety);
  for (const z of [-4.5, 4.5])
    b.beam(chalk, [21, 12.12, 9.3], [21, 13.96, 9.3 + z], .16, .16, 'light');
}

function mine(b) {
  b.site(-16, 0, -39);
  forecourt(b, 32, 28);
  // A reinforced timber headframe and winding drums feed a sloping conveyor.
  for (const s of [-1, 1]) {
    for (const side of [-1, 1])
      b.beam(rust, [s * 7, 0, side * 6.4], [s * 3, 25, side * 2.85], .82, .88, 'metal');
    for (let j = 0; j < 4; j++) {
      const y = j * 6, w = 7 - j;
      b.box(iron, 0, y, s * (w - .5), 2 * w, .46, .66, 'metal');
      for (const side of [-1, 1]) {
        b.beam('#a7542e', [s * w, y, side * (w - .5)],
          [-s * (w - 1), y + 6, side * (w - 1.5)], .33, .42, 'metal');
        b.beam(iron, [side * w, y, s * (w - .5)], [side * (w - 1), y + 6, -s * (w - 1.5)], .32);
      }
    }
    b.shape('pole', shale, s * 2.39, 22, 0, 5, 1.6, 5, 0, 0, ninety, 'metal');
    b.shape('pole', iron, s * 2.39, 22, 0, .82, 2.89, .82, 0, 0, ninety, 'metal');
  }
  b.box('#765347', 0, 25.6, 0, 10.53, 1.24, 9.59, 'container');
  b.box('#ad6439', 1, 27.8, 0, 7.5, 4.1, 6.56, 'container');
  b.box('#f5ae67', 4.8, 28.32, 0, .16, 1.3, 4.56, 'windows');
  b.box(iron, 1, 30, 0, 9, .62, 8.5);
  b.box('#6e5144', 34, -5.4, 0, 16, 23, 13, 'container');
  b.box('#75402f', 34, 6.46, 0, 17, .61, 14, 'metal');
  for (const h of [1.1, 4.64]) {
    b.box(rust, 34, h, 6.6, 16.5, .21, .3, 'metal');
    for (const x of [-5.3, -2.7, 0, 2.7, 5.3])
      b.box('#584034', 34 + x, h - .86, 6.53, 2.1, 1.08, .16, 'glass');
  }
  for (const z of [-5, 0, 5])
    b.box(rust, 42.09, -.42, z, .21, 14, .56, 'metal');
  b.beam(iron, [0, 18.5, 0], [36, 6.3, 0], 1.21, 4.68);
  for (let i = 0; i < 9; i++) {
    const x = 4 * i, y = 18.5 - i * 1.35;
    for (const z of [-2.48, 2.48]) {
      b.beam(rust, [x, y + 2.1, z], [x + 4, y + .75, z], .28);
      b.beam('#bc6a40', [x, y, z], [x + 4, y + .75, z], .32);
      b.box(iron, x, y + .86, z, .24, 2.37, .24, 'metal');
    }
    if (i === 5) b.box(rust, x, -3, 0, 1.86, 29, 3.97);
  }
  b.site(-24, 0, -28, ninety);
  b.box('#693828', 0, 4.3, 0, 12.2, 3.4, .8);
  sign(b, 'MINE  08', '#f5c385', '#693828', 0, 4.3, .43, 12, 3.26);
  for (const side of [-1, 1]) b.box(iron, side * 4.8, .3, 0, .47, 6.33, .46);
}

export function redrockRally(b) {
  badlands(b);
  gas(b);
  motel(b);
  mine(b);
  for (const [x, z] of [[-253, -182], [-250, -163], [-227, -109], [-252, -53], [-226, -40], [-254, -13], [-229, 24],
    [-138, 87], [-155, 132], [-80, 190], [90, 184], [205, 90], [218, 33],
    [243, 12], [207, -86], [94, -137], [18, 2], [-97, -116], [-132, -178]])
    cactus(b, x, z, 4.6 + b.random() * 2.7);
  for (let i = 0; i < 114; i++) {
    const x = b.random() * 570 - 285, z = b.random() * 520 - 260;
    if (x < -194 && z < -61 || Math.abs(x) < 85 && z > -84 && z < -20) continue;
    b.detail(() => cactus(b, x, z, 2.2 + b.random() * 3.8));
  }
  // These shoulders are well away from both jump approaches and landings.
  const dust = [];
  for (const [x, z] of [[-255, -165], [-221, -33], [-253, 2], [-254, 40], [-132, 131],
    [-152, 168], [185, 94], [214, 24], [246, -39], [215, -94], [128, -138],
    [36, -26], [-14, -1], [-225, -157], [-255, -118], [-153, -179]]) {
    if (!b.clear(x, z, 12)) continue;
    const y = x === -225 ? 1.84 : x === -255 ? 2.65 : b.ground(x, z);
    dust.push([x, y - .32, z, 12, 4.9]);
  }
  plumes(b, dust, 'dust');
}
