// Local-only acceptance. No target URL, credentials, external traffic or production data.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { setDefaultCACertificates } from 'node:tls';
import { client, until } from './support/ws-driver.js';
import { dragTrack } from './support/drag-track.js';
import { RULESET, createWorld, spawnCar, stepCar } from '../build/shared/physics.js';

const ip = '127.0.0.1';
async function unusedPort() {
  const server = createServer().listen(0, ip);
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
const port = await unusedPort();
const upstream = ip + ':' + port;
const site = 'https://' + ip + ':' + await unusedPort();
const sockets = 'wss://' + new URL(site).host + '/ws';
const caddy = process.env.CADDY || 'caddy';
const dir = await mkdtemp(join(tmpdir(), 'br-load-'));
const cert = join(dir, 'test.pem'), key = join(dir, 'test.key');
const track = dragTrack();
const world = createWorld(track), car = spawnCar(world);
let ticks = 0;
while (!car.finished && ticks < 1200) stepCar(world, car, { gas: 1 }, ++ticks);
assert(car.finished);
const peers = new Set();
let proxy, game;

async function stop(process) {
  if (!process || process.exitCode !== null || process.signalCode) return;
  const exited = once(process, 'exit');
  process.kill('SIGTERM');
  await exited;
}
async function startGame() {
  game = spawn(process.execPath, ['build/server/index.js'], { stdio: ['ignore', 'ignore', 'inherit'],
    env: { HOST: ip, PORT: String(port), DATA_DIR: dir, ROOM_TTL: '1', TRUSTED_PROXY_IP: ip } });
  await until(() => fetch('http://' + upstream + '/health').then(r => r.ok).catch(() => false));
}
async function api(path, auth, body, status = 200) {
  const headers = {};
  if (auth) headers.Authorization = 'Bearer ' + auth;
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(site + path, { method: body ? 'POST' : 'GET', body: JSON.stringify(body),
    headers, signal: AbortSignal.timeout(8000) });
  const data = await r.json();
  assert.equal(r.status, status, path + ' ' + (data.error || ''));
  return data;
}
const metrics = () => fetch('http://' + upstream + '/metrics').then(r => r.json());
async function joinDriver(options) {
  const driver = await client(sockets, options, { origin: site });
  peers.add(driver);
  driver.ws.on('close', () => peers.delete(driver));
  return driver;
}
async function room(size) {
  const host = await joinDriver({ listed: true, settings: { format: 'single', mapId: 'custom',
    collisions: false, graceTime: 5, raceTime: 18 }, track });
  return [host, ...await Promise.all(Array.from({ length: size - 1 },
    () => joinDriver({ code: host.code, fromList: true })))];
}
const round = n => Number(n.toFixed(2));
const p95 = values => round(values.sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1]);

async function stage(count, size) {
  const start = await metrics();
  const groups = await Promise.all(Array.from({ length: count }, () => room(size)));
  const drivers = groups.flat(), pings = [], latencies = [];
  assert.equal((await metrics()).clients, drivers.length);
  assert.equal(new Set(groups.map(([host]) => host.code)).size, count);
  if (size === 8) await assert.rejects(joinDriver({ code: groups[0][0].code }), /Raum voll/);
  for (const d of drivers) d.ws.on('message', bytes => {
    const m = JSON.parse(bytes);
    if (m.type === 'pong') pings.push(performance.now() - m.client);
  });
  const drive = setInterval(() => {
    for (const d of drivers) if (d.state.phase === 'race') d.accelerate();
  }, 50);
  const ping = setInterval(() => {
    for (const d of drivers) d.send({ type: 'ping', client: performance.now() });
  }, 250);
  async function measured(...args) {
    const at = performance.now();
    const data = await api(...args);
    latencies.push(performance.now() - at);
    return data;
  }
  try {
    await Promise.all(groups.map(async ([host]) => {
      assert((await host.cmd({ kind: 'start' })).ok);
      await until(() => host.state.phase === 'race');
      const guest = host.guestKey;
      const [course, board] = await Promise.all([
        measured('/api/community/tracks', guest, { publication: 1, author: 'Test', track }),
        measured('/api/leaderboard', guest, { publication: 1, track, name: 'Test',
          ruleset: RULESET, inputs: [[ticks, 1000, 0, 0, 0]] }),
      ]);
      assert(course.id && board.personal.replayId);
      await measured('/api/leaderboard/replay/' + board.personal.replayId);
      for (let i = 0; i < 6; ++i) {
        await measured('/api/leaderboard?layout=' + board.layout, guest);
        await delay(350);
      }
    }));
    await until(() => drivers.every(d => d.state.phase === 'results'), 22000);
    for (const d of drivers) {
      assert.equal(d.state.results.length, size);
      assert(d.state.results.every(row => row.time > 0));
      assert(!d.error);
    }
    const end = await metrics();
    const dt = end.uptimeSeconds - start.uptimeSeconds;
    const report = { rooms: count, drivers: drivers.length, seconds: round(dt),
      cpuPercent: round(100 * (end.cpuSeconds - start.cpuSeconds) / dt),
      rssMiB: round(end.rssBytes / 2 ** 20), pingP95ms: p95(pings), httpP95ms: p95(latencies),
      txKiBs: round((end.txBytes - start.txBytes) / 1024 / dt),
      rxKiBs: round((end.rxBytes - start.rxBytes) / 1024 / dt),
      droppedTicks: end.droppedTicks - start.droppedTicks,
      persistenceErrors: end.persistenceErrors - start.persistenceErrors };
    console.log(JSON.stringify(report));
    assert.equal(report.persistenceErrors, 0);
    assert.equal(report.droppedTicks, 0);
    assert(report.pingP95ms < 250 && report.httpP95ms < 2000 && report.cpuPercent < 85);
  } finally {
    clearInterval(drive);
    clearInterval(ping);
    for (const d of drivers) d.close();
  }
  await until(async () => (await metrics()).rooms === 0, 4000);
  await assert.rejects(joinDriver({ code: drivers[0].code, token: drivers[0].token,
    guestKey: drivers[0].guestKey }), /Raum nicht gefunden/);
}

async function recover() {
  const [host, peer] = await room(2);
  const { guestKey, token, code, id } = host;
  await assert.rejects(joinDriver({ guestKey, code }), /bereits/);
  await assert.rejects(joinDriver({ guestKey: peer.guestKey, token, code }), /Wiederbeitritt/);
  host.close();
  await until(() => peer.state.hostId === peer.id);
  const back = await joinDriver({ guestKey, token, code });
  assert.equal(back.id, id);
  assert.equal(back.state.players.length, 2);
  const catalog = await api('/api/community/tracks');
  const vote = '/api/community/tracks/' + catalog.tracks[0].id + '/vote';
  const before = await api('/api/leaderboard/query', null, { track });
  const replay = '/api/leaderboard/replay/' + before.entries[0].replayId;
  const recording = await api(replay);
  for (let i = 0; i < 48; i++) await api(vote, guestKey, { vote: 0 });
  await api(vote, guestKey, { vote: 0 }, 429);
  await api(vote, peer.guestKey, { vote: 0 });
  const started = performance.now();
  await stop(game);
  await startGame();
  await until(() => fetch(site + '/health').then(r => r.ok).catch(() => false));
  const elapsed = performance.now() - started;
  await assert.rejects(joinDriver({ guestKey, code, token }), /Raum nicht gefunden/);
  assert.equal((await metrics()).rooms, 0);
  assert.deepEqual(await api('/api/leaderboard/query', null, { track }), before);
  assert.deepEqual(await api(replay), recording);
  assert.deepEqual(await api('/api/community/tracks'), catalog);
  console.log('PASS duplicate, ticket, host, rejoin, separate 429/200, lost room, SQLite board/replay/tracks, restart ms', round(elapsed));
}

try {
  console.log(cpus()[0].model, cpus().length, totalmem() / 2 ** 30, process.version, execFileSync(caddy, ['version'], { encoding: 'utf8' }).trim());
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes',
    '-subj', '/CN=localhost', '-days', '1', '-keyout', key, '-out', cert, '-addext', 'subjectAltName=IP:127.0.0.1']);
  setDefaultCACertificates([await readFile(cert, 'utf8')]);
  const cfg = join(dir, 'Caddyfile');
  const source = await readFile('Caddyfile', 'utf8');
  await writeFile(cfg, '{\n admin off\n auto_https disable_redirects\n skip_install_trust\n}\n' +
    source.replace('{$DOMAIN:localhost} {', site + ' {\n bind ' + ip + '\n tls "' + cert + '" "' + key + '"'));
  await startGame();
  proxy = spawn(caddy, ['run', '--config', cfg], { stdio: ['ignore', 'ignore', 'inherit'],
    env: { HOME: dir, XDG_DATA_HOME: dir, XDG_CONFIG_HOME: dir, UPSTREAM: upstream } });
  await until(() => fetch(site + '/health').then(r => r.ok).catch(() => false));
  assert.equal((await fetch(site + '/metrics')).status, 404);
  for (const [count, size] of [[1, 2], [1, 8], [3, 8]]) await stage(count, size);
  await recover();
} finally {
  for (const peer of peers) peer.close();
  await stop(proxy);
  await stop(game);
  await rm(dir, { recursive: true, force: true });
}
