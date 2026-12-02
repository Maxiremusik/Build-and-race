import { capturePose, captureSplits } from '../shared/replay.js';

export function startTrace(car) {
  const trace = { startTick: car.runStartTick, stride: 6, samples: [], splits: [] };
  capturePose(trace, 0, car);
  return trace;
}

// Called after a completed authority step, including any vehicle contacts.
// Restarts begin a new attempt; checkpoint-only respawns retain elapsed sectors.
export function advanceTrace(trace, car, tick) {
  if (car.runStartTick !== trace.startTick) return startTrace(car);
  captureSplits(trace.splits, car);
  capturePose(trace, (car.finishTick ?? tick) - trace.startTick, car, car.finished);
  return trace;
}

const carModels = new Set(['sport', 'rally', 'buggy', 'muscle', 'kart']);
export function replayAppearance(car = 'sport', color = '#ff763c') {
  if (!carModels.has(car) || typeof color !== 'string' || !/^#[a-fA-F0-9]{6}$/.test(color))
    throw Error('Unbekannte Fahrzeuglackierung oder unbekanntes Modell.');
  return { car, color };
}
