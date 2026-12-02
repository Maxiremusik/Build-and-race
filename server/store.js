import { DatabaseSync } from 'node:sqlite';
import { RULESET } from '../shared/physics.js';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

export const secret = () => randomBytes(24).toString('hex');
const hash = (value) => createHash('sha256').update(value).digest('hex');
export function openStore(dir) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'build-race.sqlite'));
  if (db.prepare('PRAGMA user_version').get().user_version > 3) {
    db.close();
    throw new Error('Die Datenbank erfordert eine neuere Serverversion.');
  }
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    BEGIN;
    CREATE TABLE IF NOT EXISTS guests(owner TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS tracks(
      owner TEXT REFERENCES guests, version TEXT, track TEXT NOT NULL, saved_at INTEGER NOT NULL,
      PRIMARY KEY(owner, version)
    );
    CREATE TABLE IF NOT EXISTS results(
      match TEXT, round INTEGER, owner TEXT REFERENCES guests, player TEXT,
      summary TEXT NOT NULL, saved_at INTEGER NOT NULL, PRIMARY KEY(match, round, player)
    );
    CREATE TABLE IF NOT EXISTS best_runs(
      layout TEXT NOT NULL, ruleset TEXT NOT NULL, mode TEXT NOT NULL,
      owner TEXT NOT NULL REFERENCES guests, name TEXT NOT NULL,
      millis INTEGER NOT NULL CHECK(millis > 0),
      PRIMARY KEY(layout, ruleset, mode, owner)
    );
    CREATE INDEX IF NOT EXISTS best_runs_time ON best_runs(layout,ruleset,mode,millis,owner);
    CREATE INDEX IF NOT EXISTS best_runs_by_owner ON best_runs(layout,mode,owner,millis);
    CREATE INDEX IF NOT EXISTS best_runs_by_time ON best_runs(layout,mode,millis,owner);
    CREATE TABLE IF NOT EXISTS best_replays(
      id TEXT NOT NULL PRIMARY KEY,
      layout TEXT NOT NULL, ruleset TEXT NOT NULL, mode TEXT NOT NULL, owner TEXT NOT NULL,
      start_tick INTEGER NOT NULL, car TEXT NOT NULL, color TEXT NOT NULL,
      splits TEXT NOT NULL, samples TEXT NOT NULL,
      UNIQUE(layout,ruleset,mode,owner),
      FOREIGN KEY(layout,ruleset,mode,owner) REFERENCES best_runs(layout,ruleset,mode,owner)
        ON DELETE CASCADE
    );
    PRAGMA user_version = 3;
    COMMIT;
  `);
  const lookup = db.prepare('SELECT owner FROM guests WHERE owner=?');
  const guest = db.prepare('INSERT INTO guests VALUES(?)');
  const track = db.prepare(
    'INSERT INTO tracks VALUES(?,?,?,?) ON CONFLICT(owner,version) DO UPDATE SET track=excluded.track,saved_at=excluded.saved_at',
  );
  const result = db.prepare(
    'INSERT OR REPLACE INTO results VALUES(?,?,?,?,?,?)',
  );
  const tracks = db.prepare(
    "SELECT version,json_extract(track,'$.name') AS name,saved_at FROM tracks WHERE owner=? ORDER BY saved_at DESC LIMIT 50",
  );
  const get = db.prepare(
    'SELECT track FROM tracks WHERE owner=? AND version=?',
  );
  const results = db.prepare(
    'SELECT round,summary,saved_at FROM results WHERE owner=? ORDER BY saved_at DESC LIMIT 50',
  );
  const saveBest = db.prepare(`
    INSERT INTO best_runs(layout,ruleset,mode,owner,name,millis) VALUES(?,?,?,?,?,?)
    ON CONFLICT(layout,ruleset,mode,owner) DO UPDATE SET
      millis=min(best_runs.millis,excluded.millis), name=excluded.name
  `);
  const saveReplay = db.prepare(`
    INSERT INTO best_replays(id,layout,ruleset,mode,owner,start_tick,car,color,splits,samples)
    VALUES(?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(layout,ruleset,mode,owner) DO UPDATE SET
      id=excluded.id, start_tick=excluded.start_tick, car=excluded.car, color=excluded.color,
      splits=excluded.splits, samples=excluded.samples
  `);
  const removeReplay = db.prepare(
    'DELETE FROM best_replays WHERE layout=? AND ruleset=? AND mode=? AND owner=?',
  );
  const readReplay = db.prepare(`
    SELECT layout,ruleset,mode,name,millis,start_tick,car,color,splits,samples FROM best_replays
    JOIN best_runs USING(layout,ruleset,mode,owner) WHERE id=?
  `);
  const findBest = db.prepare(`
    SELECT r.millis,p.id FROM best_runs r LEFT JOIN best_replays p USING(layout,ruleset,mode,owner)
    WHERE r.layout=? AND r.ruleset=? AND r.mode=? AND r.owner=?
  `);
  const candidates = `
    SELECT r.owner,r.name,r.millis,p.id,p.splits FROM best_runs r
    LEFT JOIN best_replays p USING(layout,ruleset,mode,owner)
    WHERE r.layout=? AND r.mode=?`;
  // For equally fast runs by one guest, prefer available footage, then current physics.
  const tieOrder = 'p.id IS NULL, r.ruleset != ?, r.ruleset';
  const fastest = db.prepare(candidates + ' ORDER BY r.millis,r.owner,' + tieOrder);
  const fastestOwn = db.prepare(candidates + ' AND r.owner=? ORDER BY r.millis,' + tieOrder + ' LIMIT 1');
  const guestCount = db.prepare(
    'SELECT COUNT(DISTINCT owner) AS total FROM best_runs WHERE layout=? AND mode=?',
  );
  const personalStanding = db.prepare(`
    SELECT COUNT(*) AS total, 1 + COUNT(*) FILTER (WHERE best < ?) AS rank FROM (
      SELECT MIN(millis) AS best FROM best_runs WHERE layout=? AND mode=? GROUP BY owner
    )
  `);
  const entry = (row, rank) => ({
    rank, name: row.name, time: row.millis / 1000,
    ...(row.id && { replayId: row.id, splits: JSON.parse(row.splits) }),
  });
  function ownerOf(key) {
    if (typeof key !== 'string' || !/^[a-f0-9]{48}$/.test(key)) return null;
    const owner = hash(key);
    return lookup.get(owner) ? owner : null;
  }
  return {
    ownerOf,
    identify(key) {
      const owner = ownerOf(key);
      if (owner) return { key, owner };
      const fresh = secret();
      guest.run(hash(fresh));
      return { key: fresh, owner: hash(fresh) };
    },
    recordBest(layout, ruleset, mode, owner, name, seconds, replay) {
      const millis = Math.round(seconds * 1000);
      if (!Number.isSafeInteger(millis) || millis <= 0) return;
      const key = [layout, ruleset, mode, owner];
      db.exec('BEGIN IMMEDIATE');
      try {
        const before = findBest.get(...key);
        saveBest.run(...key, name, millis);
        const improved = !before || millis < before.millis;
        // An exact tie can fill a legacy entry that predates replay capture.
        if (replay && (improved || (millis === before.millis && !before.id))) {
          saveReplay.run(randomUUID(), ...key, replay.startTick, replay.car, replay.color,
            JSON.stringify(replay.splits), JSON.stringify(replay.samples));
        } else if (improved && before?.id) {
          removeReplay.run(...key);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    readReplay(id) {
      const row = readReplay.get(id);
      if (!row) return null;
      return { layout: row.layout, ruleset: row.ruleset, mode: row.mode,
        name: row.name, time: row.millis / 1000, startTick: row.start_tick, car: row.car, color: row.color,
        splits: JSON.parse(row.splits), samples: JSON.parse(row.samples) };
    },
    leaderboard(layout, mode, owner) {
      const entries = [], seen = new Set();
      let personal = null, previous = -1, rank = 0;
      db.exec('BEGIN');
      try {
        // The time index puts each guest's winning row first. Stop reading once the
        // first 50 guests are known, even for boards with years of older runs.
        for (const row of fastest.iterate(layout, mode, RULESET)) {
          if (seen.has(row.owner)) continue;
          seen.add(row.owner);
          if (row.millis !== previous) rank = entries.length + 1;
          previous = row.millis;
          const ranked = entry(row, rank);
          if (row.owner === owner) personal = ranked;
          entries.push(row.owner === owner ? { ...ranked, isMe: true } : ranked);
          if (entries.length === 50) break;
        }
        if (entries.length < 50) return { layout, mode, total: entries.length, entries, personal };
        const outside = owner && !personal && fastestOwn.get(layout, mode, owner, RULESET);
        if (outside) {
          const standing = personalStanding.get(outside.millis, layout, mode);
          return { layout, mode, total: standing.total, entries, personal: entry(outside, standing.rank) };
        }
        return { layout, mode, total: guestCount.get(layout, mode).total, entries, personal };
      } finally {
        // The page, count and personal rank refer to the same SQLite read snapshot.
        db.exec('END');
      }
    },
    saveRound(match, round, version, layout, entries) {
      const savedAt = Date.now();
      const serialized = JSON.stringify(layout);
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const { owner, player, summary } of entries) {
          track.run(owner, version, serialized, savedAt);
          result.run(
            match,
            round,
            owner,
            player,
            JSON.stringify(summary),
            savedAt,
          );
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    archive(owner) {
      return {
        tracks: tracks.all(owner),
        results: results
          .all(owner)
          .map((r) => ({ ...r, summary: JSON.parse(r.summary) })),
      };
    },
    readTrack(owner, version) {
      const row = get.get(owner, version);
      return row ? JSON.parse(row.track) : null;
    },
    close() {
      db.close();
    },
  };
}
