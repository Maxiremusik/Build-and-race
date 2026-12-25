import { tr } from '../i18n.js';
import * as T from 'three';
import {
  courseRoadPatches,
  obstaclePose,
  CELL,
  LEVEL,
} from '../../shared/physics.js';
import { ROAD_WIDTH } from '../../shared/road-shapes.js';
import { TILE_DEFS, protectionZones, tileBounds } from '../../shared/tiles.js';
import { roadMaterial } from './road-material.js';
import { Batch, randomSource } from './primitives.js';
import { WORLDS } from './scenery.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const white = '#e8e5d6',
  black = '#30343b';
const surfacePaint = {
  ice: '#a9dae0',
  gravel: '#a78a6c',
  boost: '#344f57',
  brake: '#643e40',
  conveyor: '#526066',
};
const surfaceRoughness = {
  ice: 0.17, gravel: 1, boost: 0.42, brake: 0.85, conveyor: 0.58,
};
const lerpPoint = (a, b, t, dy = 0) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t + dy,
  a[2] + (b[2] - a[2]) * t,
];
const top = (a, y) => [a[0], a[1] + y, a[2]];
function toWorld(t, v) {
  const c = [1, 0, -1, 0][t.rot],
    s = [0, 1, 0, -1][t.rot];
  return [
    t.x * CELL + c * v[0] + s * v[2],
    t.h * LEVEL + v[1],
    t.z * CELL + c * v[2] - s * v[0],
  ];
}
// Positions within a cross-section are measured in metres. Kerbs and painted
// lines meet at the same coordinates on straights, bends and tapered roads.
function stripeQuad(draw, a, b, c, d, low, high, dy, origin = 0, farHeight = dy) {
  const startWidth = Math.hypot(d[0] - a[0], d[2] - a[2]);
  const endWidth = Math.hypot(c[0] - b[0], c[2] - b[2]);
  if (startWidth < 0.001 || endWidth < 0.001) return;
  draw([
    lerpPoint(a, d, origin + low / startWidth, dy),
    lerpPoint(b, c, origin + low / endWidth, dy),
    lerpPoint(b, c, origin + high / endWidth, farHeight),
    lerpPoint(a, d, origin + high / startWidth, farHeight),
  ]);
}
function textMat(p, label) {
  const key = 'arch-' + label;
  if (!p.materials.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#202932';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#f8f3e6';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 35);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3; j++) {
        if ((i + j) % 2 === 0) {
          ctx.fillRect(10 + i * 13, 12 + j * 13, 13, 13);
          ctx.fillRect(439 + i * 13, 12 + j * 13, 13, 13);
        }
      }
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    p.textures.set(key, texture);
    p.materials.set(
      key,
      new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide }),
    );
  }
  return p.materials.get(key);
}
export function buildCourse(p, tiles, theme, { preview, valid = true, neighbours = tiles, official = false } = {}) {
  const roadPatches = courseRoadPatches(neighbours);
  const t = WORLDS[theme] ?? WORLDS.coast,
    group = new T.Group(),
    batch = new Batch(p);
  const positions = [],
    colors = [],
    finishes = [],
    markings = [],
    pavement = [],
    uvs = [],
    triangleIds = [],
    obstacles = [],
    staticOccluders = [];
  const cachedColors = new Map();
  function quad(tile, coords, hex, roughness = 0.9, wear = false, glow = 0, bed = 0, paint) {
    if (!cachedColors.has(hex)) cachedColors.set(hex, new T.Color(hex));
    const c = cachedColors.get(hex),
      corners = coords.map((v) => toWorld(tile, v));
    const roughnessByte = Math.round(roughness * 255);
    const glowByte = Math.round(glow * 255);
    for (const index of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[index]);
      uvs.push(corners[index][0] * 0.22, corners[index][2] * 0.22);
      colors.push(c.r, c.g, c.b);
      if (official) pavement.push(bed);
      if (!preview) finishes.push(roughnessByte, wear && index >= 2 ? 255 : 0, glowByte,
        tile.type === 'tunnel' ? 0 : 255);
      if (!preview) {
        // Signed lateral position, half-width and distance along the tile.
        // Walls and junctions have no lines. Kerbs use x for their palette.
        if (!paint) markings.push(0, 0, 0);
        else {
          const far = index === 1 || index === 2;
          const half = far ? paint.end : paint.start;
          markings.push(paint.bend ? 1 : index < 2 ? -half : half, half, paint.at + (far ? paint.length : 0));
        }
      }
    }
    triangleIds.push(tile.id, tile.id);
  }
  const kerbPaint =
    theme === 'neon' ? '#54dfed' : theme === 'canyon' ? '#c14e2f' : '#e65a3d';
  for (const tile of tiles) {
    const def = TILE_DEFS[tile.type];
    if (!def) continue;
    const yaw = (tile.rot * Math.PI) / 2;
    const local = (
      shape,
      color,
      x,
      y,
      z,
      w,
      h,
      d,
      rotation = 0,
      kind = 'paint',
    ) => {
      const [xx, yy, zz] = toWorld(tile, [x, y, z]);
      batch.add(shape, color, xx, yy, zz, w, h, d, 0, yaw + rotation, 0, kind);
    };
    const add = (q, c, roughness, wear, glow) => quad(tile, q, c, roughness, wear, glow),
      patch = roadPatches(tile);
    let distance = 0;
    const bend = /^(?:curve|sweep|grand|uturn|esses|diagonal)/.test(tile.type);
    const hasJunction = ['cross', 'fork', 'merge', 'platform'].includes(
      tile.type,
    );
    const surface = surfacePaint[tile.type] ?? t.road;
    const roughness = surfaceRoughness[tile.type] ?? (theme === 'neon' ? 0.60 : 0.86);
    patch.forEach(({ points }, i) => {
      const [a, b, c, d] = points;
      const bed = tile.type === 'gravel' ? 2 : surfacePaint[tile.type] ? 0 : 1;
      const length =
        Math.hypot(b[2] + c[2] - a[2] - d[2], b[0] + c[0] - a[0] - d[0]) * 0.5;
      const paint = !hasJunction && length > .01 && {
        start: .5 * Math.hypot(d[0] - a[0], d[2] - a[2]),
        end: .5 * Math.hypot(c[0] - b[0], c[2] - b[2]),
        at: distance, length,
      };
      quad(tile, points, surface, roughness, !hasJunction && !surfacePaint[tile.type], 0, bed, paint);
      const under = '#39424b',
        depth = -0.38;
      add([a, b, top(b, depth), top(a, depth)], under);
      add([c, d, top(d, depth), top(c, depth)], under);
      if (i === 0) add([a, d, top(d, depth), top(a, depth)], under);
      if (i === patch.length - 1)
        add([b, c, top(c, depth), top(b, depth)], under);
      if (paint) {
        // Interpolate markings on the same sloped triangles as the drivable ribbon.
        const intervals = Math.max(1, Math.ceil(length / 1.6));
        for (let j = 0; j < intervals; j++) {
          const aa = lerpPoint(a, b, j / intervals),
            bb = lerpPoint(a, b, (j + 1) / intervals);
          const dd = lerpPoint(d, c, j / intervals),
            cc = lerpPoint(d, c, (j + 1) / intervals);
          const curb =
            Math.floor((distance + (length * (j + 0.5)) / intervals) / 1.4) %
              2 ===
            0
              ? bend
                ? kerbPaint
                : t.trim
              : bend
                ? '#fff3d8'
                : t.edge;
          const rise = bend ? 0.048 : 0.012;
          const strip = { start: 0, end: 0, bend, at: distance + length * j / intervals, length: length / intervals };
          const edge = (q) => quad(tile, q, curb, 0.68, false, theme === 'neon' ? 0.16 : 0.04, 0, strip);
          stripeQuad(edge, aa, bb, cc, dd, 0, 0.46, rise);
          stripeQuad(edge, aa, bb, cc, dd, -0.46, 0, rise, 1);
          if (bend) {
            stripeQuad(edge, aa, bb, cc, dd, 0.46, 0.54, rise, 0, 0.012);
            stripeQuad(edge, aa, bb, cc, dd, -0.54, -0.46, 0.012, 1, rise);
          }
        }
        // The translucent editor preview uses a basic material. In the race
        // the road shader filters both lines directly on the road surface.
        if (!preview) {
          distance += length;
          return;
        }
        const edgeLine = (q) => add(q, t.edge, 0.55, false, 0.19);
        stripeQuad(edgeLine, a, b, c, d, 0.66, 0.78, 0.015);
        stripeQuad(edgeLine, a, b, c, d, -0.78, -0.66, 0.015, 1);
        for (
          let start = Math.floor(distance / 7) * 7;
          start < distance + length;
          start += 7
        ) {
          const from = Math.max(0, (start - distance) / length),
            to = Math.min(1, (start + 2.65 - distance) / length);
          if (to <= from) continue;
          stripeQuad(
            (q) => add(q, t.stripe, 0.58, false, 0.10),
            lerpPoint(a, b, from),
            lerpPoint(a, b, to),
            lerpPoint(d, c, to),
            lerpPoint(d, c, from),
            -0.06,
            0.06,
            0.02,
            0.5,
          );
        }
        distance += length;
      }
    });
    if (preview) continue;
    if (theme === 'neon') streetLamp(p, tile, tiles, local, toWorld, '#d6e6ff');
    else if (p.stack?.key === 'tidal-viaduct') streetLamp(p, tile, tiles, local, toWorld, '#ffc98a');
    const arch = ['start', 'finish', 'checkpoint'].includes(tile.type);
    if (arch) {
      const accent = tile.type === 'checkpoint' ? '#81d3cb' : t.stripe;
      for (const s of [-1, 1]) {
        local('box', black, s * 5.1, 1.46, 0, 0.3, 2.92, 0.45);
        local('box', accent, s * 5.09, 2.1, -0.01, 0.31, 1.18, 0.47);
        local('box', t.edge, s * 5.1, 0.28, 0, 0.68, 0.56, 0.78);
      }
      local('box', black, 0, 3.12, 0, 10.5, 0.61, 0.48);
      local('box', accent, 0, 3.48, 0, 10.5, 0.11, 0.48);
      for (const side of [-1, 1]) {
        for (const x of [3.15, 3.72, 4.29]) {
          local('box', accent, side * x, 3.12, 0, 0.38, 0.10, 0.50, 0, 'unlit');
        }
      }
      const label =
        tile.type === 'start'
          ? 'START'
          : tile.type === 'finish'
            ? tr('Ziel').toUpperCase()
            : 'CP ' + String(tile.order ?? 1).padStart(2, '0');
      for (const side of [-1, 1]) {
        const sign = new T.Mesh(p.geometry('plane'), textMat(p, label));
        const [xx, yy, zz] = toWorld(tile, [0, 3.12, 0.247 * side]);
        sign.position.set(xx, yy, zz);
        sign.rotation.order = 'YXZ';
        sign.rotation.y = yaw + (side === -1 ? Math.PI : 0);
        sign.rotation.x = Math.PI / 2;
        sign.scale.set(5.3, 1, 0.57);
        group.add(sign);
      }
      if (tile.type === 'finish') {
        for (let i = 0; i < 18; i++)
          for (let j = 0; j < 2; j++)
            local('plane', (i + j) % 2 === 0 ? white : black,
              (i - 8.5) * 0.5, 0.035, (j - 0.5) * 0.5, 0.5, 1, 0.5);
      } else if (tile.type === 'start') {
        // Eight open grid boxes, centred on the two columns of starting slots.
        for (const x of [-1.6, 1.6])
          for (let row = 0; row < 4; row++) {
            const nose = 5.2 - row * 2.7;
            local('plane', white, x, 0.035, nose, 2.14, 1, 0.12);
            for (const side of [-1, 1])
              local('plane', white, x + side, 0.035, nose - 0.34, 0.14, 1, 0.56);
          }
      } else {
        for (const z of [-0.22, 0.22])
          local('plane', accent, 0, 0.035, z, 8.3, 1, 0.12, 0, 'unlit');
      }
    }
    if (
      tile.h === 0 &&
      !['jumpSmall', 'jumpLarge', 'down', 'trapdoor'].includes(tile.type)
    ) {
      const deckBottom =
        theme === 'neon' ? -34 : theme === 'canyon' ? -16 : -12;
      for (const x of [-3.6, 3.6])
        local(
          'pole',
          '#717e7c',
          x,
          (deckBottom - 0.42) / 2,
          -4,
          0.68,
          -deckBottom - 0.42,
          0.68,
        );
      local('box', '#687674', 0, -0.58, -4, 8.8, 0.55, 0.9);
    }
    if (
      [
        'jumpSmall',
        'jumpLarge',
        'boost',
        'brake',
        'conveyor',
        'jumpPad',
        'fan',
      ].includes(tile.type)
    ) {
      const fxColor =
        tile.type === 'brake'
          ? '#f2aa85'
          : tile.type.startsWith('jump')
            ? '#ffd66c'
            : '#83e5db';
      for (const z of [-3, 0, 3]) {
        const points = patch.find(
          ({ points: [a, b] }) => a[2] <= z && b[2] >= z,
        )?.points;
        // Paint lies on flat strips. On curved ramps it needs some headroom.
        const ramp = tile.type.startsWith('jump') || tile.type === 'fan';
        let y = ramp ? 0.13 : 0.03;
        if (points)
          y += lerpPoint(
            points[0],
            points[1],
            (z - points[0][2]) / (points[1][2] - points[0][2] || 1),
          )[1];
        // Chevron lies on the sampled ramp surface.
        const right = tile.type === 'fan' ? Math.PI / 2 : 0,
          reverse = tile.type === 'brake' ? Math.PI : 0,
          angle = right + reverse;
        for (const side of [-1, 1]) {
          local(
            'plane',
            fxColor,
            Math.cos(angle) * side * 0.85,
            y,
            z - Math.sin(angle) * side * 0.85,
            0.46,
            1,
            2.34,
            angle - side * 1.14,
            ramp ? 'unlit' : 'litDecal',
          );
        }
      }
    }
    if (tile.type === 'gravel') {
      const rng = randomSource(2161);
      for (let i = 0; i < 68; i++)
        local(
          'plane',
          i % 2 ? '#bb9f80' : '#8f7967',
          (rng() - 0.5) * 8.9,
          0.035,
          (rng() - 0.5) * 11,
          0.12 + rng() * 0.15,
          1,
          0.12,
          rng() * 3,
        );
    }
    const parts = obstaclePose(tile);
    if (tile.type === 'bridge' || tile.type === 'guardrail' || tile.type === 'tunnel') {
      // The physics shapes on these tiles are stationary and grid-aligned.
      // Batch the visible panels and precompute the camera clearance boxes.
      const boxes = [];
      for (const part of parts) {
        const finish = part.kind === 'rail' ? 'rail' : 'concrete';
        // Rails fill the collision box exactly. Their beam faces the road.
        const shape = part.kind !== 'rail' ? 'box' : tile.type === 'bridge' ? 'bridgeRail' : theme === 'neon' ? 'barrier' : 'rail';
        local(shape, shape === 'barrier' ? '#9aa3a8' : baseColors[part.kind], part.x, part.y, part.z, part.w, part.h, part.d,
          part.x < 0 ? Math.PI : 0, shape === 'barrier' ? 'concrete' : finish);
        if (shape === 'bridgeRail') {
          // Posts stand on the deck edge, below the solid part of the rail.
          for (let z = -5; z < 6; z += 2) local('box', '#8d969c', part.x, .2, z, .09, .68, .11, 0, 'rail');
        }
        const center = V(...toWorld(tile, [part.x, part.y, part.z]));
        const size = tile.rot % 2 ? V(part.d, part.h, part.w) : V(part.w, part.h, part.d);
        const box = new T.Box3().setFromCenterAndSize(center, size);
        boxes.push(box);
        if (official && part.kind === 'tunnelRoof') {
          // The station and rock portals continue above the thin roof. Include
          // that overbuild in the camera test at either exit, even on a seek.
          const portal = box.clone();
          portal.min.y = box.max.y;
          portal.max.y += 12;
          boxes.push(portal);
        }
      }
      staticOccluders.push({ tile, boxes });
      if (tile.type === 'tunnel') {
        // Recessed lamps preserve the full four metres of vertical clearance.
        // The strip next to the kerb already comes from dressPassage.
        const metro = theme === 'neon', lamp = metro ? '#a1f8ff' : '#ffcd81';
        for (const side of [-1, 1]) {
          const x = side * (ROAD_WIDTH / 2 + .04);
          local('box', lamp, x, 3.56, 0, .05, .18, 7.9, 0, 'unlit');
          if (metro) local('box', '#65b3ff', x, 2.03, -5, .05, 3.94, .23, 0, 'unlit');
        }
        if (metro) local('plane', '#65b3ff', 0, 4, -5, ROAD_WIDTH + .04, 1, .23, 0, 'litDecal');
      }
    } else if (parts.length) {
      const frame = new T.Group();
      frame.position.set(tile.x * CELL, tile.h * LEVEL, tile.z * CELL);
      frame.rotation.y = yaw;
      group.add(frame);
      const meshes = parts.map((part) => {
        const mesh = new T.Mesh(
          p.geometry(part.shape === 'cylinder' ? 'disc' : 'box'),
          p.mat(black),
        );
        frame.add(mesh);
        if (
          ['wall', 'spinner', 'gate', 'bollards', 'bumper'].includes(part.kind)
        ) {
          const detail = new T.Mesh(
            p.geometry(part.shape === 'cylinder' ? 'disc' : 'box'),
            p.mat('#f6dfaa'),
          );
          detail.scale.set(1.01, 0.15, 1.01);
          detail.position.y = 0.18;
          mesh.add(detail);
        }
        return mesh;
      });
      obstacles.push({ tile, meshes });
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  if (official) geo.setAttribute('pavement', new T.Uint8BufferAttribute(pavement, 1));
  if (!preview) {
    geo.setAttribute('roadFinish', new T.Uint8BufferAttribute(finishes, 4, true));
    geo.setAttribute('marking', new T.Float32BufferAttribute(markings, 3));
  }
  geo.computeVertexNormals();
  if (positions.length) geo.computeBoundingSphere();
  const material = preview
    ? new T.MeshBasicMaterial({
        color: valid ? '#68f4ca' : '#ff544e',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      })
    : roadMaterial(p, official, t, kerbPaint);
  const mesh = new T.Mesh(geo, material);
  mesh.userData.ownsGeo = true;
  mesh.userData.ownsMat = true;
  if (preview) mesh.renderOrder = 18;
  group.add(mesh, batch.build());
  return { group, surface: mesh, triangleIds, obstacles, staticOccluders };
}
// Slim masts keep every city street readable at night, on built-in and on own
// courses. They stand behind the kerb and stay away from decks above them.
const lampTiles = new Set(['straight', 'guardrail', 'boost', 'bridge', 'narrow', 'oil']);
const lampLight = new T.Color();
function streetLamp(p, tile, tiles, local, toWorld, color) {
  if (!lampTiles.has(tile.type) || (tile.x + tile.z + 64) % 2) return;
  if (tiles.some(other => other !== tile && other.h > tile.h && other.h < tile.h + 5 &&
    Math.abs(other.x - tile.x) < 2 && Math.abs(other.z - tile.z) < 2)) return;
  const side = tile.x + tile.z & 2 ? 1 : -1, x = side * (ROAD_WIDTH / 2 + .82);
  local('pole', '#3b4350', x, 3.05, 0, .15, 7.1, .15, 0, 'metal');
  local('box', '#3b4350', x - side * 1.15, 6.55, 0, 2.5, .10, .16, 0, 'metal');
  local('box', '#2c323d', x - side * 2.1, 6.50, 0, 1.5, .12, .34, 0, 'metal');
  local('box', color, x - side * 2.1, 6.425, 0, 1.36, .035, .24, 0, 'unlit');
  const [wx, wy, wz] = toWorld(tile, [x - side * 2.6, 6.4, 0]), power = 26;
  lampLight.set(color);
  p.lamps.push([wx, wy, wz, lampLight.r * power, lampLight.g * power, lampLight.b * power, 17]);
}

const baseColors = {
  rail: '#c2cad0',
  tunnelPillar: '#71808b',
  tunnelRoof: '#52616f',
  spinner: '#de603b',
  hammer: '#e78b44',
  hammerFrame: '#535f64',
  hammerArm: '#36424a',
  wall: '#cf6347',
  gate: '#c56438',
  bollards: '#d66937',
  fan: '#6ee0da',
  bumper: '#ef8044',
  trapdoor: '#61757c',
  jumpPad: '#e7bb5a',
  hazard: '#ee5145',
};
export function syncObstacles(p, objects, tick, world) {
  for (const { tile, meshes } of objects) {
    obstaclePose(tile, tick, world).forEach((part, i) => {
      const mesh = meshes[i];
      if (!mesh) return;
      mesh.position.set(part.x, part.y, part.z);
      mesh.rotation.set(0, part.yaw ?? 0, part.roll ?? 0);
      mesh.scale.set(part.w, part.h, part.d);
      const col = part.warning
        ? '#fff05b'
        : part.kind === 'hazard' && !part.active
          ? '#797b80'
          : baseColors[part.kind];
      mesh.material = p.mat(
        col,
        ['fan', 'hazard', 'jumpPad'].includes(part.kind)
          ? 'glassField'
          : 'paint',
      );
    });
  }
}
export function marks(p, tiles, selection, protectedZones, previewTile, valid) {
  const batch = new Batch(p);
  const boxes = tiles
    .filter((t) => selection.has(t.id))
    .map((t) => ({ ...tileBounds(t), color: '#4bf4d0' }));
  if (protectedZones)
    for (const zone of protectionZones({ tiles }))
      boxes.push({ ...zone, color: '#eba548' });
  if (previewTile && TILE_DEFS[previewTile.type]) {
    boxes.push({
      ...tileBounds(previewTile),
      color: valid ? '#4bf4d0' : '#ff6659',
    });
    for (const port of TILE_DEFS[previewTile.type].connectors) {
      const [x, y, z] = toWorld(previewTile, [port.x, port.y + 0.27, port.z]);
      batch.add(
        'rock',
        '#f7f6cb',
        x,
        y,
        z,
        0.61,
        0.61,
        0.61,
        0,
        0.45,
        0,
        'unlit',
      );
    }
  }
  for (const box of boxes) {
    const { minX, minZ, maxX, maxZ, color } = box,
      y = box.maxY + 0.08;
    for (const x of [minX, maxX])
      batch.add(
        'box',
        color,
        x,
        y,
        (minZ + maxZ) / 2,
        0.08,
        0.08,
        maxZ - minZ,
        0,
        0,
        0,
        'unlit',
      );
    for (const z of [minZ, maxZ])
      batch.add(
        'box',
        color,
        (minX + maxX) / 2,
        y,
        z,
        maxX - minX,
        0.08,
        0.08,
        0,
        0,
        0,
        'unlit',
      );
    for (const x of [minX, maxX])
      for (const z of [minZ, maxZ])
        batch.add(
          'box',
          color,
          x,
          (y + box.minY) / 2,
          z,
          0.07,
          y - box.minY,
          0.07,
          0,
          0,
          0,
          'unlit',
        );
  }
  return batch.build();
}
