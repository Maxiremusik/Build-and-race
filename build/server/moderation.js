import { randomUUID, timingSafeEqual } from 'node:crypto';
import { bearerKey, problem, readJson } from './json-api.js';
import { builtIn, layoutId } from './ranked-layout.js';

// Reports refer to server-owned data. No reporter identity, IP, free text or
// client-provided copy of the alleged content is stored.
export function moderationStore(db) {
  const blocked = db.prepare('SELECT state FROM restrictions WHERE scope=? AND target=?');
  const state = (scope, target) => blocked.get(scope, target)?.state;
  const restricted = (scope, target) => ['hidden', 'removed'].includes(state(scope, target));
  const submit = db.prepare(`INSERT INTO reports(kind,target,label,track,created,uploader) VALUES(?,?,?,?,?,?)
    ON CONFLICT(kind,target) DO NOTHING`);
  const byRun = db.prepare('SELECT owner,name FROM visible_runs WHERE report_id=?');
  const byTrack = db.prepare('SELECT owner,author,track FROM visible_tracks WHERE id=?');

  function report(body, rooms) {
    const { kind, run, trackId, room, player } = body ?? {};
    if (!['driver', 'title', 'layout'].includes(kind)) throw problem(400, 'Ungültige Meldung.');
    let driver, track, uploader;
    if (typeof run === 'string') driver = byRun.get(run);
    else if (Number.isSafeInteger(trackId)) {
      const row = byTrack.get(trackId);
      if (row) {
        driver = { owner: row.owner, name: row.author };
        uploader = row.owner;
        track = JSON.parse(row.track);
      }
    } else {
      const lobby = rooms.get(room);
      const game = lobby?.game;
      const slot = lobby?.slots.get(player);
      if (slot) driver = { owner: slot.owner, name: game.players.find(p => p.id === player).name };
      if (game?.settings.mapId === 'custom' && game.phase === 'lobby' && game.revision === body.revision) {
        track = game.track;
        uploader = game.communityId ? byTrack.get(game.communityId)?.owner : lobby.uploader;
      }
    }
    if (kind === 'driver' && driver) submit.run(kind, driver.owner, driver.name, null, Date.now(), null);
    else if (kind !== 'driver' && track) {
      // Keep geometry only for layout review, including short-lived custom rooms.
      submit.run(kind, layoutId(track), track.name, kind === 'layout' ? JSON.stringify(track) : null, Date.now(), uploader ?? null);
    } else throw problem(404, 'Eintrag nicht gefunden.');
    return { ok: true };
  }

  function removeTracks(column, target) {
    db.prepare(`DELETE FROM community_votes WHERE track_id IN
      (SELECT id FROM community_tracks WHERE ${column}=?)`).run(target);
    db.prepare(`DELETE FROM community_tracks WHERE ${column}=?`).run(target);
  }
  function eraseGuest(owner) {
    db.prepare(`UPDATE community_tracks SET
      likes=likes-(vote=1), dislikes=dislikes-(vote=-1)
      FROM community_votes WHERE track_id=id AND community_votes.owner=?`).run(owner);
    db.prepare('DELETE FROM community_votes WHERE owner=?').run(owner);
    // A layout may be shared by several authors. Keep active blocks reversible,
    // without keeping the title or geometry of a deleted uploader.
    const source = `kind IN ('title','layout') AND (uploader=? OR
      (uploader IS NULL AND target IN (SELECT layout FROM community_tracks WHERE owner=?)))`;
    db.prepare(`DELETE FROM reports WHERE ${source}
      AND target NOT IN (SELECT target FROM restrictions WHERE scope='layout' AND state='hidden')`).run(owner, owner);
    db.prepare(`UPDATE reports SET label=NULL,track=NULL,uploader=NULL WHERE ${source}`).run(owner, owner);
    removeTracks('owner', owner);
    for (const table of ['results', 'tracks', 'best_runs', 'guests'])
      db.prepare(`DELETE FROM ${table} WHERE owner=?`).run(owner);
    db.prepare('DELETE FROM reports WHERE target=?').run(owner);
    db.prepare("DELETE FROM restrictions WHERE scope='driver' AND target=?").run(owner);
  }

  function decideAutoMod(target, action) {
    const id = Number(target);
    const row = db.prepare(`SELECT owner,layout,reason FROM held_tracks h
      JOIN automod a ON a.track_id=h.id WHERE h.id=?`).get(id);
    if (!row) throw problem(404, 'Eintrag nicht gefunden.');
    if (action === 'restore') {
      // Approval applies only to this exact publication and spelling.
      db.prepare('UPDATE automod SET approved=1 WHERE track_id=?').run(id);
      db.prepare("DELETE FROM reports WHERE kind='automod' AND target=?").run(target);
    } else if (action === 'anonymize') {
      if (row.reason === 'title') db.prepare(`UPDATE community_tracks SET name='Community Track',
        track=json_set(track,'$.name','Community Track') WHERE id=?`).run(id);
      db.prepare('DELETE FROM automod WHERE track_id=?').run(id);
    } else if (action === 'remove') {
      removeTracks('id', id);
      if (!builtIn.has(row.layout))
        db.prepare('DELETE FROM best_runs WHERE owner=? AND layout=?').run(row.owner, row.layout);
    } else throw problem(400, 'Ungültige Aktion.');
    return { id, name: db.prepare('SELECT name FROM community_tracks WHERE id=?').get(id)?.name };
  }

  function moderate(body) {
    const { id, action } = body ?? {};
    if (!Number.isSafeInteger(id) || !['hide', 'restore', 'remove', 'anonymize', 'dismiss', 'erase'].includes(action))
      throw problem(400, 'Ungültige Aktion.');
    const row = db.prepare('SELECT kind,target FROM reports WHERE id=?').get(id);
    if (!row) throw problem(404, 'Eintrag nicht gefunden.');
    const { kind, target } = row;
    if (kind === 'automod') {
      db.exec('BEGIN IMMEDIATE');
      try {
        const change = decideAutoMod(target, action);
        db.exec('COMMIT');
        return change;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
    const scope = kind === 'driver' || kind === 'erasure' ? 'driver' : 'layout';
    const previous = state(scope, target);
    if (kind === 'erasure') {
      if (!['erase', 'dismiss'].includes(action)) throw problem(400, 'Ungültige Aktion.');
    } else if (action === 'erase' || (action === 'restore' && previous !== 'hidden') ||
        (action === 'dismiss' && previous === 'hidden') || (action === 'anonymize' && kind === 'layout')) {
      throw problem(400, 'Ungültige Aktion.');
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      if (action === 'erase') eraseGuest(target);
      else if (action === 'restore') {
        db.prepare("UPDATE restrictions SET state='anonymous' WHERE scope=? AND target=? AND permanent").run(scope, target);
        db.prepare('DELETE FROM restrictions WHERE scope=? AND target=? AND NOT permanent').run(scope, target);
      } else if (action !== 'dismiss') {
        const next = { hide: 'hidden', anonymize: 'anonymous', remove: 'removed' }[action];
        db.prepare(`INSERT INTO restrictions(scope,target,state,permanent) VALUES(?,?,?,?)
          ON CONFLICT(scope,target) DO UPDATE SET state=excluded.state,
          permanent=max(permanent,excluded.permanent)`).run(scope, target, next, Number(action === 'anonymize'));
        if (action === 'remove') {
          removeTracks(scope === 'driver' ? 'owner' : 'layout', target);
          if (scope === 'driver') db.prepare('DELETE FROM best_runs WHERE owner=?').run(target);
          else if (!builtIn.has(target)) {
            db.prepare('DELETE FROM best_runs WHERE layout=?').run(target);
            db.prepare('DELETE FROM tracks WHERE version=?').run(target);
            db.prepare("DELETE FROM results WHERE json_extract(summary,'$.version')=?").run(target);
          }
        }
        if (action === 'anonymize') {
          if (scope === 'driver') {
            db.prepare("UPDATE best_runs SET name='Gastfahrer' WHERE owner=?").run(target);
            db.prepare("UPDATE community_tracks SET author='Gastfahrer' WHERE owner=?").run(target);
            db.prepare(`UPDATE results SET summary=json_set(summary,'$.result.name','Gastfahrer')
              WHERE owner=? AND json_type(summary,'$.result')='object'`).run(target);
          } else {
            db.prepare(`UPDATE community_tracks SET name='Community Track',
              track=json_set(track,'$.name','Community Track') WHERE layout=?`).run(target);
            db.prepare("UPDATE tracks SET track=json_set(track,'$.name','Community Track') WHERE version=?").run(target);
            db.prepare(`UPDATE results SET summary=json_set(summary,'$.course','Community Track')
              WHERE json_extract(summary,'$.version')=?`).run(target);
          }
        }
      }
      if (action === 'dismiss' || action === 'restore') db.prepare('DELETE FROM reports WHERE id=?').run(id);
      if (action === 'remove' || (action === 'anonymize' && scope === 'driver'))
        db.prepare("DELETE FROM reports WHERE target=? AND kind!='erasure'").run(target);
      if (action === 'anonymize' && scope === 'layout') {
        db.prepare('DELETE FROM reports WHERE id=?').run(id);
        db.prepare(`UPDATE reports SET label='Community Track',track=json_set(track,'$.name','Community Track')
          WHERE kind='layout' AND target=?`).run(target);
      }
      db.exec('COMMIT');
      return { scope, target, action };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return {
    report, moderate, restricted,
    anonymous: (scope, target) => state(scope, target) === 'anonymous',
    erasure(owner) {
      if (!owner) throw problem(403, 'Gastprofil nicht gefunden.');
      const { receipt } = db.prepare(`INSERT INTO reports(kind,target,created,receipt) VALUES('erasure',?,?,?)
        ON CONFLICT(kind,target) DO UPDATE SET target=excluded.target RETURNING receipt`).get(owner, Date.now(), randomUUID());
      return { ok: true, receipt };
    },
    review(url) {
      if (url.searchParams.has('id')) {
        const row = db.prepare(`SELECT id,kind,label,track,created,receipt,target FROM reports WHERE id=?`)
          .get(url.searchParams.get('id'));
        if (!row) throw problem(404, 'Eintrag nicht gefunden.');
        const { target, receipt, ...data } = row;
        if (row.kind === 'automod') {
          const item = db.prepare(`SELECT track,reason FROM held_tracks h JOIN automod a ON a.track_id=h.id
            WHERE h.id=?`).get(Number(target));
          return { ...data, state: 'hidden', reason: item.reason, track: JSON.parse(item.track) };
        }
        return { ...data, ...(receipt && { receipt }), track: JSON.parse(row.track) };
      }
      const after = Number(url.searchParams.get('after') || 0);
      if (!Number.isSafeInteger(after) || after < 0) throw problem(400, 'Ungültige Aktion.');
      const reports = db.prepare(`SELECT id,kind,label,created,
        CASE WHEN kind='automod' THEN 'hidden' ELSE state END AS state FROM reports r
        LEFT JOIN restrictions s ON r.target=s.target AND s.scope=CASE
          WHEN kind IN ('driver','erasure') THEN 'driver' ELSE 'layout' END
        WHERE id>? ORDER BY id LIMIT 50`).all(after);
      return { reports };
    },
  };
}

export function moderationApi(store, rooms, token, refreshRooms) {
  return async (req, url) => {
    if (url.pathname === '/api/community/reports' && req.method === 'POST')
      return store.report(await readJson(req, 512), rooms);
    if (url.pathname === '/api/community/erasure' && req.method === 'POST') {
      const body = await readJson(req, 128);
      if (body?.confirm !== true) throw problem(400, 'Ungültige Aktion.');
      return store.erasure(store.ownerOf(bearerKey(req)));
    }
    const auth = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization ?? '');
    if (url.pathname !== '/api/community/moderation' || !auth || !/^[a-f0-9]{64}$/.test(token) ||
        !timingSafeEqual(Buffer.from(auth[1]), Buffer.from(token)))
      throw problem(403, 'Zugriff verweigert.');
    if (req.method === 'GET') return store.review(url);
    if (req.method === 'POST') {
      const change = store.moderate(await readJson(req, 512));
      if (change.action !== 'dismiss') refreshRooms(change);
      return { ok: true };
    }
    throw problem(405, 'HTTP-Methode nicht unterstützt.');
  };
}
