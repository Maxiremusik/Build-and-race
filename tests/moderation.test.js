import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRaceServer } from '../server/index.js';
import { layoutId } from '../server/ranked-layout.js';
import { openStore } from '../server/store.js';
import { RULESET, createWorld, spawnCar, stepCar } from '../shared/physics.js';
import { dragTrack } from './support/drag-track.js';
import { client, until } from './support/ws-driver.js';

async function setup(t, enabled = true) {
  const dir = await mkdtemp(join(tmpdir(), 'br-moderation-'));
  const token = randomBytes(32).toString('hex');
  const app = createRaceServer({ dataDir: dir, moderationToken: enabled ? token : '' });
  const { port } = await app.listen(0, '127.0.0.1');
  const base = '127.0.0.1:' + port;
  t.after(async () => { await app.close(); await rm(dir, { recursive: true, force: true }); });
  const connect = params => client('ws://' + base + '/ws', params);
  async function request(path, body, key, expected = 200) {
    const res = await fetch('http://' + base + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, expected, path);
    return res.json();
  }
  const admin = (body, status) => request('community/moderation', body, token, status);
  const report = body => request('community/reports', body);
  const publish = (track, key, author = 'Alpha', status) =>
    request('community/tracks', { track, author, publication: 1 }, key, status);
  const track = dragTrack(), world = createWorld(track), car = spawnCar(world);
  let ticks = 0;
  while (!car.finished && ticks < 1800) stepCar(world, car, { gas: 1 }, ++ticks);
  assert.ok(car.finished);
  const run = { track, name: 'Beta', ruleset: RULESET, inputs: [[ticks, 1000, 0, 0, 0]], publication: 1 };
  return { request, connect, admin, report, publish, track, run, dir, token };
}

test('public writes require a current grant, review is disabled without a secret', async t => {
  const { request, connect, admin, track, run } = await setup(t, false);
  await request('community/tracks', { track, author: 'Alpha' }, null, 403);
  await request('leaderboard', { ...run, publication: false }, null, 422);
  await assert.rejects(connect({ listed: true, publication: 0 }), /Freigabe/);
  assert.deepEqual((await request('community/rooms')).rooms, []);
  await admin(undefined, 403);
  await request('community/deletion', { confirm: true }, null, 403);
  await request('community/reports', { kind: 'driver', playerId: 'unknown' }, null, 404);
});

test('upgrade keeps v4 course IDs, votes and historical times while replacing inappropriate names', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'br-upgrade-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const track = { ...dragTrack(), name: 'www.example.invalid' };
  const layout = layoutId(track);
  const db = new DatabaseSync(join(dir, 'build-race.sqlite'));
  db.exec(`PRAGMA user_version=4;
    CREATE TABLE guests(owner TEXT PRIMARY KEY);
    INSERT INTO guests VALUES('a'),('b');
    CREATE TABLE community_tracks(
      id INTEGER PRIMARY KEY, owner TEXT, layout TEXT, author TEXT, name TEXT, theme TEXT, track TEXT,
      published_at INTEGER, likes INTEGER, dislikes INTEGER, UNIQUE(owner,layout));
    CREATE TABLE community_votes(track_id INTEGER, owner TEXT, vote INTEGER, PRIMARY KEY(track_id,owner));
    INSERT INTO community_votes VALUES(37,'b',1);
    CREATE TABLE best_runs(layout TEXT, ruleset TEXT, mode TEXT, owner TEXT, name TEXT, millis INTEGER,
      PRIMARY KEY(layout, ruleset, mode, owner));`);
  db.prepare("INSERT INTO community_tracks VALUES(37,'a',?,'F!ck',?,?,?,10,1,0)")
    .run(layout, track.name, track.theme, JSON.stringify(track));
  db.prepare("INSERT INTO best_runs VALUES(?,'previous','standard','b','F!ck',12340)").run(layout);
  db.close();
  const store = openStore(dir);
  try {
    const course = store.communityTrack(37, 'b');
    assert.equal(course.track.name, 'Community-Strecke');
    assert.equal(course.author, 'Gastfahrer');
    assert.equal(course.likes, 1);
    assert.equal(course.vote, 1);
    const [old] = store.leaderboard(layout, 'standard', 'b').entries;
    assert.equal(old.name, 'Gastfahrer');
    assert.equal(old.time, 12.34);
    assert.equal(old.replayId, undefined);
    assert.equal(store.runTarget(old.reportId).owner, 'b');
  } finally { store.close(); }
});

test('a layout block covers existing rooms, wishes, raw copies, votes, ranking and replay', async t => {
  const { request, connect, admin, report, publish, track, run, dir, token } = await setup(t);
  const a = await publish(track);
  const b = await request('leaderboard', run);
  const path = 'community/tracks/' + a.id;
  const replay = 'leaderboard/replay/' + b.personal.replayId;
  const code = { settings: { mapId: 'custom' }, communityId: a.id };
  const active = await connect({ ...code, listed: true, guestKey: a.guestKey });
  const waiting = await connect({ listed: true, guestKey: b.guestKey });
  const wish = { kind: 'suggest', course: 'community-' + a.id };
  assert.ok((await waiting.cmd(wish)).ok);
  await until(() => waiting.state.players[0].suggestion);
  await assert.rejects(connect({ code: active.code, token: active.token, guestKey: b.guestKey }), /Wiederbeitritt/);
  await request(path + '/vote', { vote: 1 }, b.guestKey);
  await request(replay);
  await report({ kind: 'layout', trackId: a.id });
  await report({ kind: 'layout', room: active.code });
  const { reports } = await admin();
  assert.equal(reports.length, 1);
  const id = reports[0].id;
  const detail = await request('community/moderation?id=' + id, undefined, token);
  assert.deepEqual(detail.track, track);
  assert.ok(!('owner' in detail) && !('reporter' in detail) && !('guestKey' in detail));
  for (const key of [undefined, a.guestKey, b.guestKey]) {
    await request('community/moderation', undefined, key, 403);
    await request('community/moderation', { id, action: 'hide' }, key, 403);
  }
  await admin({ id, action: 'hide' });
  await until(() => !waiting.state.players[0].suggestion && active.ws.readyState === 3);
  assert.deepEqual((await request('community/rooms')).rooms.map(r => r.code), [waiting.code]);
  assert.deepEqual((await request('community/tracks')).tracks, []);
  await request(path, undefined, a.guestKey, 404);
  await request(path + '/vote', { vote: 1 }, b.guestKey, 404);
  await request(replay, undefined, undefined, 404);
  await request('leaderboard?layout=' + b.layout, undefined, b.guestKey, 404);
  await request('leaderboard/query', { track }, null, 404);
  await request('leaderboard', run, b.guestKey, 404);
  assert.equal((await waiting.cmd(wish)).ok, false);
  assert.equal((await waiting.cmd({ kind: 'settings', ...code })).ok, false);
  await assert.rejects(connect({ code: active.code }), /Raum nicht gefunden/);
  await assert.rejects(connect(code), /nicht gefunden/);
  const copy = { ...track, name: 'Kopie', tiles: track.tiles.toReversed() };
  await assert.rejects(connect({ track: copy, settings: code.settings }), /nicht gefunden/);
  await publish(copy, b.guestKey, 'Beta', 404);
  const reopened = openStore(dir);
  try {
    assert.equal(reopened.communityTrack(a.id, null), null);
    assert.equal(reopened.readReplay(b.personal.replayId), null);
  } finally { reopened.close(); }
  await admin({ id, action: 'restore' });
  assert.equal((await request(path)).likes, 1);
  assert.equal((await request(replay)).name, 'Beta');
  await admin({ id, action: 'remove' });
  await request(path, undefined, null, 404);
  await publish(copy, a.guestKey, 'Alpha', 404);
  assert.notEqual((await publish({ ...track, theme: 'neon' }, a.guestKey)).id, a.id);
});

test('names, anonymous replacements, hidden drivers and authenticated deletion across two profiles', async t => {
  const { request, connect, admin, report, publish, track, run, dir } = await setup(t);
  const a = await publish({ ...track, name: 'Spam.invalid@example.invalid' }, null, 'F U C K');
  assert.deepEqual([a.author, a.name], ['Gastfahrer', 'Community-Strecke']);
  const renamed = await publish(track, a.guestKey);
  assert.equal(renamed.id, a.id);
  const path = 'community/tracks/' + a.id;
  const result = await request('leaderboard', { ...run, name: 'ＮＡＺＩ' }, a.guestKey);
  assert.equal(result.personal.name, 'Gastfahrer');
  const board = await request('leaderboard', { ...run, name: 'Alpha' }, a.guestKey);
  const replay = 'leaderboard/replay/' + board.personal.replayId;
  const b = await request('leaderboard', run);
  const other = await publish({ ...track, theme: 'neon' }, b.guestKey, 'Beta');
  const otherPath = 'community/tracks/' + other.id;
  await request(otherPath + '/vote', { vote: 1 }, a.guestKey);
  const lobby = await connect({ name: 'F!ck', listed: true, guestKey: a.guestKey });
  assert.equal(lobby.state.players[0].name, 'Gastfahrer');
  assert.ok((await lobby.cmd({ kind: 'profile', name: 'www.example.com' })).ok);
  assert.equal((await request('community/rooms')).rooms[0].host, 'Gastfahrer');
  assert.ok((await lobby.cmd({ kind: 'profile', name: 'Alpha' })).ok);
  await report({ kind: 'driver', runId: board.entries[0].reportId });
  await report({ kind: 'driver', room: lobby.code, playerId: lobby.id });
  await report({ kind: 'driver', trackId: a.id });
  const { reports } = await admin();
  assert.equal(reports.length, 1);
  const id = reports[0].id;
  await admin({ id, action: 'hide' });
  await request(path, undefined, null, 404);
  await request(replay, undefined, null, 404);
  const remaining = await request('leaderboard/query', { layout: layoutId(track) }, a.guestKey);
  assert.equal(remaining.total, 1);
  assert.equal(remaining.personal, null);
  assert.equal(remaining.entries[0].name, 'Beta');
  await assert.rejects(connect({ guestKey: a.guestKey }), /gesperrt/);
  await publish(track, a.guestKey, 'Alpha', 403);
  await admin({ id, action: 'anonymize' });
  assert.equal((await request(replay)).name, 'Gastfahrer');
  assert.equal((await request(path)).author, 'Gastfahrer');
  assert.equal((await publish(track, a.guestKey)).author, 'Gastfahrer');
  await report({ kind: 'title', trackId: a.id });
  await admin({ id: (await admin()).reports[0].id, action: 'anonymize' });
  assert.equal((await request(path)).track.name, 'Community-Strecke');
  const deletion = await request('community/deletion', { confirm: true }, a.guestKey);
  assert.equal((await admin()).reports[0].kind, 'deletion');
  await admin({ id: deletion.id, action: 'remove' });
  await request(path, undefined, null, 404);
  await request(replay, undefined, null, 404);
  assert.equal((await request(otherPath)).likes, 0);
  await request('leaderboard', run, a.guestKey, 401);
  await publish(track, a.guestKey, 'Alpha', 401);
  assert.deepEqual((await admin()).reports, []);
  assert.equal((await request('leaderboard/query', { track }, b.guestKey)).personal.time, b.personal.time);
  const reopened = openStore(dir);
  try { assert.equal(reopened.ownerOf(a.guestKey), null); }
  finally { reopened.close(); }
});

test('raw lobby layouts stay reviewable after title replacement and deletion of the uploader', async t => {
  const { request, connect, admin, report, publish, track, token, run } = await setup(t);
  const a = await connect({ listed: true, name: 'Alpha', settings: { mapId: 'custom' }, track });
  const b = await request('leaderboard', run);
  await report({ kind: 'title', room: a.code });
  await report({ kind: 'layout', room: a.code });
  const { reports } = await admin();
  const id = reports.find(r => r.kind === 'layout').id;
  const title = reports.find(r => r.kind === 'title').id;
  await admin({ id: title, action: 'anonymize' });
  const detail = () => request('community/moderation?id=' + id, undefined, token);
  assert.equal((await detail()).track.name, 'Community-Strecke');
  await admin({ id, action: 'hide' });
  const deletion = await request('community/deletion', { confirm: true }, a.guestKey);
  await admin({ id: deletion.id, action: 'remove' });
  const remaining = await detail();
  assert.equal(remaining.state, 'hidden');
  assert.equal(remaining.track, null);
  assert.equal(remaining.label, '');
  await request('leaderboard/replay/' + b.personal.replayId, undefined, undefined, 404);
  await admin({ id, action: 'restore' });
  assert.equal((await publish(track, b.guestKey, 'Beta')).name, 'Community-Strecke');
  assert.equal((await request('leaderboard/replay/' + b.personal.replayId)).name, 'Beta');
  await admin({ id, action: 'dismiss' });
  assert.deepEqual((await admin()).reports, []);
});
