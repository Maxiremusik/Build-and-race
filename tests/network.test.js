import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { dragTrack } from './support/drag-track.js';
import { COURSES } from '../shared/courses.js';
import { unpackCar } from '../shared/wire.js';
import { createRaceServer } from '../server/index.js';

import { client, until } from './support/ws-driver.js';

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'br-real-ws-'));
  const app = createRaceServer({ dataDir: dir, ttl: 1 });
  const { port } = await app.listen(0, '127.0.0.1');
  const url = 'ws://127.0.0.1:' + port + '/ws';
  const http = 'http://127.0.0.1:' + port;
  const peers = [];
  const joinRoom = async (params) => {
    const c = await client(url, params);
    peers.push(c);
    return c;
  };
  let stopped = false;
  const shutdown = async () => {
    if (stopped) return;
    stopped = true;
    for (const c of peers) c.close();
    await app.close();
  };
  t.after(async () => {
    await shutdown();
    await rm(dir, { recursive: true, force: true });
  });
  return { dir, app, url, http, joinRoom, shutdown };
}
const me = (client) => client.state.players.find((p) => p.id === client.id);
const phase = (client, name) => until(() => client.state.phase === name);

test('an older driving model receives an update notice before taking a lobby slot', async (t) => {
  const { joinRoom, app } = await setup(t);
  await assert.rejects(joinRoom({ ruleset: 'br-bicycle-v4' }), /lade das Spiel neu/);
  assert.equal(app.metrics().rooms, 0);
});

test('rejected joins never reserve an empty room', async t => {
  const { joinRoom, app } = await setup(t);
  await assert.rejects(joinRoom({ fromList: true }), /nicht mehr offen/);
  assert.equal(app.metrics().rooms, 0);
  for (const invalid of [{ color: ['#ff8833'] }, { code: 0 }, { code: ['ABC234'] }])
    await assert.rejects(joinRoom(invalid), /Anmeldedaten/);
  assert.equal(app.metrics().rooms, 0);
  const host = await joinRoom({ listed: true, color: '#aBc123' });
  await joinRoom({ code: host.code, fromList: true });
  assert.equal(app.metrics().rooms, 1);
});

test('a car can pass through a stationary driver even when an old host requests collisions', async t => {
  const { joinRoom } = await setup(t);
  const front = await joinRoom({ settings: { mapId: 'custom', collisions: true }, track: dragTrack() });
  assert.ok(!('collisions' in front.state.settings));
  await joinRoom({ code: front.code });
  const rear = await joinRoom({ code: front.code });
  assert.ok((await front.cmd({ kind: 'settings', settings: { collisions: true, raceTime: 30 } })).ok);
  await until(() => rear.state.settings.raceTime === 30);
  assert.ok(!('collisions' in rear.state.settings));
  assert.ok((await front.cmd({ kind: 'start' })).ok);
  await phase(rear, 'race');
  await until(() => rear.frame?.phase === 'race');
  const car = driver => unpackCar(rear.frame.cars[driver.id]);
  const start = car(front);
  assert.equal(car(rear).x, start.x);
  assert.ok(car(rear).z < start.z);
  const gas = setInterval(() => rear.accelerate(), 75);
  t.after(() => clearInterval(gas));
  await until(() => car(rear).z > start.z + 5);
  assert.equal(car(rear).x, start.x);
  assert.equal(car(front).z, start.z);
  assert.equal(car(front).speed, 0);
});

test('a new tab can only reclaim its own disconnected slot and receives a fresh ticket', async t => {
  const { joinRoom } = await setup(t);
  const host = await joinRoom({ listed: true });
  const { code } = host;
  const guest = await joinRoom({ code, name: 'Nora' });
  const { id, guestKey, token } = guest;
  const members = () => host.state.players;
  const connected = () => members().find(p => p.id === id)?.connected;
  await until(connected);
  await assert.rejects(joinRoom({ code, guestKey }), /bereits/);
  assert.equal(connected(), true);
  guest.close();
  await until(() => connected() === false);
  await assert.rejects(joinRoom({ code, guestKey, token: host.token }), /Wiederbeitritt/);
  await assert.rejects(joinRoom({ code, guestKey: host.guestKey, token }), /Wiederbeitritt/);
  const recovered = await joinRoom({ code, guestKey });
  await until(connected);
  assert.equal(recovered.id, id);
  assert.equal(me(recovered).name, 'Nora');
  assert.notEqual(recovered.token, token);
  assert.equal(members().length, 2);
  await assert.rejects(joinRoom({ code, guestKey, token }), /Wiederbeitritt/);
  await assert.rejects(joinRoom({ code, guestKey }), /bereits/);
  recovered.send({ type: 'leave' });
  await until(() => members().length === 1);
  const fresh = await joinRoom({ code, guestKey });
  assert.notEqual(fresh.id, id);
});

test(
  'eight drivers race a host-imported track, reconnect and retrieve the final classification',
  { timeout: 40000 },
  async (t) => {
    const { joinRoom, app, shutdown, dir, http } = await setup(t);
    assert.deepEqual(await (await fetch(http + '/health')).json(), {
      ok: true,
    });
    const starter = await joinRoom({
      settings: { format: 'single', raceTime: 20, graceTime: 4 },
    });
    const drivers = [
      starter,
      ...(await Promise.all(
        Array.from({ length: 7 }, (_, i) =>
          joinRoom({ code: starter.code, name: 'Pilot ' + i }),
        ),
      )),
    ];
    // Exercise a full default-limit custom track, including a >16 KiB upload.
    const track = dragTrack();
    for (let i = track.tiles.length; i < 500; i++)
      track.tiles.push({
        id: 'practice-' + i,
        type: 'straight',
        x: 1 + (i % 21),
        z: -23 + Math.floor(i / 21),
        h: 0,
        rot: 0,
      });
    const select = { kind: 'settings', settings: { mapId: 'custom' }, track };
    assert.equal((await drivers[1].cmd(select)).ok, false);
    assert.equal(
      (
        await starter.cmd({
          ...select,
          track: { ...track, tiles: [...track.tiles, track.tiles[0]] },
        })
      ).ok,
      false,
    );
    assert.ok((await starter.cmd(select)).ok);
    const joinId = starter.id,
      guestKey = starter.guestKey;
    const request = randomUUID();
    assert.ok((await starter.cmd({ kind: 'start' }, request)).ok);
    assert.ok((await starter.cmd({ kind: 'start' }, request)).ok);
    await Promise.all(drivers.map((c) => phase(c, 'countdown')));
    assert.deepEqual(drivers[4].state.track, track);
    assert.equal(
      (
        await starter.cmd({
          kind: 'settings',
          settings: { mapId: COURSES[0].id },
        })
      ).ok,
      false,
    );
    assert.equal(
      (await starter.cmd({ kind: 'place', tile: track.tiles[0] })).ok,
      false,
    );
    starter.close();
    await until(() => drivers[1].state.hostId !== joinId);
    drivers[0] = await joinRoom({ code: starter.code, token: starter.token, guestKey });
    assert.equal(drivers[0].id, joinId);
    assert.ok(starter.roomId && starter.roomId !== starter.code);
    assert.ok(drivers.every(driver => driver.roomId === starter.roomId));
    assert.deepEqual(drivers[0].state.track, track);
    const host = drivers.find((c) => c.id === drivers[0].state.hostId);
    const gas = setInterval(() => {
      for (const c of drivers) if (c.state.phase === 'race') c.accelerate();
    }, 75);
    t.after(() => clearInterval(gas));
    await Promise.all(drivers.map((c) => phase(c, 'results')));
    assert.ok(host.state.results.every((r) => r.time > 0 && r.points > 0));
    assert.equal(host.state.results.length, 8);
    assert.deepEqual(host.state.results, drivers[0].state.results);
    const queryBoard = (base) => fetch(base + '/api/leaderboard/query', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + guestKey },
      body: JSON.stringify({ track }),
    }).then((response) => response.json());
    const board = await queryBoard(http);
    assert.equal(board.total, 8);
    assert.ok(board.entries.every((entry) => entry.replayId && entry.splits.length === 2));
    const playback = await (await fetch(http + '/api/leaderboard/replay/' + board.personal.replayId)).json();
    assert.equal(playback.time, board.personal.time);
    assert.deepEqual(playback.splits, board.personal.splits);
    assert.equal(playback.splits.at(-1), playback.time);
    assert.ok(playback.samples[0][0] === 0 && playback.samples.at(-1)[0] > 0);
    assert.equal(board.personal.time, host.state.results.find((p) => p.id === joinId).personalTime);
    assert.ok((await host.cmd({ kind: 'next' })).ok);
    await phase(drivers[0], 'final');
    clearInterval(gas);
    t.diagnostic(JSON.stringify(app.metrics()));
    await shutdown();
    const restarted = createRaceServer({ dataDir: dir });
    const bound = await restarted.listen(0, '127.0.0.1');
    t.after(() => restarted.close());
    assert.deepEqual(await queryBoard('http://127.0.0.1:' + bound.port), board);
    const again = await client('ws://127.0.0.1:' + bound.port + '/ws', {
      guestKey,
    });
    again.send({ type: 'archive' });
    await until(() => again.archive);
    assert.equal(again.archive.results.length, 1);
    assert.equal(again.archive.tracks.length, 1);
    assert.equal(again.archive.results[0].summary.course, track.name);
    await delay(520);
    again.send({ type: 'track', version: again.archive.tracks[0].version });
    await until(() => again.track);
    assert.deepEqual(again.track, track);
    again.close();
  },
);

test(
  'best-of-three promotes a late spectator at the next race; cup uses the current catalog',
  { timeout: 30000 },
  async (t) => {
    const { joinRoom, app } = await setup(t);
    const a = await joinRoom({
      listed: true,
      settings: { format: 'best3', mapId: 'custom', raceTime: 5 },
      track: dragTrack(),
    });
    const b = await joinRoom({ code: a.code });
    assert.equal(a.state.track.name, 'Abnahmestrecke');
    const cup = await joinRoom({ settings: { format: 'cup', shuffle: true } });
    const cupGuest = await joinRoom({ code: cup.code });
    assert.ok((await cup.cmd({ kind: 'start' })).ok);
    await phase(cupGuest, 'countdown');
    assert.deepEqual(
      new Set(cup.state.schedule),
      new Set(COURSES.map((course) => course.id)),
    );
    assert.deepEqual(cup.state.schedule, cupGuest.state.schedule);
    assert.ok((await a.cmd({ kind: 'start' })).ok);
    await phase(b, 'countdown');
    await assert.rejects(joinRoom({ code: a.code, fromList: true }), /nicht mehr offen/);
    const late = await joinRoom({ code: a.code });
    assert.equal(me(late).spectator, true);
    await phase(a, 'results');
    assert.equal(a.state.results.length, 2);
    assert.ok(a.state.results.every((r) => r.time === null && r.points === 0));
    assert.ok((await a.cmd({ kind: 'next' })).ok);
    await phase(late, 'countdown');
    assert.equal(late.state.round, 2);
    assert.equal(me(late).spectator, false);
    for (const c of [a, b, late, cup, cupGuest]) c.close();
    await until(() => app.metrics().rooms === 0, 3500);
  },
);
test('reject foreign origins, oversized payloads and excessive packet rates; keep separate rooms isolated', async (t) => {
  const { url, joinRoom } = await setup(t);
  const a = await joinRoom(),
    b = await joinRoom();
  assert.notEqual(a.code, b.code);
  assert.deepEqual(
    a.state.players.map((p) => p.id),
    [a.id],
  );
  const external = new WebSocket(url, { origin: 'https://example.invalid' });
  await once(external, 'error');
  a.ws.send('x'.repeat(524289));
  assert.equal((await once(a.ws, 'close'))[0], 1009);
  for (let i = 0; i < 200; i++) b.send({ type: 'ping', client: 0 });
  assert.equal((await once(b.ws, 'close'))[0], 1008);
});
test(
  'room turnover repeatedly releases participants and worlds',
  { timeout: 13000 },
  async (t) => {
    const { joinRoom, app } = await setup(t);
    for (let wave = 0; wave < 3; wave++) {
      const hosts = await Promise.all(
        Array.from({ length: 4 }, () => joinRoom()),
      );
      const guests = await Promise.all(
        hosts.map((h) => joinRoom({ code: h.code })),
      );
      for (const h of hosts) assert.ok((await h.cmd({ kind: 'start' })).ok);
      await Promise.all(guests.map((c) => phase(c, 'countdown')));
      for (const c of [...hosts, ...guests]) c.close();
      await until(
        () => app.metrics().rooms === 0 && app.metrics().clients === 0,
        3500,
      );
    }
  },
);
