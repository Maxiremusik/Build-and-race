// The build under test has no npm dependencies. All identities and keys
// live only for this run, in a disposable database and the parent process.
import { createRaceServer } from '../../build/server/index.js';
import { openStore } from '../../build/server/store.js';
import { layoutId } from '../../build/server/ranked-layout.js';
import { RULESET, createWorld, spawnCar, stepCar } from '../../build/shared/physics.js';
import { advanceTrace, startTrace } from '../../build/server/replay-trace.js';
import { dragTrack } from '../support/drag-track.js';

const dataDir = process.argv[2], store = openStore(dataDir);
const track = dragTrack(), layout = layoutId(track);
const a = store.identify(), b = store.identify();
const first = store.publishTrack(a.owner, layout, 'Testpilot', track);
store.publishTrack(b.owner, layout, 'Testpilot', { ...track, name: 'Kopie' });
store.vote(first.id, b.owner, 1);
const world = createWorld(track), car = spawnCar(world);
let trace = startTrace(car);
for (let tick = 1; tick <= 1200 && !car.finished; tick++) {
  stepCar(world, car, { gas: 1 }, tick);
  trace = advanceTrace(trace, car, tick);
}
store.recordBest(layout, RULESET, 'standard', a.owner, 'Testpilot', trace.splits.at(-1),
  { ...trace, car: 'sport', color: '#123456' });
store.report({ kind: 'title', trackId: first.id });
store.report({ kind: 'layout', trackId: first.id });
store.report({ kind: 'driver', trackId: first.id });
const flagged = { ...track, theme: 'neon', name: 'Idiot Sprint' };
store.publishTrack(b.owner, layoutId(flagged), 'Pilot B', flagged);
for (let i = 0; i < 51; i++) store.erasure(store.identify().owner);
store.erasure(a.owner);
store.close();

const server = createRaceServer({ dataDir });
const { port } = await server.listen(0, '127.0.0.1');
console.log(JSON.stringify({ port, ruleset: RULESET }));
process.once('SIGTERM', () => server.close());
