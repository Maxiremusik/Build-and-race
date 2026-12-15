import { randomUUID, timingSafeEqual } from 'node:crypto';
import { rankedCourses, layoutId } from './ranked-layout.js';
import { bearerKey, problem, readJson } from './json-api.js';

const official = new Set(rankedCourses.values());
const neutralDriver = 'Gastfahrer';
const neutralTitle = 'Community-Strecke';

// A conservative first pass, supplemented by reports for context, other languages
// and drawings made with tiles. Never store the rejected text for later review.
export function publicName(value, title = false) {
  const fallback = title ? neutralTitle : neutralDriver;
  if (typeof value !== 'string') return fallback;
  const name = value.normalize('NFKC').trim();
  if (!name || name.length > (title ? 80 : 24) || /[\p{C}<>@/\\]/u.test(name) ||
      /(?:https?:|www\.|\.\s*(?:com|de|net|org|io|gg|me|xyz)\b|(?:\d[ .()+-]*){7})/i.test(name))
    return fallback;
  const letters = name.toLowerCase().normalize('NFKD').replace(/ß/g, 'ss').replace(/\p{M}/gu, '')
    .replace(/[013457@$!]/g, c => ({0:'o',1:'i',3:'e',4:'a',5:'s',7:'t','@':'a','$':'s','!':'i'})[c])
    .replace(/[^\p{L}]/gu, '');
  if (!letters || /fuck|fick|shit|scheiss|arschloch|hurensohn|bitch|cunt|nigg[ae]|neger|fotze|porno?|sex|nazi|hitler|killyourself|crazygames(?:admin|staff)/.test(letters))
    return fallback;
  return name;
}

// Run once inside the store's schema transaction. Keep public track IDs stable
// after deletion. Old times without a replay also need an opaque report handle.
export function migrateModeration(db) {
  db.exec(`
    ALTER TABLE best_runs ADD COLUMN report_id TEXT;
    UPDATE best_runs SET report_id=lower(hex(randomblob(16)));
    CREATE UNIQUE INDEX run_report_id ON best_runs(report_id);
    CREATE TABLE moderation_reports(
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, owner TEXT NOT NULL, layout TEXT NOT NULL,
      label TEXT NOT NULL, track TEXT, created_at INTEGER NOT NULL,
      UNIQUE(kind,owner,layout,label)
    );
    CREATE TABLE moderated_drivers(owner TEXT PRIMARY KEY, state TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE moderated_layouts(layout TEXT PRIMARY KEY, state TEXT NOT NULL, official INTEGER NOT NULL,
      hidden INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE retired_tracks(last_id INTEGER NOT NULL);
    INSERT INTO retired_tracks VALUES(0);
    CREATE TRIGGER remember_track_id AFTER DELETE ON community_tracks BEGIN
      UPDATE retired_tracks SET last_id=max(last_id,old.id);
    END;
    CREATE VIEW visible_tracks AS SELECT * FROM community_tracks t WHERE
      NOT EXISTS(SELECT 1 FROM moderated_drivers WHERE owner=t.owner AND hidden)
      AND NOT EXISTS(SELECT 1 FROM moderated_layouts WHERE layout=t.layout AND (hidden OR state='removed'));
    CREATE VIEW visible_runs AS SELECT * FROM best_runs r WHERE
      NOT EXISTS(SELECT 1 FROM moderated_drivers WHERE owner=r.owner AND hidden)
      AND NOT EXISTS(SELECT 1 FROM moderated_layouts WHERE layout=r.layout AND official=0 AND (hidden OR state='removed'));
  `);
  db.function('public_driver', name => publicName(name));
  db.function('public_title', name => publicName(name, true));
  db.exec(`
    UPDATE best_runs SET name=public_driver(name);
    UPDATE community_tracks SET author=public_driver(author), name=public_title(name),
      track=json_set(track,'$.name',public_title(name));
    UPDATE tracks SET track=json_set(track,'$.name',public_title(json_extract(track,'$.name')));
    UPDATE results SET summary=json_set(summary,'$.course',public_title(json_extract(summary,'$.course')));
    UPDATE results SET summary=json_set(summary,'$.result.name',public_driver(json_extract(summary,'$.result.name')))
      WHERE json_type(summary,'$.result.name')='text';
  `);
}

export function moderationStore(db) {
  // A temporary suspension must never undo an earlier permanent name replacement.
  const effective = "CASE WHEN hidden THEN 'hidden' ELSE state END AS state";
  const driverState = db.prepare(`SELECT ${effective} FROM moderated_drivers WHERE owner=?`);
  const layoutState = db.prepare(`SELECT ${effective},official FROM moderated_layouts WHERE layout=?`);
  const getReport = db.prepare('SELECT * FROM moderation_reports WHERE id=?');
  const record = db.prepare(`INSERT INTO moderation_reports VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(kind,owner,layout,label) DO UPDATE SET label=excluded.label RETURNING id`);
  const trackTarget = db.prepare('SELECT owner,layout,author,name,track FROM visible_tracks WHERE id=?');
  const runTarget = db.prepare('SELECT owner,name FROM visible_runs WHERE report_id=?');
  const hidden = state => state === 'hidden' || state === 'removed';
  const isDriver = kind => kind === 'driver' || kind === 'deletion';
  const stateOf = row => (isDriver(row.kind) ? driverState.get(row.owner) : layoutState.get(row.layout))?.state ?? 'open';
  const sql = (query, ...args) => db.prepare(query).run(...args);

  function removeTracks(where, value) {
    sql(`DELETE FROM community_votes WHERE track_id IN (SELECT id FROM community_tracks WHERE ${where}=?)`, value);
    sql(`DELETE FROM community_tracks WHERE ${where}=?`, value);
  }

  function eraseGuest(owner) {
    removeTracks('owner', owner);
    sql(`UPDATE community_tracks SET
        likes=likes-(SELECT count(*) FROM community_votes WHERE track_id=community_tracks.id AND owner=? AND vote=1),
        dislikes=dislikes-(SELECT count(*) FROM community_votes WHERE track_id=community_tracks.id AND owner=? AND vote=-1)
      WHERE id IN (SELECT track_id FROM community_votes WHERE owner=?)`, owner, owner, owner);
    // Retain a way to lift an active layout block, without the deleted
    // uploader, course title or a copy of the drawing.
    sql(`UPDATE OR IGNORE moderation_reports SET owner='', label='', track=NULL WHERE owner=?
      AND layout IN (SELECT layout FROM moderated_layouts WHERE hidden)`, owner);
    // best_replays cascades from best_runs.
    for (const table of ['community_votes','tracks','results','best_runs','moderation_reports','moderated_drivers','guests'])
      sql(`DELETE FROM ${table} WHERE owner=?`, owner);
  }

  function decide(row, action) {
    const { kind, owner, layout } = row;
    const state = stateOf(row);
    if (kind === 'deletion' && !['remove', 'dismiss'].includes(action))
      throw problem(400, 'Ungültige Entscheidung.');
    if (action === 'dismiss') {
      if (state === 'hidden' && kind !== 'deletion') throw problem(409, 'Zuerst Sperre aufheben.');
      sql('DELETE FROM moderation_reports WHERE id=?', row.id);
      return;
    }
    if (action === 'remove') {
      if (isDriver(kind)) return eraseGuest(owner);
      removeTracks('layout', layout);
      sql('DELETE FROM moderation_reports WHERE layout=?', layout);
      sql("INSERT OR REPLACE INTO moderated_layouts(layout,state,official) VALUES(?,'removed',?)", layout, Number(official.has(layout)));
      return;
    }
    if (action === 'hide' || (action === 'restore' && state === 'hidden')) {
      const value = Number(action === 'hide');
      if (isDriver(kind))
        sql(`INSERT INTO moderated_drivers VALUES(?,'open',?) ON CONFLICT(owner)
          DO UPDATE SET hidden=excluded.hidden`, owner, value);
      else
        sql(`INSERT INTO moderated_layouts VALUES(?,'open',?,?) ON CONFLICT(layout)
          DO UPDATE SET hidden=excluded.hidden`, layout, Number(official.has(layout)), value);
      return;
    }
    if (action !== 'anonymize') throw problem(400, 'Ungültige Entscheidung.');
    if (isDriver(kind)) {
      sql("INSERT OR REPLACE INTO moderated_drivers(owner,state) VALUES(?,'anonymous')", owner);
      sql('UPDATE best_runs SET name=? WHERE owner=?', neutralDriver, owner);
      sql('UPDATE community_tracks SET author=? WHERE owner=?', neutralDriver, owner);
      sql("UPDATE results SET summary=json_set(summary,'$.result.name',?) WHERE owner=? AND json_type(summary,'$.result')='object'", neutralDriver, owner);
      sql("DELETE FROM moderation_reports WHERE owner=? AND kind='driver'", owner);
    } else {
      sql("INSERT OR REPLACE INTO moderated_layouts(layout,state,official) VALUES(?,'anonymous',?)", layout, Number(official.has(layout)));
      sql("UPDATE community_tracks SET name=?, track=json_set(track,'$.name',?) WHERE layout=?", neutralTitle, neutralTitle, layout);
      sql("UPDATE tracks SET track=json_set(track,'$.name',?) WHERE version=?", neutralTitle, layout);
      sql("UPDATE results SET summary=json_set(summary,'$.course',?) WHERE json_extract(summary,'$.version')=?", neutralTitle, layout);
      sql("DELETE FROM moderation_reports WHERE layout=? AND kind='title'", layout);
      // A separate complaint about the drawing still needs review.
      sql(`UPDATE OR REPLACE moderation_reports SET label=?,track=json_set(track,'$.name',?)
        WHERE layout=? AND kind='layout'`, neutralTitle, neutralTitle, layout);
    }
  }

  return {
    driverName(owner, name) {
      const state = driverState.get(owner)?.state;
      if (hidden(state)) throw problem(403, 'Profil gesperrt.');
      return state === 'anonymous' ? neutralDriver : publicName(name);
    },
    trackName(layout, name) {
      const state = layoutState.get(layout)?.state;
      if (hidden(state)) throw problem(404, 'Community-Strecke nicht gefunden.');
      return state === 'anonymous' ? neutralTitle : publicName(name, true);
    },
    checkBoard(layout) {
      const block = layoutState.get(layout);
      if (hidden(block?.state) && !block.official) throw problem(404, 'Community-Strecke nicht gefunden.');
    },
    report(kind, { owner, layout = '', name = '', track = null }) {
      // A title report needs the title, not a copy of the tiles.
      return record.get(randomUUID(), kind, owner, layout, name, kind === 'layout' ? track : null, Date.now());
    },
    trackTarget: id => trackTarget.get(id),
    runTarget: id => runTarget.get(id),
    review(id, offset) {
      if (id) {
        const row = getReport.get(id);
        if (!row) throw problem(404, 'Meldung nicht gefunden.');
        const { owner, track, ...data } = row;
        return { ...data, state: stateOf(row), track: track && JSON.parse(track) };
      }
      const rows = db.prepare(`SELECT id,kind,owner,layout,label,created_at FROM moderation_reports
        ORDER BY created_at,id LIMIT 50 OFFSET ?`).all(offset);
      return { reports: rows.map(row => {
        const { owner, ...data } = row;
        return { ...data, state: stateOf(row) };
      }) };
    },
    moderate(id, action) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = getReport.get(id);
        if (!row) throw problem(404, 'Meldung nicht gefunden.');
        decide(row, action);
        db.exec('COMMIT');
        return isDriver(row.kind) ? { owner: row.owner } : { layout: row.layout };
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function authorize(req, token) {
  const supplied = Buffer.from(req.headers.authorization || '');
  const expected = Buffer.from('Bearer ' + token);
  if (!token || token.length < 32 || bearerKey(req) || supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)) throw problem(403, 'Zugriff verweigert.');
}

export function moderationApi(store, rooms, token, refreshRooms) {
  function resolve(body) {
    const { kind, trackId, runId, room, playerId } = body;
    if (!['driver', 'title', 'layout'].includes(kind)) return;
    if (Number.isSafeInteger(trackId)) {
      const entry = store.trackTarget(trackId);
      if (!entry) return;
      if (kind === 'driver') return { owner: entry.owner, name: entry.author };
      return entry;
    }
    if (typeof runId === 'string' && kind === 'driver') return store.runTarget(runId);
    const r = rooms.get(room);
    if (!r) return;
    if (kind === 'driver') {
      const player = r.game.players.find(p => p.id === playerId);
      if (player) return { owner: r.slots.get(playerId).owner, name: player.name };
    } else if (r.game.track === r.game._customTrack) {
      if (r.game.communityId) return store.trackTarget(r.game.communityId);
      const track = r.game.track;
      return { owner: r.uploader, name: track.name, track: JSON.stringify(track), layout: layoutId(track) };
    }
  }

  return async (req, url) => {
    if (url.pathname === '/api/community/moderation') {
      authorize(req, token);
      if (req.method === 'GET') {
        const offset = Number(url.searchParams.get('offset') ?? 0);
        if (!Number.isSafeInteger(offset) || offset < 0) throw problem(400, 'Ungültige Katalogseite.');
        return store.review(url.searchParams.get('id'), offset);
      }
      if (req.method === 'POST') {
        const { id, action } = await readJson(req, 512) ?? {};
        if (typeof id !== 'string') throw problem(400, 'Ungültige Entscheidung.');
        const target = store.moderate(id, action);
        if (action !== 'dismiss') refreshRooms(target);
        return { ok: true };
      }
    } else if (req.method === 'POST') {
      const body = await readJson(req, 512);
      if (url.pathname === '/api/community/deletion') {
        const owner = store.ownerOf(bearerKey(req));
        if (!owner || body?.confirm !== true) throw problem(403, 'Zugriff verweigert.');
        return store.report('deletion', { owner });
      }
      const target = resolve(body ?? {});
      if (!target) throw problem(404, 'Eintrag nicht gefunden.');
      store.report(body.kind, target);
      return { ok: true };
    }
    throw problem(405, 'HTTP-Methode nicht unterstützt.');
  };
}
