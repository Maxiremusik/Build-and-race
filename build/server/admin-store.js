import { createHash } from 'node:crypto';
import { COURSES, getCourse } from '../shared/courses.js';
import { CELL, courseRoadPatches } from '../shared/physics.js';
import { validateTrack } from '../shared/tiles.js';
import { actionsFor, caseList, scopeOf, transaction } from './cases.js';
import { problem } from './json-api.js';
import { builtIn, layoutId, rankedCourses } from './ranked-layout.js';

const official = new Map(COURSES.map(c => [rankedCourses.get(c.id), c]));
const missing = () => problem(404, 'Der Eintrag ist nicht mehr verfügbar.');
const invalid = () => problem(400, 'Bitte Auswahl und Aktion prüfen.');
const denied = () => problem(403, 'Dafür fehlt die Löschberechtigung.');
const key = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const link = (type, id, label) => ({ type, id, label });
const page = rows => ({ items: rows.slice(0, 50), more: rows.length > 50 });
const short = id => id.slice(0, 10);
const driverLabel = (name, profile) => (name || 'Gastprofil') + ' · ' + short(profile);
const runLabel = row => row.name + ' · ' + (row.millis / 1000).toFixed(3) + ' s · ' +
  (official.get(row.layout)?.name || row.course || short(row.layout));
const names = `coalesce((SELECT author FROM community_tracks WHERE owner=g.owner LIMIT 1),
  (SELECT name FROM best_runs WHERE owner=g.owner LIMIT 1))`;
const runFields = `r.report_id AS id,r.name,r.layout,r.millis,r.mode,r.ruleset,p.id AS replay,
  (SELECT name FROM community_tracks WHERE layout=r.layout ORDER BY id LIMIT 1) AS course`;
const runTables = 'best_runs r LEFT JOIN best_replays p USING(layout,ruleset,mode,owner)';

// Only validated, projected road polygons reach the 2D review canvas.
function preview(track) {
  if (!validateTrack(track, { maxTiles: 2000, maxMoving: 200 }).ok) return null;
  const patches = courseRoadPatches(track.tiles);
  const tiles = track.tiles.map(tile => {
    const angle = tile.rot * Math.PI / 2, sin = Math.sin(angle), cos = Math.cos(angle);
    return { type: tile.type, height: tile.h, paths: patches(tile).map(({ points }) =>
      points.map(([x, , z]) => [
        Math.round((tile.x * CELL + x * cos + z * sin) * 100) / 100,
        Math.round((tile.z * CELL - x * sin + z * cos) * 100) / 100,
      ])) };
  });
  return { name: track.name, theme: track.theme, tiles };
}

export function adminStore(db, { openCase, applyCase, log }) {
  const profile = db.prepare(`SELECT profile,${names} AS name FROM guests g WHERE owner=?`);
  const block = db.prepare('SELECT state,permanent FROM restrictions WHERE scope=? AND target=?');
  const trackById = db.prepare('SELECT * FROM community_tracks WHERE id=?');
  const count = (sql, ...args) => db.prepare('SELECT count(*) n FROM ' + sql).get(...args).n;

  function overview(erasure) {
    const { open, held, requests } = db.prepare(`SELECT
      count(*) FILTER (WHERE kind IN ('driver','title','layout') AND NOT EXISTS
        (SELECT 1 FROM restrictions s WHERE s.target=r.target AND s.state='hidden'
          AND s.scope=CASE WHEN kind='driver' THEN 'driver' WHEN r.target LIKE 'upload-%' THEN 'upload' ELSE 'layout' END)) AS open,
      count(*) FILTER (WHERE kind='automod') AS held, count(*) FILTER (WHERE kind='erasure') AS requests
      FROM reports r`).get();
    return { open, held, blocks: count('restrictions'), ...(erasure && { requests }) };
  }

  function list(filters, erasure, rooms) {
    const { view, offset = 0, q = '', trackId } = filters;
    if (!Number.isSafeInteger(offset) || offset < 0 || typeof q !== 'string' || q.length > 120 ||
        (trackId != null && !Number.isSafeInteger(trackId))) throw invalid();
    if (view === 'cases') {
      if (!erasure && filters.kind === 'erasure') throw denied();
      const { reports, more } = caseList(db, filters, erasure);
      return { items: reports.map(row => ({ ...row, type: 'case' })), more };
    }
    const search = q.trim().toLocaleLowerCase('de');
    function rows(sql, ...args) {
      return db.prepare(sql + ' LIMIT 51 OFFSET ?').all(...args, offset);
    }
    if (view === 'rooms') {
      const matches = [...rooms.values()].filter(({ code, game }) =>
        [code, game.track.name, ...game.players.map(p => p.name)].some(s => s.toLowerCase().includes(search)));
      return page(matches.slice(offset).map(({ code, game }) => ({
        ...link('room', code, game.track.name), phase: game.phase, size: game.players.length,
      })));
    }
    if (view === 'drivers') {
      // A live name may exist only in memory. Include those profiles in the
      // same query before pagination, including guests without a publication.
      const active = new Map();
      for (const room of rooms.values()) for (const p of room.game.players) {
        const owner = room.slots.get(p.id)?.owner;
        if (owner && p.name.toLowerCase().includes(search)) active.set(owner, p.name);
      }
      return page(rows(`SELECT owner,profile,${names} AS name FROM guests g
        WHERE ?='' OR instr(profile,?) OR owner IN (SELECT value FROM json_each(?))
          OR owner IN (SELECT owner FROM community_tracks WHERE instr(lower(author),?))
          OR owner IN (SELECT owner FROM best_runs WHERE instr(lower(name),?))
        ORDER BY profile`, search, search, JSON.stringify([...active.keys()]), search, search)
        .map(r => link('driver', r.profile, driverLabel(active.get(r.owner) || r.name, r.profile))));
    }
    if (view === 'tracks') return page(rows(`SELECT id,name AS label,author,likes,dislikes,theme,
        CASE WHEN EXISTS(SELECT 1 FROM visible_tracks v WHERE v.id=t.id) THEN 'visible' ELSE 'hidden' END AS state
        FROM community_tracks t WHERE instr(lower(name||' '||author||' '||id||' '||layout),?) ORDER BY id DESC`, search)
      .map(r => ({ ...r, type: 'track' })));
    if (view === 'votes') return page(rows(`SELECT v.vote_id AS id,t.id AS trackId,t.name AS label,v.vote,g.profile
      FROM community_votes v JOIN community_tracks t ON v.track_id=t.id JOIN guests g ON v.owner=g.owner
      WHERE (? IS NULL OR t.id=?) AND instr(lower(t.name||' '||t.id||' '||g.profile),?) ORDER BY t.id DESC,v.vote_id`,
    trackId ?? null, trackId ?? null, search).map(r => ({ ...r, type: 'vote' })));
    if (view === 'runs' || view === 'replays') {
      const layouts = [...official].filter(([, c]) => c.name.toLowerCase().includes(search)).map(([id]) => id);
      return page(rows(`SELECT ${runFields},
        CASE WHEN EXISTS(SELECT 1 FROM visible_runs v WHERE v.report_id=r.report_id) THEN 'visible' ELSE 'hidden' END AS state
        FROM ${runTables} WHERE (?=0 OR p.id IS NOT NULL)
        AND (instr(lower(r.name||' '||r.layout||' '||r.report_id||' '||ifnull(p.id,'')||' '||ifnull(course,'')),?)
          OR r.layout IN (SELECT value FROM json_each(?))) ORDER BY r.layout,r.mode,r.millis,r.report_id`,
      Number(view === 'replays'), search, JSON.stringify(layouts)).map(r => ({ ...r, ...link('run', r.id, runLabel(r)) })));
    }
    if (view === 'blocks') {
      return page(rows(`SELECT s.scope,s.state,s.permanent,
        CASE WHEN s.scope='driver' THEN g.profile ELSE s.target END AS ref,
        CASE WHEN s.scope='driver' THEN ${names}
          WHEN s.scope='upload' THEN (SELECT name FROM community_tracks WHERE 'upload-'||id=s.target)
          WHEN s.scope='run' THEN (SELECT name FROM best_runs WHERE report_id=s.target)
          ELSE (SELECT name FROM community_tracks WHERE layout=s.target LIMIT 1) END AS label,
        (SELECT id FROM reports r WHERE r.target=s.target AND
          CASE WHEN s.scope='driver' THEN kind='driver' ELSE kind IN ('title','layout') END LIMIT 1) AS report
        FROM restrictions s LEFT JOIN guests g ON s.scope='driver' AND s.target=g.owner
        WHERE instr(lower(coalesce(label,'')||' '||ref||' '||s.state),?)
        ORDER BY s.state='hidden' DESC,s.rowid DESC`, search).map(({ scope, state, permanent, ref, label, report }) => {
        const code = scope === 'upload' ? ref : ref && short(ref);
        const item = { scope, state, permanent, label: [label, code].filter(Boolean).join(' · ') };
        if (report) return { ...item, type: 'case', id: report };
        if (ref && (scope === 'run' || scope === 'driver')) return { ...item, type: scope, id: ref };
        if (scope === 'upload' && state !== 'removed') return { ...item, type: 'track', id: Number(ref.slice(7)) };
        return item;
      }));
    }
    throw invalid();
  }

  function driverLink(owner, name) {
    const row = profile.get(owner);
    return link('driver', row.profile, driverLabel(name || row.name, row.profile));
  }

  function runDetails(id) {
    const row = db.prepare(`SELECT ${runFields},r.owner,r.moderated,p.samples,p.splits,p.car,p.geometry
      FROM ${runTables} WHERE r.report_id=?`).get(id);
    if (!row) throw missing();
    const course = official.get(row.layout);
    const track = course ? getCourse(course.id) : JSON.parse(db.prepare(
      'SELECT track FROM community_tracks WHERE layout=? ORDER BY id LIMIT 1'
    ).get(row.layout)?.track ?? row.geometry ?? db.prepare(
      'SELECT track FROM tracks WHERE version=? AND owner=?'
    ).get(row.layout, row.owner)?.track ?? null);
    const { owner, samples, splits, geometry, ...run } = row;
    const hidden = block.get('run', id);
    const published = db.prepare('SELECT id,name,author FROM community_tracks WHERE layout=? ORDER BY id LIMIT 50')
      .all(row.layout).map(t => link('track', t.id, '#' + t.id + ' · ' + t.name + ' · ' + t.author));
    const visible = db.prepare('SELECT 1 FROM visible_runs WHERE report_id=?').get(id);
    return { label: runLabel(row), state: visible ? 'visible' : 'hidden', track,
      run: { ...run, samples: JSON.parse(samples), splits: JSON.parse(splits) },
      links: [driverLink(owner, row.name), ...published], actions: [hidden ? 'restore' : 'hide', 'remove'] };
  }

  function trackDetails(id) {
    const row = trackById.get(id);
    if (!row) throw missing();
    const auto = db.prepare("SELECT id FROM reports WHERE kind='automod' AND target=?").get(String(id));
    const links = [driverLink(row.owner, row.author)];
    if (auto) links.push(link('case', auto.id, 'AutoMod · #' + auto.id));
    return {
      label: row.name, track: JSON.parse(row.track), author: row.author, created: row.published_at,
      likes: row.likes, dislikes: row.dislikes, layout: row.layout, links,
      state: db.prepare('SELECT 1 FROM visible_tracks WHERE id=?').get(id) ? 'visible' : 'hidden',
      actions: ['title', 'layout'],
    };
  }

  function driverDetails(id, rooms) {
    const guest = db.prepare(`SELECT owner,${names} AS name FROM guests g WHERE profile=?`).get(id);
    if (!guest) throw missing();
    const { owner } = guest;
    const links = [];
    for (const room of rooms.values()) for (const p of room.game.players) {
      if (room.slots.get(p.id)?.owner === owner) {
        guest.name ??= p.name;
        links.push(link('room', room.code, p.name + ' · ' + room.code));
      }
    }
    for (const t of db.prepare('SELECT id,name,author FROM community_tracks WHERE owner=? LIMIT 50').all(owner))
      links.push(link('track', t.id, t.name + ' · ' + t.author));
    for (const r of db.prepare(`SELECT ${runFields} FROM ${runTables} WHERE r.owner=? LIMIT 50`).all(owner))
      links.push(link('run', r.id, runLabel(r)));
    const state = block.get('driver', owner)?.state;
    return { label: driverLabel(guest.name, id), name: guest.name, links, state: state || 'open',
      actions: state === 'removed' ? [] : ['driver'] };
  }

  function roomDetails(code, rooms) {
    const room = rooms.get(code);
    if (!room) throw missing();
    const { game } = room;
    const actions = ['close'], links = [];
    const players = game.players.map(p => {
      actions.push('kick/' + p.id);
      if (p.suggestion) actions.push('withdraw/' + p.id);
      const wish = p.suggestion?.key.match(/^community-(\d+)$/);
      if (wish) links.push(link('track', Number(wish[1]), p.suggestion.name));
      return { id: p.id, name: p.name, connected: p.connected, host: p.id === game.hostId,
        driver: driverLink(room.slots.get(p.id).owner, p.name), suggestion: p.suggestion };
    });
    if (game.communityId) links.push(link('track', game.communityId, 'Veröffentlichung #' + game.communityId));
    else if (game._customTrack && game.track === game._customTrack) actions.push('title', 'layout');
    return { label: game.track.name, track: game.track, phase: game.phase, revision: game.revision,
      round: game.round, listed: room.listed, players, links, actions };
  }

  function caseDetails(id, erasure, rooms) {
    const row = db.prepare('SELECT * FROM reports WHERE id=?').get(id);
    if (!row) throw missing();
    const { kind, target, created, receipt } = row;
    if (kind === 'erasure' && !erasure) throw denied();
    const scope = scopeOf(row);
    const restriction = block.get(scope, target);
    const auto = kind === 'automod';
    const driver = scope === 'driver';
    const upload = scope === 'upload';
    const uploadId = upload ? Number(auto ? target : target.slice(7)) : null;
    const guest = driver && profile.get(target);
    if (driver && (!guest || (kind === 'erasure' && !receipt))) throw missing();
    const entries = db.prepare(`SELECT id,author,name,likes,dislikes,layout,owner FROM community_tracks
      WHERE ${driver ? 'owner' : upload ? 'id' : 'layout'}=? ORDER BY id`).all(uploadId ?? target);
    if (upload && !entries.length) throw missing();
    const links = entries.slice(0, 50).map(t => link('track', t.id, '#' + t.id + ' · ' + t.name + ' · ' + t.author));
    if (driver) links.unshift(driverLink(target, row.label));
    const runs = driver
      ? db.prepare('SELECT report_id FROM best_runs WHERE owner=? ORDER BY report_id').all(target)
      : auto && !builtIn.has(entries[0].layout)
        ? db.prepare('SELECT report_id FROM best_runs WHERE owner=? AND layout=? ORDER BY report_id').all(entries[0].owner, entries[0].layout)
        : !upload && !builtIn.has(target)
          ? db.prepare('SELECT report_id FROM best_runs WHERE layout=? ORDER BY report_id').all(target) : [];
    if (kind === 'driver') {
      const reported = db.prepare(`SELECT ${runFields} FROM ${runTables}
        JOIN reported_runs m ON m.run=r.report_id WHERE m.report=? LIMIT 50`).all(id);
      for (const r of reported) links.unshift(link('run', r.id, 'Gemeldete Zeit · ' + runLabel(r)));
    }
    const impact = {
      uploads: entries.length, authors: new Set(entries.map(t => t.owner)).size,
      votes: entries.reduce((n, t) => n + t.likes + t.dislikes, 0),
      runs: runs.length, rooms: [], wishes: [], official: scope === 'layout' && builtIn.has(target),
    };
    if (kind === 'erasure') {
      impact.given = count('community_votes WHERE owner=?', target);
      impact.archives = count('results WHERE owner=?', target);
      impact.saved = count('tracks WHERE owner=?', target);
    } else if (scope === 'layout' && !builtIn.has(target)) {
      impact.archives = count("results WHERE json_extract(summary,'$.version')=?", target);
      impact.saved = count('tracks WHERE version=?', target);
    }
    const ids = new Set(entries.map(t => t.id));
    const affected = [];
    for (const { code, slots, uploader, game } of rooms.values()) {
      const selected = ids.has(game.communityId) ||
        (driver && (uploader === target || [...slots.values()].some(s => s.owner === target))) ||
        (scope === 'layout' && game._customTrack && layoutId(game._customTrack) === target);
      const wishes = game.players.filter(p => ids.has(Number(p.suggestion?.key.split('-')[1])));
      if (selected) impact.rooms.push(code);
      if (wishes.length) impact.wishes.push(code);
      if (selected || wishes.length) affected.push([code, game.revision, [...slots.keys()], wishes.map(p => p.id)]);
    }
    const reason = auto && db.prepare('SELECT reason FROM automod WHERE track_id=? AND approved=0').get(uploadId);
    if (auto && !reason) throw missing();
    const manual = auto && (block.get('driver', entries[0].owner) || block.get('layout', entries[0].layout) ||
      block.get('upload', 'upload-' + uploadId));
    return {
      kind, scope, created, direct: !!row.direct,
      label: guest ? driverLabel(row.label || guest.name, guest.profile) : row.label || short(target),
      state: auto ? 'held' : kind === 'erasure' ? 'open' : restriction?.state || 'open',
      ...(kind === 'erasure' && { receipt }),
      ...(auto && { reason: reason.reason, manual: !!manual }),
      ...(upload && { uploadId, author: entries[0].author }),
      track: JSON.parse(row.track ?? (upload ? trackById.get(uploadId).track : null)),
      links, impact, actions: actionsFor(kind, restriction),
      // A count alone would miss a changed set of equally many targets.
      revision: key([entries, runs, affected, restriction]),
    };
  }

  function inspect(ref, erasure, rooms) {
    const { type, id } = ref ?? {};
    if (['track', 'case'].includes(type) ? !Number.isSafeInteger(id) :
        typeof id !== 'string' || !id || id.length > 80) throw invalid();
    let data;
    switch (type) {
      case 'case': data = caseDetails(id, erasure, rooms); break;
      case 'room': data = roomDetails(id, rooms); break;
      case 'driver': data = driverDetails(id, rooms); break;
      case 'track': data = trackDetails(id); break;
      case 'run': data = runDetails(id); break;
      case 'vote': {
        const v = db.prepare(`SELECT v.owner,v.vote,t.name,t.id,t.likes,t.dislikes FROM community_votes v
          JOIN community_tracks t ON t.id=v.track_id WHERE v.vote_id=?`).get(id);
        if (!v) throw missing();
        data = { label: v.name, vote: v.vote, likes: v.likes, dislikes: v.dislikes,
          links: [link('track', v.id, '#' + v.id + ' · ' + v.name), driverLink(v.owner)], actions: ['remove'] };
        break;
      }
      default: throw invalid();
    }
    return { ...data, type, id, version: key([type, id, data]) };
  }

  function createCase(detail, kind, rooms) {
    const { type, id, track } = detail;
    if (type === 'driver') {
      const { owner } = db.prepare('SELECT owner FROM guests WHERE profile=?').get(id);
      return openCase('driver', owner, detail.name ?? 'Gastfahrer', { direct: true });
    }
    const target = type === 'track' && kind === 'title' ? 'upload-' + id : layoutId(track);
    const uploader = type === 'track' ? trackById.get(id).owner : rooms.get(id).uploader;
    return openCase(kind, target, track.name, { track: kind === 'layout' ? track : null, uploader, direct: true });
  }

  function decide(body, erasure, rooms) {
    const { ref, action, version, confirm } = body;
    const detail = inspect(ref, erasure, rooms);
    const { type, id, kind } = detail;
    if (version !== detail.version) throw problem(409, 'Der Eintrag wurde geändert. Bitte erneut prüfen.');
    if (!detail.actions.includes(action)) throw invalid();
    if (action === 'erase' && (kind !== 'erasure' || !erasure || confirm !== true)) throw denied();
    if (type === 'case') return { change: applyCase(id, action) };
    if (['driver', 'layout', 'title'].includes(action)) {
      const report = createCase(detail, action, rooms);
      log.record(action, 'open', 'ok', report);
      return { report };
    }
    const [verb, player] = action.split('/');
    log.record(type, verb, 'ok', key(type === 'room' ? rooms.get(id).match : id).slice(0, 16));
    if (type === 'room') return { live: { code: id, verb, player } };
    if (type === 'vote') {
      const { track_id, vote } = db.prepare('DELETE FROM community_votes WHERE vote_id=? RETURNING track_id,vote').get(id);
      db.prepare('UPDATE community_tracks SET likes=likes-?,dislikes=dislikes-? WHERE id=?')
        .run(Number(vote === 1), Number(vote === -1), track_id);
    } else if (type === 'run') {
      if (action === 'remove') db.prepare('DELETE FROM best_runs WHERE report_id=?').run(id);
      else {
        if (action === 'hide') db.prepare("INSERT INTO restrictions(scope,target,state) VALUES('run',?,'hidden')").run(id);
        else db.prepare("DELETE FROM restrictions WHERE scope='run' AND target=?").run(id);
        db.prepare('UPDATE best_runs SET moderated=moderated+1 WHERE report_id=?').run(id);
      }
    }
    return {};
  }

  return function admin(body, erasure, rooms) {
    switch (body?.op) {
      case 'overview': return overview(erasure);
      case 'list': return list(body, erasure, rooms);
      case 'inspect': {
        const detail = inspect(body.ref, erasure, rooms);
        if (detail.track) detail.track = preview(detail.track);
        return detail;
      }
      case 'act':
        try {
          return transaction(db, () => decide(body, erasure, rooms));
        } catch (error) {
          if (error.status === 409) log.record('review', 'conflict', 'rejected');
          throw error;
        }
      default: throw invalid();
    }
  };
}
