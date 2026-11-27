// Eight ordinary WebSocket peers race one authored course using only sampled inputs.
// Run with Node 24 and npm ci. This takes real race time.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRaceServer } from '../server/index.js';
import { COURSES, getCourse, getCourseLine } from '../shared/courses.js';
import { createWorld, sampleSurface, wheelFootprint, WHEEL_PATCHES } from '../shared/physics.js';
import { CELL, TILE_DEFS } from '../shared/tiles.js';
import { unpackCar } from '../shared/wire.js';
import { client, until } from '../tests/support/ws-driver.js';
import { makeCourseDriver } from '../tests/support/course-driver.js';

// Measure the lowest tyre using poses actually delivered over the wire. Summit
// Run's upper lips exit onto decks; Palm Sprint's flat entries lead downhill.
function courseCrests(track, mapId) {
  if (mapId !== 'summit-run' && mapId !== 'palm-sprint') return null;
  const world = createWorld(track);
  const descending = mapId === 'palm-sprint';
  const crests = descending
    ? track.tiles.filter((tile, i) => tile.type === 'down' && track.tiles[i - 1]?.type === 'straight')
    : track.tiles.filter((tile) => tile.type === 'up').slice(0, 2);
  assert.equal(crests.length, descending ? 3 : 2, 'Vorgegebene Kuppen erwartet');
  const peaks = crests.map(() => new Map());
  return {
    observe(id, car, tick) {
      if (car.grounded || car.wheelMask !== 0) return;
      for (const [index, tile] of crests.entries()) {
        const angle = tile.rot * Math.PI / 2;
        const dx = car.x - tile.x * CELL, dz = car.z - tile.z * CELL;
        const { length, roadWidth } = TILE_DEFS[tile.type];
        const lip = (descending ? -1 : 1) * length / 2;
        const pastLip = dx * Math.sin(angle) + dz * Math.cos(angle) - lip;
        const lateral = dx * Math.cos(angle) - dz * Math.sin(angle);
        if (pastLip < 0 || pastLip > CELL || Math.abs(lateral) > roadWidth / 2) continue;
        const gaps = WHEEL_PATCHES.map(({ x, z }) => {
          const foot = wheelFootprint(car, x, z);
          const deck = sampleSurface(world, foot.x, foot.z, foot.y + 0.5, tick);
          return deck ? foot.y - deck.y : 0;
        });
        const gap = Math.min(...gaps);
        if (gap > 0) peaks[index].set(id, Math.max(peaks[index].get(id) ?? 0, gap));
      }
    },
    results(driverCount) {
      return crests.map((tile, index) => {
        const samples = [...peaks[index].values()];
        assert.equal(samples.length, driverCount, 'Fehlender Kuppensprung bei ' + tile.id);
        return {
          tile: tile.id,
          transition: descending ? 'level-to-downhill' : 'uphill-to-level',
          airborneDrivers: samples.length,
          minPeakClearanceMetres: Number(Math.min(...samples).toFixed(3)),
          maxPeakClearanceMetres: Number(Math.max(...samples).toFixed(3)),
        };
      });
    },
  };
}

const mapId = process.argv[2] || 'palm-sprint';
const course = COURSES.find((entry) => entry.id === mapId);
assert.ok(course, 'Strecke unbekannt');
const line = getCourseLine(mapId);
const track = getCourse(mapId);
const checkpointCount = track.tiles.filter((tile) => tile.type === 'checkpoint').length;
const crests = courseCrests(track, mapId);
const dir = await mkdtemp(join(tmpdir(), 'race-course-'));
const server = createRaceServer({ dataDir: dir });
const peers = [];
let timer;
try {
  const { port } = await server.listen(0, '127.0.0.1');
  const endpoint = 'ws://127.0.0.1:' + port + '/ws';
  const host = await client(endpoint, {
    settings: { format: 'single', mapId, raceTime: 360, graceTime: 60 },
  });
  peers.push(host);
  for (let i = 1; i < 8; i++)
    peers.push(
      await client(endpoint, { code: host.code, name: 'Fahrer ' + (i + 1) }),
    );
  const pilots = peers.map(() => makeCourseDriver(line));
  const observations = peers.map(() => ({ checkpoints: new Set([0]), respawns: 0 }));
  assert.ok((await host.cmd({ kind: 'start' })).ok);
  timer = setInterval(() => {
    for (const [i, peer] of peers.entries()) {
      if (peer.state.phase !== 'race' || peer.frame?.phase !== 'race') continue;
      const pose = peer.frame.cars[peer.id];
      if (!pose) continue;
      const car = unpackCar(pose);
      observations[i].checkpoints.add(car.checkpoint);
      observations[i].respawns = Math.max(observations[i].respawns, car.respawns);
      crests?.observe(peer.id, car, peer.frame.tick);
      if (!car.finished)
        peer.send({ type: 'input', seq: ++peer.seq, input: pilots[i](car) });
    }
  }, 50);
  await until(() => peers.every((peer) => peer.state.phase === 'results'), 370000);
  assert.equal(host.state.results.length, 8);
  assert.ok(
    host.state.results.every((r) => r.time > 0 && r.points > 0),
    JSON.stringify(host.state.results),
  );
  for (const peer of peers)
    assert.deepEqual(peer.state.results, host.state.results);
  const allCheckpoints = Array.from({ length: checkpointCount + 1 }, (_, i) => i);
  for (const driver of observations) assert.deepEqual([...driver.checkpoints], allCheckpoints);
  const boardURL = 'http://127.0.0.1:' + port + '/api/leaderboard?course=' + encodeURIComponent(mapId);
  let board;
  for (const peer of peers) {
    const response = await fetch(boardURL, { headers: { Authorization: 'Bearer ' + peer.guestKey } });
    assert.equal(response.status, 200);
    board = await response.json();
    const entry = host.state.results.find((row) => row.id === peer.id);
    assert.equal(board.personal?.time, entry.personalTime);
    assert.equal(board.personal?.name, entry.name);
    assert.equal(board.total, peers.length);
  }
  console.log(
    JSON.stringify({
      course: course.name,
      metres: course.length,
      checkpointsPerDriver: checkpointCount,
      respawns: observations.map((driver) => driver.respawns),
      times: host.state.results.map((r) => r.time),
      leaderboardEntries: board.total,
      ...(crests && { crests: crests.results(peers.length) }),
      metrics: server.metrics(),
    }),
  );
} finally {
  clearInterval(timer);
  for (const p of peers) p.close();
  await server.close();
  await rm(dir, { recursive: true, force: true });
}
