// Reproducible headless workload: one room, 8 active cars, fully occupied track.
// Run: node --expose-gc scripts/benchmark.js
import { performance } from 'node:perf_hooks';
import { cpus, platform, arch } from 'node:os';
import { TILE_DEFS, validateTrack } from '../shared/tiles.js';
import {
  createWorld,
  spawnCar,
  stepCar,
  collideCars,
  STEP,
} from '../shared/physics.js';

const movers = Object.keys(TILE_DEFS).filter((type) => TILE_DEFS[type].moving);
const tiles = [];
let counter = 0;
for (let z = -5; z < 15; z++)
  for (let x = -12; x <= 12; x++) {
    const obstacle = z >= 0 && z < 2 && x >= -5 && x < 5;
    const type = obstacle
      ? movers[counter++ % movers.length]
      : x === 0 && z === -4
        ? 'start'
        : x === 0 && z === 8
          ? 'checkpoint'
          : x === 0 && z === 13
            ? 'finish'
            : 'straight';
    tiles.push({
      id: 'b' + tiles.length,
      type,
      x,
      z,
      h: 0,
      rot: 0,
      ...(type === 'checkpoint' ? { order: 1 } : {}),
    });
  }
const track = { schema: 1, name: 'Lastmessung', theme: 'coast', tiles };
if (!validateTrack(track).ok) throw Error('Invalid workload');
function run(world, steps) {
  const cars = Array.from({ length: 8 }, (_, i) => spawnCar(world, i));
  // At a regular interval eight cars drive from a row of parallel lanes into
  // the moving obstacles. Relocation is part of the fixture, not a game input.
  const samples = [];
  for (let tick = 0; tick < steps; tick++) {
    const start = performance.now();
    for (const [i, car] of cars.entries()) {
      if (tick % 320 === 0)
        Object.assign(car, spawnCar(world, i), { x: (i - 4) * 12, z: -18 });
      stepCar(
        world,
        car,
        { gas: 1, steer: Math.sin(tick * 0.04 + i) * 0.03 },
        tick,
      );
    }
    collideCars(cars, tick, world);
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  return {
    p50: samples[Math.floor(0.5 * steps)],
    p95: samples[Math.floor(0.95 * steps)],
    p99: samples[Math.floor(0.99 * steps)],
    max: samples.at(-1),
  };
}
const buildStart = performance.now(),
  world = createWorld(track);
const buildMs = performance.now() - buildStart;
run(world, 1200);
global.gc?.();
const steps = 10800,
  cpuStart = process.cpuUsage(),
  start = performance.now();
const timing = run(world, steps),
  cpu = process.cpuUsage(cpuStart),
  wall = performance.now() - start;
const cpuSeconds = (cpu.user + cpu.system) / 1e6;
console.log(
  JSON.stringify(
    {
      platform: platform() + ' ' + arch(),
      cpu: cpus()[0]?.model,
      node: process.version,
      tiles: tiles.length,
      movers: counter,
      cars: 8,
      steps,
      simulatedSeconds: steps * STEP,
      worldBuildMs: buildMs,
      wallMs: wall,
      cpuSeconds,
      singleCorePercentAt60Hz: (100 * cpuSeconds) / (steps * STEP),
      stepMs: timing,
      rssMiB: process.memoryUsage().rss / 1048576,
    },
    null,
    2,
  ),
);
