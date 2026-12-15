import { DatabaseSync } from 'node:sqlite';
import { moderationStore } from './moderation.js';
import { driverName, trackName } from './names.js';
import { builtIn } from './ranked-layout.js';
import { problem } from './json-api.js';
import { RULESET } from '../shared/physics.js';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

export const secret = () => randomBytes(24).toString('hex');
const hash = (value) => createHash('sha256').update(value).digest('hex');
export function openStore(dir) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'build-race.sqlite'));
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 5) {
    db.close();
    throw new Error('Die Datenbank erfordert eine neuere Serverversion.');
  }
  db.function('driver_name', driverName);
  db.function('track_name', trackName);
  db.function('official', layout => Number(builtIn.has(layout)));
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
    CREATE TABLE IF NOT EXISTS community_tracks(
      id INTEGER PRIMARY KEY, owner TEXT NOT NULL REFERENCES guests, layout TEXT NOT NULL,
      author TEXT NOT NULL, name TEXT NOT NULL, theme TEXT NOT NULL, track TEXT NOT NULL,
      published_at INTEGER NOT NULL, likes INTEGER NOT NULL DEFAULT 0, dislikes INTEGER NOT NULL DEFAULT 0,
      UNIQUE(owner,layout)
    );
    CREATE INDEX IF NOT EXISTS community_popular ON community_tracks(likes DESC,published_at DESC,id DESC);
    CREATE TABLE IF NOT EXISTS community_votes(
      track_id INTEGER NOT NULL REFERENCES community_tracks, owner TEXT NOT NULL REFERENCES guests,
      vote INTEGER NOT NULL CHECK(vote IN (-1,1)), PRIMARY KEY(track_id,owner)
    );
    ${version < 5 ? `
      ALTER TABLE best_runs ADD COLUMN report_id TEXT;
      UPDATE best_runs SET report_id=lower(hex(randomblob(16))), name=driver_name(name);
      UPDATE community_tracks SET author=driver_name(author), name=track_name(name),
        track=json_set(track,'$.name',track_name(name));
      UPDATE tracks SET track=json_set(track,'$.name',track_name(json_extract(track,'$.name')));
      UPDATE results SET summary=json_set(summary,'$.course',track_name(json_extract(summary,'$.course')))
        WHERE json_type(summary,'$.course')='text';
      UPDATE results SET summary=json_set(summary,'$.result.name',driver_name(json_extract(summary,'$.result.name')))
        WHERE json_type(summary,'$.result.name')='text';
      CREATE TABLE publication_ids(last_id INTEGER NOT NULL);
      INSERT INTO publication_ids SELECT coalesce(max(id),0) FROM community_tracks;
      CREATE TRIGGER remember_publication AFTER INSERT ON community_tracks
        BEGIN UPDATE publication_ids SET last_id=max(last_id,new.id); END;
    ` : ''}
    CREATE UNIQUE INDEX IF NOT EXISTS run_reports ON best_runs(report_id);
    CREATE TABLE IF NOT EXISTS restrictions(
      scope TEXT, target TEXT, state TEXT NOT NULL, PRIMARY KEY(scope,target)
    );
    CREATE TABLE IF NOT EXISTS reports(
      id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, target TEXT NOT NULL,
      label TEXT, track TEXT, created INTEGER NOT NULL, UNIQUE(kind,target)
    );
    CREATE VIEW IF NOT EXISTS visible_tracks AS SELECT * FROM community_tracks
      WHERE owner NOT IN (SELECT target FROM restrictions WHERE scope='driver' AND state!='anonymous')
        AND layout NOT IN (SELECT target FROM restrictions WHERE scope='layout' AND state!='anonymous');
    CREATE VIEW IF NOT EXISTS visible_runs AS SELECT * FROM best_runs
      WHERE owner NOT IN (SELECT target FROM restrictions WHERE scope='driver' AND state!='anonymous')
        AND (official(layout) OR layout NOT IN (SELECT target FROM restrictions WHERE scope='layout' AND state!='anonymous'));
    PRAGMA user_version = 5;
    COMMIT;
  `);
  const moderation = moderationStore(db);
  function publicName(owner, name) {
    if (moderation.restricted('driver', owner)) throw problem(403, 'Profil gesperrt.');
    return moderation.anonymous('driver', owner) ? 'Gastfahrer' : driverName(name);
  }
  function publicTrack(layout, track) {
    if (moderation.restricted('layout', layout)) throw problem(404, 'Community-Strecke nicht gefunden.');
    const name = moderation.anonymous('layout', layout) ? 'Community Track' : trackName(track.name);
    return { ...track, name };
  }
  const lookup = db.prepare('SELECT owner FROM guests WHERE owner=?');
  const guest = db.prepare('INSERT INTO guests VALUES(?)');
  const track = db.prepare(
    'INSERT INTO tracks VALUES(?,?,?,?) ON CONFLICT(owner,version) DO UPDATE SET track=excluded.track,saved_at=excluded.saved_at',
  );
  const result = db.prepare(
    'INSERT OR REPLACE INTO results VALUES(?,?,?,?,?,?)',
  );
  const visibleArchive = "NOT IN (SELECT target FROM restrictions WHERE scope='layout' AND state!='anonymous')";
  const tracks = db.prepare(
    `SELECT version,json_extract(track,'$.name') AS name,saved_at FROM tracks WHERE owner=? AND version ${visibleArchive} ORDER BY saved_at DESC LIMIT 50`,
  );
  const get = db.prepare(
    `SELECT track FROM tracks WHERE owner=? AND version=? AND version ${visibleArchive}`,
  );
  const results = db.prepare(
    `SELECT round,summary,saved_at FROM results WHERE owner=? AND json_extract(summary,'$.version') ${visibleArchive} ORDER BY saved_at DESC LIMIT 50`,
  );
  const saveBest = db.prepare(`
    INSERT INTO best_runs(layout,ruleset,mode,owner,name,millis,report_id) VALUES(?,?,?,?,?,?,lower(hex(randomblob(16))))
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
    JOIN visible_runs USING(layout,ruleset,mode,owner) WHERE id=?
  `);
  const findBest = db.prepare(`
    SELECT r.millis,p.id FROM best_runs r LEFT JOIN best_replays p USING(layout,ruleset,mode,owner)
    WHERE r.layout=? AND r.ruleset=? AND r.mode=? AND r.owner=?
  `);
  const candidates = `
    SELECT r.owner,r.name,r.millis,r.report_id,p.id,p.splits FROM visible_runs r
    LEFT JOIN best_replays p USING(layout,ruleset,mode,owner)
    WHERE r.layout=? AND r.mode=?`;
  // For equally fast runs by one guest, prefer available footage, then current physics.
  const tieOrder = 'p.id IS NULL, r.ruleset != ?, r.ruleset';
  const fastest = db.prepare(candidates + ' ORDER BY r.millis,r.owner,' + tieOrder);
  const fastestOwn = db.prepare(candidates + ' AND r.owner=? ORDER BY r.millis,' + tieOrder + ' LIMIT 1');
  const guestCount = db.prepare(
    'SELECT COUNT(DISTINCT owner) AS total FROM visible_runs WHERE layout=? AND mode=?',
  );
  const personalStanding = db.prepare(`
    SELECT COUNT(*) AS total, 1 + COUNT(*) FILTER (WHERE best < ?) AS rank FROM (
      SELECT MIN(millis) AS best FROM visible_runs WHERE layout=? AND mode=? GROUP BY owner
    )
  `);
  // Never recycle a removed course ID held by an old invitation or catalogue page.
  const publish = db.prepare(`
    INSERT INTO community_tracks(id,owner,layout,author,name,theme,track,published_at)
    VALUES((SELECT last_id+1 FROM publication_ids),?,?,?,?,?,?,?)
    ON CONFLICT(owner,layout) DO UPDATE SET author=excluded.author,name=excluded.name,track=excluded.track
    RETURNING id,name,theme,author,likes,dislikes
  `);
  const publicFields = 't.id,t.name,t.theme,t.author,t.likes,t.dislikes';
  const browse = db.prepare(`SELECT ${publicFields} FROM visible_tracks t
    ORDER BY likes DESC,published_at DESC,id DESC LIMIT ? OFFSET ?`);
  const published = db.prepare(`SELECT ${publicFields},t.track,coalesce(v.vote,0) AS vote
    FROM visible_tracks t LEFT JOIN community_votes v ON v.track_id=t.id AND v.owner=? WHERE t.id=?`);
  const publishedName = db.prepare('SELECT name FROM visible_tracks WHERE id=?');
  const previousVote = db.prepare('SELECT vote FROM community_votes WHERE track_id=? AND owner=?');
  const saveVote = db.prepare(`INSERT INTO community_votes VALUES(?,?,?)
    ON CONFLICT(track_id,owner) DO UPDATE SET vote=excluded.vote`);
  const removeVote = db.prepare('DELETE FROM community_votes WHERE track_id=? AND owner=?');
  const countVotes = db.prepare(`UPDATE community_tracks SET likes=likes+?,dislikes=dislikes+? WHERE id=?
    RETURNING likes,dislikes`);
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
    ownerOf, publicName, publicTrack, ...moderation,
    identify(key) {
      const owner = ownerOf(key);
      if (owner) return { key, owner };
      const fresh = secret();
      guest.run(hash(fresh));
      return { key: fresh, owner: hash(fresh) };
    },
    recordBest(layout, ruleset, mode, owner, name, seconds, replay) {
      if (!builtIn.has(layout) && moderation.restricted('layout', layout))
        throw problem(404, 'Community-Strecke nicht gefunden.');
      name = publicName(owner, name);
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
          entries.push(row.owner === owner ? { ...ranked, isMe: true } : { ...ranked, reportId: row.report_id });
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
    publishTrack(owner, layout, author, track) {
      track = publicTrack(layout, track);
      const row = publish.get(owner, layout, publicName(owner, author), track.name, track.theme, JSON.stringify(track), Date.now());
      return { ...row, vote: previousVote.get(row.id, owner)?.vote ?? 0 };
    },
    communityPage(offset) {
      const size = 24;
      const rows = browse.all(size + 1, offset);
      return { tracks: rows.slice(0, size), nextOffset: rows.length > size ? offset + size : null };
    },
    communityTrack(id, owner) {
      const row = published.get(owner, id);
      return row ? { ...row, track: JSON.parse(row.track) } : null;
    },
    communityName(id) {
      return publishedName.get(id)?.name;
    },
    vote(id, owner, vote) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const before = previousVote.get(id, owner)?.vote ?? 0;
        if (vote) saveVote.run(id, owner, vote);
        else removeVote.run(id, owner);
        const counts = countVotes.get(Number(vote === 1) - Number(before === 1),
          Number(vote === -1) - Number(before === -1), id);
        db.exec('COMMIT');
        return { ...counts, vote };
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close() {
      db.close();
    },
  };
}
