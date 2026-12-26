import { CELL, LEVEL } from '../../shared/physics.js';
import { air } from './atmosphere.js';

// Neighbouring tunnel pieces form one long box. The two closest boxes darken
// everything inside them, with a soft edge at either mouth.
export function tunnelRuns(tiles) {
  const runs = [];
  for (const { type, x, z, h, rot } of tiles) {
    if (type !== 'tunnel') continue;
    const along = rot % 2 ? 'x' : 'z', across = along === 'x' ? 'z' : 'x', tile = { x, z };
    const run = runs.find(r => r.along === along && r.h === h && r.line === tile[across] &&
      tile[along] >= r.from - 1 && tile[along] <= r.to + 1);
    if (run) {
      run.from = Math.min(run.from, tile[along]);
      run.to = Math.max(run.to, tile[along]);
    } else runs.push({ along, h, line: tile[across], from: tile[along], to: tile[along] });
  }
  return runs.map(({ along, h, line, from, to }) => {
    const middle = (from + to) / 2 * CELL, half = (to - from + 1) / 2 * CELL;
    return { x: along === 'x' ? middle : line * CELL, y: h * LEVEL + 2.4, z: along === 'z' ? middle : line * CELL,
      sizeX: along === 'x' ? half : 6.4, sizeZ: along === 'z' ? half : 6.4, axis: along === 'z' ? 1 : 0 };
  });
}

export function placeShelter(view, viewer) {
  const { shelter } = air;
  shelter.fill(0);
  if (view.mode === 'garage') return;
  view.shelters ??= tunnelRuns(view.tiles);
  if (!view.shelters.length) return;
  const { x, z } = viewer?.car.position ?? view.camera.position;
  const away = run => Math.hypot(Math.max(0, Math.abs(run.x - x) - run.sizeX), Math.max(0, Math.abs(run.z - z) - run.sizeZ));
  const [first, second] = [...view.shelters].sort((a, b) => away(a) - away(b));
  for (const [i, run] of [first, second].entries()) {
    if (!run) continue;
    shelter.set([run.x, run.y, run.z, run.axis, run.sizeX, 3.6, run.sizeZ, 1], i * 8);
  }
}
