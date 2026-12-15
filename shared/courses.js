// Each knot is the intersection of two road centrelines on the editor grid.
// The radius in metres sets how much straight is trimmed on both sides.
// Elevation and surface describe the approach to that corner.
import { CELL, LEVEL, TILE_DEFS, validateTrack } from './tiles.js';
import { offsetStations } from './road-shapes.js';
import { COURSE_PASSAGES, passageIndex } from './course-passages.js';

const knot = (x, z, radius, level, surface, sector = '') => ({
  x,
  z,
  radius,
  level,
  surface,
  sector,
});

const layouts = [
  {
    id: 'skyport-rush',
    name: 'Skyport Rush',
    theme: 'coast',
    isNew: true,
    difficulty: 'Schwer',
    description:
      'Im Tiefflug am Terminal vorbei, dann über die Schanze am Außenriff. Unter der Hochbrücke beginnt der Aufstieg zum Tower. Nach der letzten Kehre zündet der Zielturbo.',
    start: [-20, -18, 0],
    deviations: {
      6: [[1, 'essesLeft']],
      9: [[4, 'diagonalRight'], [18, 'diagonalLeft']],
    },
    knots: [
      knot(-20, 10, 30, 0, 'express', 'Terminal'),
      knot(-10, 10, 18, 2, 'road'),
      knot(-10, 20, 18, 2, 'viaduct'),
      knot(18, 20, 30, 2, 'jump', 'Außenriff'),
      knot(18, 5, 18, 1, 'cliff'),
      knot(7, 5, 18, 1, 'road'),
      knot(7, -10, 18, 1, 'gallery'),
      knot(-13, -10, 18, 1, 'boulevard', 'Rollfeld'),
      knot(-13, 0, 18, 6, 'ridge'),
      knot(21, 0, 30, 6, 'skyway'),
      knot(21, -19, 30, 7, 'cliff'),
      knot(0, -19, 18, 6, 'viaduct', 'Tower'),
      knot(0, -4, 6, 6, 'bridge'),
      knot(-7, -4, 18, 5, 'road'),
      knot(-7, -16, 0, 5, 'finish'),
    ],
  },
  {
    id: 'caldera-rift',
    name: 'Caldera Rift',
    theme: 'canyon',
    difficulty: 'Extrem schwierig',
    description:
      'Vom Bohrfeld durch den Basaltstollen: Hinter dem Aschesprung folgen enge Werkskehren. Auf der Hochbrücke drückt Seitenwind den Wagen in die Schikane. Das Takttor bewacht die letzte Abfahrt.',
    start: [-22, -20, 0],
    deviations: {
      6: [[5, 'essesLeft'], [10, 'essesRight']],
      9: [[6, 'diagonalRight'], [18, 'diagonalLeft']],
    },
    knots: [
      knot(-22, 13, 18, 0, 'express', 'Bohrfeld'),
      knot(-12, 13, 6, 2, 'ridge'),
      knot(-12, 21, 6, 2, 'gravel'),
      knot(16, 21, 30, 4, 'jump', 'Aschesprung'),
      knot(16, 9, 18, 4, 'rally'),
      knot(4, 9, 6, 5, 'bridge'),
      knot(4, -10, 18, 5, 'gallery'),
      knot(21, -10, 6, 6, 'ridge'),
      knot(21, 4, 6, 7, 'gravel'),
      knot(-17, 4, 18, 8, 'windbridge', 'Druckleitung'),
      knot(-17, -15, 18, 4, 'cliff'),
      knot(9, -15, 18, 3, 'valve', 'Ventilkehren'),
      knot(9, -4, 6, 3, 'rally'),
      knot(-8, -4, 6, 1, 'ridge'),
      knot(-8, 12, 0, 1, 'finish'),
    ],
  },
  {
    id: 'palm-sprint',
    name: 'Palm Sprint',
    theme: 'coast',
    difficulty: 'Leicht',
    description:
      'Eine schnelle Küstenrunde mit weiten Panoramakurven, Palmenallee und einem tiefen Anflug auf die Marina.',
    start: [-18, -16, 0],
    deviations: {
      0: [
        [3, 'diagonalLeft'],
        [14, 'diagonalRight'],
      ],
    },

    knots: [
      knot(-18, 7, 30, 0, 'promenade', 'Marina'),
      knot(-8, 7, 18, 1, 'road'),
      knot(-8, 17, 30, 1, 'palm'),
      knot(11, 17, 30, 2, 'viaduct', 'Palmenallee'),
      knot(11, 7, 18, 2, 'road'),
      knot(19, 7, 18, 3, 'viaduct'),
      knot(19, -12, 30, 3, 'cliff', 'Klippenblick'),
      knot(6, -12, 30, 2, 'road'),
      knot(6, -1, 18, 1, 'palm'),
      knot(-5, -1, 18, 0, 'bridge'),
      knot(-5, -17, 30, 0, 'promenade', 'Yachthafen'),
      knot(-14, -17, 0, 0, 'finish'),
    ],
  },
  {
    id: 'tidal-viaduct',
    name: 'Tidal Viaduct',
    theme: 'coast',
    difficulty: 'Mittel',
    description:
      'Erst unter, dann über dieselbe Bucht: Zwei gestapelte Querungen verbinden Flutkanal, Hochbrücke und Hafenkai.',
    start: [-19, -17, 0],
    knots: [
      knot(-19, 0, 18, 0, 'promenade', 'Flutkanal'),
      knot(11, 0, 30, 0, 'palm'),
      knot(11, 16, 30, 2, 'bridge'),
      knot(-9, 16, 30, 5, 'viaduct', 'Hochbrücke'),
      knot(-9, -10, 18, 5, 'viaduct'),
      knot(18, -10, 30, 3, 'cliff', 'Lotsenstation'),
      knot(18, 9, 18, 3, 'road'),
      knot(0, 9, 18, 5, 'viaduct', 'Hafenkai'),
      knot(0, 3, 6, 4, 'bridge'),
      knot(6, 3, 0, 4, 'finish'),
    ],
  },
  {
    id: 'neon-switchback',
    name: 'Neon Switchback',
    theme: 'neon',
    difficulty: 'Schwer',
    description:
      'Marktgassen, Gegenkurven und die S-Kombination am Bahnhof. Durch die offene Liefergasse mit Takttor lässt sich der Marktblock abkürzen.',
    start: [-19, -17, 0],
    knots: [
      knot(-2, -17, 18, 0, 'boulevard', 'Marktviertel'),
      knot(-2, -9, 6, 0, 'alley'),
      knot(-12, -9, 18, 0, 'gallery'),
      knot(-12, -1, 6, 0, 'alley'),
      knot(12, -1, 30, 1, 'boulevard', 'Lichtschlucht'),
      knot(12, -13, 18, 1, 'gallery'),
      knot(19, -13, 18, 2, 'viaduct'),
      knot(19, 15, 30, 3, 'viaduct', 'Dachterrassen'),
      knot(7, 15, 18, 2, 'boulevard'),
      knot(7, 7, 6, 1, 'alley'),
      knot(-3, 7, 18, 1, 'road'),
      knot(-3, 17, 6, 0, 'gallery'),
      knot(-18, 17, 18, 0, 'gallery', 'Kopfbahnhof'),
      knot(-18, 4, 0, 0, 'finish'),
    ],
  },
  {
    id: 'midnight-express',
    name: 'Midnight Express',
    theme: 'neon',
    difficulty: 'Mittel',
    description:
      'Der Ringtunnel führt unter dem Bahnhofsviertel hindurch. Danach steigt die Expressway auf sechs Ebenen. Die Schlussbrücke überquert den Einstiegssektor.',
    start: [-21, -17, 0],
    deviations: {
      6: [
        [12, 'diagonalLeft'],
        [24, 'diagonalRight'],
      ],
    },

    knots: [
      knot(17, -17, 30, 0, 'express', 'Ringtunnel'),
      knot(17, 2, 30, 0, 'boulevard'),
      knot(2, 2, 30, 2, 'gallery', 'Lichtwerk'),
      knot(2, 18, 30, 4, 'viaduct'),
      knot(-18, 18, 30, 6, 'viaduct', 'Skyway'),
      knot(-18, -5, 30, 6, 'skyway'),
      knot(22, -5, 30, 4, 'skyway', 'Sendemast'),
      knot(22, 15, 30, 3, 'viaduct'),
      knot(9, 15, 0, 2, 'finish'),
    ],
  },
  {
    id: 'redrock-rally',
    name: 'Redrock Rally',
    theme: 'canyon',
    difficulty: 'Mittel',
    description:
      'Schotter, Brücken und zwei Kuppen mit freier Landefläche. Hinter der alten Mine wechselt der Untergrund erneut.',
    start: [-20, -18, 0],
    deviations: {
      0: [
        [8, 'essesLeft'],
        [12, 'essesRight'],
      ],
      6: [[6, 'essesRight']],
    },

    knots: [
      knot(-20, 6, 30, 1, 'rally', 'Steinbruch'),
      knot(-12, 6, 18, 1, 'bridge'),
      knot(-12, 17, 30, 2, 'rally'),
      knot(9, 17, 30, 4, 'jump', 'Tafelberg'),
      knot(9, 9, 18, 3, 'ridge'),
      knot(19, 9, 30, 3, 'gravel'),
      knot(19, -13, 30, 2, 'rally', 'Schotterpass'),
      knot(7, -13, 18, 1, 'gallery'),
      knot(7, -1, 18, 1, 'jump'),
      knot(-5, -1, 18, 0, 'gravel', 'Alte Mine'),
      knot(-5, -9, 18, 0, 'gallery'),
      knot(-12, -9, 6, 0, 'rally'),
      knot(-12, -19, 0, 0, 'finish'),
    ],
  },
  {
    id: 'summit-run',
    name: 'Summit Run',
    theme: 'canyon',
    difficulty: 'Schwer',
    description:
      'Eine Bergprüfung bis zur Sternwarte: sieben Höhenstufen, immer kürzere Serpentinen und eine letzte Gipfelgerade.',
    start: [-20, -20, 0],
    deviations: {
      4: [
        [5, 'essesRight'],
        [10, 'essesLeft'],
      ],
      12: [[4, 'essesRight']],
    },

    knots: [
      knot(16, -20, 30, 1, 'cliff', 'Basislager'),
      knot(16, -12, 18, 1, 'ridge'),
      knot(-14, -12, 30, 2, 'bridge', 'Adlerwand'),
      knot(-14, -4, 18, 3, 'ridge'),
      knot(12, -4, 30, 3, 'cliff'),
      knot(12, 2, 18, 4, 'ridge'),
      knot(-10, 2, 18, 5, 'rally', 'Serpentinen'),
      knot(-10, 8, 18, 5, 'ridge'),
      knot(8, 8, 18, 6, 'gallery'),
      knot(8, 13, 18, 6, 'bridge'),
      knot(-6, 13, 18, 7, 'ridge', 'Observatorium'),
      knot(-6, 20, 18, 7, 'ridge'),
      knot(17, 20, 0, 7, 'finish'),
    ],
  },
];

const directional = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const directions = (from, to) => {
  const dx = Math.sign(to.x - from.x),
    dz = Math.sign(to.z - from.z);
  const dir = directional.findIndex((v) => v[0] === dx && v[1] === dz);
  if (dir < 0) throw Error('Streckenachse ungültig.');
  return dir;
};
const margin = (radius) => (radius ? (radius - CELL / 2) / CELL : 0);
function pavement(style, step, count) {
  const f = step / count;
  switch (style) {
    case 'palm':
    case 'promenade':
      return f > 0.2 && f < 0.36 ? 'boost' : 'straight';
    case 'cliff':
      return step % 6 < 4 ? 'guardrail' : 'straight';
    case 'windbridge':
      return step === 4 || step === 15 ? 'fan' : 'bridge';
    case 'valve':
      if (step === Math.floor(count * 0.44)) return 'gate';
      return f > 0.68 && f < 0.90 ? 'gravel' : 'straight';
    case 'viaduct':
      return 'bridge';
    case 'skyway':
      return f > 0.17 && f < 0.27 ? 'boost' : 'bridge';
    case 'boulevard':
      return f > 0.13 && f < 0.24 ? 'boost' : 'straight';
    case 'alley':
      return 'straight';
    case 'gallery':
      return 'guardrail';
    case 'express':
      return f > 0.07 && f < 0.16 ? 'boost' : 'straight';
    case 'bridge':
      return f > 0.24 && f < 0.85 ? 'bridge' : 'straight';
    case 'ridge':
      return step % 7 < 4 ? 'guardrail' : 'straight';
    case 'rally':
      return f > 0.2 && f < 0.82 ? 'gravel' : 'straight';
    case 'gravel':
      return 'gravel';
    case 'jump':
      return step === Math.floor(count * 0.48)
        ? 'jumpSmall'
        : f > 0.48 && f < 0.8
          ? 'landing'
          : 'straight';
    case 'finish':
      return f > 0.24 && f < 0.5 ? 'boost' : 'straight';
    default:
      return 'straight';
  }
}

// Tile order follows the driving direction. Curves have exact quarter-circle
// centrelines and match adjacent 10-metre road mouths at both ends.
function build(layout) {
  const [sx, sz, initialHeight] = layout.start;
  const passage = COURSE_PASSAGES.find((site) => site.course === layout.id);
  const start = { x: sx, z: sz, radius: 0 };
  const track = {
    schema: 1,
    name: layout.name,
    theme: layout.theme,
    tiles: [],
  };
  const line = [],
    sectors = [];
  let level = initialHeight,
    order = 0,
    length = 0;
  function point(x, z) {
    const prev = line.at(-1);
    const delta = prev ? Math.hypot(x - prev[0], z - prev[1]) : 0;
    if (prev && delta < 0.01) return;
    length += delta;
    line.push([x, z]);
  }
  function tile(type, x, z, rot, extra = {}) {
    track.tiles.push({
      id: layout.id + '-' + track.tiles.length,
      type,
      x,
      z,
      h: level,
      rot,
      ...extra,
    });
  }
  for (const [index, dest] of layout.knots.entries()) {
    const source = layout.knots[index - 1] || start;
    const dir = directions(source, dest),
      [dx, dz] = directional[dir];
    const n = Math.abs(dest.x - source.x) + Math.abs(dest.z - source.z);
    const first = index ? margin(source.radius) + 1 : 0;
    const end = n - margin(dest.radius);
    const last = dest.radius ? end - 1 : end;
    const count = last - first + 1;
    const slopeStart = index
      ? Math.max(1, Math.floor(count * 0.16))
      : Math.max(3, Math.floor(count * 0.22));
    const slopeCount = Math.abs(dest.level - level),
      slopeSign = Math.sign(dest.level - level);
    let gateIndex = Math.max(index ? 1 : 3, Math.floor(count * 0.62));
    if (gateIndex >= slopeStart && gateIndex < slopeStart + slopeCount)
      gateIndex = slopeStart + slopeCount;
    if (slopeCount && slopeStart + slopeCount > count)
      throw Error('Zu wenig Platz für Steigung: ' + layout.id);
    const deviations = layout.deviations?.[index] ?? [];
    const containsDeviation = (j) =>
      deviations.some(
        ([at, type]) => j >= at && j < at + TILE_DEFS[type].length / CELL,
      );
    while (containsDeviation(gateIndex)) gateIndex++;
    if (dest.sector && gateIndex >= count)
      throw Error('Checkpoint in Kurve: ' + layout.id);
    let offsetCells = 0;
    for (let i = first; i <= last; i++) {
      const j = i - first,
        x = source.x + dx * i + dz * offsetCells,
        z = source.z + dz * i - dx * offsetCells;
      const deviation = deviations.find(([at]) => at === j);
      if (deviation) {
        const type = deviation[1],
          span = TILE_DEFS[type].length / CELL;
        if (
          j + span > count ||
          (slopeCount && j < slopeStart + slopeCount && j + span > slopeStart)
        )
          throw Error('Kurve überschneidet das Höhenprofil: ' + layout.id);
        tile(type, x, z, dir);
        const stations = offsetStations(type);
        for (const [lx, lz] of stations)
          point(x * CELL + dz * lx + dx * lz, z * CELL - dx * lx + dz * lz);
        offsetCells += Math.round(stations.at(-1)[0] / CELL);
        i += span - 1;
        continue;
      }
      const isStart = index === 0 && i === 0,
        isFinish = !dest.radius && i === last;
      let type = pavement(dest.surface, j, count);
      if (passage && passageIndex(passage, x, z, level, dir) >= 0) type = 'tunnel';
      if (j >= slopeStart && j < slopeStart + slopeCount)
        type = slopeSign > 0 ? 'up' : 'down';
      if (dest.sector && j === gateIndex) type = 'checkpoint';
      if (isStart) type = 'start';
      if (isFinish) type = 'finish';
      const extra = type === 'checkpoint' ? { order: ++order } : {};
      tile(type, x, z, dir, extra);
      // Sample the straight from its entry to its exit. Both directions and all
      // curves share the same station spacing for UI maps and course QA.
      for (let offset = -6; offset <= 6; offset += 2)
        point(x * CELL + dx * offset, z * CELL + dz * offset);
      if (type === 'checkpoint')
        sectors.push({
          name: dest.sector,
          x: x * CELL,
          z: z * CELL,
          y: level * LEVEL,
          distance: Math.round(length - 6),
        });
      if (type === 'up' || type === 'down') level += slopeSign;
    }
    if (offsetCells !== 0)
      throw Error('Seitlicher Streckenanschluss fehlt: ' + layout.id);
    if (level !== dest.level)
      throw Error('Höhenprofil ungültig: ' + layout.id + ' / ' + index);
    if (!dest.radius) continue;
    const out = directions(dest, layout.knots[index + 1]);
    const [ox, oz] = directional[out];
    const side = (out - dir + 4) % 4 === 1 ? 1 : -1;
    const r = dest.radius,
      trim = margin(r);
    const ax = dest.x - dx * trim,
      az = dest.z - dz * trim;
    const type =
      r === 6
        ? 'curve90'
        : (r === 30 ? 'grand' : 'sweep') + (side > 0 ? 'Left' : 'Right');
    tile(type, ax, az, r === 6 && side < 0 ? (dir + 1) % 4 : dir);
    const ex = ax * CELL - dx * 6,
      ez = az * CELL - dz * 6;
    const steps = Math.ceil((r * Math.PI) / 4);
    for (let s = 0; s <= steps; s++) {
      const a = ((s / steps) * Math.PI) / 2;
      point(
        ex + r * (dx * Math.sin(a) + ox * (1 - Math.cos(a))),
        ez + r * (dz * Math.sin(a) + oz * (1 - Math.cos(a))),
      );
    }
  }
  const shortcut =
    layout.id === 'neon-switchback' ? addMarketAlley(track, line) : null;
  const validation = validateTrack(track);
  if (!validation.ok) throw Error(layout.id + ': ' + validation.error);
  return { track, line, sectors, shortcut, length: Math.round(length - CELL) };
}
// The market route offers the main avenue or an open loading alley with
// a periodic shutter. Both emerge before the next mandatory checkpoint.
function addMarketAlley(track, line) {
  const split = track.tiles.find((t) => t.x === -2 && t.z === -9);
  const merge = track.tiles.find((t) => t.x === -2 && t.z === -1);
  split.type = 'cross';
  merge.type = 'cross';
  const styles = ['straight', 'straight', 'gate', 'up', 'straight', 'brake', 'straight'];
  let h = split.h;
  for (const [i, type] of styles.entries()) {
    track.tiles.push({
      id: 'neon-switchback-alley-' + i,
      type,
      x: -2,
      z: -8 + i,
      h,
      rot: 0,
    });
    if (type === 'up') h++;
  }
  const splitX = split.x * CELL,
    entryZ = split.z * CELL - 6,
    mergeZ = merge.z * CELL;
  const enter = line.findIndex(
    ([x, z]) => Math.abs(x - splitX) < 0.01 && Math.abs(z - entryZ) < 0.01,
  );
  const exit = line.findIndex(
    ([x, z]) => Math.abs(x - splitX - 6) < 0.01 && Math.abs(z - mergeZ) < 0.01,
  );
  const branch = [];
  for (let z = entryZ; z <= mergeZ - 6; z += 2) branch.push([splitX, z]);
  for (let i = 1; i <= 6; i++) {
    const a = (i * Math.PI) / 12;
    branch.push([splitX + 6 * (1 - Math.cos(a)), mergeZ - 6 + 6 * Math.sin(a)]);
  }
  if (enter < 0 || exit < enter || h !== merge.h)
    throw Error('Anschluss der Liefergasse ungültig.');
  return {
    name: 'Liefergasse',
    branch,
    line: [...line.slice(0, enter), ...branch, ...line.slice(exit + 1)],
  };
}
const catalog = new Map(layouts.map((layout) => [layout.id, build(layout)]));
export const COURSES = Object.freeze(
  layouts.map((layout) => {
    const { length, sectors } = catalog.get(layout.id);
    return Object.freeze({
      id: layout.id,
      name: layout.name,
      theme: layout.theme,
      difficulty: layout.difficulty,
      isNew: Boolean(layout.isNew),
      description: layout.description,
      length,
      checkpoints: sectors.length,
    });
  }),
);
export function getCourse(id) {
  const data = catalog.get(id);
  return data
    ? { ...data.track, tiles: data.track.tiles.map((tile) => ({ ...tile })) }
    : null;
}
export const makeCourse = getCourse;
export function getCourseLine(id, variant = 'main') {
  const data = catalog.get(id);
  const line = variant === 'shortcut' ? data?.shortcut?.line : data?.line;
  return line?.map((point) => [...point]) || [];
}
export function getCourseBranches(id) {
  const shortcut = catalog.get(id)?.shortcut;
  return shortcut ? [shortcut.branch.map((point) => [...point])] : [];
}
export function getCourseSectors(id) {
  return catalog.get(id)?.sectors.map((sector) => ({ ...sector })) || [];
}
