import * as T from 'three';
import { COURSE_PASSAGES, passageBounds, passageIndex } from '../../shared/course-passages.js';
import { tileBounds } from '../../shared/tiles.js';
import { ridgeGeometry } from './worlds/ridge.js';
import { rockMaterial } from './worlds/rock-face.js';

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

// A worn ridge with two cut portals, in the stone of its course.
function mineRock(site, p) {
  const basalt = site.design === 'basalt';
  const mesh = new T.InstancedMesh(ridgeGeometry(site.count, basalt), rockMaterial(p, site.theme, basalt ? 'basalt' : 'sandstone', { tone: true }), 1);
  mesh.setMatrixAt(0, new T.Matrix4());
  mesh.setColorAt(0, new T.Color(basalt ? '#ffffff' : '#e2d2c6'));
  mesh.frustumCulled = false;
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  return mesh;
}

function timberPortals(b, length) {
  const log = '#8a6a4e', dark = '#634a37', worn = '#a38160', plate = '#3a3532';
  const beam = (color, x, y, z, w, h, d, rz = 0) => b.shape('box', color, x, y, z, w, h, d, 0, 0, rz, 'planks');
  for (const end of [-1, 1]) {
    const z = end * (length / 2 - .28);
    for (const side of [-1, 1]) {
      // Paired posts on stone feet, a knee brace and an iron strap with a lamp.
      beam(log, side * 5.44, 2.04, z, .52, 4.7, .53);
      beam(worn, side * 6.04, 2.02, z - end * .04, .56, 4.7, .45);
      beam(dark, side * 6.56, 1.9, z - end * .1, .40, 4.6, .36);
      b.shape('box', '#8f7a68', side * 5.86, .02, z + end * .04, 1.5, .62, .64, 0, 0, 0, 'stone');
      beam(worn, side * 6.5, 4.0, z + end * .16, .30, 2.2, .24, side * .62);
      for (const y of [1.5, 3.72]) b.shape('box', plate, side * 5.76, y, z + end * .27, 1.24, .13, .05, 0, 0, 0, 'metal');
      b.shape('box', plate, side * 5.62, 3.04, z + end * .44, .50, .08, .40, 0, 0, 0, 'metal');
      b.shape('box', '#ffcb84', side * 5.62, 2.80, z + end * .44, .24, .34, .24, 0, 0, 0, true);
    }
    beam(log, 0, 4.36, z, 13.4, .50, .58);
    beam(worn, 0, 4.90, z - end * .03, 14.2, .54, .56);
    for (let i = -3; i <= 3; i++) b.shape('box', plate, i * 2.1, 4.62, z + end * .30, .16, .92, .05, 0, 0, 0, 'metal');
    // A lagging of round logs catches falling stones.
    for (let i = -10; i <= 10; i++)
      beam(i % 3 ? worn : dark, i * .68, 5.34 + .05 * (i % 2), z - end * .5, .58, .34, 1.5 + .16 * (i * 7 % 3), .02 * (i % 2));
  }
}

// Cast rings with hazard stripes and lamps for the road under the lava field.
function castPortals(b, length) {
  const cast = '#8d8784', dark = '#37343a';
  for (const end of [-1, 1]) {
    const z = end * (length / 2 - .28);
    for (const side of [-1, 1]) {
      b.shape('box', cast, side * 5.85, 2.1, z, 1.5, 5.0, .54, 0, 0, 0, 'concrete');
      b.shape('box', dark, side * 6.0, .3, z + end * .02, 1.9, .7, .56);
      for (let i = 0; i < 4; i++) b.shape('box', i % 2 ? '#2b2a2c' : '#e8a53a', side * 5.3, .95 + i * .5, z + end * .28, .34, .5, .03);
      b.shape('box', '#ffb25a', side * 5.95, 3.5, z + end * .32, .5, .18, .12, 0, 0, 0, true);
    }
    b.shape('box', cast, 0, 4.85, z, 13.6, 1.3, .56, 0, 0, 0, 'concrete');
    b.shape('box', dark, 0, 5.62, z - end * .2, 14.6, .30, .95, 0, 0, 0, 'metal');
    b.shape('box', '#e8a53a', 0, 4.36, z + end * .29, 9.8, .12, .03);
    for (let i = -2; i <= 2; i++) b.shape('box', '#ffb25a', i * 2.2, 5.05, z + end * .31, .9, .16, .10, 0, 0, 0, true);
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
    if (site.design === 'basalt') castPortals(district, length); else timberPortals(district, length);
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
