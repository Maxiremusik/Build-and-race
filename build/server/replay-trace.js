import { capturePose, captureSplits, SAMPLE_STRIDE } from '../shared/replay.js';
import { CARS, validCarColor } from '../shared/rules.js';

export function startTrace(car) {
  const trace = { startTick: car.runStartTick, stride: SAMPLE_STRIDE, samples: [], splits: [] };
  capturePose(trace, 0, car);
  return trace;
}

// Restarts begin a new attempt; checkpoint-only respawns retain elapsed sectors.
export function advanceTrace(trace, car, tick) {
  if (car.runStartTick !== trace.startTick) return startTrace(car);
  captureSplits(trace.splits, car);
  capturePose(trace, (car.finishTick ?? tick) - trace.startTick, car, car.finished);
  return trace;
}

export function replayAppearance(car = 'sport', color = '#ff763c') {
  if (!CARS.includes(car) || !validCarColor(color))
    throw Error('Unbekannte Fahrzeuglackierung oder unbekanntes Modell.');
  return { car, color };
}
