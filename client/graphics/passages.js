import * as T from 'three';
import { COURSE_PASSAGES, passageBounds, passageIndex } from '../../shared/course-passages.js';
import { tileBounds } from '../../shared/tiles.js';

export function placedPassages(tiles, theme) {
  // Detect the built shape, independent of saved name, IDs and JSON order.
  // When an editor places a different road through the surrounding rock or
  // city block, that road takes precedence over the course's scenery.
  return COURSE_PASSAGES.filter(site => {
    if (theme !== site.theme) return false;
    const bounds = passageBounds(site);
    const bore = new Set();
    for (const tile of tiles) {
      const i = passageIndex(site, tile.x, tile.z, tile.h, tile.rot);
      if (i >= 0 && tile.type === 'tunnel') {
        bore.add(i);
      } else {
        const b = tileBounds(tile);
        if (b.minX < bounds.maxX && b.maxX > bounds.minX &&
            b.minZ < bounds.maxZ && b.maxZ > bounds.minZ &&
            b.minY < site.h * 3 + site.top) return false;
      }
    }
    return bore.size === site.count;
  });
}

// Two staggered city frontages and a rail terminus share the overbuilt podium.
// Buffer stops face the forecourt. The other end of both lines enters the hall.
function station(b, length) {
  const stone = '#586275', steel = '#48566b', light = '#9dd6dc';
  const half = length / 2;
  // Solid abutments extend into the lower city's foundation level.
  for (const side of [-1, 1])
    b.shape('box', steel, side * 11.72, -14.35, 0, 12.5, 37.3, length);
  b.shape('box', stone, 0, 4.85, 0, 36, 1.12, length);
  for (let i = 0; i < 6; i++) {
    const z = -half + 12 + i * 24;
    for (const side of [-1, 1]) {
      const x = side * 12.7;
      const floors = 3 + (i * 7 + (side > 0 ? 1 : 3)) % 5;
      const h = floors * 2.75;
      b.shape('box', i % 2 ? '#384a60' : '#586174', x, 5.4 + h / 2, z, 9.2, h, 21.5);
      b.shape('box', '#73818a', x, 5.55 + h, z, 9.7, 0.45, 21.9);
      for (let floor = 0; floor < floors; floor++) {
        const y = 6.8 + floor * 2.75;
        for (const face of [-1, 1]) {
          const lit = (floor + i + side + face) % 4 !== 0;
          b.shape('box', lit ? light : '#405660', x, y, z + face * 10.78,
            7.4, 0.72, 0.08, 0, 0, 0, lit);
          for (let pane = -1; pane <= 1; pane++) {
            b.shape('box', '#344458', x + pane * 2.15, y, z + face * 10.83,
              0.16, 0.83, 0.09);
          }
        }
        b.shape('box', floor % 3 ? '#8fa9a9' : '#4d6f7c', x - side * 4.63, y, z,
          0.08, 0.62, 17.3, 0, 0, 0, floor % 3 !== 0);
      }
      b.shape('box', '#5e6a74', x + 1.2, h + 6.25, z - 3, 4, 1.4, 5);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 3.4;
    for (const rail of [-0.76, 0.76])
      b.shape('box', '#67727b', x + rail, 5.5, 0, 0.12, 0.16, length - 3);
    b.shape('box', '#d4a05c', x, 5.93, -half + 2.4, 2.5, 0.8, 0.7);
    for (let i = 0; i < 3; i++) {
      const z = -half + 13 + i * 10 + (side > 0 ? 8 : 0);
      b.shape('box', '#c2c6ba', x, 7.14, z, 2.64, 2.9, 9.35);
      b.shape('box', side > 0 ? '#459ca7' : '#c46c4f', x, 6.15, z,
        2.71, 0.54, 9.4);
      b.shape('box', '#253c4c', x, 7.55, z - 4.7, 2.15, 0.87, 0.085);
      for (let k = -2; k <= 2; k++) {
        b.shape('box', '#a7d9d3', x, 7.52, z + k * 1.67, 2.7, 0.76, 1.22, 0, 0, 0, true);
      }
    }
  }
  b.shape('box', '#5d6e7b', 0, 10.75, half - 16, 17.5, 0.7, 31.8);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      b.shape('box', steel, side * 7.5, 7.94, half - 2.3 - j * 9, 0.34, 5.1, 0.34);
    }
  }
  // Horizontal light bands and a transit roundel relate the portal to the
  // concourse above it; the entire marked carriageway is clear underneath.
  for (const end of [-1, 1]) {
    const z = end * (half - 0.15);
    b.shape('box', '#283e50', 0, 5.95, z, 12.4, 3.6, 0.25);
    for (const side of [-1, 1]) {
      b.shape('box', '#74e5e2', side * 4.06, 5.95, z + end * 0.135,
        5.2, 0.2, 0.024, 0, 0, 0, true);
    }
    b.shape('landmark-ring', '#9aeded', 0, 5.96, z + end * 0.13, 2.22, 2.22, 0.4, 0, 0, 0, true);
    b.shape('box', '#a6edec', 0, 5.96, z + end * 0.14, 1.54, 0.26, 0.018, 0, 0, 0, true);
  }
}

function mineRock(site, p) {
  // A stratified ridge with two cut portals. The central opening is cut out
  // of the two end faces, so the bore is open even when viewed from below.
  const positions = [], colors = [];
  function quad(a, b, c, d, color) {
    const rgb = new T.Color(color);
    for (const v of [a, b, c, a, c, d]) {
      positions.push(...v);
      colors.push(rgb.r, rgb.g, rgb.b);
    }
  }
  const levels = [-17, -0.3, 4.30, 5.75, 8.35, 8.95, 11.25, 13.1, 14.0, 15.8];
  const widths = [25, 24.4, 23.2, 21.5, 18.9, 18.7, 16, 13.8, 12.8, 10.5];
  const basalt = site.design === 'basalt';
  const strata = basalt
    ? ['#58515c', '#484452', '#655561', '#514752', '#9e6957', '#584e59', '#5e5664', '#91645b', '#75616b']
    : ['#9e6250', '#a9664c', '#bd7656', '#a8654f', '#dfac78', '#c48761', '#b97754', '#da9c6d', '#cb8e65'];
  const half = site.count * 6;
  const slices = [-half + 0.45, -7.2, -2.0, 4.7, half - 0.45];
  const edge = (row, col, side) => {
    const noise = Math.sin(col * 1.4 + row * .26 + side) * .7;
    return [side * (widths[row] + noise), levels[row] + (row > 2 ? noise * .72 : 0), slices[col]];
  };
  for (let j = 0; j < slices.length - 1; j++) {
    for (const side of [-1, 1])
      for (let row = 0; row < levels.length - 1; row++)
        quad(edge(row, j, side), edge(row, j + 1, side), edge(row + 1, j + 1, side),
          edge(row + 1, j, side), strata[row]);
    const top = levels.length - 1;
    quad(edge(top, j, -1), edge(top, j + 1, -1), edge(top, j + 1, 1), edge(top, j, 1), basalt ? '#826f77' : '#d6a378');
  }
  for (const j of [0, slices.length - 1]) {
    const z = slices[j];
    for (let row = 0; row < strata.length; row++) {
      for (const side of [-1, 1]) {
        const x = side * (row < 2 ? 5.45 : 0);
        quad(edge(row, j, side), [x, levels[row], z], [x, levels[row + 1], z],
          edge(row + 1, j, side), strata[row]);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const key = 'mine-cut-strata';
  if (!p.materials.has(key)) {
    p.materials.set(key, new T.MeshStandardMaterial({ vertexColors: true,
      flatShading: true, side: T.DoubleSide, roughness: 1 }));
  }
  const mesh = new T.Mesh(geo, p.materials.get(key));
  mesh.userData.ownsGeo = true;
  return mesh;
}

function timberPortals(b, length) {
  for (const end of [-1, 1]) {
    const z = end * (length / 2 - 0.28);
    for (const side of [-1, 1]) {
      b.shape('box', '#6e4d3c', side * 5.63, 2.04, z, 1.1, 4.7, .53);
      b.shape('box', '#e8b66e', side * 5.6, 2.65, z + end * .25,
        .55, .16, .05, 0, 0, 0, true);
    }
    b.shape('box', '#78523d', 0, 4.55, z, 13.4, 1.03, .54);
    b.shape('box', '#956c47', 0, 5.18, z, 12.2, .22, .5);
  }
}

export function dressPassage(group, district, palette, site) {
  const { x, z } = passageBounds(site);
  const y = site.h * 3, yaw = site.rot * Math.PI / 2, length = site.count * 12;
  district.site(x, y, z, yaw);
  if (site.design === 'station') station(district, length);
  else {
    const mesh = mineRock(site, palette);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    group.add(mesh);
    timberPortals(district, length);
  }
  const stationLights = site.design === 'station';
  for (let i = 0; i < site.count; i++) {
    const t = (i + .5) * 12 - length / 2;
    for (const side of [-1, 1]) {
      district.shape('box', stationLights ? '#adf0e5' : '#ffd395', side * 5.018, 2.65, t,
        .027, .13, stationLights ? 8.75 : 1.8, 0, 0, 0, true);
      district.shape('box', stationLights ? '#63c9d8' : '#e6a261', side * 5.018, .53, t,
        .027, .085, stationLights ? 11.9 : 4.0, 0, 0, 0, true);
    }
  }
}
