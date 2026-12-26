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

// Load-bearing core of the station above the metro tunnel, with both portals.
// The hall on top belongs to the city around it, see worlds/railway.js.
function station(b, length) {
  const stone = '#827a70', core = '#4f5359', line = '#8fd0ff';
  const half = length / 2;
  for (const side of [-1, 1])
    b.shape('box', core, side * 10.65, -14.35, 0, 10.36, 47.2, length - 1);
  b.shape('box', core, 0, 6.9, 0, 12, 5.2, length - .4);
  for (const end of [-1, 1]) {
    const z = end * half, out = d => z + end * d;
    for (const side of [-1, 1]) {
      // Rusticated piers with a dark foot and a line of light at the opening.
      for (let i = 0; i < 5; i++) b.shape('box', i % 2 ? stone : '#756d64', side * 5.72, 1.0 + i * .82, out(.04), 1.36, .78, .5 + (i % 2) * .08);
      b.shape('box', '#3c3f43', side * 5.74, .26, out(.08), 1.42, .66, .7);
      b.shape('box', line, side * 5.10, 2.1, out(.24), .07, 3.7, .10, 0, 0, 0, true);
      b.shape('box', stone, side * 5.72, 5.2, out(.08), 1.7, .5, .8);
    }
    b.shape('box', stone, 0, 4.62, out(.04), 12.8, 1.0, .5);
    b.shape('box', line, 0, 4.08, out(.24), 10.27, .07, .10, 0, 0, 0, true);
    // Deep-set panels with a bulkhead lamp each, up to the name of the line.
    b.shape('box', stone, 0, 5.62, out(.10), 13.0, .3, .9);
    for (let i = -2; i <= 2; i++) {
      b.shape('box', '#33383e', i * 2.3, 6.68, out(-.12), 1.9, 1.5, .3);
      b.shape('box', '#ffc98a', i * 2.3, 6.75, out(.06), .34, .62, .14, 0, 0, 0, true);
      b.shape('box', stone, (i + .5) * 2.3, 6.68, out(.02), .30, 1.8, .44);
    }
  }
}

// A worn ridge with two cut portals, in the stone of its course.
function mineRock(site, p) {
  const basalt = site.design === 'basalt';
  const mesh = new T.InstancedMesh(ridgeGeometry(site.count, basalt), rockMaterial(p, site.theme, basalt ? 'basalt' : 'sandstone', { tone: true, cleft: true }), 1);
  mesh.setMatrixAt(0, new T.Matrix4());
  mesh.setColorAt(0, new T.Color(basalt ? '#ffffff' : '#e2d2c6'));
  mesh.frustumCulled = false;
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  return mesh;
}

function timberPortals(b, length) {
  const log = '#8a6a4e', dark = '#634a37', worn = '#a38160', plate = '#3a3532';
  const beam = (color, x, y, z, w, h, d, rz = 0) => b.shape('box', color, x, y, z, w, h, d, 0, 0, rz);
  for (const end of [-1, 1]) {
    const z = end * (length / 2 - .28);
    for (const side of [-1, 1]) {
      // Paired posts on stone feet, a knee brace and an iron strap with a lamp.
      beam(log, side * 5.44, 2.04, z, .52, 4.7, .53);
      beam(worn, side * 6.04, 2.02, z - end * .04, .56, 4.7, .45);
      beam(dark, side * 6.56, 1.9, z - end * .1, .40, 4.6, .36);
      b.shape('box', '#8f7a68', side * 5.86, .02, z + end * .04, 1.5, .62, .64);
      beam(worn, side * 6.5, 4.0, z + end * .16, .30, 2.2, .24, side * .62);
      for (const y of [1.5, 3.72]) b.shape('box', plate, side * 5.76, y, z + end * .27, 1.24, .13, .05);
      b.shape('box', plate, side * 5.62, 3.04, z + end * .44, .50, .08, .40);
      b.shape('box', '#ffcb84', side * 5.62, 2.80, z + end * .44, .24, .34, .24, 0, 0, 0, true);
    }
    beam(log, 0, 4.36, z, 13.4, .50, .58);
    beam(worn, 0, 4.90, z - end * .03, 14.2, .54, .56);
    for (let i = -3; i <= 3; i++) b.shape('box', plate, i * 2.1, 4.62, z + end * .30, .16, .92, .05);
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
      b.shape('box', cast, side * 5.85, 2.1, z, 1.5, 5.0, .54);
      b.shape('box', dark, side * 6.0, .3, z + end * .02, 1.9, .7, .56);
      for (let i = 0; i < 4; i++) b.shape('box', i % 2 ? '#2b2a2c' : '#e8a53a', side * 5.3, .95 + i * .5, z + end * .28, .34, .5, .03);
      b.shape('box', '#ffb25a', side * 5.95, 3.5, z + end * .32, .5, .18, .12, 0, 0, 0, true);
    }
    b.shape('box', cast, 0, 4.85, z, 13.6, 1.3, .56);
    b.shape('box', dark, 0, 5.62, z - end * .2, 14.6, .30, .95);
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
      district.shape('box', stationLights ? '#2f93ab' : '#e6a261', side * 5.018, .53, t,
        .027, .085, stationLights ? 11.9 : 4.0, 0, 0, 0, true);
    }
  }
}
