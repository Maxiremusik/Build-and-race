// Keep JSON decoding and the fixed-step drive off the multiplayer clock thread.
import { PUBLICATION_VERSION } from '../shared/publication.js';
import { validDriverName } from '../shared/rules.js';
import { MAX_TICKS, validInputRow } from '../shared/replay.js';
import { parentPort, workerData } from 'node:worker_threads';
import { createWorld, spawnCar, stepCar, RULESET, STEP } from '../shared/physics.js';
import { advanceTrace, startTrace, replayAppearance } from './replay-trace.js';
import { builtIn, rankedLayout } from './ranked-layout.js';

function verify(body, limits) {
  let run;
  try { run = JSON.parse(new TextDecoder().decode(body)); }
  catch { throw Error('Ungültiges JSON.'); }
  if (run?.ruleset !== RULESET) throw Error('Die Regelversion passt nicht zum Server.');
  if (run.mode != null && run.mode !== 'standard') throw Error('Unbekannte Wertung.');
  if (!validDriverName(run.name))
    throw Error('Bitte einen Namen mit 1 bis 24 Zeichen wählen.');
  if (run.publication !== PUBLICATION_VERSION) throw Error('Freigabe erforderlich.');
  const appearance = replayAppearance(run.car, run.color);
  const valid = rankedLayout(run.track, limits);
  if (!valid.ok) throw Error(valid.error);
  if (!Array.isArray(run.inputs) || !run.inputs.length || run.inputs.length > MAX_TICKS)
    throw Error('Die Fahrdaten fehlen oder sind zu lang.');
  let ticks = 0;
  for (const row of run.inputs) {
    if (!validInputRow(row)) throw Error('Ungültiger Fahrbefehl.');
    ticks += row[0];
    if (ticks > MAX_TICKS) throw Error('Fahrdaten überschreiten das Zeitlimit.');
  }

  const world = createWorld(run.track);
  const car = spawnCar(world, 0);
  let trace = startTrace(car), tick = 0;
  for (const [count, gas, brake, steer, flags] of run.inputs) {
    const control = { gas: gas / 1000, brake: brake / 1000, steer: steer / 1000,
      handbrake: Boolean(flags & 1), respawn: Boolean(flags & 2) };
    for (let i = 0; i < count; ++i) {
      stepCar(world, car, control, ++tick, STEP);
      trace = advanceTrace(trace, car, tick);
      if (car.finished && tick !== ticks)
        throw Error('Fahrdaten reichen über den Zieleinlauf hinaus.');
    }
  }
  if (!car.finished || !(car.finishTick > 0) || car.runStartTick > 0)
    throw Error('Kein vollständiger Lauf vom Start durch alle Checkpoints bis zum Ziel.');
  return {
    layout: valid.layout,
    seconds: car.finishTick * STEP,
    name: run.name.trim(),
    replay: { ...appearance, startTick: trace.startTick, splits: trace.splits, samples: trace.samples,
      track: builtIn.has(valid.layout) ? undefined : run.track },
  };
}

try {
  parentPort.postMessage({ result: verify(workerData.body, workerData.limits) });
} catch (error) {
  parentPort.postMessage({ error: error.message });
}
