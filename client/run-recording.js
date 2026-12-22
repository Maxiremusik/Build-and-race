import { MAX_SAMPLES, MAX_TICKS, SAMPLE_STRIDE, validInputRow } from '../shared/replay.js';
export { capturePose } from '../shared/replay.js';

export function newRecording() {
  return { samples: [], stride: SAMPLE_STRIDE, inputs: [], inputTicks: 0 };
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

// Older ghosts need only position and rotation. Resuming a race requires
// all twelve fields, including suspension and respawn data.
export function validPoses(samples, minFields = 7) {
  if (!Array.isArray(samples) || samples.length > MAX_SAMPLES || samples[0]?.[0] !== 0) return false;
  let previous = -1;
  for (const pose of samples) {
    if (!Array.isArray(pose) || pose.length < minFields || pose.length > 12 ||
        !pose.every(Number.isFinite) || pose[0] <= previous) return false;
    previous = pose[0];
  }
  return true;
}

// An interrupted save can finish its race without a verifiable replay.
export function restoreRecording(run, tick) {
  if (!run || !Number.isInteger(tick) || tick < 0 || tick > MAX_TICKS ||
      run.inputTicks !== tick || !Array.isArray(run.inputs) || run.inputs.length > tick ||
      !Number.isInteger(run.stride) || run.stride < SAMPLE_STRIDE ||
      !validPoses(run.samples, 12) || run.samples.at(-1)[0] > tick)
    return null;
  let count = 0;
  for (const row of run.inputs) {
    if (!validInputRow(row)) return null;
    count += row[0];
  }
  return count === tick ? run : null;
}
