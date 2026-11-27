// Tile coordinates are cell centres. +Z is forward; rot=1 turns forward towards +X.
import { ROAD_WIDTH } from './road-shapes.js';

export const CELL = 12;
export const LEVEL = 3;
export const GRID_LIMIT = 24;
export const MAX_HEIGHT = 8;
export const THEMES = ['coast', 'neon', 'canyon'];
export const LIMITS = Object.freeze({ maxTiles: 500, maxMoving: 20 });
const gateIds = ['start', 'checkpoint', 'finish'];
const route = 'Strecken',
  grade = 'Höhenbau',
  fx = 'Effekte',
  obs = 'Hindernisse',
  gate = 'Tore';
const definitions = [
  ['straight', 'Gerade', route],
  ['long', 'Lange Gerade', route, { length: 24 }],
  ['narrow', 'Engstelle', route, { roadWidth: 6 }],
  ['wide', 'Breite Gerade', route, { roadWidth: 12 }],
  ['curve45', '45°-Kurve', route, { ports: ['S', 'NE'] }],
  ['curve90', '90°-Kurve', route, { ports: ['S', 'E'] }],
  [
    'sweepLeft',
    'Weite Linkskurve',
    route,
    { width: 24, length: 24, sideSpan: 1, ports: ['S', 'sweepLeft'] },
  ],
  [
    'sweepRight',
    'Weite Rechtskurve',
    route,
    { width: 24, length: 24, sideSpan: -1, ports: ['S', 'sweepRight'] },
  ],
  [
    'grandLeft',
    'Panorama-Linkskurve',
    route,
    { width: 36, length: 36, sideSpan: 2, ports: ['S', 'grandLeft'] },
  ],
  [
    'grandRight',
    'Panorama-Rechtskurve',
    route,
    { width: 36, length: 36, sideSpan: -2, ports: ['S', 'grandRight'] },
  ],
  [
    'diagonalLeft',
    'Diagonale links',
    route,
    { width: 60, length: 72, sideSpan: 4, ports: ['S', 'diagonalLeft'] },
  ],
  [
    'diagonalRight',
    'Diagonale rechts',
    route,
    { width: 60, length: 72, sideSpan: -4, ports: ['S', 'diagonalRight'] },
  ],
  [
    'essesLeft',
    'S-Schikane links',
    route,
    { width: 24, length: 48, sideSpan: 1 },
  ],
  [
    'essesRight',
    'S-Schikane rechts',
    route,
    { width: 24, length: 48, sideSpan: -1 },
  ],
  ['uturn', 'Haarnadel', route, { ports: ['SW-in', 'SE-in'] }],
  ['cross', 'Kreuzung', route, { ports: ['N', 'S', 'E', 'W'] }],
  ['fork', 'Abzweigung', route, { ports: ['S', 'N', 'E'] }],
  ['merge', 'Zusammenführung', route, { ports: ['N', 'S', 'W'] }],
  ['up', 'Steigung', grade, { heightDelta: 3 }],
  ['down', 'Gefälle', grade, { heightDelta: -3 }],
  ['crest', 'Kuppe', grade, { heightDelta: 3 }],
  ['dip', 'Wanne', grade, { heightDelta: 3 }],
  ['jumpSmall', 'Kleine Schanze', grade, { heightDelta: 1.5 }],
  ['jumpLarge', 'Grosse Schanze', grade, { heightDelta: 3 }],
  ['landing', 'Landefläche', grade],
  ['bridge', 'Brücke', grade],
  ['tunnel', 'Tunnel', grade, { ceiling: 4.3 }],
  [
    'platform',
    'Plattform',
    grade,
    { roadWidth: 12, ports: ['N', 'S', 'E', 'W'] },
  ],
  ['guardrail', 'Leitplanken', route],
  ['start', 'Start', gate],
  ['checkpoint', 'Checkpoint', gate],
  ['finish', 'Ziel', gate],
  ['boost', 'Turbo', fx],
  ['brake', 'Bremsfeld', fx],
  ['ice', 'Eis', fx],
  ['gravel', 'Schotter', fx],
  ['conveyor', 'Förderband', fx],
  ['spinner', 'Drehbalken', obs, { moving: true }],
  ['hammer', 'Pendelhammer', obs, { moving: true, ceiling: 5.4 }],
  ['wall', 'Schiebewand', obs, { moving: true }],
  ['gate', 'Takttor', obs, { moving: true, ceiling: 4.6 }],
  ['bollards', 'Warnpoller', obs, { moving: true }],
  ['fan', 'Seitenwind', obs, { moving: true }],
  ['bumper', 'Federbumper', obs],
  ['trapdoor', 'Fallplatte', obs, { moving: true }],
  ['jumpPad', 'Sprungpad', obs],
  ['hazard', 'Sperrzone', obs, { moving: true }],
];
const portPositions = {
  S: [0, -6],
  N: [0, 6],
  E: [6, 0],
  W: [-6, 0],
  NE: [6, 6],
  diagonalLeft: [48, 66],
  diagonalRight: [-48, 66],
  sweepLeft: [18, 12],
  sweepRight: [-18, 12],
  grandLeft: [30, 24],
  grandRight: [-30, 24],
  'SW-in': [-3, -6],
  'SE-in': [3, -6],
};
export const TILE_DEFS = Object.freeze(
  Object.fromEntries(
    definitions.map(([id, name, category, options = {}]) => {
      const { ports = ['S', 'N'], ...props } = options;
      const length = props.length ?? 12,
        rise = props.heightDelta ?? 0;
      const connectors = ports.map((port) => {
        const [x, z] = portPositions[port];
        return Object.freeze({
          x,
          y: z > 0 ? rise : 0,
          z: port === 'N' ? z + length - 12 : z,
          port,
        });
      });
      return [
        id,
        Object.freeze({
          id,
          name,
          category,
          cost: 1,
          width: 12,
          length,
          roadWidth: ROAD_WIDTH,
          heightDelta: 0,
          moving: false,
          model: id,
          collider: id,
          settings: [],
          roundAllowed: !gateIds.includes(id),
          ...props,
          connectors,
        }),
      ];
    }),
  ),
);

const copy = (value) => JSON.parse(JSON.stringify(value));
const fail = (error) => ({ ok: false, error });
const isInt = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const validId = (id) =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
export const isTileType = (id) =>
  typeof id === 'string' && Object.hasOwn(TILE_DEFS, id);
const direction = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
export function tileBounds(tile) {
  const def = TILE_DEFS[tile.type],
    [dx, dz] = direction[tile.rot];
  const endOffset = def.length - CELL;
  const sideOffset = (def.sideSpan || 0) * CELL;
  const spanX = dx * endOffset + dz * sideOffset;
  const spanZ = dz * endOffset - dx * sideOffset;
  const x = tile.x * CELL,
    z = tile.z * CELL,
    y = tile.h * LEVEL;
  // Full-cell reservations include moving geometry and the complete effect volume.
  return {
    id: tile.id,
    minX: Math.min(x, x + spanX) - 6,
    maxX: Math.max(x, x + spanX) + 6,
    minZ: Math.min(z, z + spanZ) - 6,
    maxZ: Math.max(z, z + spanZ) + 6,
    minY:
      y +
      Math.min(0, def.heightDelta) -
      (tile.type === 'trapdoor' ? 4.35 : 0.25),
    maxY: y + Math.max(0, def.heightDelta) + (def.ceiling ?? 2.15),
  };
}
const overlap = (a, b) =>
  a.minX < b.maxX &&
  b.minX < a.maxX &&
  a.minZ < b.maxZ &&
  b.minZ < a.maxZ &&
  a.minY < b.maxY &&
  b.minY < a.maxY;
export const protectionZones = (track) =>
  track.tiles
    .filter((t) => gateIds.includes(t.type))
    .map((t) => {
      const box = tileBounds(t);
      return { ...box, maxY: box.maxY + 1.3 };
    });
const defaultLimits = (o) => ({
  maxTiles: isInt(o?.maxTiles, 1, 2000) ? o.maxTiles : LIMITS.maxTiles,
  maxMoving: isInt(o?.maxMoving, 0, 200) ? o.maxMoving : LIMITS.maxMoving,
});
function checkTile(t) {
  if (!t || !validId(t.id) || !isTileType(t.type))
    return 'Unbekanntes Teil oder ungültige Objekt-ID.';
  if (
    !isInt(t.x, -GRID_LIMIT, GRID_LIMIT) ||
    !isInt(t.z, -GRID_LIMIT, GRID_LIMIT) ||
    !isInt(t.h, 0, MAX_HEIGHT) ||
    !isInt(t.rot, 0, 3)
  )
    return 'Position, Höhe oder Drehung ausserhalb des Baufelds.';
  if (t.type === 'checkpoint' && !isInt(t.order, 1, 100))
    return 'Checkpoints brauchen eine Reihenfolge zwischen 1 und 100.';
  const b = tileBounds(t),
    boundary = (GRID_LIMIT + 0.5) * CELL;
  if (
    t.h * LEVEL + TILE_DEFS[t.type].heightDelta < 0 ||
    Math.max(-b.minX, b.maxX, -b.minZ, b.maxZ) > boundary
  )
    return 'Teil ragt über die Baufläche hinaus.';
  return '';
}
export function validateTrack(track, options = {}) {
  const limits = defaultLimits(options);
  if (
    !track ||
    track.schema !== 1 ||
    typeof track.name !== 'string' ||
    !track.name.trim() ||
    track.name.length > 80 ||
    !THEMES.includes(track.theme) ||
    !Array.isArray(track.tiles)
  )
    return fail('Streckendatei oder Version ungültig.');
  if (
    Object.keys(track).some(
      (k) => !['schema', 'name', 'theme', 'tiles'].includes(k),
    )
  )
    return fail('Unbekanntes Feld in der Streckendatei.');
  if (track.tiles.length > limits.maxTiles)
    return fail('Technisches Streckenlimit erreicht.');
  const ids = new Set(),
    orders = new Set(),
    occupied = new Map();
  let moving = 0,
    start = 0,
    finish = 0;
  for (const tile of track.tiles) {
    const error = checkTile(tile);
    if (error) return fail(error);
    if (
      Object.keys(tile).some(
        (k) => !['id', 'type', 'x', 'z', 'h', 'rot', 'order'].includes(k),
      )
    )
      return fail('Unbekanntes Objektfeld.');
    if (ids.has(tile.id)) return fail('Doppelte Objekt-ID.');
    ids.add(tile.id);
    if (tile.type === 'start' && ++start > 1)
      return fail('Es ist nur ein Start erlaubt.');
    if (tile.type === 'finish' && ++finish > 1)
      return fail('Es ist nur ein Ziel erlaubt.');
    if (tile.type === 'checkpoint') {
      if (orders.has(tile.order))
        return fail('Checkpoint-Nummer bereits vergeben.');
      orders.add(tile.order);
    } else if (tile.order !== undefined)
      return fail('Nur Checkpoints haben eine Reihenfolge.');
    if (TILE_DEFS[tile.type].moving && ++moving > limits.maxMoving)
      return fail('Limit für bewegliche Hindernisse erreicht.');
    const box = tileBounds(tile);
    if (gateIds.includes(tile.type)) box.maxY += 1.3;
    for (let x = (box.minX + 6) / 12; x <= (box.maxX - 6) / 12; x++) {
      for (let z = (box.minZ + 6) / 12; z <= (box.maxZ - 6) / 12; z++) {
        const key = x + ',' + z,
          column = occupied.get(key) ?? [];
        if (column.some((other) => overlap(box, other)))
          return fail(
            'Belegt oder geschützt: Collider und Fahrraum überlappen.',
          );
        column.push(box);
        occupied.set(key, column);
      }
    }
  }
  if (options.playable !== false) {
    if (!start || !finish || !orders.size)
      return fail('Start, Ziel und mindestens ein Checkpoint erforderlich.');
    for (let i = 1; i <= orders.size; i++)
      if (!orders.has(i))
        return fail('Checkpoints müssen fortlaufend ab 1 nummeriert sein.');
  }
  return { ok: true };
}
export function makeTrack(theme = 'coast') {
  if (!THEMES.includes(theme)) theme = 'coast';
  const tiles = Array.from({ length: 8 }, (_, z) => ({
    id: 'base-' + z,
    type:
      z === 0
        ? 'start'
        : z === 7
          ? 'finish'
          : z === 4
            ? 'checkpoint'
            : z === 1
              ? 'cross'
              : z === 6
                ? 'cross'
                : 'straight',
    x: 0,
    z,
    h: 0,
    rot: 0,
    ...(z === 4 ? { order: 1 } : {}),
  }));
  return {
    schema: 1,
    name: { coast: 'Palm Coast', neon: 'Neon Circuit', canyon: 'Canyon Run' }[
      theme
    ],
    theme,
    tiles,
  };
}
// Codes are an injective canonical encoding of geometry, independent of names and server-assigned ids.
export function versionOf(track) {
  const rows = track.tiles
    .map((t) => [t.type, t.x, t.z, t.h, t.rot, t.order ?? 0].join(','))
    .sort();
  return ['br1', track.theme, ...rows].join('|');
}
function newId(existing) {
  let i = existing.size + 1;
  while (existing.has('e' + i)) i++;
  const id = 'e' + i;
  existing.add(id);
  return id;
}
export function editTrack(track, op, options = {}) {
  if (!op || typeof op !== 'object') return fail('Ungültiger Bauwunsch.');
  const tiles = track.tiles.map((t) => ({ ...t })),
    occupied = new Set(tiles.map((t) => t.id));
  const idFactory = options.idFactory ?? (() => newId(occupied));
  let ids = [],
    changed = [],
    removed = [];
  if (op.kind === 'place') {
    const source = op.tiles ?? [op.tile];
    if (
      !Array.isArray(source) ||
      !source.length ||
      source.length > defaultLimits(options).maxTiles ||
      source.some((t) => !t || typeof t !== 'object')
    )
      return fail('Ungültige Auswahl.');
    let nextOrder =
      Math.max(
        0,
        ...tiles.filter((t) => t.type === 'checkpoint').map((t) => t.order),
      ) + 1;
    for (const spec of source) {
      const { type, x, z, h = 0, rot = 0 } = spec;
      if (
        Object.keys(spec).some(
          (k) => !['id', 'type', 'x', 'z', 'h', 'rot', 'order'].includes(k),
        )
      )
        return fail('Unzulässige Bauteileinstellung.');
      const t = { id: idFactory(), type, x, z, h, rot };
      if (type === 'checkpoint') t.order = spec.order ?? nextOrder++;
      tiles.push(t);
      ids.push(t.id);
      changed.push(t);
    }
  } else {
    ids = op.ids ?? [op.id];
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > tiles.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !validId(id))
    )
      return fail('Ungültige Auswahl.');
    const wanted = new Set(ids);
    const selection = tiles.filter((t) => wanted.has(t.id));
    if (selection.length !== ids.length)
      return fail('Teil wurde bereits entfernt.');
    if (op.kind === 'remove') {
      removed = selection;
    } else if (['move', 'rotate', 'duplicate'].includes(op.kind)) {
      if (op.turns !== undefined && ![-1, 1].includes(op.turns))
        return fail('Ungültige Drehung.');
      const dx = op.dx ?? (op.kind === 'duplicate' ? 1 : 0),
        dz = op.dz ?? 0,
        dh = op.dh ?? 0;
      if (![dx, dz, dh].every(Number.isSafeInteger))
        return fail('Ungültige Verschiebung.');
      if (selection.length > 1 && ['x', 'z', 'h'].some((k) => k in op))
        return fail('Mehrfachauswahl benötigt relative Verschiebung.');
      for (const original of selection) {
        const tile =
          op.kind === 'duplicate' ? { ...original, id: idFactory() } : original;
        tile.x = op.x ?? tile.x + dx;
        tile.z = op.z ?? tile.z + dz;
        tile.h = op.h ?? tile.h + dh;
        tile.rot =
          op.rot ??
          (op.kind === 'rotate'
            ? (tile.rot + (op.turns ?? 1) + 4) % 4
            : tile.rot);
        if (op.kind === 'duplicate') {
          if (tile.type === 'checkpoint')
            tile.order =
              Math.max(
                0,
                ...tiles
                  .filter((t) => t.type === 'checkpoint')
                  .map((t) => t.order),
              ) + 1;
          tiles.push(tile);
        }
        changed.push(tile);
      }
      ids = changed.map((t) => t.id);
    } else return fail('Unbekannte Bauoperation.');
  }
  const removedIds = new Set(removed.map((t) => t.id));
  const next = { ...track, tiles: tiles.filter((t) => !removedIds.has(t.id)) };
  if (removed.some((t) => t.type === 'checkpoint')) {
    next.tiles
      .filter((t) => t.type === 'checkpoint')
      .sort((a, b) => a.order - b.order)
      .forEach((t, i) => {
        t.order = i + 1;
      });
  }
  const check = validateTrack(next, { ...options, playable: false });
  if (!check.ok) return check;
  return { ok: true, track: next, ids, id: ids[0] };
}
export const cloneTrack = copy;
