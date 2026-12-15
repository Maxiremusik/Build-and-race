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

test('only personal access renews a guest, including a room reconnect with an existing ticket', async t => {
  const { dir, api, request, json, board, publish, room } = await setup(t);
  const { guestKey: key, id } = await json(request('tracks', publish));
  const db = new DatabaseSync(join(dir, 'build-race.sqlite'));
  t.after(() => db.close());
  const age = () => db.exec('UPDATE guests SET expires_at=1');
  const expiry = () => db.prepare('SELECT expires_at FROM guests').get().expires_at;
  age();
  await json(request('tracks/' + id));
  await json(api(board));
  await json(request('rooms', undefined, key));
  assert.equal((await api('leaderboard?layout=invalid', undefined, key)).status, 400);
  assert.equal((await request('tracks/999', undefined, key)).status, 404);
  await json(request('erasure', { confirm: true }, key));
  assert.equal(expiry(), 1);
  for (const use of [
    () => json(api(board, undefined, key)),
    () => json(request('tracks', undefined, key)),
    () => json(request('tracks/' + id, undefined, key)),
    () => json(request('tracks/' + id + '/vote', { vote: 1 }, key)),
    () => json(request('tracks', publish, key)),
  ]) {
    age();
    const result = await use();
    assert.ok(expiry() > Date.now());
    assert.doesNotMatch(JSON.stringify(result), /expires_at/);
  }
  age();
  const host = await room({ guestKey: key });
  assert.ok(expiry() > Date.now());
  age();
  await room({ code: host.code, token: host.token, guestKey: key });
  assert.ok(expiry() > Date.now());
});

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
  assert.equal(a.hidden, true);
  assert.equal((await request('tracks/' + a.id)).status, 404);
  assert.equal((await json(request('tracks/' + a.id, undefined, key))).track.name, a.name);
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

test('AutoMod accepts a suspect rename privately, hides the author replay and clears live wishes', async t => {
  const { request, api, json, cases, act, room, board, publish, track, run, token, dir } = await setup(t);
  const a = await json(request('tracks', publish));
  const b = await json(request('tracks', { ...publish, author: 'Pilot B' }));
  const key = a.guestKey;
  const result = await json(api('leaderboard', run, key));
  const replay = 'leaderboard/replay/' + result.personal.replayId;
  await json(api('leaderboard', { ...run, name: 'Pilot B' }, b.guestKey));
  const selection = { communityId: a.id, settings: { mapId: 'custom' } };
  const live = await room(selection);
  const raw = await room({ guestKey: key, track, settings: selection.settings });
  const host = await room({ listed: true });
  const guest = await room({ code: host.code, guestKey: b.guestKey });
  const wish = { kind: 'suggest', course: 'community-' + a.id };
  assert.ok((await guest.cmd(wish)).ok);
  await until(() => host.state.players[1].suggestion);
  const suspect = { ...publish, track: { ...track, name: 'Idiot Speedway' } };
  const hidden = await json(request('tracks', suspect, key));
  assert.equal(hidden.hidden, true);
  assert.equal(hidden.id, a.id);
  assert.equal(hidden.name, suspect.track.name);
  await until(() => live.ws.readyState === 3 && raw.ws.readyState === 3 && !host.state.players[1].suggestion);
  for (const auth of [undefined, b.guestKey]) {
    const page = await json(request('tracks', undefined, auth));
    assert.deepEqual(page.tracks.map(row => row.id), [b.id]);
    assert.equal((await request('tracks/' + a.id, undefined, auth)).status, 404);
    assert.equal((await api(replay, undefined, auth)).status, 404);
    assert.deepEqual((await json(api(board, undefined, auth))).entries.map(row => row.name), ['Pilot B']);
  }
  assert.equal((await json(request('tracks/' + a.id, undefined, key))).track.name, suspect.track.name);
  assert.ok((await json(request('tracks', undefined, key))).tracks.find(row => row.id === a.id).hidden);
  assert.equal((await request('tracks/' + a.id + '/vote', { vote: 1 }, b.guestKey)).status, 404);
  assert.equal((await guest.cmd(wish)).ok, false);
  await assert.rejects(room(selection), /nicht gefunden/);
  await assert.rejects(room({ code: live.code }), /nicht gefunden/);
  await assert.rejects(room({ track: suspect.track, settings: selection.settings }), /nicht gefunden/);
  await assert.rejects(room({ guestKey: key, track, settings: selection.settings }), /nicht gefunden/);
  const reopened = openStore(dir);
  assert.equal(reopened.communityTrack(a.id, null), null);
  assert.equal(reopened.communityTrack(a.id, reopened.ownerOf(key)).hidden, true);
  reopened.close();

  await json(request('tracks', suspect, key));
  const queue = await cases();
  assert.equal(queue.length, 1);
  const [{ id, kind, state }] = queue;
  assert.deepEqual([kind, state], ['automod', 'hidden']);
  assert.equal((await request('moderation', { id, action: 'restore' }, key)).status, 403);
  const detail = await json(request('moderation?id=' + id, undefined, token));
  assert.equal(detail.reason, 'title');
  assert.deepEqual(detail.track, suspect.track);
  await act(id, 'restore');
  assert.equal((await json(request('tracks/' + a.id))).name, suspect.track.name);
  assert.equal((await api(replay)).status, 200);
  assert.equal((await json(request('tracks', suspect, key))).hidden, undefined);
  assert.deepEqual(await cases(), []);
  const changed = { ...suspect, track: { ...track, name: 'Idiot Speedway 2' } };
  assert.equal((await json(request('tracks', changed, key))).hidden, true);
  const [second] = await cases();
  await json(request('tracks', { ...suspect, author: 'Pilot C' }, key));
  assert.equal((await request('moderation', { id: second.id, action: 'restore' }, token)).status, 404);
  await act((await cases())[0].id, 'anonymize');
  assert.equal((await json(request('tracks/' + a.id))).track.name, 'Community Track');
  assert.deepEqual(await cases(), []);
});

test('AutoMod also checks authors, clears corrected titles and removes only the held upload', async t => {
  const { request, json, cases, act, publish, token } = await setup(t);
  const a = await json(request('tracks', { ...publish, author: 'D.r.e.c.k.s.a.u' }));
  const b = await json(request('tracks', publish));
  assert.equal(a.hidden, true);
  assert.equal(a.author, 'Gastfahrer');
  const [item] = await cases();
  assert.equal((await json(request('moderation?id=' + item.id, undefined, token))).reason, 'author');
  const fixed = await json(request('tracks', publish, a.guestKey));
  assert.equal(fixed.id, a.id);
  assert.equal(fixed.hidden, undefined);
  assert.deepEqual(await cases(), []);
  await json(request('tracks', { ...publish, track: { ...publish.track, name: 'F.u.c.k' } }, a.guestKey));
  await act((await cases())[0].id, 'remove');
  assert.equal((await request('tracks/' + a.id, undefined, a.guestKey)).status, 404);
  assert.equal((await request('tracks/' + b.id)).status, 200);
  assert.deepEqual(await cases(), []);
});

test('anonymization survives hide/restore and a deletion receipt never authorizes a new publication', async t => {
  const { request, json, cases, act, publish, token, report, room } = await setup(t);
  const a = await json(request('tracks', publish));
  const key = a.guestKey;
  for (const kind of ['driver', 'title']) {
    await report(kind, { trackId: a.id });
    await act((await cases())[0].id, 'anonymize');
    await report(kind, { trackId: a.id });
    const [{id}] = await cases();
    await act(id, 'hide');
    await act(id, 'restore');
  }
  const again = await json(request('tracks', publish, key));
  assert.equal(again.author, 'Gastfahrer');
  assert.equal(again.name, 'Community Track');
  const { receipt } = await json(request('erasure', { confirm: true }, key));
  assert.ok(receipt && receipt !== key);
  assert.equal((await json(request('erasure', { confirm: true }, key))).receipt, receipt);
  const [{ id }] = await cases();
  assert.equal((await json(request('moderation?id=' + id, undefined, token))).receipt, receipt);
  assert.equal((await request('moderation', { id, action: 'erase' }, receipt)).status, 403);
  await act(id, 'erase');
  assert.equal((await request('tracks', publish, key)).status, 401);
  await assert.rejects(room({ guestKey: key }), /Fahrerprofil/);
});

test('erasing a guest removes private submissions but keeps an active manual layout block reviewable', async t => {
  const { request, json, cases, act, report, publish, token } = await setup(t);
  const a = await json(request('tracks', publish));
  await report('layout', { trackId: a.id });
  const [item] = await cases();
  await act(item.id, 'hide');
  const other = { ...publish, track: { ...publish.track, theme: 'neon', name: 'Idiot' } };
  await json(request('tracks', other, a.guestKey));
  await json(request('erasure', { confirm: true }, a.guestKey));
  await act((await cases()).find(r => r.kind === 'erasure').id, 'erase');
  assert.deepEqual((await cases()).map(r => r.kind), ['layout']);
  const review = await json(request('moderation?id=' + item.id, undefined, token));
  assert.equal(review.label, null);
  assert.equal(review.track, null);
  await act(item.id, 'restore');
  assert.equal((await request('tracks', publish)).status, 200);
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
    assert.equal(store.communityTrack(37, 'b'), null);
    const course = store.communityTrack(37, 'a');
    assert.equal(course.hidden, true);
    assert.equal(course.track.name, 'Community Track');
    assert.equal(course.author, 'Gastfahrer');
    assert.equal(course.likes, 1);
    const [{ id }] = store.review(new URL('https://example.invalid/')).reports;
    store.moderate({ id, action: 'anonymize' });
    assert.equal(store.communityTrack(37, 'b').vote, 1);
    const [old] = store.leaderboard(layout, 'standard', 'a').entries;
    assert.equal(old.name, 'Gastfahrer');
    assert.equal(old.time, 12.34);
    assert.equal(old.replayId, undefined);
    assert.match(old.reportId, /^[a-f0-9]{32}$/);
  } finally { store.close(); }
});

test('raw lobby reports lose the uploaded title and geometry on erasure without losing the restore handle', async t => {
  const { request, room, track, report, cases, act, json, token } = await setup(t);
  const host = await room({ settings: { mapId: 'custom' }, track });
  await report('layout', { room: host.code, revision: host.state.revision });
  const [{ id }] = await cases();
  await act(id, 'hide');
  await json(request('erasure', { confirm: true }, host.guestKey));
  await act((await cases()).find(r => r.kind === 'erasure').id, 'erase');
  const info = await json(request('moderation?id=' + id, undefined, token));
  assert.equal(info.track, null);
  assert.equal(info.label, null);
  await act(id, 'restore');
  assert.deepEqual(await cases(), []);
});
