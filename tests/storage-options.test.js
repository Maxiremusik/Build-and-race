import test from 'node:test';
import assert from 'node:assert/strict';
import { driver, startDriver } from '../client/driver.js';
import { canPublish, publicationChanged, publicationChoice, requirePublication, setPublication } from '../client/publication.js';
import { rememberCurrentTips, takeTip } from '../client/tips.js';
import { lookup, store } from '../client/preferences.js';
import {
  editorPreferences, listTracks, readDraft, readTrack, rememberEditorIntro, saveEditorPreferences, saveTrack, writeDraft,
} from '../client/storage.js';
import { roomTicket } from '../client/net.js';
import { getRecord, recordRun, saveResume } from '../client/progress.js';
import { RECORDS, TRACK } from '../client/local-saves.js';
import { makeTrack } from '../shared/tiles.js';
import { guestRequest, publicRequest, rememberGuest, guestKey } from '../client/guest-api.js';
import { jsonEndpoint } from '../server/json-api.js';

function browser(t) {
  const values = new Map(), access = [];
  globalThis.localStorage = {
    get length() { return values.size; },
    key: index => [...values.keys()][index],
    getItem(key) { access.push(key); return values.get(key) ?? null; },
    setItem(key, value) { access.push(key); values.set(key, value); },
    removeItem(key) { access.push(key); values.delete(key); },
  };
  startDriver();
  t.after(() => {
    startDriver();
    delete globalThis.localStorage;
  });
  return { values, access };
}

test('a refusal survives reload and a full browser can still revoke a grant', t => {
  const { values } = browser(t);
  assert.equal(driver.options.choice('hints'), undefined);
  driver.options.set('hints', false);
  driver.options.set('autoShare', true);
  startDriver();
  assert.equal(driver.options.choice('hints'), false);
  assert.equal(driver.options.choice('autoShare'), true);
  t.mock.method(localStorage, 'setItem', () => { throw new DOMException('full', 'QuotaExceededError'); });
  driver.options.set('autoShare', false);
  assert(!values.has('buildrace.allow.v1.autoShare'));
  startDriver();
  assert(!driver.options.allowed('autoShare'));
});

test('the lobby keeps its versioned choice and only responds to changes for the active driver', async t => {
  const { values } = browser(t);
  const key = 'buildrace.publication.v1';
  values.set('buildrace.publication.v0', 'true');
  values.set(key, '1');
  assert.equal(publicationChoice(), null);
  values.set(key, 'true');
  assert.equal(await requirePublication('Pilot', { lobby: true }), driver);
  const { signal } = driver.publication;
  publicationChanged({ key: 'buildrace.publication.v0', storageArea: localStorage });
  assert(!signal.aborted);
  values.set(key, 'false');
  publicationChanged({ key, storageArea: localStorage });
  assert(signal.aborted);
  await assert.rejects(requirePublication('Pilot', { lobby: true }), /Freigabe erforderlich/);
  startDriver();
  assert.equal(publicationChoice(), false);
});

test('the tab remembers answers when local storage is blocked', t => {
  browser(t);
  const tab = new Map();
  globalThis.window = { sessionStorage: {
    getItem: key => tab.get(key) ?? null,
    setItem: (key, value) => tab.set(key, value),
    removeItem: key => tab.delete(key),
  } };
  t.after(() => { delete globalThis.window; });
  driver.options.set('hints', true);
  setPublication(true);
  const blocked = () => { throw new DOMException('blocked', 'SecurityError'); };
  const read = t.mock.method(localStorage, 'getItem', blocked);
  t.mock.method(localStorage, 'setItem', blocked);
  t.mock.method(localStorage, 'removeItem', blocked);
  startDriver();
  driver.options.set('hints', false);
  setPublication(false);
  driver.options.set('autoShare', true);
  startDriver();
  assert.equal(driver.options.choice('hints'), false);
  assert.equal(driver.options.choice('autoShare'), true);
  assert.equal(publicationChoice(), false);
  setPublication(true);
  startDriver();
  assert(canPublish());
  setPublication(false);
  read.mock.restore();
  assert.equal(driver.options.choice('hints'), false, 'an old grant must not override a newer refusal');
  assert.equal(publicationChoice(), false);
  t.mock.restoreAll();
  driver.options.set('hints', true);
  setPublication(true);
  assert(!tab.has('buildrace.publication.v1') && canPublish());
  assert(!tab.has('buildrace.allow.v1.hints'));
  assert(driver.options.allowed('hints'));
  tab.clear();
  assert(!driver.options.allowed('autoShare'));
});

test('old hints and invalid grants are inert, withdrawal keeps saves', t => {
  const { values, access } = browser(t);
  const hint = 'buildrace.controls-learned', tools = 'build-race:editor-preferences:v1';
  values.set(hint, 'true');
  values.set(tools, '{"introduced":true}');
  values.set('buildrace.allow.v1.hints', 'true');
  assert.equal(lookup('controls-learned', false), false);
  assert.equal(editorPreferences().introduced, false);
  saveEditorPreferences({ introduced: true });
  assert.equal(editorPreferences().introduced, true);
  assert(!access.includes(hint) && !access.includes(tools));

  driver.options.set('hints', true);
  assert.equal(lookup('controls-learned', false), true);
  saveEditorPreferences({ introduced: false });
  assert.equal(editorPreferences().introduced, false);
  assert(access.includes(hint) && access.includes(tools));
  startDriver();
  assert(driver.options.allowed('hints'));
  store('profile', { car: 'rally' });
  driver.options.set('hints', false);
  access.length = 0;
  store('controls-learned', false);
  saveEditorPreferences({ introduced: true });
  assert.equal(lookup('profile', {}).car, 'rally');
  assert(!access.includes(hint) && !access.includes(tools));
  assert.equal(values.get(hint), 'true');
});

test('opening one course reads only its own save and rejects a mismatched ID', t => {
  const { values, access } = browser(t);
  const entry = { id: 'selected', track: makeTrack() };
  values.set(TRACK + 'selected', JSON.stringify(entry));
  values.set(TRACK + 'other', JSON.stringify(entry));
  assert.deepEqual(readTrack('selected'), entry);
  assert.deepEqual(access, [TRACK + 'selected']);
  assert.equal(readTrack('other'), undefined);
});

test('a late hint grant remembers editor help without losing old favorites', t => {
  const { values, access } = browser(t);
  const tools = 'build-race:editor-preferences:v1';
  values.set(tools, JSON.stringify({ favorites: ['straight', ['straight']], recent: ['unknown', ['start']] }));
  saveEditorPreferences({ introduced: true, favorites: [] });
  assert(!access.includes(tools));
  driver.options.set('hints', true);
  rememberEditorIntro();
  startDriver();
  assert.deepEqual(editorPreferences(), { introduced: true, favorites: ['straight'], recent: [] });
});

test('silently dropped writes keep the latest choice and save in this session only', t => {
  const { values } = browser(t);
  driver.options.set('autoShare', true);
  store('profile', { car: 'kart' });
  t.mock.method(localStorage, 'setItem', () => {});
  t.mock.method(localStorage, 'removeItem', () => {});
  driver.options.set('autoShare', false);
  driver.options.set('hints', true);
  assert(!driver.options.allowed('autoShare'));
  assert(driver.options.allowed('hints'));
  assert.match(driver.warning, /Sitzung/);
  store('profile', { car: 'rally' });
  assert.equal(lookup('profile', {}).car, 'rally');
  driver.saves.remove('buildrace.profile');
  assert.deepEqual(lookup('profile', {}), {});
  assert.equal(JSON.parse(values.get('buildrace.profile')).car, 'kart');
  startDriver();
  assert.equal(lookup('profile', {}).car, 'kart');
});

test('seen tips are per driver and survive a reload only with permission', t => {
  const { values, access } = browser(t);
  const key = 'buildrace.tips.v1';
  values.set(key, '["brake","unknown"]');
  assert.ok(takeTip('start'));
  assert.ok(!takeTip('start'));
  assert.ok(!access.includes(key));
  driver.options.set('hints', true);
  rememberCurrentTips(driver);
  assert.deepEqual(JSON.parse(values.get(key)), ['start', 'brake']);
  startDriver();
  assert.ok(!takeTip('start'));
  assert.ok(!takeTip('brake'));
  const inactive = driver;
  startDriver();
  assert.ok(!takeTip('reset', inactive));
  assert.ok(!takeTip('start'));
  driver.options.set('hints', false);
  access.length = 0;
  assert.ok(takeTip('rotate'));
  assert.ok(!takeTip('start'));
  startDriver();
  assert.ok(takeTip('start'));
  assert.ok(!access.includes(key));
});

test('remembering tips never discards a track preview or replay when storage is full', t => {
  const { values, access } = browser(t);
  driver.options.set('hints', true);
  values.set('build-race:track:one', '{"preview":"preview"}');
  values.set('buildrace.records.v1', '{"one":{"samples":[1,2]}}');
  t.mock.method(localStorage, 'setItem', () => { throw new DOMException('full', 'QuotaExceededError'); });
  assert.ok(takeTip('start'));
  assert.ok(!takeTip('start'));
  assert.ok(!access.includes('build-race:track:one'));
  assert.ok(!access.includes('buildrace.records.v1'));
  assert.equal(driver.warning, '');
});

test('clearing local storage invalidates pending publication decisions', t => {
  browser(t);
  setPublication(true);
  const { signal } = driver.publication;
  publicationChanged({ key: null, storageArea: localStorage });
  assert(signal.aborted);
});

test('storage failures keep explicit choices in this session and quota does not prevent revocation', t => {
  const { values } = browser(t);
  driver.options.set('hints', true);
  t.mock.method(localStorage, 'setItem', () => { throw new DOMException('full', 'QuotaExceededError'); });
  driver.options.set('hints', false);
  assert.equal(values.size, 0);
  driver.options.set('autoShare', true);
  assert(driver.options.allowed('autoShare'));
  assert(!driver.options.affectedBy('autoShare', { key: null, storageArea: localStorage }));
  assert(driver.warning.includes('Sitzung'));
  assert.equal(values.size, 0);
  startDriver();
  assert(!driver.options.allowed('autoShare'));
  assert(!driver.options.allowed('hints'));
});

test('the room list avoids a guest credential, API requests omit cookies and referrer', async t => {
  const { access } = browser(t);
  globalThis.location = new URL('https://example.org/');
  t.after(() => { delete globalThis.location; });
  rememberGuest('local');
  access.length = 0;
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ guestKey: 'unused' }));
  await publicRequest('community/rooms');
  assert.equal(access.length, 0);
  for (const call of fetch.mock.calls) {
    const [, options] = call.arguments;
    assert.equal(options.headers?.Authorization, undefined);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
  }
  await guestRequest('community/tracks?offset=0');
  assert(fetch.mock.calls.at(-1).arguments[1].headers.Authorization);
  await guestRequest('community/tracks/1');
  assert(fetch.mock.calls.at(-1).arguments[1].headers.Authorization);
  assert.equal(guestKey(), 'local');
});

test('idle API peer counters expire and unexpected errors log only their category', async t => {
  // Keep Date fixed so only the expiry callback can release the entry.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log = t.mock.method(console, 'error', () => {});
  const endpoint = jsonEndpoint('Test', () => true, req => {
    if (req.fail) throw Error('private payload');
    return {};
  });
  let status;
  const req = { socket: { remoteAddress: 'peer' }, complete: true };
  const res = { writeHead(code) { status = code; }, end() {} };
  for (let i = 0; i < 48; i++) await endpoint(req, res);
  assert.equal(status, 200);
  await endpoint(req, res);
  assert.equal(status, 429);
  t.mock.timers.tick(60000);
  await endpoint(req, res);
  assert.equal(status, 200);
  await endpoint({ ...req, fail: true }, res);
  assert.equal(status, 500);
  assert.deepEqual(log.mock.calls[0].arguments, ['Test', 'Interner Fehler']);
});

test('blocked storage, broken saves and full quotas retain playable in-memory records, tracks and drafts', async t => {
  browser(t);
  const track = makeTrack();
  const warnings = [];
  startDriver(message => warnings.push(message));
  driver.saves.write(RECORDS, { malformed: null });
  assert.equal(getRecord(track), null);
  saveTrack(track, { preview: 'large preview' });
  recordRun(track, 22, [[0]], [11, 22]);
  const set = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key.includes('draft') && (listTracks()[0]?.preview || getRecord(track).samples))
      throw new DOMException('quota', 'QuotaExceededError');
    set(key, value);
  };
  assert(writeDraft(track, {}, null));
  assert.equal(listTracks()[0].preview, '');
  assert.equal(getRecord(track).samples, undefined);
  assert.deepEqual(getRecord(track).splits, [11, 22]);
  assert.equal(localStorage.length, 3); // track, records, draft
  t.after(() => { delete globalThis.sessionStorage; });
  for (const key of ['localStorage', 'sessionStorage'])
    Object.defineProperty(globalThis, key, { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
  assert.equal(recordRun(track, 15, [[0]]).saved, false);
  assert.equal(saveTrack(track).saved, false);
  assert.equal(writeDraft(track, {}, null), false);
  assert.equal(readDraft().track.name, track.name);
  assert.equal(listTracks().length, 1);
  assert.equal(getRecord(track).time, 15);
  startDriver();
  assert.equal(roomTicket('TEST'), null);
  assert.equal(getRecord(track), null);
  assert(warnings.some(message => message.includes('Sitzung')));
});

test('a local checkpoint restores a cup with its score and drawn schedule but no live race or replay', async t => {
  browser(t);
  const { addPlayer, command, createGame, finish, tickGame } = await import('../shared/rules.js');
  const { resumeSeries, seriesRound } = await import('../client/series.js');
  const game = createGame({ format: 'cup', shuffle: true });
  const player = { id: 'local', name: 'Fahrer' };
  addPlayer(game, player);
  command(game, 'local', { kind: 'start' });
  tickGame(game, 3);
  finish(game, 'local', 33);
  saveResume({ game, car: { x: 42 }, completedRun: { inputs: 'private' } });
  assert.doesNotMatch(localStorage.getItem('buildrace.series.v1'), /private|phaseAt|deadline|inputs/);
  startDriver();
  assert.equal(seriesRound(), 2);
  const resumed = resumeSeries(player).game;
  assert.equal(resumed.phase, 'countdown');
  assert.equal(resumed.round, 2);
  assert.deepEqual(resumed.schedule, game.schedule);
  assert.equal(resumed.players[0].points, 10);
  assert.equal(resumed.players[0].wins, 1);
});

test('saving from a stale editor cannot overwrite a newer local course', t => {
  browser(t);
  const track = makeTrack();
  const { id, revision } = saveTrack(track);
  assert(saveTrack({ ...track, name: 'Changed' }, { id, expected: revision }).saved);
  assert.equal(saveTrack(track, { id, expected: revision }).conflict, true);
  assert.equal(readTrack(id).name, 'Changed');
});
