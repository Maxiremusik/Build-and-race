import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { createRaceServer } from '../server/index.js';
import { openStore } from '../server/store.js';
import { layoutId } from '../server/ranked-layout.js';
import { RULESET, createWorld, spawnCar, stepCar } from '../shared/physics.js';
import { insertContactRun } from './support/legacy-run.js';
import { dragTrack } from './support/drag-track.js';
import { client, until } from './support/ws-driver.js';

const secret = () => randomBytes(32).toString('hex');
const endpoint = '/api/community/moderation';
const auth = '/admin/session';
const track = dragTrack(), layout = layoutId(track);
const replay = { startTick: 0, samples: [[0, 0, 0, 0], [90, 0, 0, 50]], splits: [1.5],
  color: '#ffaabb', car: 'sport' };

async function setup(t, config = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'br-admin-'));
  const options = { dataDir, moderationToken: secret(), adminKey: secret(), erasureKey: secret(), ...config };
  const store = openStore(dataDir);
  const a = store.identify(), b = store.identify();
  const one = store.publishTrack(a.owner, layout, 'Pilot', track);
  const two = store.publishTrack(b.owner, layout, 'Pilot', { ...track, name: 'Andere Kopie' });
  const db = new DatabaseSync(join(dataDir, 'build-race.sqlite'));
  let server, origin;
  async function restart() {
    if (server) await server.close();
    server = createRaceServer(options);
    const { port } = await server.listen(0, '127.0.0.1');
    origin = 'http://127.0.0.1:' + port;
  }
  await restart();
  t.after(async () => {
    await server.close();
    store.close();
    db.close();
    await rm(dataDir, { recursive: true, force: true });
  });
  const get = path => fetch(origin + path);
  const post = (path, body, headers) => fetch(origin + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, 'X-Admin-Request': '1', ...headers },
    body: JSON.stringify(body),
  });
  async function login(key = options.adminKey) {
    const res = await post(auth, { op: 'login', key });
    assert.equal(res.status, 200);
    const cookie = res.headers.get('set-cookie');
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) assert.ok(cookie.includes(flag));
    const { csrf, erasure } = await res.json();
    const headers = { Cookie: cookie.split(';')[0], 'X-Admin-CSRF': csrf };
    const send = (body, extra = {}) => post(endpoint, body, { ...headers, ...extra });
    async function read(body, status = 200) {
      const response = await send(body);
      const data = await response.json();
      assert.equal(response.status, status, data.error);
      for (const value of [a.key, b.key, a.owner, b.owner, options.moderationToken])
        assert(!JSON.stringify(data).includes(value));
      return data;
    }
    const list = async (view, filters = {}) => (await read({ op: 'list', view, ...filters })).items;
    const inspect = (type, id, status) => read({ op: 'inspect', ref: { type, id } }, status);
    const act = ({ type, id, version }, action, status, confirm = false) =>
      read({ op: 'act', ref: { type, id }, version, action, confirm }, status);
    return { send, read, list, inspect, act, headers, erasure };
  }
  const room = opts => client(origin.replace('http:', 'ws:') + '/ws', opts);
  return { a, b, one, two, get, post, options, db, store, restart, login, room };
}

test('isolated admin document, separate keys, same-origin session, logout, expiry and fail-closed configuration', async t => {
  const { options, get, post, login, a, store } = await setup(t);
  for (const path of ['/admin', '/admin/', '/admin/portal.js', '/admin/portal.css']) {
    const res = await get(path);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.match(res.headers.get('x-robots-tag'), /noindex/);
    const code = await res.text();
    assert.doesNotMatch(code, /MODERATION_TOKEN|crazygames|localStorage|sessionStorage|innerHTML/i);
    assert(!code.includes(options.adminKey));
  }
  assert.doesNotMatch(await (await get('/sitemap.xml')).text(), /admin/);
  assert.equal((await get('/admin/admin-store.js')).status, 404);
  const body = { op: 'overview' };
  assert.equal((await post(endpoint, body)).status, 401);
  assert.equal((await post(auth, { op: 'login', key: options.moderationToken })).status, 401);
  assert.equal((await post(auth, { op: 'login', key: options.adminKey }, { Origin: 'https://example.invalid' })).status, 403);
  const admin = await login();
  assert.equal(admin.erasure, false);
  for (const [path, title] of [['/api/datenschutz', 'Datenschutz'], ['/api/datenschutz?lang=en', 'Privacy']]) {
    const notice = await get(path);
    assert.equal(notice.status, 200);
    assert.equal(notice.headers.get('set-cookie'), null);
    assert.equal((await notice.json()).title, title);
  }
  assert.equal((await admin.send(body)).status, 200);
  for (const headers of [{ Origin: 'null' }, { 'X-Admin-CSRF': '' }, { 'Sec-Fetch-Site': 'cross-site' }])
    assert.equal((await admin.send(body, headers)).status, 403);
  store.erasure(a.owner);
  const [ticket] = store.review(new URL('https://example.invalid/')).reports;
  assert.equal((await admin.read(body)).requests, undefined);
  assert.deepEqual(await admin.list('cases'), []);
  await admin.inspect('case', ticket.id, 403);
  await admin.act({ type: 'case', id: ticket.id }, 'erase', 403, true);
  assert.equal((await post(auth, { op: 'logout' }, admin.headers)).status, 200);
  assert.equal((await admin.send(body)).status, 401);

  const expired = await setup(t, { sessionTTL: 20 });
  const session = await expired.login();
  await delay(35);
  assert.equal((await session.send(body)).status, 401);
  const disabled = await setup(t, { moderationToken: '' });
  assert.equal((await disabled.post(auth, { op: 'login', key: disabled.options.adminKey })).status, 503);
  assert.equal((await disabled.post('/api/community/reports', { kind: 'driver', trackId: disabled.one.id })).status, 200);
  assert.equal((await disabled.post('/api/community/erasure', { confirm: true },
    { Authorization: 'Bearer ' + disabled.a.key })).status, 200);
});

test('mixed queue pages, filters before limit, scoped erasure and minimal expiring audit across restarts', async t => {
  const { a, b, one, two, store, options, login, db, restart, post } = await setup(t);
  for (let n = 0; n < 55; n++) {
    const guest = store.identify();
    const entry = store.publishTrack(guest.owner, layout, 'Gast', track);
    store.report({ kind: 'driver', trackId: entry.id });
  }
  store.report({ kind: 'title', trackId: two.id });
  store.report({ kind: 'layout', trackId: two.id });
  const suspect = { ...track, theme: 'neon', name: 'Idiot Bahn' };
  store.publishTrack(b.owner, layoutId(suspect), 'Test', suspect);
  const request = async () => (await (await post('/api/community/erasure', { confirm: true },
    { Authorization: 'Bearer ' + a.key })).json()).receipt;
  const receipt = await request();
  assert.equal(await request(), receipt);
  const admin = await login(options.erasureKey);
  const first = await admin.list('cases'), last = await admin.list('cases', { offset: 50 });
  assert.equal(first.length, 50);
  assert.equal(last.length, 9);
  assert.deepEqual(last.slice(-4).map(r => r.kind), ['title', 'layout', 'automod', 'erasure']);
  const [{ id }] = await admin.list('cases', { kind: 'erasure', status: 'open' });
  assert.equal(id, last.at(-1).id);
  assert.equal((await admin.list('cases', { status: 'held' }))[0].kind, 'automod');
  assert.equal((await admin.list('cases', { number: id })).length, 1);
  assert.deepEqual(await admin.list('cases', { until: first[0].created }), []);
  assert.deepEqual(await admin.list('cases', { from: last.at(-1).created + 1 }), []);
  const ticket = await admin.inspect('case', id);
  assert.equal(ticket.receipt, receipt);
  await admin.act(ticket, 'erase', 403);
  await admin.act(await admin.inspect('case', first[0].id), 'erase', 400, true);
  await admin.act(ticket, 'dismiss');
  assert(store.ownerOf(a.key));
  assert.notEqual(await request(), receipt);
  const replacement = (await admin.list('cases', { kind: 'erasure' }))[0];
  await admin.act(ticket, 'erase', 404, true);
  const updated = await admin.inspect('case', replacement.id);
  store.vote(two.id, a.owner, -1);
  await admin.act(updated, 'erase', 409, true);
  const current = await admin.inspect('case', replacement.id);
  const other = await login(options.erasureKey);
  const decisions = await Promise.all([admin, other].map(session => session.send({
    op: 'act', ref: { type: 'case', id: current.id }, version: current.version, action: 'erase', confirm: true,
  })));
  assert.deepEqual(decisions.map(res => res.status).sort(), [200, 404]);
  assert.equal(store.ownerOf(a.key), null);
  assert.equal(store.communityTrack(one.id, null), null);
  assert.equal(store.communityTrack(two.id, null).dislikes, 0);
  assert.equal(store.ownerOf(b.key), b.owner);
  db.prepare("INSERT INTO decisions VALUES(1,'driver','hide','ok',NULL)").run();
  await restart();
  await admin.read({ op: 'overview' }, 401);
  const log = db.prepare('SELECT * FROM decisions').all();
  assert.equal(log.filter(r => r.action === 'erase').length, 1);
  assert(!log.some(r => r.created === 1));
  assert(!JSON.stringify(log).includes(receipt));
  assert.deepEqual(Object.keys(log[0]), ['created', 'scope', 'action', 'outcome', 'reference']);
  assert.equal((await (await login(options.erasureKey)).list('cases', { kind: 'erasure' })).length, 0);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('reported run, one replay and one vote can be reviewed independently of other times and votes', async t => {
  const { a, b, one, store, get, login, restart, db } = await setup(t);
  store.recordBest(layout, 'r1', a.owner, 'Pilot', 2, replay);
  const retired = insertContactRun(db, layout, 'r1', a.owner);
  store.recordBest(layout, 'r1', b.owner, 'Pilot', 4, replay);
  store.vote(one.id, a.owner, -1);
  store.vote(one.id, b.owner, 1);
  const admin = await login();
  const board = () => store.leaderboard(layout, null);
  const [first, second] = board().entries;
  const url = '/api/leaderboard/replay/' + first.replayId;
  store.report({ kind: 'driver', run: first.reportId });
  const [driver] = await admin.list('cases');
  const report = await admin.inspect('case', driver.id);
  assert(report.links.some(l => l.type === 'run' && l.id === first.reportId));
  assert.equal((await admin.list('replays', { q: first.replayId })).length, 1);
  const run = await admin.inspect('run', first.reportId);
  assert.equal(run.track.name, track.name);
  assert.deepEqual(run.run.samples, replay.samples);
  await admin.act(run, 'anonymize', 400);
  await admin.act(run, 'hide');
  await admin.act(run, 'hide', 409);
  assert.equal((await get(url)).status, 404);
  assert.equal(board().total, 1);
  assert.equal(board().entries[0].replayId, second.replayId);
  store.recordBest(layout, 'r1', a.owner, 'Anderer Name', 20, replay);
  assert.equal(board().total, 1);
  await restart();
  const next = await login();
  const [hidden] = await next.list('blocks');
  assert.equal(hidden.id, first.reportId);
  await next.act(await next.inspect(hidden.type, hidden.id), 'restore');
  assert.equal((await get(url)).status, 200);
  await next.act(run, 'remove', 409);
  await next.act(await next.inspect('run', first.reportId), 'remove');
  assert.equal((await get(url)).status, 404);
  const archived = await next.inspect('run', retired.report);
  assert.equal(archived.state, 'archived');
  assert.deepEqual(archived.actions, ['remove']);
  assert.equal((await get('/api/leaderboard/replay/' + retired.id)).status, 404);
  assert.throws(() => store.report({ kind: 'driver', run: retired.report }), /Eintrag nicht gefunden/);
  assert.equal(board().total, 1);
  assert.equal((await next.list('runs')).length, 2);
  const votes = await next.list('votes', { trackId: one.id });
  const vote = await next.inspect('vote', votes.find(v => v.vote === -1).id);
  await next.act(vote, 'remove');
  await next.act(vote, 'remove', 404);
  const entry = store.communityTrack(one.id, b.owner);
  assert.deepEqual([entry.likes, entry.dislikes, entry.vote], [1, 0, 1]);
  store.vote(one.id, a.owner, -1);
  await next.act(vote, 'remove', 404);
  assert.equal(store.communityTrack(one.id, null).dislikes, 1);
});

test('a solo replay keeps reviewable geometry without publishing a private title or original tile IDs', async t => {
  const { post, get, login, db } = await setup(t);
  const solo = { ...track, theme: 'canyon', name: 'Privater Entwurf' };
  const world = createWorld(solo), car = spawnCar(world);
  let ticks = 0;
  while (!car.finished && ticks < 1200) stepCar(world, car, { gas: 1 }, ++ticks);
  const result = await post('/api/leaderboard', {
    track: solo, name: 'Pilot', ruleset: RULESET, publication: 1, inputs: [[ticks, 1000, 0, 0, 0]],
  });
  assert.equal(result.status, 200);
  const { personal } = await result.json();
  const publicReplay = await (await get('/api/leaderboard/replay/' + personal.replayId)).json();
  assert(!('track' in publicReplay || 'geometry' in publicReplay));
  const { geometry } = db.prepare('SELECT geometry FROM best_replays WHERE id=?').get(personal.replayId);
  assert(!geometry.includes(solo.name) && !geometry.includes(solo.tiles[0].id));
  const admin = await login();
  const [row] = await admin.list('replays');
  const detail = await admin.inspect('run', row.id);
  assert.equal(detail.track.tiles.length, solo.tiles.length);
  assert.equal(detail.track.theme, solo.theme);
  assert(detail.track.tiles.every(tile => tile.paths.length));
});

test('direct driver and track cases use server identities, limit a title to one upload and show shared layout impact', async t => {
  const { a, b, one, two, store, login, room } = await setup(t);
  const { list, inspect, act } = await login();
  const drivers = await list('drivers', { q: 'pilot' });
  assert.equal(drivers.length, 2);
  assert.notEqual(drivers[0].id, drivers[1].id);
  const item = () => inspect('track', one.id);
  const driver = (await item()).links[0];
  const { report } = await act(await inspect('driver', driver.id), 'driver');
  const first = await inspect('case', report);
  assert.equal(first.impact.uploads, 1);
  await act(first, 'anonymize');
  assert.equal(store.communityTrack(one.id, null).author, 'Gastfahrer');
  assert.equal(store.communityTrack(two.id, null).author, 'Pilot');
  assert.equal((await list('blocks'))[0].state, 'anonymous');
  const selection = { settings: { mapId: 'custom' } };
  const live = await room({ ...selection, communityId: one.id });
  const peer = await room({ ...selection, communityId: two.id });
  const title = await act(await item(), 'title');
  const narrow = await inspect('case', title.report);
  assert.deepEqual(narrow.impact.rooms, [live.code]);
  await act(narrow, 'hide');
  await until(() => live.ws.readyState === 3);
  assert(store.communityTrack(two.id, null));
  assert.equal(store.communityTrack(one.id, a.owner), null);
  await act(await inspect('case', title.report), 'restore');
  const again = await act(await item(), 'title');
  await act(await inspect('case', again.report), 'anonymize');
  assert.equal(store.publishTrack(a.owner, layout, 'Pilot', track).name, 'Community Track');
  assert.equal(store.communityTrack(two.id, b.owner).name, 'Andere Kopie');
  const shared = await act(await item(), 'layout');
  const before = await inspect('case', shared.report);
  const raw = await room({ ...selection, track: { ...track, name: 'Neuer Name' } });
  await act(before, 'remove', 409);
  const after = await inspect('case', shared.report);
  assert.equal(after.impact.authors, 2);
  assert.deepEqual(after.impact.rooms.sort(), [peer.code, raw.code].sort());
  await act(after, 'hide');
  await until(() => peer.ws.readyState === 3 && raw.ws.readyState === 3);
  await assert.rejects(room({ ...selection, track: { ...track, name: 'Kopie' } }), /nicht gefunden/);
  await act(await inspect('case', shared.report), 'restore');
  const single = await act(await item(), 'title');
  await act(await inspect('case', single.report), 'remove');
  assert(!store.communityTrack(one.id, null));
  assert(store.communityTrack(two.id, null));
  assert((await list('blocks')).some(row => row.scope === 'upload' && row.state === 'removed'));
});

test('manual layout restriction outranks AutoMod and obsolete approvals cannot release changed submissions', async t => {
  const { a, b, one, two, store, login } = await setup(t);
  const { list, act, inspect } = await login();
  const upload = name => store.publishTrack(a.owner, layout, 'Pilot', { ...track, name });
  const held = async () => inspect('case', (await list('cases', { kind: 'automod' }))[0].id);
  upload('Idiot Runde');
  const previous = await held();
  upload('Idiot Rennbahn');
  await act(previous, 'restore', 404);
  const shared = await act(await inspect('track', two.id), 'layout');
  await act(await inspect('case', shared.report), 'hide');
  const current = await held();
  assert.equal(current.manual, true);
  assert.equal(current.reason, 'title');
  await act(current, 'restore');
  assert(!store.communityTrack(one.id, null));
  await act(await inspect('case', shared.report), 'restore');
  assert.equal(store.communityTrack(one.id, null).name, 'Idiot Rennbahn');
  store.publishTrack(a.owner, layout, 'D.r.e.c.k.s.a.u', track);
  const author = await held();
  assert.equal(author.reason, 'author');
  await act(author, 'restore');
  assert.equal(store.communityTrack(one.id, null).author, 'D.r.e.c.k.s.a.u');
  assert.equal(store.publishTrack(a.owner, layout, 'D.r.e.c.k.s.a.u', track).author, 'D.r.e.c.k.s.a.u');
  store.publishTrack(a.owner, layout, 'Idiot', track);
  const driver = (await inspect('track', one.id)).links[0];
  const ticket = await act(await inspect('driver', driver.id), 'driver');
  await act(await inspect('case', ticket.report), 'anonymize');
  await act(await held(), 'restore');
  assert.equal(store.communityTrack(one.id, null).author, 'Gastfahrer');
  upload('Idiot Sonderstrecke');
  await act(await held(), 'remove');
  assert(!store.communityTrack(one.id, a.owner));
  assert(store.communityTrack(two.id, b.owner));
});

test('withdraw one wish, remove the host mid-race, invalidate rejoin and close only one room', async t => {
  const { a, b, one, room, login, store } = await setup(t);
  const { list, act, inspect } = await login();
  const host = await room({ name: 'Pilot', listed: true, guestKey: a.key });
  const guest = await room({ name: 'Pilot', code: host.code, guestKey: b.key });
  const other = await room({ name: 'Pilot', guestKey: a.key });
  const current = () => inspect('room', host.code);
  const wish = { kind: 'suggest', course: 'community-' + one.id };
  assert((await host.cmd(wish)).ok && (await guest.cmd(wish)).ok);
  assert.equal((await list('rooms')).length, 2);
  const lobby = await current();
  assert.equal(lobby.players.length, 2);
  assert.notEqual(lobby.players[0].driver.id, lobby.players[1].driver.id);
  await act(lobby, 'withdraw/' + other.id, 400);
  await act(lobby, 'withdraw/' + guest.id);
  await until(() => !host.state.players[1].suggestion);
  assert(host.state.players[0].suggestion);
  assert((await host.cmd({ kind: 'start' })).ok);
  await until(() => guest.state.phase === 'race');
  await act(lobby, 'close', 409);
  await act(await current(), 'kick/' + host.id);
  await until(() => host.ws.readyState === 3 && guest.state.hostId === guest.id);
  await until(() => guest.frame && !guest.frame.cars[host.id]);
  assert.equal(guest.state.players.length, 1);
  await assert.rejects(room({ code: host.code, guestKey: a.key, token: host.token }), /nicht gefunden/);
  await assert.rejects(room({ code: host.code, guestKey: a.key }), /nicht gefunden/);
  assert.equal(other.ws.readyState, 1);
  assert(store.communityTrack(one.id, null));
  await act(await current(), 'close');
  await until(() => guest.ws.readyState === 3);
  await assert.rejects(room({ code: host.code }), /nicht gefunden/);
  assert.deepEqual((await list('blocks')), []);
  assert.deepEqual((await list('rooms')).map(item => item.id), [other.code]);
});
