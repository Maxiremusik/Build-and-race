import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWorld, spawnCar, respawnCar, stepCar, attemptSeconds, STEP } from '../shared/physics.js';
import { packCar, unpackCar } from '../shared/wire.js';
import { createGame, addPlayer, command, tickGame, finish } from '../shared/rules.js';
import { DriveInput } from '../client/input.js';
import { createRaceServer } from '../server/index.js';
import { dragTrack } from './support/drag-track.js';
import { client, until } from './support/ws-driver.js';

const reset = { respawn: true };

test('manual reset before the first gate restarts the clock; holding and automatic recovery preserve it', () => {
  const world = createWorld(dragTrack()), car = spawnCar(world, 3);
  const { x, z } = car;
  Object.assign(car, { x: 2, z: 10, speed: 29, vz: 29 });
  stepCar(world, car, reset, 83);
  assert.deepEqual([car.x, car.z, car.vz, car.checkpoint], [x, z, 0, 0]);
  assert.equal(attemptSeconds(car, 83), 0);
  for (let t = 84; t <= 200; t++) stepCar(world, car, reset, t);
  assert.equal(car.respawns, 1);
  respawnCar(world, car, 201);
  assert.equal(car.respawns, 2);
  assert.equal(attemptSeconds(car, 202), 119 * STEP);
});

test('a checkpoint reset arms a second tap for 72 ticks, including over prediction snapshots', () => {
  for (const [delay, expectedCheckpoint] of [[2, 0], [72, 0], [73, 1]]) {
    const world = createWorld(dragTrack());
    const car = spawnCar(world, 6);
    car.checkpoint = 1;
    car.runStartTick = 10;
    stepCar(world, car, reset, 100);
    assert.equal(car.checkpoint, 1);
    assert.equal(attemptSeconds(car, 100), 90 * STEP);
    const predicted = unpackCar(packCar(car));
    stepCar(world, predicted, {}, 101);
    stepCar(world, predicted, reset, 100 + delay);
    assert.equal(predicted.checkpoint, expectedCheckpoint);
    assert.equal(predicted.runStartTick, expectedCheckpoint ? 10 : 100 + delay);
    assert.equal(predicted.respawns, 2);
    assert.equal(predicted.roadContact, true);
    assert.equal(predicted.onTerrain, false);
  }
});

test('automatic checkpoint recovery never arms the route restart', () => {
  const world = createWorld(dragTrack());
  const car = spawnCar(world);
  car.checkpoint = 1;
  respawnCar(world, car, 100);
  stepCar(world, car, reset, 101);
  assert.equal(car.checkpoint, 1);
  assert.equal(car.runStartTick, 0);
  assert.equal(car.lastCheckpointResetTick, 101);
});

test('place and points follow the shared finish order when a later arrival has a shorter attempt', () => {
  const game = createGame();
  for (const id of ['first', 'later']) addPlayer(game, { id, name: id });
  command(game, game.hostId, { kind: 'start' }, 0);
  tickGame(game, 3);
  finish(game, 'first', 28, 25);
  const deadline = game.deadline;
  finish(game, 'later', 33, 19.2512);
  assert.ok(33 < deadline);
  assert.deepEqual(game.results.map(r => [r.place, r.time, r.personalTime, r.points]),
    [[1, 25, 25, 10], [2, 30, 19.251, 8]]);
});

test('two touch/keyboard taps between input samples survive with a release sample between them', () => {
  const input = Object.assign(Object.create(DriveInput.prototype), {
    keys: new Map(), touches: new Map(), settings: {}, throttle: 0,
  });
  input.requestRespawn(); input.requestRespawn();
  assert.deepEqual(Array.from({ length: 4 }, () => input.sample().respawn), [true, false, true, false]);
  input.requestRespawn();
  assert.equal(input.sample(false).respawn, false);
  assert.equal(input.sample().respawn, false);
});

test('gas held through the server countdown drives from the first race tick, an early reset lapses',
  { timeout: 12000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'build-race-launch-'));
    const app = createRaceServer({ dataDir: dir });
    const clients = [];
    t.after(async () => {
      for (const c of clients) c.close();
      await app.close();
      await rm(dir, { recursive: true, force: true });
    });
    const { port } = await app.listen(0, '127.0.0.1');
    const url = 'ws://127.0.0.1:' + port + '/ws';
    const driver = await client(url, { settings: { mapId: 'custom', raceTime: 20 }, track: dragTrack() });
    clients.push(driver);
    clients.push(await client(url, { code: driver.code }));
    await driver.cmd({ kind: 'start' });
    await until(() => driver.state.phase === 'countdown');
    driver.send({ type: 'input', seq: ++driver.seq,
      input: { gas: 0, steer: 0, brake: 0, handbrake: false, respawn: true } });
    let launched;
    driver.ws.on('message', () => {
      if (driver.frame?.phase === 'race' && driver.frame.tick >= 6) launched ??= driver.frame;
    });
    // One message shortly before the start, none after it. The server keeps
    // an input for half a second.
    await until(() => driver.frame?.time > driver.state.deadline - 0.3);
    assert.equal(driver.state.phase, 'countdown');
    driver.accelerate();
    const { tick, cars } = await until(() => launched);
    assert.ok(tick < 12);
    const world = createWorld(dragTrack()), held = spawnCar(world);
    for (let i = 1; i <= tick; i++) stepCar(world, held, { gas: 1 }, i);
    assert.deepEqual(cars[driver.id], JSON.parse(JSON.stringify(packCar(held))));
  });

test('two clients observe the same checkpoint and full restart without moving the other car or extending the deadline',
  { timeout: 18000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'build-race-reset-'));
    const app = createRaceServer({ dataDir: dir });
    const clients = [];
    t.after(async () => {
      for (const c of clients) c.close();
      await app.close();
      await rm(dir, { recursive: true, force: true });
    });
    const { port } = await app.listen(0, '127.0.0.1');
    const url = 'ws://127.0.0.1:' + port + '/ws';
    const driver = await client(url, { settings: { mapId: 'custom', raceTime: 20 }, track: dragTrack() });
    clients.push(driver);
    const peer = await client(url, { code: driver.code });
    clients.push(peer);
    await driver.cmd({ kind: 'start' });
    await until(() => peer.state.phase === 'race' && peer.frame?.phase === 'race');
    const deadline = peer.state.deadline;
    const pose = (id) => unpackCar(peer.frame.cars[id]);
    const start = pose(driver.id);
    const gas = setInterval(() => driver.accelerate(), 70);
    t.after(() => clearInterval(gas));
    await until(() => pose(driver.id).checkpoint === 1);
    clearInterval(gas);
    const sendReset = (seq) => driver.send({ type: 'input', seq,
      input: { gas: 0, steer: 0, brake: 0, handbrake: false, respawn: true } });
    sendReset(++driver.seq);
    sendReset(driver.seq); // A retransmission must not consume the second tap.
    await until(() => pose(driver.id).respawns === 1);
    assert.equal(pose(driver.id).checkpoint, 1);
    assert.equal(pose(driver.id).runStartTick, 0);
    sendReset(++driver.seq);
    await until(() => pose(driver.id).respawns === 2);
    const restarted = pose(driver.id);
    assert.equal(restarted.checkpoint, 0);
    assert.deepEqual([restarted.x, restarted.z], [start.x, start.z]);
    assert.ok(attemptSeconds(restarted, peer.frame.tick) < 0.2);
    assert.equal(pose(peer.id).runStartTick, 0);
    assert.equal(peer.state.deadline, deadline);
    assert.equal(driver.state.deadline, deadline);
  });
