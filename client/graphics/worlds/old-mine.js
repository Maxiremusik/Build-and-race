import { crate, drum, tube } from './kit.js';
import { sign } from './signs.js';

const timber = '#7d5f45', old = '#6a5140', pale = '#97795a', rust = '#7f4227', tin = '#94694e', iron = '#4a4442', bulb = '#ffcf8a';
const ninety = Math.PI / 2;

const beam = (b, from, to, wide = .36, color = timber) => b.beam(color, from, to, wide, wide, 'planks');

// Four leaning posts with rails and crossed braces between the storeys.
function trestle(b, x, z, wide, deep, low, high, storeys, { lean = .5, post = .42 } = {}) {
  const at = (sx, sz, k) => {
    const share = 1 - (1 - lean) * k / storeys;
    return [x + sx * wide / 2 * share, low + (high - low) * k / storeys, z + sz * deep / 2 * share];
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(b, at(sx, sz, 0), at(sx, sz, storeys), post);
  for (let k = 0; k < storeys; k++) for (const s of [-1, 1]) {
    beam(b, at(-1, s, k + 1), at(1, s, k + 1), post * .8, old);
    beam(b, at(s, -1, k + 1), at(s, 1, k + 1), post * .8, old);
    beam(b, at(-1, s, k), at(1, s, k + 1), post * .5, pale);
    beam(b, at(1, s, k), at(-1, s, k + 1), post * .5, pale);
    beam(b, at(s, -1, k), at(s, 1, k + 1), post * .5, pale);
  }
}

function sheave(b, x, y, z, size) {
  b.shape('wheel', iron, x, y, z, size, size, size * 1.1, 0, 0, 0, 'metal');
  for (let k = 0; k < 4; k++) b.shape('box', '#5d4a40', x, y, z, size * .84, .11, .09, 0, 0, k * Math.PI / 4, 'metal');
  b.shape('pole', '#2f2b2a', x, y, z, .5, 1.3, .5, 0, ninety, 0, 'metal');
}

// A shed of rusty sheet metal with a pitched roof, open eaves and a stone foot.
function shed(b, x, y, z, w, h, d, { color = tin, rise = 1.7, foot = 1, doors = 1 } = {}) {
  b.box(color, x, y + h / 2, z, w, h, d, 'container');
  b.box('#8b6a54', x, y + foot / 2 - .2, z, w + .3, foot + .4, d + .3, 'stone');
  const slope = Math.atan2(rise, d / 2), long = Math.hypot(rise, d / 2) + .55;
  for (const s of [-1, 1])
    b.shape('box', '#6e4a38', x, y + h + rise / 2 - .06, z + s * (d / 4 + .16), w + 1.1, .13, long, 0, s * slope, 0, 'container');
  b.box('#573a2d', x, y + h + rise + .04, z, w + 1.1, .14, .5, 'metal');
  for (let k = 0; k < 4; k++) {
    const depth = d * (1 - (k + .5) / 4);
    for (const s of [-1, 1]) b.box(color, x + s * (w / 2 - .06), y + h + rise * (k + .5) / 4, z, .12, rise / 4 + .02, depth, 'container');
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box(old, x + s * w / 2, y + h / 2, z + e * d / 2, .26, h, .26, 'planks');
  b.box(old, x, y + h, z + d / 2 + .02, w + .2, .26, .2, 'planks');
  for (let i = 0; i < doors; i++) {
    const at = x + (i - (doors - 1) / 2) * w / doors;
    b.box('#4e3a2d', at, y + 1.6, z + d / 2 + .06, 2.5, 3.2, .12, 'planks');
    b.beam(pale, [at - 1.1, y + .2, z + d / 2 + .15], [at + 1.1, y + 3, z + d / 2 + .15], .2, .07, 'planks');
    b.box(bulb, at, y + 3.75, z + d / 2 + .34, .3, .22, .3, 'light');
    b.box(iron, at, y + 3.92, z + d / 2 + .3, .56, .07, .56, 'metal');
  }
  b.detail(() => {
    for (let i = 0; i < Math.floor(w / 3.4); i++) {
      const at = x - w / 2 + 1.7 + i * 3.4;
      if (h > 4.4) {
        b.box('#d3b26c', at, y + h - .95, z + d / 2 + .02, 1.3, .86, .07, 'light');
        b.box(old, at, y + h - .95, z + d / 2 + .06, .09, .9, .07);
        b.box(old, at, y + h - .5, z + d / 2 + .06, 1.44, .09, .09);
      }
    }
  }, 170);
}

function track(b, x0, x1, y, z) {
  for (const s of [-1, 1]) b.box('#6b5448', (x0 + x1) / 2, y + .19, z + s * .42, x1 - x0, .14, .08, 'metal');
  b.detail(() => { for (let x = x0 + .3; x < x1; x += .85) b.box(old, x, y + .07, z, .22, .13, 1.45, 'planks'); }, 110);
}

function oreCart(b, x, y, z, full) {
  b.box(rust, x, y + .95, z, 1.9, .86, 1.12, 'metal');
  b.box(iron, x, y + 1.38, z, 2.0, .08, 1.22, 'metal');
  b.box('#33302f', x, y + .46, z, 1.7, .14, .8, 'metal');
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) b.shape('pole', '#2b2928', x + s * .56, y + .42, z + e * .46, .44, .09, .44, 0, ninety, 0, 'metal');
    b.box(iron, x + s * .5, y + .95, z, .09, .9, 1.2, 'metal');
  }
  if (full) for (let i = 0; i < 3; i++) b.shape('block0', '#e8c9a0', x - .5 + i * .5, y + 1.42, z + (i % 2 - .5) * .3, .8, .55, .75, i);
}

export function oldMine(b) {
  b.site(-6, 0, -39);
  b.shape('mound', '#ffffff', 3, -8.6, -4, 76, 17.2, 46);
  // Head frame with two sheaves. Its stays lean towards the winding house.
  trestle(b, 0, -2, 9.4, 8.2, 0, 22, 4, { lean: .5 });
  b.box(old, 0, 22.2, -2, 6.6, .3, 6.4, 'planks');
  for (const s of [-1, 1]) {
    beam(b, [2.2, 21.6, -2 + s * 2.1], [14.2, 0, -2 + s * 4.6], .46);
    beam(b, [6.2, 14.4, -2 - s * 2.9], [10.2, 7.2, -2 + s * 3.8], .24, pale);
    sheave(b, .4, 24.3, -2 + s * 1.25, 3.7);
    for (const x of [-1.7, 2.5]) beam(b, [x, 22.2, -2 + s * 2.4], [x * .7, 25.6, -2 + s * 1.9], .28);
    tube(b, '#2b2726', [1.9, 25.2, -2 + s * 1.25], [20.2, 3.4, -2 + s * .8], .07);
  }
  beam(b, [10.2, 7.2, -5.9], [10.2, 7.2, 1.9], .3, old);
  b.shape('box', '#6e4a38', -1.0, 27.0, -2, 4.6, .12, 6.4, 0, 0, .30, 'container');
  b.shape('box', '#6e4a38', 2.5, 27.0, -2, 3.4, .12, 6.4, 0, 0, -.42, 'container');
  for (const y of [5.6, 11.1, 16.5]) b.detail(() => b.box(bulb, 3.6 - y * .05, y - .5, 1.6 - y * .04, .26, .26, .26, 'light'), 235);
  b.lamp('#ffb866', 0, 9, 3, 22, 24);
  // Cage under the frame.
  b.box(rust, 0, 2.0, -2, 2.6, 3.4, 2.4, 'metal');
  for (const x of [-.9, -.3, .3, .9]) b.box('#2c2623', x, 1.9, -.76, .12, 2.8, .06, 'metal');
  shed(b, 24, 0, -2, 11, 4.8, 8.2, { rise: 2.1, doors: 2 });
  b.shape('pole', rust, 27.4, 9.4, -4, .8, 6.6, .8, 0, 0, 0, 'metal');
  b.shape('pole', iron, 27.4, 12.8, -4, 1.1, .3, 1.1, 0, 0, 0, 'metal');
  // Ore bin with a chute over the rails.
  trestle(b, -14, 5.5, 6.4, 6.4, 0, 4.6, 1, { lean: 1, post: .46 });
  b.box(timber, -14, 7.2, 5.5, 7.0, 5.0, 7.0, 'planks');
  for (const x of [-17.4, -14, -10.6]) for (const z of [1.94, 9.06]) b.box(old, x, 7.2, z, .34, 5.4, .22, 'planks');
  b.shape('box', '#6e4a38', -14, 10.5, 5.5, 8, .14, 8.4, 0, 0, .10, 'container');
  b.shape('box', iron, -14, 4.0, 9.4, 1.8, .16, 3.4, 0, .62, 0, 'metal');
  for (const s of [-.85, .85]) b.shape('box', iron, -14 + s, 4.24, 9.4, .10, .6, 3.4, 0, .62, 0, 'metal');
  beam(b, [-4.2, 12.2, -1], [-10.8, 9.6, 3.6], .5, old);
  beam(b, [-4.2, 12.2, -3], [-10.8, 9.6, 1.6], .5, old);
  track(b, -23, 32, .02, 11);
  for (const [x, full] of [[-14.2, true], [-11.6, true], [6.5, false], [13, true]]) oreCart(b, x, .02, 11, full);
  b.box(old, -23.2, .7, 11, .4, 1.3, 1.8, 'planks');
  // The rails cross to the mill on a timber bridge.
  for (const s of [-1, 1]) b.beam(old, [31, -.1, 11 + s * .7], [52, -.1, 11 + s * .7], .4, .5, 'planks');
  track(b, 32, 52, .02, 11);
  for (const x of [36, 43.5]) trestle(b, x, 11, 2.2, 5.4, -16, -.35, 3, { lean: .55, post: .36 });
  // The mill steps down the slope, one roof below the other.
  for (const [k, [y, h]] of [[-2, 7.2], [-7, 8], [-11.4, 8.4]].entries()) {
    const x = 55.5 + 1.2 * k, z = 9 - 9.4 * k, w = 14.5 - 1.6 * k, top = y + h;
    shed(b, x, y - 6, z, w, h + 6, 9.2, { color: ['#b08c70', '#a9714f', '#9c8272'][k], rise: 2.2, foot: 2, doors: 0 });
    // Long rows of small panes under the eaves, half of them patched with tin.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const at = z - 3.3 + i * 2.2, patched = (i * 5 + k + s) % 4 === 0;
      b.box('#5d4435', x + s * (w / 2 + .02), top - 1.7, at, .14, 1.7, 1.7, 'planks');
      b.box(patched ? '#a9704c' : '#5b6c70', x + s * (w / 2 + .06), top - 1.7, at, .12, 1.4, 1.4, patched ? 'metal' : 'glass');
      if (!patched) b.detail(() => {
        b.box('#4b382c', x + s * (w / 2 + .12), top - 1.7, at, .06, 1.4, .07);
        b.box('#4b382c', x + s * (w / 2 + .12), top - 1.7, at, .06, .07, 1.4);
      }, 150);
    }
    for (const dx of [-3.4, 1.8]) {
      b.shape('pole', '#8d8078', x + dx, top + 2.4, z, .7, 1.5, .7, 0, 0, 0, 'metal');
      b.shape('cone', '#6e4a38', x + dx, top + 3.35, z, 1.2, .5, 1.2, 0, 0, 0, 'metal');
    }
    b.box(old, x - w / 2 - .5, y + 1.0, z + 1.4, .9, .16, 3.4, 'planks');
    b.box('#4a372b', x - w / 2 - .05, y + 2.2, z + 1.4, .14, 2.3, 1.3, 'planks');
    b.box(bulb, x - w / 2 - .3, y + 3.7, z + 1.4, .22, .26, .26, 'light');
  }
  b.shape('pole', rust, 60, 6.4, -9, 1.1, 21, 1.1, 0, 0, 0, 'metal');
  for (const y of [2, 9, 15.6]) b.shape('pole', '#573325', 60, y, -9, 1.2, .3, 1.2, 0, 0, 0, 'metal');
  tube(b, rust, [48, .5, 4], [49, -6.4, -11], .7);
  // Water tank on stilts.
  trestle(b, 27.6, -13.4, 4.6, 4.6, 0, 6.6, 2, { lean: .86 });
  b.shape('pole', '#8d6d4e', 27.6, 8.5, -13.4, 4.7, 3.8, 4.7, 0, 0, 0, 'planks');
  for (const y of [7.2, 8.6, 9.9]) b.shape('pole', iron, 27.6, y, -13.4, 4.78, .1, 4.78, 0, 0, 0, 'metal');
  b.shape('cone', '#5f4836', 27.6, 11.1, -13.4, 5.4, 1.4, 5.4, 0, 0, 0, 'planks');
  // Spoil tips beside the yard.
  b.shape('heap', '#e8c39b', 12, -9.5, -33, 46, 12, 30, .3);
  b.shape('heap', '#d8a887', -14, -11, -28, 22, 8, 20, 1);
  for (let i = 0; i < 46; i++) {
    const x = -22 + 52 * b.random(), z = b.random() < .5 ? -8 - 12 * b.random() : 13.4 + 3 * b.random(), size = .3 + 1.1 * b.random() ** 2;
    b.detail(() => b.shape('block0', '#f3d9bb', x, size * .3, z, size * 1.7, size, size * 1.3, b.random() * 6), 110);
  }
  for (const [x, z] of [[17.4, 5.4], [18.1, 6.1], [17.2, 6.4]]) drum(b, x > 18 ? '#365a61' : rust, x, z);
  crate(b, 20.4, 6.2, 1.2);
  crate(b, 21.8, 5.6, .9, 0, .8);
  b.detail(() => {
    for (let k = 0; k < 7; k++) b.box(k % 2 ? pale : timber, -5.5, .16 + Math.floor(k / 3) * .26, 13.0 + (k % 3) * .4, 5, .24, .3, 'planks', .03 * k);
  }, 120);
  // Gate by the road.
  for (const x of [-4.4, 4.4]) b.box(timber, x, 2.4, 15.2, .46, 5.4, .46, 'planks');
  b.box(old, 0, 5.2, 15.2, 11, .42, .42, 'planks');
  b.box('#5b3427', 0, 4.1, 15.2, 7.8, 1.5, .2, 'planks');
  sign(b, 'ALTE MINE 08', '#f3cf97', '#5b3427', 0, 4.1, 15.32, 7.6, 1.36);
  for (const x of [-4.4, 4.4]) b.box(bulb, x, 4.9, 15.5, .3, .3, .22, 'light');
}

// A farm windpump on a steel lattice. The wheel turns with the clock.
export function windpump(b, x, z, height, yaw) {
  const y = b.ground(x, z) - .2;
  b.site(x, y, z, yaw);
  const at = (sx, sz, k) => [sx * (1.5 - 1.25 * k), height * k, sz * (1.5 - 1.25 * k)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam('#8d8f8c', at(sx, sz, 0), at(sx, sz, 1), .10, .10, 'metal');
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) {
    const low = k / 4, high = (k + 1) / 4;
    b.beam('#7b7d7a', at(-1, s, high), at(1, s, high), .07, .07, 'metal');
    b.beam('#7b7d7a', at(s, -1, high), at(s, 1, high), .07, .07, 'metal');
    b.beam('#7b7d7a', at(-s, s, low), at(s, s, high), .05, .05, 'metal');
    b.beam('#7b7d7a', at(s, s, low), at(s, -s, high), .05, .05, 'metal');
  }
  b.box('#6f7270', 0, height + .3, 0, .34, .5, 1.1, 'metal');
  b.box('#6f7270', 0, height + .35, -1.7, .08, .08, 2.6, 'metal');
  b.box('#b8432f', 0, height + .5, -3.1, .05, 1.2, 1.5, 'metal');
  b.shape('pole', '#8f6f52', 2.7, .75, .6, 2.6, 1.3, 2.6, 0, 0, 0, 'planks');
  b.moving((node, time) => {
    node.position.set(0, height + .35, .72);
    node.rotation.z = -.9 * time - .4 * Math.sin(time * .31);
  }, () => {
    b.shape('fan', '#a9aeac', 0, 0, 0, 4, 4, 4, 0, 0, 0, 'metal');
    b.shape('wheel', '#868a88', 0, 0, 0, 3.1, 3.1, .5, 0, 0, 0, 'metal');
  });
}
