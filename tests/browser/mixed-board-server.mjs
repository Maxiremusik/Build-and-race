// Isolated pre-update data for the browser integration check. The rule
// labels are fixture metadata; poses come from one drive on the straight.
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { insertContactRun } from '../support/legacy-run.js';
import { createRaceServer } from '../../build/server/index.js';
import { layoutId } from '../../build/server/ranked-layout.js';
import { advanceTrace, startTrace } from '../../build/server/replay-trace.js';
import { openStore } from '../../build/server/store.js';
import { createWorld, RULESET, spawnCar, stepCar } from '../../build/shared/physics.js';
import { dragTrack } from '../support/drag-track.js';

const dataDir = process.argv[2];
const track = dragTrack();
const layout = layoutId(track);

function drive(waitTicks) {
  const world = createWorld(track);
  const car = spawnCar(world);
  let trace = startTrace(car), tick = 0;
  while (!car.finished && tick < 1800) {
    ++tick;
    stepCar(world, car, { gas: tick > waitTicks ? 1 : 0 }, tick);
    trace = advanceTrace(trace, car, tick);
  }
  if (!car.finished) throw Error('Die Testfahrt hat das Ziel nicht erreicht.');
  const inputs = waitTicks ? [[waitTicks, 0, 0, 0, 0]] : [];
  inputs.push([tick - waitTicks, 1000, 0, 0, 0]);
  return { trace, inputs, time: trace.splits.at(-1) };
}

const archive = drive(0), newGuest = drive(60), sameGuest = drive(120);
const oldRules = 'br-bicycle-v6';
const store = openStore(dataDir);
const owner = store.identify();
const timeOnly = store.identify();
store.recordBest(layout, oldRules, owner.owner, 'Mira', archive.time,
  { ...archive.trace, car: 'rally', color: '#ff9900' });
store.recordBest(layout, 'unknown', timeOnly.owner, 'Lea', archive.time - 0.5);
store.close();
const legacy = new DatabaseSync(join(dataDir, 'build-race.sqlite'));
insertContactRun(legacy, layout, oldRules, timeOnly.owner);
legacy.close();

const server = createRaceServer({ dataDir });
const { port } = await server.listen(0, '127.0.0.1');
console.log(JSON.stringify({ port, track, layout, guest: owner.key, ruleset: RULESET,
  archiveTime: archive.time, oldRules, slowerInputs: sameGuest.inputs, rivalInputs: newGuest.inputs }));
process.once('SIGTERM', () => server.close());
