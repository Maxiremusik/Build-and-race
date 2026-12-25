import * as T from 'three';
import { waterSurface } from './ocean.js';
import { makeSky } from './day-night.js';
import { litMeshes, removeBatch } from './primitives.js';
import { freeBuild } from './worlds/free-build.js';
import { makeLand } from './backdrop.js';

export const WORLDS = {
  coast: {
    zenith: '#3487b0',
    horizon: '#c5e6df',
    sun: '#ffe2a3',
    fog: '#a4ccc9',
    ground: '#37b7b1',
    ambient: '#d9f5fc',
    bounce: '#8e8373',
    key: '#ffdab4',
    road: '#454a56',
    stripe: '#ffd447',
    edge: '#ede9cf',
    trim: '#076e79',
  },
  neon: {
    zenith: '#0e152b',
    horizon: '#565174',
    sun: '#e8cfe8',
    fog: '#41445d',
    ground: '#29283b',
    ambient: '#bac8ff',
    bounce: '#574668',
    key: '#d3c7ff',
    road: '#343949',
    stripe: '#6deee4',
    edge: '#a3c6d7',
    trim: '#3bb4c4',
  },
  canyon: {
    zenith: '#8e939e',
    horizon: '#f2be90',
    sun: '#fff0ba',
    fog: '#d6ad92',
    ground: '#c98057',
    ambient: '#ffebd6',
    bounce: '#956e6e',
    key: '#ffcf92',
    road: '#514b4d',
    stripe: '#ffca68',
    edge: '#f9e4c6',
    trim: '#9c4d35',
  },
};
export function makeScenery(p, theme) {
  const group = new T.Group(), dome = makeSky(p);
  group.add(dome);
  const water = theme === 'coast' ? waterSurface(p) : null;
  if (water) group.add(water);
  // Official races need the shared sky and ocean, but never the generic
  // surroundings. Defer their construction until an editor/custom track.
  let backdrop, land;
  function showLand(id) {
    // Every edit of a track comes through here with the same landscape.
    if (land && land.userData.id === id && land.userData.stack === p.stack) return;
    removeBatch(land);
    land = makeLand(p, theme, id);
    if (!land) return;
    Object.assign(land.userData, { id, stack: p.stack });
    group.add(land);
  }
  function showBackdrop(visible) {
    // In a race, shade the ocean and sky only through gaps in opaque scenery.
    // Keep the editor's original background pass underneath its overlays.
    dome.material.depthTest = !visible;
    dome.renderOrder = visible ? -100 : 3;
    if (water) water.renderOrder = visible ? 0 : 2;
    // Editing keeps the surroundings. Another set of surface photographs, as
    // after a race on a built-in course, needs materials of its own.
    if (backdrop && (!visible || backdrop.stack !== p.stack)) {
      removeBatch(backdrop.group);
      backdrop = null;
    }
    if (!visible) return;
    if (backdrop) p.lamps.push(...backdrop.lamps);
    else {
      backdrop = freeBuild(p, theme);
      backdrop.stack = p.stack;
      litMeshes(backdrop.group);
      group.add(backdrop.group);
    }
  }
  const update = (eye, detail, time) => backdrop?.update(eye, detail, time);
  return { group, dome, water, showBackdrop, showLand, update, get shores() { return backdrop?.shores; } };
}
