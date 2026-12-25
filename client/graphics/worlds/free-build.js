import { floating } from './coast.js';
import { boatForms } from './boats.js';
import { cityShapes, lowerCity, Plots, skyline } from './city-kit.js';
import { form } from './forms.js';
import { lumps } from './ridge.js';
import { cactus, rock, shapes, stone } from './redrock-rally.js';
import { WorldBatch } from './batch.js';
import { FormBatch } from './sculpture.js';

// Surroundings for the editor and for courses built by players. A road may
// cross any spot of the grid, so everything on it stays below the lowest deck
// and only the rim outside rises higher.
const RIM = 330, SEA = -11, DESERT = -15;

// Sand island of about one metre radius per unit, from below the water line.
function islet(f, seed) {
  const spokes = f.lean ? 22 : 44, at = (r, i) => {
    const a = -i / spokes * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    const edge = 10 * (1 + .30 * lumps(c * 1.3 + seed, .5, s * 1.3) + .10 * lumps(c * 4 + seed, 2.5, s * 4));
    const x = c * edge * r, z = s * edge * r * .72, up = 1 - r * r;
    return [x, -1.5 + 1.75 * Math.min(1, up * 2.2) + 1.7 * up * up + .22 * lumps(x * .5, seed, z * .5), z];
  };
  const rows = [1.22, 1, .9, .8, .7, .62, .5, .34, .17].map(r => Array.from({ length: spokes }, (_, i) => at(r, i)));
  const paint = [['#dcc393', 'sand'], ['#d9bf8d', 'sand'], ['#d3b984', 'sand'], ['#c9b57c', 'sand'], ['#a9a862', 'lawn'], ['#8fa256', 'lawn'], ['#84994f', 'lawn'], ['#7c944b', 'lawn']];
  for (let j = 0; j < rows.length - 1; j++) f.skin(...paint[j]).skinOver([rows[j + 1], rows[j]].reverse(), { caps: false, crease: .2 });
  const peak = at(0, 0), last = rows.at(-1);
  f.skin('#7c944b', 'lawn');
  for (let i = 0; i < spokes; i++) f.tri(last[i], last[(i + 1) % spokes], peak, .2);
}

function lagoon(b) {
  const rnd = b.random;
  for (let i = 0; i < 4; i++) form(b, 'islet' + i, f => islet(f, i * 7.3 + 1));
  boatForms(b, ['yacht', 'sloop', 'runabout']);
  b.shores = [];
  const spots = [[-25, 26, 1.1], [30, 60, 1.4], [-36, 94, 1.3], [44, -24, 1]];
  for (let i = 0; i < 46; i++) spots.push([(rnd() - .5) * 2 * RIM, (rnd() - .5) * 2 * RIM, .5 + 1.1 * rnd() ** 1.5]);
  const taken = [];
  for (const [i, [x, z, size]] of spots.entries()) {
    if (taken.some(([u, v, r]) => Math.hypot(x - u, z - v) < 13 * (r + size))) continue;
    taken.push([x, z, size]);
    const yaw = rnd() * 6.28;
    b.site(x, SEA, z, yaw);
    b.shape('islet' + i % 4, '#ffffff', 0, 0, 0, size, .8 + .3 * size, size);
    b.shores.push({ x, z, w: 19 * size, d: 13.5 * size, yaw });
    const at = (r, a) => [x + Math.cos(a) * r * 9 * size, z + Math.sin(a) * r * 6.5 * size];
    for (let k = 0; k < 2 + size * 4; k++) {
      const [u, v] = at(.55 * rnd(), rnd() * 6.28);
      b.plant('palm', u, SEA + 1.1, v, 4.6 + 3.6 * rnd(), { variants: 2 });
    }
    for (let k = 0; k < 5 + size * 9; k++) {
      const [u, v] = at(.62 * Math.sqrt(rnd()), rnd() * 6.28);
      b.plant('bush', u, SEA + 1.0, v, .6 + 1.1 * rnd(), { variants: 3 });
    }
    for (let k = 0; k < 3 + size * 3; k++) {
      const [u, v] = at(.85 + .3 * rnd(), rnd() * 6.28), big = .8 + 2.6 * rnd() ** 2;
      b.site(u, SEA - .15, v, rnd() * 6.28);
      b.shape('boulder' + k % 4, '#b7a894', 0, 0, 0, big * 1.3, big * .8, big, 0, .2, .1, 'stone');
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = (rnd() - .5) * 2 * RIM, z = (rnd() - .5) * 2 * RIM, kind = ['sloop', 'runabout', 'yacht'][i % 3];
    // A mast would reach through the deck of a course overhead.
    const room = kind === 'runabout' ? 0 : RIM * .82;
    if (Math.max(Math.abs(x), Math.abs(z)) < room || taken.some(([u, v, r]) => Math.hypot(x - u, z - v) < 14 * r + 12)) continue;
    b.site(x, SEA, z, rnd() * 6.28);
    floating(b, i, () => b.shape(kind, ['#ffffff', '#f1e7d2', '#dfe9ee'][i % 3], 0, 0, 0));
  }
}

function desert(b) {
  shapes(b);
  const rnd = b.random, spot = (r = RIM) => [(rnd() - .5) * 2 * r, (rnd() - .5) * 2 * r];
  b.ground = () => DESERT;
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4 + .4, r = RIM + 95 + 60 * rnd();
    rock(b, ['butte', 'needle', 'mesa', 'arch', 'butte'][i % 5], Math.cos(a) * r, DESERT - 2, Math.sin(a) * r, .8 + .4 * rnd(), a * 2.7, { tall: 1 + .3 * rnd() });
  }
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4, r = 560 + 240 * rnd();
    rock(b, ['butte', 'mesa', 'needle'][i % 3], Math.cos(a) * r, -22, Math.sin(a) * r, .95 + .7 * rnd(), a * 3.1, { far: true, tall: 1 + .35 * rnd() });
  }
  for (let i = 0; i < 90; i++) {
    const [x, z] = spot(), size = .22 + .22 * rnd();
    rock(b, 'ledge', x, DESERT - 5.5 * size, z, size, rnd() * 6.28, { tall: .8 + .4 * rnd() });
    for (let k = 0; k < 6; k++) stone(b, x + (rnd() - .5) * 60 * size, z + (rnd() - .5) * 60 * size, .5 + 1.5 * rnd() ** 2, k);
  }
  for (let i = 0; i < 80; i++) { const [x, z] = spot(); b.detail(() => cactus(b, x, z, 3 + 3.4 * rnd())); }
  for (let i = 0; i < 70; i++) { const [x, z] = spot(); b.plant('quiver', x, DESERT - .1, z, 3.4 + 3 * rnd()); }
  for (let i = 0; i < 1500; i++) { const [x, z] = spot(); b.plant('bush', x, DESERT - .05, z, .5 + 1.2 * rnd() ** 2, { variants: 3, warm: .7 }); }
}

function metropolis(b) {
  cityShapes(b);
  // One deck over the whole grid: roofs below it keep clear of any course.
  b.roads = [{ minX: -RIM, maxX: RIM, minZ: -RIM, maxZ: RIM, minY: 0, maxY: 40 }];
  const plots = new Plots(), neon = ['#33e0ff', '#ff5fb4', '#ffb45c', '#63e6b0', '#a988ff'];
  skyline(b, plots, { near: 34, reach: 660, glass: ['#34506a', '#2f4a60', '#46566a', '#3a4a5c'], stone: ['#8c8078', '#9b8f86', '#7b7680'], accent: neon, tall: [46, 118], density: .8 });
  lowerCity(b, plots, { walls: ['#8c8078', '#9b8f86', '#7b7680', '#6f7480', '#a0907e'], neon, reach: 480 });
}

export function freeBuild(p, theme) {
  const batch = new (theme === 'coast' ? FormBatch : WorldBatch)(p, [], 39527), before = p.lamps.length;
  batch.group.name = 'free-build';
  (theme === 'neon' ? metropolis : theme === 'canyon' ? desert : lagoon)(batch);
  batch.build(theme);
  // Every new version of the track starts an empty list of lamps.
  batch.lamps = p.lamps.slice(before);
  return batch;
}
