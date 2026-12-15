import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRaceServer } from '../server/index.js';
import { layoutId } from '../server/ranked-layout.js';
import { openStore } from '../server/store.js';
import { createWorld, spawnCar, stepCar, STEP, RULESET } from '../shared/physics.js';
import { dragTrack } from './support/drag-track.js';
import { client, until } from './support/ws-driver.js';

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'build-race-community-'));
  const app = createRaceServer({ dataDir: dir, maxTiles: 10, maxMoving: 0 });
  const { port } = await app.listen(0, '127.0.0.1');
  const base = 'http://127.0.0.1:' + port;
  const request = (path, body, key) => fetch(base + '/api/community/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
    body: JSON.stringify(body),
  });
  t.after(async () => { await app.close(); await rm(dir, { recursive: true, force: true }); });
  return { base, dir, request, joinRoom: params => client('ws://127.0.0.1:' + port + '/ws', params) };
}

test('published layouts, votes, popularity and verified boards are shared across guests and survive reopening', async t => {
  const { request, base, dir } = await setup(t);
  const track = dragTrack();
  const publish = (track, key) => request('tracks', { track, author: 'Nora', publication: 1 }, key);
  assert.equal((await publish({ ...track, tiles: [] })).status, 400);
  assert.equal((await publish({ ...track, tiles: [...track.tiles, { ...track.tiles[1], id: 'extra', x: 1 }] })).status, 400);
  assert.equal((await request('tracks', { track, author: '' })).status, 400);
  assert.equal((await request('tracks/9999/vote', { vote: 1 })).status, 404);
  assert.equal((await request('tracks?offset=-1')).status, 400);
  const first = await (await publish(track)).json();
  const second = await (await publish({ ...track, theme: 'neon' }, first.guestKey)).json();
  assert.notEqual(first.id, second.id);
  const list = async () => (await (await request('tracks')).json()).tracks;
  assert.deepEqual((await list()).map(row => row.id), [second.id, first.id]);
  const item = 'tracks/' + first.id;
  const rate = async (value, key) => (await request(item + '/vote', { vote: value }, key)).json();
  const up = await rate(1);
  assert.deepEqual([up.likes, up.dislikes, up.vote], [1, 0, 1]);
  await Promise.all([rate(1, up.guestKey), rate(1, up.guestKey)]);
  assert.deepEqual((await list()).map(row => row.likes), [1, 0]);
  assert.equal((await list())[0].id, first.id);
  const down = await rate(-1, up.guestKey);
  assert.deepEqual([down.likes, down.dislikes], [0, 1]);
  await rate(0, up.guestKey);
  await rate(-1, first.guestKey);
  await rate(1, up.guestKey);
  assert.equal((await request(item + '/vote', { vote: 2 }, up.guestKey)).status, 400);

  const renamed = { ...track, name: 'Zielgerade' };
  assert.equal((await (await publish(renamed, first.guestKey)).json()).id, first.id);
  const publicEntry = await (await request(item, undefined, up.guestKey)).json();
  assert.deepEqual(publicEntry.track, renamed);
  assert.deepEqual([publicEntry.vote, publicEntry.likes, publicEntry.dislikes], [1, 1, 1]);
  assert.equal((await (await request(item)).json()).vote, 0);
  assert.ok(!('owner' in publicEntry) && !('guestKey' in publicEntry));
  assert.ok((await list()).every(row => !('track' in row) && !('owner' in row)));

  const world = createWorld(track), car = spawnCar(world);
  let ticks = 0;
  while (!car.finished && ticks < 1200) stepCar(world, car, { gas: 1 }, ++ticks, STEP);
  assert.ok(car.finished);
  const best = await (await fetch(base + '/api/leaderboard', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + up.guestKey },
    body: JSON.stringify({ track, name: 'Mira', publication: 1, ruleset: RULESET, inputs: [[ticks, 1000, 0, 0, 0]] }),
  })).json();
  assert.equal(best.layout, layoutId(renamed));
  assert.equal(best.entries[0].name, 'Mira');
  const reopened = openStore(dir);
  try {
    assert.deepEqual(reopened.communityTrack(first.id, reopened.ownerOf(up.guestKey)), publicEntry);
    assert.equal(reopened.leaderboard(layoutId(publicEntry.track), 'standard', null).entries[0].time, best.personal.time);
  } finally { reopened.close(); }
});

test('only waiting public rooms are listed and guests can suggest a published map for the host', async t => {
  const { request, joinRoom } = await setup(t);
  const rooms = async () => (await (await request('rooms')).json()).rooms;
  const track = dragTrack();
  const { id } = await (await request('tracks', { author: 'Nora', track, publication: 1 })).json();
  const privateHost = await joinRoom({});
  const host = await joinRoom({ listed: true, name: 'Host', settings: { mapId: 'custom' }, communityId: id });
  const guest = await joinRoom({ code: host.code });
  t.after(() => { privateHost.close(); host.close(); guest.close(); });
  assert.deepEqual((await rooms()).map(r => [r.code, r.track, r.drivers]), [[host.code, track.name, 2]]);
  assert.deepEqual(guest.state.track, track);
  assert.equal(guest.state.communityId, id);
  const choose = { kind: 'settings', settings: { mapId: 'custom' }, communityId: id };
  assert.equal((await guest.cmd(choose)).ok, false);
  assert.equal((await host.cmd({ ...choose, communityId: id + 1 })).ok, false);
  assert.equal((await host.cmd({ ...choose, track })).ok, false);
  const wish = { kind: 'suggest', course: 'community-' + id };
  assert.equal((await privateHost.cmd(wish)).ok, false);
  assert.equal((await guest.cmd({ ...wish, course: 'missing' })).ok, false);
  assert.ok((await guest.cmd(wish)).ok);
  await until(() => host.state.players.some(p => p.suggestion?.name === track.name));
  assert.ok((await guest.cmd({ ...wish, course: '' })).ok);
  await until(() => host.state.players.every(p => !p.suggestion));
  assert.ok((await host.cmd({ kind: 'settings', settings: { mapId: 'palm-sprint' } })).ok);
  assert.equal((await rooms())[0].track, 'Palm Sprint');
  assert.ok((await host.cmd(choose)).ok);
  assert.ok((await host.cmd({ kind: 'start' })).ok);
  await until(() => guest.state.phase === 'countdown');
  assert.deepEqual(guest.state.track, track);
  assert.equal((await guest.cmd(wish)).ok, false);
  assert.deepEqual(await rooms(), []);
});

test('catalogue pages include equally popular older releases with a deterministic order', async t => {
  const { request } = await setup(t);
  let key;
  const ids = [];
  for (let x = -12; x <= 12; x++) {
    const track = dragTrack();
    track.tiles.forEach(tile => tile.x = x);
    const item = await (await request('tracks', { track, author: 'Nora', publication: 1 }, key)).json();
    key = item.guestKey;
    ids.push(item.id);
  }
  const page = await (await request('tracks')).json();
  const rest = await (await request('tracks?offset=' + page.nextOffset)).json();
  assert.equal(page.tracks.length, 24);
  assert.deepEqual([...page.tracks, ...rest.tracks].map(item => item.id), ids.reverse());
  assert.equal(rest.nextOffset, null);
});
