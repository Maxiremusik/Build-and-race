// Isolated smoke match on a self-hosted server. Run from the archive root.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from '../build/vendor/ws/wrapper.mjs';
import { RULESET } from '../build/shared/physics.js';
import { dragTrack } from '../tests/support/drag-track.js';

const [mode, site, file] = process.argv.slice(2);
if (!['race', 'restore'].includes(mode) || !site || !file)
  throw Error(
    'Aufruf: node scripts/check-deployment.mjs race|restore https://DOMAIN /pfad/zur/testsession.json',
  );
const url = new URL(site);
const http = await fetch(new URL('/health', url));
assert.deepEqual(await http.json(), { ok: true });
const html = await (await fetch(url)).text();
assert.ok(html.includes('Build &amp; Race') || html.includes('Build & Race'));
const wsURL = new URL('/ws', url);
wsURL.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
const peers = [];
async function until(fn) {
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await delay(20);
  }
  throw Error('Zeitlimit: ' + fn);
}
async function join(opts) {
  const ws = new WebSocket(wsURL, { origin: url.origin }),
    p = { ws, acks: new Map(), seq: 0 };
  peers.push(p);
  ws.on('message', (buf) => {
    const m = JSON.parse(buf);
    if (m.type === 'joined')
      Object.assign(p, { code: m.code, key: m.guestKey, state: m.game });
    if (m.type === 'state') p.state = m.game;
    if (m.type === 'ack') p.acks.set(m.request, m);
    if (m.type === 'archive') p.archive = m;
  });
  await once(ws, 'open');
  p.send = (data) => ws.send(JSON.stringify(data));
  p.send({ type: 'join', publication: 1, ruleset: RULESET, name: 'Hosting-Prüfung', ...opts });
  await until(() => p.code);
  p.cmd = async (action) => {
    const request = randomUUID();
    p.send({
      type: 'command',
      round: p.state.round,
      phaseAt: p.state.phaseAt,
      request,
      action,
    });
    const result = await until(() => p.acks.get(request));
    assert.ok(result.ok, result.error);
  };
  return p;
}
try {
  if (mode === 'race') {
    const track = dragTrack();
    const a = await join({ settings: { format: 'single', raceTime: 18 } });
    const b = await join({ code: a.code });
    await a.cmd({ kind: 'settings', settings: { mapId: 'custom' }, track });
    await until(() => b.state.track.name === track.name);
    await a.cmd({ kind: 'start' });
    await until(
      () => a.state.phase === 'countdown' && b.state.phase === 'countdown',
    );
    const timer = setInterval(() => {
      for (const p of peers)
        if (p.state.phase === 'race')
          p.send({
            type: 'input',
            seq: ++p.seq,
            input: {
              gas: 1,
              brake: 0,
              steer: 0,
              handbrake: false,
              respawn: false,
            },
          });
    }, 80);
    try {
      await until(() => a.state.phase === 'results');
      assert.equal(a.state.results.length, 2);
      assert.ok(a.state.results.every((r) => r.time > 0 && r.points > 0));
      assert.deepEqual(a.state.track, track);
      await a.cmd({ kind: 'next' });
      await until(() => b.state.phase === 'final');
      await writeFile(file, JSON.stringify({ key: a.key }), {
        flag: 'wx',
        mode: 0o600,
      });
      console.log(
        'HTTPS/HTTP, zwei WebSockets, eigene Strecke, Zieleinläufe und Endwertung erfolgreich geprüft.',
      );
    } finally {
      clearInterval(timer);
    }
  } else {
    const { key } = JSON.parse(await readFile(file, 'utf8'));
    const a = await join({ guestKey: key });
    a.send({ type: 'archive' });
    const archive = await until(() => a.archive);
    assert.equal(archive.tracks.length, 1);
    assert.equal(archive.results.length, 1);
    console.log(
      'Gastzuordnung, Streckenversion und Ergebnis nach Wiederanlauf aus SQLite gelesen.',
    );
  }
} finally {
  for (const p of peers) p.ws.terminate();
}
