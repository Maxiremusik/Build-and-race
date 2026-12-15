import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRaceServer } from '../server/index.js';
import { layoutId } from '../server/ranked-layout.js';
import { openStore } from '../server/store.js';
import { RULESET, createWorld, spawnCar, stepCar } from '../shared/physics.js';
import { dragTrack } from './support/drag-track.js';
import { client, until } from './support/ws-driver.js';

async function setup(t, token = randomBytes(32).toString('hex')) {
  const dir = await mkdtemp(join(tmpdir(), 'br-moderation-'));
  const server = createRaceServer({ dataDir: dir, moderationToken: token });
  const { port } = await server.listen(0, '127.0.0.1');
  const api = (path, body, key) => fetch('http://127.0.0.1:' + port + '/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
    body: JSON.stringify(body),
  });
  const request = (path, ...args) => api('community/' + path, ...args);
  const json = async promise => {
    const res = await promise;
    const body = await res.json();
    assert.equal(res.status, 200, body.error);
    return body;
  };
  const cases = async () => (await json(request('moderation', undefined, token))).reports;
  const act = (id, action) => json(request('moderation', { id, action }, token));
  const report = (kind, ref) => json(request('reports', { kind, ...ref }));
  const room = options => client('ws://127.0.0.1:' + port + '/ws', options);
  const track = dragTrack();
  const world = createWorld(track), car = spawnCar(world);
  let ticks = 0;
  while (!car.finished && ticks < 1200) stepCar(world, car, { gas: 1 }, ++ticks);
  const run = { ruleset: RULESET, track, name: 'Pilot A', publication: 1, inputs: [[ticks, 1000, 0, 0, 0]] };
  const publish = { track, author: run.name, publication: 1 };
  const board = 'leaderboard?layout=' + layoutId(track);
  t.after(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { dir, api, request, room, json, act, token, cases, report, track, publish, run, board };
}

test('public writes need explicit permission and only operators may read or change reports', async t => {
  const { request, api, room, run, publish, token, json, cases, report } = await setup(t);
  assert.equal((await request('tracks', { ...publish, publication: false })).status, 403);
  assert.equal((await api('leaderboard', { ...run, publication: undefined })).status, 422);
  await assert.rejects(room({ publication: undefined }), /Freigabe/);
  const a = await room({ name: 'https://test.invalid' });
  const b = await room({ name: 'Pilot B', code: a.code });
  assert.equal(a.state.players[0].name, 'Gastfahrer');
  await assert.rejects(room({ code: a.code, token: a.token, guestKey: b.guestKey }), /Wiederbeitritt/);
  assert.ok((await b.cmd({ kind: 'profile', name: 'f.u.c.k' })).ok);
  await until(() => a.state.players[1].name === 'Gastfahrer');
  await report('driver', { room: a.code, player: b.id, text: 'ignored' });
  await report('driver', { room: a.code, player: b.id });
  assert.equal((await request('reports', { kind: 'layout', room: a.code })).status, 404);
  assert.equal((await request('reports', { kind: 'erase', player: a.id })).status, 400);
  const reports = await cases();
  assert.equal(reports.length, 1);
  assert.deepEqual(Object.keys(reports[0]).sort(), ['created', 'id', 'kind', 'label', 'state']);
  const { id } = reports[0];
  for (const key of [null, a.guestKey, b.guestKey, randomBytes(32).toString('hex')]) {
    assert.equal((await request('moderation', undefined, key)).status, 403);
    assert.equal((await request('moderation?id=' + id, undefined, key)).status, 403);
    assert.equal((await request('moderation', { id, action: 'remove' }, key)).status, 403);
  }
  assert.equal((await request('moderation', { id, action: 'erase' }, token)).status, 400);
  assert.ok((await json(request('moderation', { id, action: 'dismiss' }, token))).ok);
  assert.deepEqual(await cases(), []);
  const disabled = await setup(t, '');
  assert.equal((await disabled.request('moderation', undefined, token)).status, 403);
});

test('layout decisions cover catalog, detail, votes, raw copies, invitations, wishes, board, archive and replay', async t => {
  const { request, api, room, json, publish, run, board, cases, act, report, track, token, dir } = await setup(t);
  const a = await json(request('tracks', publish));
  const b = await json(api('leaderboard', { ...run, name: 'Pilot B' }));
  assert.notEqual(a.guestKey, b.guestKey);
  const entry = 'tracks/' + a.id, replay = 'leaderboard/replay/' + b.personal.replayId;
  const selection = { communityId: a.id, settings: { mapId: 'custom' } };
  const host = await room({ listed: true, guestKey: a.guestKey });
  const guest = await room({ code: host.code, guestKey: b.guestKey });
  const live = await room({ listed: true, ...selection });
  const raw = await room({ track, settings: selection.settings });
  const wish = { kind: 'suggest', course: 'community-' + a.id };
  assert.ok((await guest.cmd(wish)).ok);
  await until(() => host.state.players[1].suggestion);
  const renamed = { ...track, name: 'Test B' };
  await json(request('tracks', { ...publish, track: renamed }, a.guestKey));
  await until(() => live.state.track.name === renamed.name && host.state.players[1].suggestion.name === renamed.name);
  await report('layout', { trackId: a.id });
  const [{ id }] = await cases();
  assert.deepEqual((await json(request('moderation?id=' + id, undefined, token))).track, renamed);
  assert.equal((await api(replay)).status, 200);
  const store = openStore(dir);
  t.after(() => store.close());
  const owner = store.ownerOf(b.guestKey);
  store.saveRound('test', 1, b.layout, track, [{ owner, player: 'A', summary: { version: b.layout } }]);
  await act(id, 'hide');
  await until(() => live.ws.readyState === 3 && raw.ws.readyState === 3 && !host.state.players[1].suggestion);
  assert.deepEqual((await json(request('rooms'))).rooms.map(r => r.code), [host.code]);
  assert.deepEqual((await json(request('tracks'))).tracks, []);
  assert.equal((await request(entry)).status, 404);
  assert.equal((await request(entry + '/vote', { vote: 1 }, b.guestKey)).status, 404);
  assert.equal((await api(board)).status, 404);
  assert.equal((await api('leaderboard/query', { track })).status, 404);
  assert.equal((await api(replay)).status, 404);
  assert.equal((await api('leaderboard', run, b.guestKey)).status, 404);
  assert.deepEqual(store.archive(owner), { tracks: [], results: [] });
  assert.equal(store.readTrack(owner, b.layout), null);
  await assert.rejects(room({ code: live.code }), /Raum nicht gefunden/);
  await assert.rejects(room(selection), /nicht gefunden/);
  const copy = { ...track, name: 'New', tiles: track.tiles.toReversed() };
  await assert.rejects(room({ settings: selection.settings, track: copy }), /nicht gefunden/);
  assert.equal((await request('tracks', { ...publish, track: copy }, b.guestKey)).status, 404);
  assert.equal((await guest.cmd(wish)).ok, false);
  assert.equal((await host.cmd({ kind: 'settings', ...selection })).ok, false);
  assert.equal((await host.cmd({ kind: 'settings', settings: selection.settings, track: copy })).ok, false);
  await act(id, 'restore');
  assert.equal((await api(replay)).status, 200);
  assert.ok((await guest.cmd(wish)).ok);
  await report('layout', { trackId: a.id });
  await act((await cases())[0].id, 'remove');
  assert.equal((await api(replay)).status, 404);
  assert.equal((await request(entry)).status, 404);
  assert.equal((await request('tracks', publish, a.guestKey)).status, 404);
  const other = await json(request('tracks', { ...publish, track: { ...track, theme: 'neon' } }, a.guestKey));
  assert.notEqual(other.id, a.id);
});

test('renames, anonymization, profile restrictions and verified guest erasure also cover replays and votes', async t => {
  const { request, api, json, room, run, board, report, cases, act, publish, track, dir } = await setup(t);
  const a = await json(request('tracks', { ...publish, author: 'test@example.invalid',
    track: { ...track, name: 'Test\u202e123' } }));
  const key = a.guestKey;
  assert.equal(a.author, 'Gastfahrer');
  assert.equal(a.name, 'Community Track');
  assert.equal((await json(request('tracks/' + a.id))).track.name, a.name);
  const again = await json(request('tracks', publish, key));
  assert.equal(again.id, a.id);
  await report('title', { trackId: a.id });
  await act((await cases())[0].id, 'anonymize');
  assert.equal((await json(request('tracks', publish, key))).name, 'Community Track');
  const b = await json(request('tracks', { ...publish, author: 'Pilot B', track: { ...track, theme: 'neon' } }));
  const second = 'tracks/' + b.id;
  await json(request(second + '/vote', { vote: 1 }, key));
  await json(request('tracks/' + a.id + '/vote', { vote: -1 }, b.guestKey));
  const best = await json(api('leaderboard', run, key));
  const replay = 'leaderboard/replay/' + best.personal.replayId;
  const publicEntry = (await json(api(board))).entries[0];
  assert.match(publicEntry.reportId, /^[a-f0-9]{32}$/);
  assert.ok(!('owner' in publicEntry));
  await report('driver', { run: publicEntry.reportId });
  const [{ id }] = await cases();
  const lobby = await room({ guestKey: key, listed: true });
  await act(id, 'hide');
  await until(() => lobby.ws.readyState === 3);
  assert.equal((await json(api(board))).total, 0);
  assert.equal((await api(replay)).status, 404);
  assert.equal((await request('tracks/' + a.id)).status, 404);
  assert.equal((await request('tracks', publish, key)).status, 403);
  await assert.rejects(room({ guestKey: key }), /gesperrt/);
  await act(id, 'anonymize');
  assert.equal((await json(api(replay))).name, 'Gastfahrer');
  assert.equal((await json(request('tracks/' + a.id))).author, 'Gastfahrer');
  assert.equal((await json(api('leaderboard', run, key))).personal.name, 'Gastfahrer');
  assert.equal((await request('erasure', { confirm: true })).status, 403);
  await json(request('erasure', { confirm: true }, key));
  const [ticket] = await cases();
  assert.equal(ticket.kind, 'erasure');
  assert.equal((await request('moderation', { id: ticket.id, action: 'erase' }, key)).status, 403);
  await act(ticket.id, 'erase');
  assert.deepEqual(await cases(), []);
  assert.equal((await json(api(board))).total, 0);
  assert.equal((await api(replay)).status, 404);
  assert.equal((await request('tracks/' + a.id)).status, 404);
  assert.equal((await json(request(second))).likes, 0);
  const db = new DatabaseSync(join(dir, 'build-race.sqlite'));
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    for (const [table, count] of Object.entries({ guests: 1, community_tracks: 1, best_runs: 0,
      best_replays: 0, community_votes: 0, reports: 0 }))
      assert.equal(db.prepare('SELECT count(*) n FROM ' + table).get().n, count, table);
  } finally { db.close(); }
});
