import { gasStation, motel } from './desert-town.js';
import { kitShapes, powerLine } from './kit.js';
import { oldMine, windpump } from './old-mine.js';
import { plumes } from './plumes.js';
import { rockMaterial } from './rock-face.js';


// Metres of each sculpted rock at its natural size.
const rocks = {
  butte: [113.8, 82.6, 93.5], mesa: [189.9, 55.7, 122.2], needle: [49.3, 75, 44.6], ledge: [60.9, 19.4, 27.4], arch: [59.9, 32.7, 18.3],
};
const boulder = 'boulder2-lean';
const saguaro = [2.24, 6.2, .75];

export function shapes(b) {
  const { p } = b, names = Object.keys(rocks), lean = names.map(name => name + '-lean');
  for (const name of [...names, ...lean, 'saguaro0', 'saguaro0-lean', 'yucca', 'block0']) if (!p.geometries.has(name)) p.geometries.set(name, p.scan(name, 'canyon'));
  const carved = rockMaterial(p, 'canyon', 'sandstone', { relief: 'canyon.d' }), bare = rockMaterial(p, 'canyon', 'sandstone');
  const cactus = rockMaterial(p, 'canyon', 'cactus', { tone: true });
  b.skin(names, carved);
  b.skin(lean, carved, { shadow: false });
  b.skin([boulder, 'mound', 'heap'], bare);
  b.skin(['block0'], rockMaterial(p, 'canyon', 'sandstone', { tone: true }));
  b.skin(['saguaro0'], cactus);
  b.skin(['saguaro0-lean', 'yucca'], cactus, { shadow: false });
}

// The room a turned rock takes on the map.
function footprint([w, , d], size, yaw) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  return [size * (w * c + d * s), size * (w * s + d * c)];
}

export function rock(b, name, x, y, z, size, yaw, { far = false, tall = 1, tint = '#ffffff' } = {}) {
  const [w, h, d] = rocks[name];
  if (!b.clear(x, z, ...footprint(rocks[name], size, yaw))) return false;
  b.site(x, y, z, yaw);
  const draw = shape => () => b.shape(shape, tint, 0, h * size * tall / 2, 0, w * size, h * size * tall, d * size);
  if (far) draw(name + '-lean')();
  else if (name === 'arch') draw(name)();
  else b.graded(name === 'ledge' ? 90 : 200, draw(name), draw(name + '-lean'));
  return true;
}

function monuments(b) {
  for (const [name, x, z, size, yaw, tall] of [
    ['mesa', -34, 97, 1, .12], ['butte', 152, 2, .98, 1.75], ['butte', 14, -166, .98, .2, 1.08], ['needle', 154, -84, .95, .6],
    ['arch', -150, -28, 1.5, .5], ['needle', -108, 28, .8, 2.2, .9], ['needle', -334, -168, 1.25, .3], ['needle', -352, -118, .95, 1.9, .86],
    ['needle', -322, -92, .75, 1.1, .8], ['butte', -352, 18, 1.02, 2.5], ['mesa', -262, 188, .8, .8, 1.2], ['butte', -34, 300, 1, 1.2],
    ['mesa', 212, 268, .9, .4, 1.25], ['butte', 330, 118, 1.05, .9, 1.05], ['needle', 298, 20, 1, 0], ['butte', 326, -96, .92, 2.9],
    ['mesa', 208, -268, .9, 2.8, 1.2], ['needle', 34, -272, 1.1, 1.4], ['butte', -70, -300, .9, .4],
  ]) rock(b, name, x, -17, z, size, yaw, { tall });
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4 + .3, r = 455 + 270 * b.random(), kind = ['butte', 'mesa', 'butte', 'needle'][i % 4];
    rock(b, kind, Math.cos(a) * r, -22, Math.sin(a) * r, .9 + .75 * b.random(), a * 3.1, { far: true, tall: 1 + .35 * b.random() });
  }
}

// Broken shelves of rock along both shoulders, with their rubble.
function outcrops(b) {
  for (let i = 0; i < 170; i++) {
    const x = b.random() * 590 - 300, z = b.random() * 540 - 275, y = b.ground(x, z);
    if (y < -12) continue;
    const size = .28 + .5 * b.random(), yaw = b.random() * 6.28;
    if (!rock(b, 'ledge', x, y - 5.5 * size - 1, z, size, yaw, { tall: .8 + .6 * b.random() })) continue;
    for (let k = 0; k < 9; k++) {
      const a = b.random() * 6.28, r = size * (9 + 24 * b.random());
      stone(b, x + Math.cos(a) * r, z + Math.sin(a) * r, .5 + 1.7 * b.random() ** 2, k);
    }
  }
  for (let i = 0; i < 1500; i++) stone(b, ...verge(b, 1.5, 34), .25 + 2.6 * b.random() ** 4, i);
}

export function stone(b, x, z, size, i) {
  if (!b.clear(x, z, size * 2.6)) return;
  b.site(x, b.ground(x, z) + size * .12, z, b.random() * 6.28);
  const shape = size > 1.3 ? boulder : 'block0';
  b.detail(() => b.shape(shape, '#ffffff', 0, 0, 0, size * 1.6, size * 1.05, size * 1.25, 0, .1, .15), size > 1.3 ? 235 : size > .7 ? 120 : 60);
}

export function cactus(b, x, z, size) {
  if (!b.clear(x, z, 4)) return;
  const [w, h, d] = saguaro, k = size / h;
  b.site(x, b.ground(x, z) - .1, z, b.random() * 6.28);
  const draw = shape => () => b.shape(shape, '#ffffff', 0, size / 2, 0, w * k * 1.15, size, d * k * 1.15);
  b.graded(60, draw('saguaro0'), draw('saguaro0-lean'));
}

function flora(b) {
  for (const [x, z] of [[-253, -182], [-250, -163], [-227, -109], [-252, -53], [-226, -40], [-254, -13], [-229, 24],
    [-138, 87], [-155, 132], [-80, 190], [90, 184], [205, 90], [218, 33],
    [243, 12], [207, -86], [94, -137], [18, 2], [-97, -116], [-132, -178]])
    cactus(b, x, z, 5 + b.random() * 2.7);
  const spot = () => [b.random() * 580 - 290, b.random() * 540 - 275];
  const built = (x, z) => x < -194 && z < -61 || Math.abs(x) < 85 && z > -84 && z < -20;
  for (let i = 0; i < 90; i++) {
    const [x, z] = spot();
    if (!built(x, z)) b.detail(() => cactus(b, x, z, 3 + b.random() * 4));
  }
  // Quiver trees stand alone or in twos on the open ground.
  for (let i = 0; i < 130; i++) {
    const [x, z] = spot();
    if (!built(x, z) && b.clear(x, z, 5)) b.plant('quiver', x, b.ground(x, z) - .1, z, 3.4 + 3.6 * b.random(), { variants: 1 });
  }
  for (let i = 0; i < 2600; i++) {
    const [x, z] = i % 4 ? verge(b, 1.8, 40) : spot(), y = b.ground(x, z);
    if (built(x, z) || !b.clear(x, z, 2.4)) continue;
    if (i % 5) b.plant('bush', x, y - .05, z, .5 + 1.0 * b.random() ** 2, { variants: 2, warm: .7 });
    else {
      const k = .6 + .9 * b.random();
      b.site(x, y, z, b.random() * 6.28);
      b.detail(() => b.shape('yucca', '#ffffff', 0, .42 * k, 0, 1.74 * k, .95 * k, 1.54 * k), 80);
    }
  }
}

// Somewhere along the lap, off the tarmac: `near` metres beside a random tile.
function verge(b, near, far) {
  const r = b.roads[Math.floor(b.random() * b.roads.length)], a = b.random() * 6.28, away = near + (far - near) * b.random() ** 1.6;
  const x = (r.minX + r.maxX) / 2, z = (r.minZ + r.maxZ) / 2;
  return [x + Math.sign(Math.cos(a)) * ((r.maxX - r.minX) / 2 + away) * (Math.abs(Math.cos(a)) > .7 ? 1 : b.random()),
    z + Math.sign(Math.sin(a)) * ((r.maxZ - r.minZ) / 2 + away) * (Math.abs(Math.cos(a)) > .7 ? b.random() : 1)];
}

export function redrockRally(b) {
  b.sparing = true;
  for (const shape of ['wheel', 'fan', 'cone']) b.quiet.add(shape);
  shapes(b);
  kitShapes(b.p);
  monuments(b);
  outcrops(b);
  gasStation(b);
  motel(b);
  oldMine(b);
  windpump(b, -207, -66, 11, .7);
  windpump(b, 142, 132, 12, 2.6);
  powerLine(b, [-232, -196, -160, -124, -88].map(z => [-206, z]));
  powerLine(b, [-96, -60, -24, 12, 48, 84].map(x => [x, 232]));
  powerLine(b, [96, 60, 24, -12, -48, -84].map(z => [252, z]));
  flora(b);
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
