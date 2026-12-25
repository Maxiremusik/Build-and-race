import { cliffGeometry, standGeometry } from './basalt-columns.js';
import { embers } from './embers.js';
import { drillingRig, plant, steamLine } from './geothermal.js';
import { kitShapes, pipeShapes } from './kit.js';
import { channelHeat, volcanoes } from './lava.js';
import { plumes } from './plumes.js';
import { rockMaterial } from './rock-face.js';

const ninety = Math.PI / 2;
const front = { long: 30, deep: 4, high: 10 };

function shapes(b) {
  const { p } = b, add = (name, make) => { if (!p.geometries.has(name)) p.geometries.set(name, make()); };
  kitShapes(p);
  pipeShapes(p);
  // Phones get fewer and thicker columns.
  const light = p.store?.light;
  add('stand', () => standGeometry(11, 3, 2));
  add('stand-lean', () => standGeometry(11, light ? 2 : 3, 1));
  add('cliff', () => cliffGeometry(23, { ...front, drums: 2 }));
  add('cliff-lean', () => cliffGeometry(23, light ? { long: 18, deep: 3, high: 6 } : front));
  const columns = rockMaterial(p, 'canyon', 'basalt', { tone: true, jointed: true });
  b.skin(['stand', 'cliff'], columns);
  b.skin(['stand-lean', 'cliff-lean'], columns, { shadow: false });
  b.skin(['mound', 'boulder2-lean'], rockMaterial(p, 'canyon', 'basalt'));
}

// The lowest corner decides, so nothing hangs over a slope.
const footing = (b, x, z, w, d) => Math.min(...[-w / 2, 0, w / 2].flatMap(dx => [-d / 2, 0, d / 2].map(dz => b.ground(x + dx, z + dz)))) - 1;

function rubble(b, x, z, reach, count) {
  for (let i = 0; i < count; i++) {
    const a = b.random() * 6.28, r = reach * (.6 + .7 * b.random()), size = .5 + 1.6 * b.random() ** 2;
    const at = x + Math.cos(a) * r, to = z + Math.sin(a) * r;
    if (!b.clear(at, to, size * 3)) continue;
    b.site(at, b.ground(at, to), to, a * 3);
    b.detail(() => b.shape('boulder2-lean', '#ffffff', 0, size * .2, 0, size * 1.5, size, size * 1.2), size > 1.2 ? 170 : 90);
  }
}

// One stand of columns with the blocks that have fallen from it.
function stand(b, x, z, h) {
  const w = 7 + b.random() * 8, yaw = b.random() * 6.28;
  if (!b.clear(x, z, w * 1.42)) return;
  const foot = footing(b, x, z, w, w), tall = b.ground(x, z) - foot + 3 + h * (.6 + b.random() * .5);
  b.site(x, foot, z, yaw);
  const draw = shape => () => b.shape(shape, '#ffffff', 0, tall / 2, 0, w, tall, w);
  b.graded(100, draw('stand'), draw('stand-lean'));
  rubble(b, x, z, w * .8, 5);
}

function cliff(b, x, z, wide, tall, deep, yaw, foot) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  if (!b.clear(x, z, wide * c + deep * s, wide * s + deep * c)) return false;
  b.site(x, foot, z, yaw);
  const draw = shape => () => b.shape(shape, '#ffffff', 0, tall / 2, 0, wide, tall, deep);
  if (Math.hypot(x, z) > 390) draw('cliff-lean')();
  else b.graded(130, draw('cliff'), draw('cliff-lean'));
  return true;
}

function flows(b) {
  // Flow fronts far out close the view between the course and the volcanoes.
  for (let i = 0; i < 13; i++) {
    const a = i * .483 + .2, r = 455 + 90 * b.random(), wide = 170 + b.random() * 110, tall = 46 + 50 * b.random();
    cliff(b, r * Math.sin(a), r * Math.cos(a), wide, tall, wide * .34, a + Math.PI + .5 * (b.random() - .5), -20);
  }
  // Lower fronts face the road. They stand where the bank levels out.
  const placed = [];
  for (let i = 0; i < 260 && placed.length < 15; i++) {
    const road = b.roads[Math.floor(b.random() * b.roads.length)], side = Math.floor(b.random() * 4), yaw = side * ninety;
    const wide = 38 + 26 * b.random(), deep = wide * .36, away = 17 + 22 * b.random() + deep / 2;
    // Local +z faces the road, so the wall stands on the other side of it.
    const x = (road.minX + road.maxX) / 2 - Math.sin(yaw) * (away + (road.maxX - road.minX) / 2), z = (road.minZ + road.maxZ) / 2 - Math.cos(yaw) * (away + (road.maxZ - road.minZ) / 2);
    if (x < -200 && z < 150 && z > -140 || placed.some(([u, v]) => Math.hypot(x - u, z - v) < 72)) continue;
    const foot = footing(b, x, z, side % 2 ? deep : wide, side % 2 ? wide : deep), tall = Math.max(13, road.minY - foot + 5 + 9 * b.random());
    if (cliff(b, x, z, wide, tall, deep, yaw, foot)) placed.push([x, z]);
  }
  for (let i = 0; i < 62; i++) {
    const x = b.random() * 657 - 330, z = b.random() * 605 - 304;
    if (x < -202 && z < 142 && z > -135 || placed.some(([u, v]) => Math.hypot(x - u, z - v) < 30)) continue;
    stand(b, x, z, 5 + b.random() * 17);
  }
  for (const [x, z, h] of [[-282, -157, 15], [-239, -180, 10], [-222, 111, 9], [-134, 7, 22], [-127, 81, 20], [87, 80, 13], [206, -74, 22]])
    stand(b, x, z, h);
}

export function calderaRift(b) {
  b.sparing = true;
  for (const shape of ['wheel', 'fan', 'cone']) b.quiet.add(shape);
  const steam = [];
  shapes(b);
  flows(b);
  plant(b, steam);
  drillingRig(b, -306, -62, ninety);
  drillingRig(b, -236, 22, -ninety);
  drillingRig(b, -233, 82, -ninety);
  steamLine(b, -283, 0, 36, 0, 144, steam);
  steamLine(b, -119, 24, 65, ninety, 120, steam);
  steamLine(b, 147, 9, -163, ninety, 48, steam);
  // Fumaroles in the old crust beside the melt, sparks over the open streams.
  const sparks = [];
  for (let i = 0; i < 9000 && sparks.length < 1700; i++) {
    const road = b.roads[Math.floor(b.random() * b.roads.length)], x = road.minX + 6 + 130 * (b.random() - .5), z = road.minZ + 6 + 130 * (b.random() - .5);
    const heat = channelHeat(x, z);
    if (!b.clear(x, z, 14)) continue;
    if (heat > .7) sparks.push([x, b.ground(x, z), z]);
    else if (heat > .05 && heat < .3 && i % 9 === 0 && steam.length < 40) steam.push([x, b.ground(x, z) - .4, z, 8, 13]);
  }
  embers(b, sparks);
  plumes(b, steam, 'steam');
  plumes(b, volcanoes.map(([x, z, wide], i) => [x, [205, 250, 210, 150][i], z, wide * 1.9, wide * 2.9]), 'smoke');
}
