import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlatform } from '../client/platform.js';
import { syncProgress } from '../client/data-sync.js';
import { driver, selectDriver } from '../client/driver.js';
import { canPublish, publicationChanged, publicationChoice, requirePublication, setPublication } from '../client/publication.js';
import { rememberCurrentTips, takeTip } from '../client/tips.js';
import { lookup, store } from '../client/preferences.js';
import { editorPreferences, readTrack, rememberEditorIntro, saveEditorPreferences } from '../client/storage.js';
import { TRACK } from '../client/local-saves.js';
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
  selectDriver(null);
  t.after(() => {
    selectDriver(null);
    delete globalThis.localStorage;
  });
  return { values, access };
}

test('portal start target survives reload per driver without granting hints or sync', t => {
  const { values } = browser(t);
  store('portal-hub', true);
  assert.deepEqual([...values], [['buildrace.portal-hub', 'true']]);
  selectDriver({ id: 'other' });
  assert.equal(lookup('portal-hub', null), null);
  store('portal-hub', false);
  selectDriver(null);
  assert.equal(lookup('portal-hub', null), true);
  assert(!driver.options.allowed('hints') && !driver.options.allowed('sync'));
  selectDriver({ id: 'other' });
  assert.equal(lookup('portal-hub', null), false);
});

test('a refusal survives reload and a full browser can still revoke a grant', t => {
  const { values } = browser(t);
  assert.equal(driver.options.choice('hints'), undefined);
  driver.options.set('hints', false);
  driver.options.set('sync', true);
  selectDriver(null);
  assert.equal(driver.options.choice('hints'), false);
  assert.equal(driver.options.choice('sync'), true);
  t.mock.method(localStorage, 'setItem', () => { throw new DOMException('full', 'QuotaExceededError'); });
  driver.options.set('sync', false);
  assert(!values.has('buildrace.allow.v1.sync'));
  selectDriver(null);
  assert(!driver.options.allowed('sync'));
});

test('an SDK client identifier separates answers without becoming a save or login ID', async t => {
  const { values } = browser(t);
  const { platform, counts } = await platformWithCounters(t, {
    username: 'Pilot', __dangerousUserId: 'local-only',
  });
  const account = platform.state.account;
  assert.equal(account.id, null);
  selectDriver(account);
  for (const purpose of ['hints', 'sync', 'autoShare']) {
    assert(!driver.options.answered(purpose));
    driver.options.set(purpose, purpose === 'sync');
  }
  assert(![...values.keys()].some(k => /local-only|Pilot/.test(k)));
  for (const other of [null, { id: 'local-only' }, { ...account, choiceId: 'different' }]) {
    selectDriver(other);
    assert(!driver.options.answered('sync'));
    assert(!driver.options.allowed('sync'));
  }
  selectDriver({ ...account, name: 'Renamed' });
  assert.equal(driver.options.choice('sync'), true);
  assert.equal(driver.options.choice('hints'), false);
  assert.equal(driver.options.choice('autoShare'), false);
  assert.deepEqual(counts, { module: 0, reads: 0, writes: 0 });
});

test('a name alone can remember which questions were answered, never grant access', t => {
  const { values } = browser(t);
  const account = { id: null, name: 'Pilot' };
  selectDriver(account);
  driver.options.set('hints', false);
  driver.options.set('sync', true);
  assert(driver.options.allowed('sync'));
  assert.deepEqual([...values.values()], ['answered', 'answered']);
  selectDriver(account);
  assert(driver.options.answered('hints') && driver.options.answered('sync'));
  assert(!driver.options.answered('autoShare'));
  assert(!driver.options.allowed('sync'));
  selectDriver({ id: null, name: 'Other' });
  assert(!driver.options.answered('sync'));
  selectDriver(null);
  assert(!driver.options.answered('hints'));
});

test('the lobby keeps its versioned choice and only responds to changes for the active driver', async t => {
  const { values } = browser(t);
  const account = { id: 'a/b' };
  const key = 'br.cg.a%2Fb:buildrace.publication.v1';
  selectDriver(account);
  values.set('br.cg.a%2Fb:buildrace.publication.v0', 'true');
  values.set(key, '1');
  assert.equal(publicationChoice(), null);
  values.set(key, 'true');
  assert.equal(await requirePublication('Pilot', { lobby: true }), driver);
  const { signal } = driver.publication;
  publicationChanged({ key: 'buildrace.publication.v1', storageArea: localStorage });
  assert(!signal.aborted);
  values.set(key, 'false');
  publicationChanged({ key, storageArea: localStorage });
  assert(signal.aborted);
  await assert.rejects(requirePublication('Pilot', { lobby: true }), /Freigabe erforderlich/);
  selectDriver(null);
  assert.equal(publicationChoice(), null);
});

test('a name-only profile never inherits lobby access or receives another automatic invitation prompt', async t => {
  const { values } = browser(t);
  const account = { name: 'Pilot' };
  for (const allow of [true, false]) {
    selectDriver(account);
    setPublication(allow);
    assert.equal(canPublish(), allow);
    assert.deepEqual([...values.values()], ['answered']);
    selectDriver(account);
    assert(!canPublish());
    await assert.rejects(requirePublication('Pilot', { lobby: true, friends: true }), /Freigabe erforderlich/);
  }
});

function checkTabChoices(t, portal) {
  browser(t);
  const tab = new Map();
  globalThis.window = { sessionStorage: {
    getItem: key => tab.get(key) ?? null,
    setItem: (key, value) => tab.set(key, value),
    removeItem: key => tab.delete(key),
  } };
  t.after(() => { delete globalThis.window; });
  if (portal) {
    window.location = globalThis.location = new URL('https://game.example/crazygames');
    globalThis.document = { get cookie() { return ''; }, set cookie(_) {} };
    t.after(() => { delete globalThis.location; delete globalThis.document; });
    selectDriver(null);
  }
  driver.options.set('hints', true);
  setPublication(true);
  const blocked = () => { throw new DOMException('blocked', 'SecurityError'); };
  const read = t.mock.method(localStorage, 'getItem', blocked);
  t.mock.method(localStorage, 'setItem', blocked);
  t.mock.method(localStorage, 'removeItem', blocked);
  selectDriver(null);
  driver.options.set('hints', false);
  setPublication(false);
  driver.options.set('autoShare', true);
  selectDriver(null);
  assert.equal(driver.options.choice('hints'), false);
  assert.equal(driver.options.choice('autoShare'), true);
  assert.equal(publicationChoice(), false);
  setPublication(true);
  selectDriver(null);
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
}

test('the tab remembers answers when local storage is blocked', t => checkTabChoices(t, false));
test('the portal can still use the tab when cookies are also blocked', t => checkTabChoices(t, true));

test('old hints and invalid grants are inert, choices are profile-local and withdrawal keeps saves', t => {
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
  selectDriver({ id: 'other' });
  assert(!driver.options.allowed('hints'));
  selectDriver(null);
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
  selectDriver(null);
  assert.deepEqual(editorPreferences(), { introduced: true, favorites: ['straight'], recent: [] });
});

test('silently dropped writes keep the latest choice and save in this session only', t => {
  const { values } = browser(t);
  selectDriver({ id: 'silent' });
  driver.options.set('sync', true);
  store('profile', { car: 'kart' });
  t.mock.method(localStorage, 'setItem', () => {});
  t.mock.method(localStorage, 'removeItem', () => {});
  driver.options.set('sync', false);
  driver.options.set('hints', true);
  assert(!driver.options.allowed('sync'));
  assert(driver.options.allowed('hints'));
  assert.match(driver.warning, /Sitzung/);
  store('profile', { car: 'rally' });
  assert.equal(lookup('profile', {}).car, 'rally');
  driver.saves.remove('buildrace.profile');
  assert.deepEqual(lookup('profile', {}), {});
  assert.equal(JSON.parse(values.get('br.cg.silent:buildrace.profile')).car, 'kart');
  selectDriver(null);
  assert.deepEqual(lookup('profile', {}), {});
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
  selectDriver(null);
  assert.ok(!takeTip('start'));
  assert.ok(!takeTip('brake'));
  const inactive = driver;
  selectDriver({ id: 'other' });
  assert.ok(!takeTip('reset', inactive));
  driver.options.set('hints', true);
  assert.ok(takeTip('start'));
  assert.deepEqual(JSON.parse(values.get('br.cg.other:' + key)), ['start']);
  selectDriver(null);
  assert.ok(!takeTip('start'));
  driver.options.set('hints', false);
  access.length = 0;
  assert.ok(takeTip('rotate'));
  assert.ok(!takeTip('start'));
  selectDriver(null);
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

test('sync reacts only to local storage changes for the active profile and to clear', t => {
  browser(t);
  const event = { key: 'buildrace.allow.v1.sync', storageArea: localStorage };
  const affectsSync = change => driver.options.affectedBy('sync', { ...event, ...change });
  assert(affectsSync());
  assert(affectsSync({ key: null }));
  assert(!affectsSync({ storageArea: {} }));
  assert(!affectsSync({ key: 'buildrace.allow.v1.hints' }));
  assert(!affectsSync({ key: 'buildrace.settings' }));
  selectDriver({ id: 'other' });
  assert(!affectsSync());
  assert(affectsSync({ key: 'br.cg.other:' + event.key }));
  selectDriver({ id: null });
  assert(!affectsSync());
  assert(!affectsSync({ key: null }));
});

test('storage failures keep explicit choices in this session and quota does not prevent revocation', t => {
  const { values } = browser(t);
  driver.options.set('hints', true);
  t.mock.method(localStorage, 'setItem', () => { throw new DOMException('full', 'QuotaExceededError'); });
  driver.options.set('hints', false);
  assert.equal(values.size, 0);
  driver.options.set('sync', true);
  assert(driver.options.allowed('sync'));
  assert(!driver.options.affectedBy('sync', { key: null, storageArea: localStorage }));
  assert(driver.warning.includes('Sitzung'));
  assert.equal(values.size, 0);
  selectDriver(null);
  assert(!driver.options.allowed('sync'));
  assert(!driver.options.allowed('hints'));
});

async function platformWithCounters(t, account = null) {
  const counts = { module: 0, reads: 0, writes: 0 };
  let data;
  const platform = createPlatform('crazygames', { load: () => ({
    user: { getUser: () => account },
    get data() {
      counts.module++;
      return {
        getItem() { counts.reads++; return data ?? null; },
        setItem(_, raw) { counts.writes++; data = raw; },
      };
    },
  }) });
  await platform.init();
  t.after(() => platform.dispose());
  return { platform, counts, saved: () => JSON.parse(data) };
}

test('no SDK data access before a grant, after revocation in another tab or via stale callbacks', async t => {
  const { values } = browser(t);
  const { platform, counts, saved } = await platformWithCounters(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  store('profile', { car: 'kart' });
  syncProgress(platform);
  driver.flush();
  t.mock.timers.tick(1100);
  assert.deepEqual(counts, { module: 0, reads: 0, writes: 0 });

  driver.options.set('sync', true);
  const cached = platform.progressData(() => driver.options.allowed('sync'));
  syncProgress(platform);
  t.mock.timers.tick(1100);
  assert.equal(saved().profile.car, 'kart');
  assert.equal(counts.writes, 1);
  assert.equal(saved().sync, undefined);
  const before = { ...counts };
  const late = driver.flush;
  store('settings', { volume: .5 });
  values.delete('buildrace.allow.v1.sync');
  assert.throws(() => cached.read());
  assert.throws(() => cached.write('stale'));
  t.mock.timers.tick(1100);
  late();
  driver.flush();
  assert.deepEqual(counts, before);
  driver.options.set('sync', true);
  syncProgress(platform);
  const pending = driver.flush;
  driver.options.set('sync', false);
  driver.stop();
  const stopped = { ...counts };
  late();
  pending();
  t.mock.timers.tick(2000);
  assert.deepEqual(counts, stopped);
  assert.equal(lookup('settings', {}).volume, .5);
});

test('no-ID login can sync earlier session edits without sharing its choice or credentials', async t => {
  const { values } = browser(t);
  const { platform, saved } = await platformWithCounters(t, { username: 'Test' });
  selectDriver(platform.state.account);
  store('profile', { car: 'rally' });
  rememberGuest('temporary');
  driver.options.set('sync', true);
  syncProgress(platform);
  driver.flush();
  assert.equal(saved().profile.car, 'rally');
  assert.equal(guestKey(), 'temporary');
  assert(![...values.keys()].some(key => key.includes('allow.v1')));
  selectDriver({ id: null });
  assert(!driver.options.allowed('sync'));
  assert.equal(guestKey(), null);
  assert.equal(lookup('profile', {}).car, undefined);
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
