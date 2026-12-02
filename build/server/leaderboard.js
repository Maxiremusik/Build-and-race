import { Worker } from 'node:worker_threads';
import { RULESET } from '../shared/physics.js';
import { rankedCourses, rankedLayout } from './ranked-layout.js';

const replayBytes = 2560 * 1024;
const queryBytes = 512 * 1024;
const problem = (status, message) => Object.assign(new Error(message), { status });

async function readBody(req, max) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw problem(415, 'Bitte JSON senden.');
  if (Number(req.headers['content-length']) > max)
    throw problem(413, 'Die Fahrdaten sind zu groß.');
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > max) throw problem(413, 'Die Fahrdaten sind zu groß.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

function modeOf(value) {
  if (value == null || value === 'standard') return 'standard';
  if (value === 'contact') return value;
  throw problem(400, 'Unbekannte Wertung.');
}

function rulesetOf(value) {
  if (value == null) return RULESET;
  if (typeof value === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(value)) return value;
  throw problem(400, 'Ungültige Regelversion.');
}

function verify(body, limits) {
  // Exact-size, unpooled buffer so that transfer does not detach unrelated HTTP data.
  const bytes = Uint8Array.from(body);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./replay-worker.js', import.meta.url), {
      workerData: { body: bytes, limits },
      transferList: [bytes.buffer],
      resourceLimits: { maxOldGenerationSizeMb: 96 },
    });
    const timer = setTimeout(() => {
      reject(problem(503, 'Die Prüfung hat das Zeitlimit erreicht.'));
      void worker.terminate();
    }, 45000);
    worker.once('message', (m) => {
      if (m.error) reject(problem(422, m.error));
      else resolve(m.result);
    });
    worker.once('error', reject);
    worker.once('exit', () => {
      clearTimeout(timer);
      reject(problem(503, 'Die Prüfung wurde unterbrochen.'));
    });
  });
}

export function createLeaderboard(store, limits) {
  let active = 0, pending = 0;
  const waiting = [];
  const rates = new Map();
  const windowMs = 60000;
  function allow(ip, submit) {
    const now = Date.now();
    if (rates.size >= 4096) {
      for (const [key, entry] of rates) if (entry.end <= now) rates.delete(key);
      if (!rates.has(ip) && rates.size >= 4096) return false;
    }
    let entry = rates.get(ip);
    if (!entry || entry.end <= now) {
      entry = { end: now + windowMs, reads: 0, runs: 0 };
      rates.set(ip, entry);
    }
    return submit ? ++entry.runs <= 48 : ++entry.reads <= 360;
  }

  async function replay(body) {
    if (active >= 2) {
      if (waiting.length >= 12) throw problem(503, 'Zeitprüfung ausgelastet. Bitte später erneut versuchen.');
      await new Promise((resolve) => waiting.push(resolve));
    } else active++;
    try {
      return await verify(body, limits);
    } finally {
      if (waiting.length) waiting.shift()();
      else active--;
    }
  }

  return async (req, res, url) => {
    const query = url.pathname === '/api/leaderboard/query';
    const replayRoute = url.pathname.startsWith('/api/leaderboard/replay/');
    const submit = !query && !replayRoute && req.method === 'POST';
    function json(status, object) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(object));
    }
    pending++;
    try {
      const canRead = req.method === 'GET' && !query;
      const canPost = req.method === 'POST' && !replayRoute;
      if (!canRead && !canPost)
        throw problem(405, 'HTTP-Methode nicht unterstützt.');
      if (pending > 32 || !allow(req.socket.remoteAddress, submit))
        throw problem(429, 'Zu viele Anfragen. Bitte kurz warten.');
      if (replayRoute) {
        const id = url.pathname.slice('/api/leaderboard/replay/'.length);
        const data = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
          && store.readReplay(id);
        if (!data) throw problem(404, 'Diese Aufzeichnung ist nicht mehr verfügbar.');
        json(200, data);
        return;
      }
      const auth = /^Bearer ([a-f0-9]{48})$/.exec(req.headers.authorization ?? '')?.[1];
      let owner = store.ownerOf(auth), guestKey, layout, mode = 'standard', ruleset = RULESET;
      if (submit) {
        const verified = await replay(await readBody(req, replayBytes));
        const guest = store.identify(auth);
        owner = guest.owner;
        guestKey = guest.key;
        layout = verified.layout;
        store.recordBest(layout, RULESET, mode, owner, verified.name, verified.seconds, verified.replay);
      } else if (query) {
        const raw = await readBody(req, queryBytes);
        let body;
        try { body = JSON.parse(raw.toString()); }
        catch { throw problem(400, 'Ungültiges JSON.'); }
        const valid = rankedLayout(body?.track, limits);
        if (!valid.ok) throw problem(400, valid.error);
        mode = modeOf(body.mode);
        ruleset = rulesetOf(body.ruleset);
        layout = valid.layout;
      } else {
        mode = modeOf(url.searchParams.get('mode'));
        ruleset = rulesetOf(url.searchParams.get('ruleset'));
        layout = url.searchParams.has('course')
          ? rankedCourses.get(url.searchParams.get('course'))
          : url.searchParams.get('layout');
        if (!layout || !/^[0-9a-f]{64}$/.test(layout))
          throw problem(400, 'Unbekannte Streckenversion.');
      }
      const versions = [RULESET, ...store.rulesets(layout, mode).filter((v) => v !== RULESET)];
      if (!versions.includes(ruleset)) throw problem(404, 'Diese Regelversion hat keine Wertung.');
      json(200, { ...store.leaderboard(layout, ruleset, mode, owner), versions, guestKey });
    } catch (error) {
      if (res.destroyed) return;
      if (!req.complete) res.setHeader('Connection', 'close');
      if (!error.status) console.error('Rangliste fehlgeschlagen', error.message);
      json(error.status || 500, { error: error.status ? error.message : 'Rangliste derzeit nicht verfügbar.' });
    } finally {
      pending--;
    }
  };
}
