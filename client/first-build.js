import { validateTrack } from '../shared/tiles.js';

// A fixed top view centres the missing cell between the two halves.
export const gap = Object.freeze({ x: 0, z: 0 });
export function firstBuild(name, theme) {
  return {
    schema: 1, name, theme,
    tiles: [-3, -2, -1, 1, 2, 3].map((x, i) => ({
      id: 'lesson-' + i, x, z: 0, h: 0, rot: 1,
      type: x === -3 ? 'start' : x === -1 ? 'checkpoint' : x === 3 ? 'finish' : 'straight',
      ...(x === -1 && { order: 1 }),
    })),
  };
}

// The general validator permits deliberate jumps. This exercise requires
// an uninterrupted straight with both connectors facing the neighbouring tiles.
export function bridgeState(track) {
  const part = track.tiles.find(t => t.x === gap.x && t.z === gap.z);
  if (!part) return 'empty';
  return part.type === 'straight' && part.h === 0 && part.rot % 2 === 1 &&
    validateTrack(track).ok ? 'connected' : 'wrong';
}
