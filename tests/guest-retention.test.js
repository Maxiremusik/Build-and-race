import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openStore } from '../server/store.js';
import { createRaceServer } from '../server/index.js';
import { startGuestCleanup } from '../server/guest-retention.js';
import { layoutId } from '../server/ranked-layout.js';
import { RULESET } from '../shared/physics.js';
import { dragTrack } from './support/drag-track.js';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'br-expiry-'));
  let store = openStore(dir);
  const db = new DatabaseSync(join(dir, 'build-race.sqlite'));
  t.after(async () => {
    store.close();
    db.close();
    await rm(dir, { recursive: true, force: true });
  });
  return {
    dir, db, store,
    reopen() {
      store.close();
      store = openStore(dir);
      return store;
    },
    expiry: owner => db.prepare('SELECT expires_at FROM guests WHERE owner=?').get(owner)?.expires_at,
  };
}

test('schema 7 guests get a single grace period, independent of old results or restarts', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2020, 0, 1) });
  const { store, db, reopen, expiry } = await fixture(t);
  const { owner, key } = store.identify();
  const track = dragTrack(), layout = layoutId(track);
  store.saveRound('old', 1, layout, track, [{ owner, player: 'a', summary: { version: layout } }]);
  const profile = db.prepare('SELECT profile FROM guests').get().profile;
  db.exec(`DROP INDEX guest_expiry; DROP INDEX guest_votes; DROP INDEX guest_results;
    DROP INDEX reported_run; ALTER TABLE guests DROP COLUMN expires_at; PRAGMA user_version=7;`);
  t.mock.timers.setTime(Date.UTC(2024, 1, 29, 12));
  const migrated = reopen();
  assert.equal(migrated.ownerOf(key), owner);
  assert.equal(db.prepare('SELECT profile FROM guests').get().profile, profile);
  assert.equal(migrated.archive(owner).results.length, 1);
  const deadline = Date.UTC(2026, 1, 28, 12);
  assert.equal(expiry(owner), deadline);
  t.mock.timers.setTime(deadline - 1);
  const restarted = reopen();
  assert.deepEqual(restarted.purgeInactiveGuests(), []);
  assert.equal(restarted.ownerOf(key), owner);
  assert.equal(expiry(owner), deadline);
  t.mock.timers.setTime(deadline);
  assert.deepEqual(restarted.purgeInactiveGuests(), [owner]);
  assert.deepEqual(restarted.archive(owner), { tracks: [], results: [] });
  assert.throws(() => restarted.identify(key), { status: 401 });
});

test('server startup purges expired profiles, replays, votes and cases even without an admin login', async t => {
  const { dir, db, store } = await fixture(t);
  const a = store.identify(), b = store.identify();
  const track = dragTrack(), layout = layoutId(track);
  const first = store.publishTrack(a.owner, layout, 'Pilot A', track);
  const second = store.publishTrack(b.owner, layout, 'Pilot B', track);
  store.vote(first.id, b.owner, -1);
  store.vote(second.id, a.owner, 1);
  for (const guest of [a, b]) {
    store.recordBest(layout, RULESET, 'standard', guest.owner, 'Pilot', 10, {
      startTick: 0, car: 'sport', color: '#ffaabb', samples: [[0, 0, 0, 0]], splits: [10],
    });
  }
  const board = owner => store.leaderboard(layout, 'standard', owner);
  const deletedReplay = board(a.owner).personal.replayId;
  const keptReplay = board(b.owner).personal.replayId;
  store.report({ kind: 'driver', run: board(b.owner).entries.find(row => !row.isMe).reportId });
  store.erasure(a.owner);
  db.prepare('UPDATE guests SET expires_at=1 WHERE owner=?').run(a.owner);
  const app = createRaceServer({ dataDir: dir });
  t.after(() => app.close());
  assert.equal(store.ownerOf(a.key), null);
  assert.equal(store.ownerOf(b.key), b.owner);
  assert.equal(store.communityTrack(first.id, null), null);
  assert.equal(store.communityTrack(second.id, null).likes, 0);
  assert.equal(store.readReplay(deletedReplay), null);
  assert.equal(store.readReplay(keptReplay).name, 'Pilot');
  assert.equal(board(null).total, 1);
  for (const table of ['community_votes', 'reports', 'reported_runs', 'decisions'])
    assert.equal(db.prepare('SELECT count(*) AS n FROM ' + table).get().n, 0, table);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('hourly cleanup protects connected drivers, rechecks later batches and stops on shutdown', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 31, 14) });
  const { db, store, expiry } = await fixture(t);
  const active = store.identify();
  const expired = Array.from({ length: 21 }, () => store.identify());
  const slots = new Map([[1, { owner: active.owner, ws: {} }], [2, { owner: expired[0].owner, ws: null }]]);
  const changes = [];
  const stop = startGuestCleanup(store, new Map([['room', { slots }]]), change => changes.push(change));
  db.exec('UPDATE guests SET expires_at=rowid');
  t.mock.timers.tick(3600000);
  assert.ok(changes.length > 0 && changes.length < expired.length);
  assert.equal(expiry(active.owner), Date.UTC(2028, 11, 31, 15));
  assert.deepEqual(changes[0], { scope: 'driver', target: expired[0].owner, action: 'erase' });
  const returning = expired.at(-1);
  store.identify(returning.key);
  t.mock.timers.tick(1000);
  assert.equal(changes.length, expired.length - 1);
  assert.equal(store.ownerOf(returning.key), returning.owner);
  stop();
  db.exec('UPDATE guests SET expires_at=1');
  t.mock.timers.tick(3600000);
  assert.equal(store.ownerOf(returning.key), returning.owner);
});

test('a failed cleanup rolls back the whole batch, including counters, and can be retried', async t => {
  const { store, db } = await fixture(t);
  const a = store.identify(), b = store.identify();
  const track = dragTrack();
  const course = store.publishTrack(b.owner, layoutId(track), 'Pilot B', track);
  store.vote(course.id, a.owner, 1);
  db.prepare('UPDATE guests SET expires_at=1 WHERE owner=?').run(a.owner);
  db.exec("CREATE TRIGGER fail BEFORE DELETE ON guests BEGIN SELECT RAISE(ABORT,'test'); END");
  assert.throws(() => store.purgeInactiveGuests(), /test/);
  assert.equal(store.ownerOf(a.key), a.owner);
  assert.equal(store.communityTrack(course.id, null).likes, 1);
  db.exec('DROP TRIGGER fail');
  assert.deepEqual(store.purgeInactiveGuests(), [a.owner]);
  assert.equal(store.communityTrack(course.id, null).likes, 0);
});
