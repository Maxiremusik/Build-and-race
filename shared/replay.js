import { STEP } from './physics.js';

// Public ghosts and personal recordings use the same bounded, tick-indexed poses.
export const MAX_SAMPLES = 3601;
export const MAX_TICKS = Math.round(1200 / STEP);
export const SAMPLE_STRIDE = 6;
const rounded = (value) => Math.round(value * 1000) / 1000;

// Autosaves and the verification worker use the same run-length encoded controls.
export function validInputRow(row) {
  if (!Array.isArray(row) || row.length !== 5 || !row.every(Number.isInteger)) return false;
  const [ticks, gas, brake, steer, flags] = row;
  return ticks >= 1 && ticks <= MAX_TICKS && gas >= 0 && gas <= 1000 &&
    brake >= 0 && brake <= 1000 && Math.abs(steer) <= 1000 && flags >= 0 && flags <= 3;
}

export function capturePose(run, tick, car, force = false) {
  const lastTick = run.samples.at(-1)?.[0];
  if (!Number.isFinite(tick) || tick < 0 || tick <= lastTick) return;
  if (!force && lastTick != null && tick - lastTick < run.stride) return;
  // A fractional finish can round to the last saved tick. Keep the crossing
  // instead of emitting two poses at the same time.
  if (rounded(tick) === lastTick) run.samples.pop();
  // Long heats keep a complete trajectory, with progressively wider intervals.
  if (run.samples.length >= MAX_SAMPLES) {
    run.samples = run.samples.filter((_, i) => i % 2 === 0);
    run.stride *= 2;
  }
  run.samples.push([
    tick, car.x, car.y, car.z, car.yaw, car.pitch || 0, car.roll || 0,
    car.steerAngle || 0, car.wheelTravel || 0, car.grounded ? 1 : 0,
    car.wheelMask ?? 15, car.respawns || 0,
  ].map(rounded));
}

// A network snapshot can skip a gate. Keep its time unknown, so the next
// sector cannot accidentally include the time spent in the missing one.
export function captureSplits(splits, car) {
  const start = car.runStartTick ?? 0;
  const seconds = tick => Math.round((tick - start) * STEP * 1000) / 1000;
  if (car.checkpoint > 0 && splits[car.checkpoint - 1] == null &&
      Number.isFinite(car.lastCheckpointTick) && car.lastCheckpointTick >= start) {
    splits[car.checkpoint - 1] = seconds(car.lastCheckpointTick);
  }
  if (car.finished && Number.isFinite(car.finishTick))
    splits[car.checkpoint] = seconds(car.finishTick);
}
