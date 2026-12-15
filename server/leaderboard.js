import { Worker } from 'node:worker_threads';
import { RULESET } from '../shared/physics.js';
import { builtIn, rankedCourses, rankedLayout } from './ranked-layout.js';
import { bearerKey, jsonEndpoint, problem, readBody, readJson } from './json-api.js';

const replayBytes = 2560 * 1024;
const queryBytes = 512 * 1024;

function modeOf(value) {
  if (value == null || value === 'standard') return 'standard';
  if (value === 'contact') return value;
  throw problem(400, 'Unbekannte Wertung.');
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
  let active = 0;
  const waiting = [];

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

  const isSubmission = (req, url) => req.method === 'POST' && url.pathname === '/api/leaderboard';
  return jsonEndpoint('Rangliste', isSubmission, async (req, url) => {
    const query = url.pathname === '/api/leaderboard/query';
    const replayRoute = url.pathname.startsWith('/api/leaderboard/replay/');
    const submit = isSubmission(req, url);
    const canRead = req.method === 'GET' && !query;
    const canPost = req.method === 'POST' && !replayRoute;
    if (!canRead && !canPost)
      throw problem(405, 'HTTP-Methode nicht unterstützt.');
    if (replayRoute) {
      const id = url.pathname.slice('/api/leaderboard/replay/'.length);
      const data = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
        && store.readReplay(id);
      if (!data) throw problem(404, 'Diese Aufzeichnung ist nicht mehr verfügbar.');
      return data;
    }
    const auth = bearerKey(req);
    let owner = store.ownerOf(auth), guestKey, layout, mode = 'standard';
    if (submit) {
      const verified = await replay(await readBody(req, replayBytes));
      // A verification can finish after an operator has erased the guest.
      if (auth && !store.ownerOf(auth)) throw problem(403, 'Gastprofil nicht gefunden.');
      const guest = store.identify(auth);
      owner = guest.owner;
      guestKey = guest.key;
      layout = verified.layout;
      store.recordBest(layout, RULESET, mode, owner, verified.name, verified.seconds, verified.replay);
    } else if (query) {
      const body = await readJson(req, queryBytes);
      const valid = rankedLayout(body?.track, limits);
      if (!valid.ok) throw problem(400, valid.error);
      mode = modeOf(body.mode);
      layout = valid.layout;
    } else {
      mode = modeOf(url.searchParams.get('mode'));
      layout = url.searchParams.has('course')
        ? rankedCourses.get(url.searchParams.get('course'))
        : url.searchParams.get('layout');
      if (!layout || !/^[0-9a-f]{64}$/.test(layout))
        throw problem(400, 'Unbekannte Streckenversion.');
    }
    if (store.restricted('layout', layout) && !builtIn.has(layout))
      throw problem(404, 'Community-Strecke nicht gefunden.');
    return { ...store.leaderboard(layout, mode, owner), guestKey };
  });
}
