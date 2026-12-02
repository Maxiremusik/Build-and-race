import { MAX_SAMPLES } from '../shared/replay.js';
export { capturePose } from '../shared/replay.js';
const MAX_TICKS = 72_000;

export function newRecording() {
  return { samples: [], stride: 6, inputs: [], inputTicks: 0 };
}

// Use exactly the controls that verification will reconstruct on the server.
export function recordControls(run, controls) {
  const gas = Math.round(1000 * Math.max(0, Math.min(1, controls.gas)));
  const brake = Math.round(1000 * Math.max(0, Math.min(1, controls.brake)));
  const steer = Math.round(1000 * Math.max(-1, Math.min(1, controls.steer)));
  const flags = Number(!!controls.handbrake) + 2 * Number(!!controls.respawn);
  if (run.inputTicks < MAX_TICKS) {
    const last = run.inputs.at(-1);
    if (last && last[1] === gas && last[2] === brake && last[3] === steer && last[4] === flags)
      last[0]++;
    else
      run.inputs.push([1, gas, brake, steer, flags]);
    run.inputTicks++;
  }
  return { ...controls, gas: gas / 1000, brake: brake / 1000, steer: steer / 1000 };
}

// A legacy or interrupted save can finish its race, but cannot supply a
// verifiable replay (or start a ghost halfway around a circuit).
export function restoreRecording(run, tick) {
  if (!run || !Number.isInteger(tick) || tick < 0 || tick > MAX_TICKS ||
      run.inputTicks !== tick || !Array.isArray(run.inputs) || run.inputs.length > tick ||
      !Array.isArray(run.samples) || !run.samples.length || run.samples.length > MAX_SAMPLES ||
      !Number.isInteger(run.stride) || run.stride < 6 || run.samples[0]?.[0] !== 0)
    return null;
  let count = 0;
  for (const row of run.inputs) {
    if (!Array.isArray(row) || row.length !== 5 || !row.every(Number.isInteger) ||
        row[0] <= 0 || row[1] < 0 || row[1] > 1000 || row[2] < 0 || row[2] > 1000 ||
        Math.abs(row[3]) > 1000 || row[4] < 0 || row[4] > 3) return null;
    count += row[0];
  }
  let prev = -1;
  for (const sample of run.samples) {
    if (!Array.isArray(sample) || sample.length !== 12 || !sample.every(Number.isFinite) ||
        sample[0] <= prev || sample[0] > tick) return null;
    prev = sample[0];
  }
  return count === tick ? run : null;
}
