import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlatform } from '../client/platform.js';
import { syncProgress } from '../client/data-sync.js';
import { driver, selectDriver } from '../client/driver.js';
import { RECORDS, TRACK } from '../client/local-saves.js';
import { lookup, store } from '../client/preferences.js';
import { courseGoal, getRecord, recordRun, saveResume } from '../client/progress.js';
import { RULESET } from '../shared/physics.js';
import { getCourse } from '../shared/courses.js';
import { listTracks, readDraft, saveTrack, writeDraft } from '../client/storage.js';
import { canPublish, publicationChoice, runIdentity } from '../client/publication.js';
import { guestKey, rememberGuest, guestRequest } from '../client/guest-api.js';
import { roomTicket } from '../client/net.js';
import { makeTrack, versionOf } from '../shared/tiles.js';

function device() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: i => [...values.keys()][i],
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

async function setup(t) {
  const cloud = device(), warnings = [], writes = [];
  let login, initialized = false;
  const sdk = {
    user: {
      getUser: async () => null,
      addAuthListener: fn => { login = fn; },
    },
    data: {
      getItem(key) {
        assert(initialized);
        return cloud.getItem(key);
      },
      setItem(key, value) {
        writes.push(value);
        cloud.setItem(key, value);
      },
    },
  };
  const platform = createPlatform('crazygames', {
    load: async () => { initialized = true; return sdk; },
  });
  assert.equal(platform.progressData(), null);
  await platform.init();
  t.after(() => {
    selectDriver(null);
    platform.dispose();
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  });
  function start(browser, user) {
    globalThis.localStorage = browser;
    login(user);
    selectDriver(platform.state.account, message => warnings.push(message));
    driver.options.set('sync', true);
    syncProgress(platform);
    const data = platform.progressData(() => true);
    return { flush: driver.flush, key: data.key, read: () => JSON.parse(data.read()) };
  }
  return { cloud, writes, warnings, start, sdk, platform };
}
const a = { userId: 'a', username: 'Pilot' }, b = { userId: 'b', username: 'Pilot' };

test('course IDs merge across offline devices without crossing guests or accounts', async t => {
  const { start } = await setup(t);
  const first = device(), second = device();
  const finish = id => recordRun(getCourse(id), 55, [], [], id);
  const remote = start(first, a);
  finish('palm-sprint');
  remote.flush();
  start(second, a);
  assert.deepEqual(courseGoal().finished, ['palm-sprint']);
  start(first, a);
  finish('tidal-viaduct');
  driver.flush();
  globalThis.localStorage = second;
  selectDriver({ id: 'a' });
  finish('redrock-rally');
  recordRun(getCourse('summit-run'), 30, [], [], 'custom');
  start(second, a).flush();
  const merged = ['palm-sprint', 'tidal-viaduct', 'redrock-rally'];
  assert.deepEqual(start(first, a).read().finished, merged);
  assert.deepEqual(courseGoal().finished, merged);
  start(first, b);
  assert.deepEqual(courseGoal().finished, []);
  start(first, null);
  assert.deepEqual(courseGoal().finished, []);
  finish('summit-run');
  driver.flush();
  start(first, a);
  assert.deepEqual(courseGoal().finished, merged);
  start(second, null);
  assert.deepEqual(courseGoal().finished, ['summit-run']);
});

test('two devices merge offline runs by exact layout and physics without leaking local data', async t => {
  const { start, writes, cloud } = await setup(t);
  const one = device(), two = device(), track = makeTrack();
  const changed = structuredClone(track);
  changed.tiles[1].type = 'gravel';
  const first = start(one, a);
  driver.options.set('hints', true);
  store('settings', { language: 'de', volume: .3, bindings: { gas: 'KeyZ', other: 'private' }, debug: 'private' });
  store('profile', { name: 'Ada', car: 'kart', color: '#113355', token: 'private' });
  store('race-series-2', { format: 'cup', raceTime: 60 });
  store('portal-visited', true);
  store('portal-hub', true);
  store('portal-course', 'palm-sprint');
  store('controls-learned', true);
  rememberGuest('private');
  driver.tickets.setItem('br.room.TEST', 'private');
  saveResume({ recording: 'private' });
  writeDraft(track, { search: 'private' });
  saveTrack(track, { preview: 'private' });
  recordRun(track, 30, [[0]], [12, 30]);
  recordRun(changed, 9, [[0]], [3, 9]);
  assert.equal(writes.length, 0);
  first.flush();
  first.flush();
  assert.equal(writes.length, 1);
  assert.doesNotMatch(writes[0], /private|samples|preview|br\.guest|br\.room|recording/);
  const snapshot = first.read();
  snapshot['race-series-2'].collisions = true;
  const retired = JSON.stringify([versionOf(track), RULESET, 'contact']);
  snapshot.records[retired] = { time: 10, updated: 1, splits: [5, 10] };
  const old = JSON.stringify([versionOf(track), 'br-bicycle-v6', 'standard']);
  snapshot.records[old] = { time: 1, updated: 1, splits: [] };
  cloud.setItem(first.key, JSON.stringify(snapshot));
  const second = start(two, a);
  assert.equal(lookup('profile', {}).car, 'kart');
  assert.equal(lookup('portal-visited', false), false);
  assert.equal(lookup('portal-hub', null), null);
  assert.equal(lookup('portal-course', ''), '');
  assert.equal(lookup('controls-learned', false), false);
  assert.deepEqual(lookup('settings', {}), { language: 'de', volume: .3, bindings: { gas: 'KeyZ' } });
  assert.equal(lookup('race-series-2', {}).format, 'cup');
  assert.equal(getRecord(track).time, 30);
  assert.equal(getRecord(track).samples, undefined);
  assert.equal(getRecord(changed).time, 9);
  assert.equal(lookup('race-series-2', {}).collisions, undefined);
  assert.equal(readDraft(), null);
  assert.equal(listTracks()[0].preview, '');
  assert.equal(guestKey(), null);
  assert.equal(roomTicket('test'), null);
  recordRun(track, 25, [[0]], [8, 25]);
  second.flush();
  selectDriver({ id: 'a' });
  globalThis.localStorage = one;
  recordRun(track, 27, [[0]], [7, 27]);
  recordRun(changed, 8, [[0]], [4, 8]);
  start(one, a).flush();
  assert.equal(lookup('portal-visited', false), true);
  assert.equal(lookup('portal-course', ''), 'palm-sprint');
  assert.equal(lookup('controls-learned', false), true);
  assert.deepEqual(getRecord(track).splits, [8, 25]);
  assert.equal(getRecord(track).samples, undefined);
  assert.deepEqual(getRecord(changed).samples, [[0]]);
  const reloaded = start(two, a);
  assert.equal(reloaded.read().records[old].time, 1);
  assert.equal(reloaded.read().records[retired].time, 10);
  assert.equal(reloaded.read()['race-series-2'].collisions, undefined);
  assert.equal(getRecord(changed).time, 8);
});

test('guest, two accounts and repeated logins isolate writes even with shared SDK storage', async t => {
  const { start, writes } = await setup(t);
  const browser = device(), track = makeTrack();
  browser.setItem('buildrace.profile', '{"name":"Web"}');
  start(browser, null).flush();
  const old = start(browser, a);
  recordRun(track, 8, []);
  const other = start(browser, b);
  old.flush();
  assert.equal(writes.length, 1);
  assert.equal(getRecord(track), null);
  recordRun(track, 12, []);
  other.flush();
  start(browser, a).flush();
  assert.equal(getRecord(track).time, 8);
  start(browser, null);
  assert.equal(getRecord(track), null);
  assert.equal(browser.getItem('buildrace.profile'), '{"name":"Web"}');
  assert.equal(lookup('profile', {}).name, 'Web');
});

test('SDK-scoped saves also work when getUser supplies only a username', async t => {
  const { start, cloud } = await setup(t);
  const one = device(), two = device(), user = { username: 'Pilot' };
  const session = start(one, user);
  store('profile', { car: 'rally' });
  session.flush();
  const raw = cloud.getItem(session.key);
  start(two, user);
  assert.equal(lookup('profile', {}).car, 'rally');
  // The SDK, not the name, selects the account's data.
  cloud.removeItem(session.key);
  start(one, user);
  assert.equal(lookup('profile', {}).car, undefined);
  cloud.setItem(session.key, raw);
  start(one, { username: 'NewName' });
  assert.equal(lookup('profile', {}).car, 'rally');
});

test('HTML5 transfers its guest dictionary to a new account, restores other accounts and reverts on logout', async t => {
  const { start, sdk, platform } = await setup(t);
  const guest = device(), first = device(), second = device(), browser = device();
  const user = { username: 'Pilot', __dangerousUserId: 'never-a-save-key' };
  sdk.data = guest;
  const original = start(browser, null);
  store('profile', { car: 'kart' });
  original.flush();
  const transferred = guest.getItem(original.key);
  first.setItem(original.key, transferred);
  sdk.data = first;
  const session = start(browser, user);
  assert.equal(platform.state.account.id, null);
  assert.equal(session.key, original.key);
  assert.equal(lookup('profile', {}).car, 'kart');
  store('profile', { car: 'buggy' });
  session.flush();
  assert.equal(first.length, 1);
  assert.equal(session.read().profile.car, 'buggy');
  assert.doesNotMatch(first.getItem(original.key), /never-a-save-key|Pilot|publication|allow.v1/);
  sdk.data = second;
  const another = start(browser, { username: 'Pilot' });
  assert.equal(lookup('profile', {}).car, undefined);
  store('profile', { car: 'muscle' });
  another.flush();
  assert.throws(() => session.read(), /Fahrerprofil/);
  sdk.data = first;
  start(browser, { username: 'Renamed' });
  assert.equal(lookup('profile', {}).car, 'buggy');
  sdk.data = guest;
  start(browser, null);
  assert.equal(lookup('profile', {}).car, 'kart');
  assert.equal(guest.getItem(original.key), transferred);
});

test('legacy account saves win without duplicating or overwriting a companion near the SDK limit', async t => {
  const { start, cloud, warnings, writes } = await setup(t);
  const original = JSON.stringify({ version: 1, records: {}, tracks: [], profile: { car: 'rally' } });
  const account = 'buildrace.v1.account', guest = 'buildrace.v1.guest';
  cloud.setItem(account, original);
  const companion = JSON.stringify({ version: 1, records: {}, tracks: [], extra: 'ü'.repeat(460800) });
  cloud.setItem(guest, companion);
  const session = start(device(), { username: 'Pilot' });
  assert.equal(lookup('profile', {}).car, 'rally');
  store('profile', { car: 'sport' });
  session.flush();
  assert.equal(writes.length, 0);
  assert.equal(cloud.getItem(account), original);
  assert.equal(cloud.getItem(guest), companion);
  assert.match(warnings.at(-1), /voll/);
  cloud.removeItem(guest);
  session.flush();
  assert.equal(JSON.parse(cloud.getItem(account)).profile.car, 'sport');
  assert.equal(cloud.getItem(guest), null);
  cloud.setItem(account, '{');
  cloud.setItem(guest, original);
  start(device(), { username: 'Pilot' }).flush();
  assert.equal(cloud.getItem(account), '{');
  assert.equal(cloud.getItem(guest), original);
  assert.match(warnings.at(-1), /beschädigt/);
});

test('offline course edits preserve both versions and a stale editor must explicitly save a copy', async t => {
  const { start, warnings } = await setup(t);
  const one = device(), two = device(), track = makeTrack();
  const first = start(one, a);
  const { id, revision } = saveTrack(track);
  first.flush();
  start(two, a);
  const resumed = start(one, a);
  saveTrack({ ...track, name: 'Changed A' }, { id, expected: revision });
  resumed.flush();
  globalThis.localStorage = two;
  selectDriver({ id: 'a' });
  saveTrack({ ...track, name: 'Changed B' }, { id, expected: revision });
  start(two, a).flush();
  assert.match(warnings.at(-1), /Konfliktkopie/);
  start(one, a).flush();
  assert.deepEqual(listTracks().map(item => item.name).sort(), ['Changed A', 'Changed B (Konfliktkopie)']);
  assert.equal(saveTrack(track, { id, expected: revision }).conflict, true);
  assert.equal(listTracks().length, 2);
});

test('failed reads, unknown schemas, late promises and interrupted writes never replace a newer save', async t => {
  const { start, sdk, cloud, warnings, writes } = await setup(t);
  const browser = device(), { key } = start(browser, a);
  for (const bad of ['{', '{"version":2}', '{"version":1,"records":{"bad":1},"tracks":[]}']) {
    cloud.setItem(key, bad);
    const session = start(browser, a);
    store('settings', { volume: .8 });
    session.flush();
    assert.equal(cloud.getItem(key), bad);
    assert.match(warnings.at(-1), /beschädigt/);
  }
  cloud.removeItem(key);
  const { getItem, setItem } = sdk.data;
  const late = Promise.withResolvers();
  sdk.data.getItem = () => late.promise;
  const next = start(browser, a);
  store('settings', { volume: .4 });
  next.flush();
  late.resolve('{"version":1,"settings":{"volume":1}}');
  await late.promise;
  assert.equal(lookup('settings', {}).volume, .4);
  assert.equal(writes.length, 0);
  sdk.data.getItem = getItem;
  for (const fail of [
    () => { throw { code: 'dataLimitExcedeed' }; },
    () => Promise.reject(Error('aborted')), () => {},
  ]) {
    sdk.data.setItem = fail;
    next.flush();
    assert.match(warnings.at(-1), /Speicher/);
    assert.equal(cloud.getItem(key), null);
  }
  sdk.data.setItem = setItem;
  start(browser, a).flush();
  assert.equal(JSON.parse(cloud.getItem(key)).settings.volume, .4);
});

test('one automatic SDK retry keeps the newest edit, stops on failure and respects withdrawal', async t => {
  const { start, sdk, writes } = await setup(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const session = start(device(), a);
  const set = sdk.data.setItem;
  let attempts = 0;
  sdk.data.setItem = () => { attempts++; throw Error('offline'); };
  store('profile', { car: 'kart' });
  t.mock.timers.tick(1000);
  assert.match(driver.warning, /Speicherung/);
  store('profile', { car: 'rally' });
  sdk.data.setItem = set;
  t.mock.timers.tick(3000);
  assert.equal(writes.length, 1);
  assert.equal(session.read().profile.car, 'rally');
  assert.equal(driver.warning, '');
  sdk.data.setItem = () => { attempts++; throw Error('offline'); };
  store('profile', { car: 'buggy' });
  session.flush();
  t.mock.timers.tick(3000);
  t.mock.timers.tick(60000);
  assert.equal(attempts, 3);
  sdk.data.setItem = set;
  session.flush();
  sdk.data.setItem = () => { attempts++; throw Error('offline'); };
  store('profile', { car: 'kart' });
  session.flush();
  driver.options.set('sync', false);
  t.mock.timers.tick(3000);
  assert.equal(attempts, 4);
});

test('a temporary SDK read failure before slot assignment recovers without a reload', async t => {
  const { start, sdk, cloud, writes } = await setup(t);
  const get = sdk.data.getItem;
  sdk.data.getItem = () => { throw Error('offline'); };
  const session = start(device(), { username: 'Pilot' });
  store('profile', { car: 'rally' });
  session.flush();
  assert.equal(driver.slot, undefined);
  assert.equal(writes.length, 0);
  cloud.setItem(session.key, JSON.stringify({ version: 1, slot: 'existing', records: {}, tracks: [],
    settings: { volume: .3, updated: 1 } }));
  sdk.data.getItem = get;
  session.flush();
  assert.equal(driver.slot, 'existing');
  assert.equal(session.read().settings.volume, .3);
  assert.equal(session.read().profile.car, 'rally');
  assert.equal(writes.length, 1);
});

test('a late Data Module can sync on reconnect only while the driver still allows it', async t => {
  const { start, sdk, platform, writes } = await setup(t);
  start(device(), a);
  const data = sdk.data;
  sdk.data = undefined;
  syncProgress(platform);
  const stale = driver.flush;
  driver.options.set('sync', false);
  sdk.data = data;
  stale();
  assert.equal(writes.length, 0);
  driver.options.set('sync', true);
  sdk.data = undefined;
  syncProgress(platform);
  store('profile', { car: 'rally' });
  sdk.data = data;
  stale();
  assert.equal(writes.length, 0);
  driver.flush();
  assert.equal(JSON.parse(writes[0]).profile.car, 'rally');
});

test('blocked storage, broken saves and full quotas retain playable in-memory records, tracks and drafts', async t => {
  const { start, warnings } = await setup(t);
  const browser = device(), track = makeTrack();
  const session = start(browser, { userId: 'storage-blocked' });
  driver.saves.write(RECORDS, { malformed: null });
  assert.equal(getRecord(track), null);
  saveTrack(track, { preview: 'large preview' });
  recordRun(track, 22, [[0]], [11, 22]);
  const set = browser.setItem;
  browser.setItem = (key, value) => {
    if (key.includes('draft') && (listTracks()[0]?.preview || getRecord(track).samples))
      throw new DOMException('quota', 'QuotaExceededError');
    set(key, value);
  };
  assert(writeDraft(track, {}, null));
  assert.equal(listTracks()[0].preview, '');
  assert.equal(getRecord(track).samples, undefined);
  assert.deepEqual(getRecord(track).splits, [11, 22]);
  assert.equal(browser.length, 4); // track, records, draft and the local sync grant
  for (const key of ['localStorage', 'sessionStorage'])
    Object.defineProperty(globalThis, key, { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
  assert.equal(recordRun(track, 15, [[0]]).saved, false);
  assert.equal(saveTrack(track).saved, false);
  assert.equal(writeDraft(track, {}, null), false);
  assert.equal(readDraft().track.name, track.name);
  assert.equal(listTracks().length, 1);
  assert.equal(getRecord(track).time, 15);
  // Permission can no longer be read. A deliberate session grant still works.
  driver.options.set('sync', true);
  session.flush();
  assert.equal(Object.values(session.read().records)[0].time, 15);
  selectDriver(null);
  assert.equal(roomTicket('TEST'), null);
  assert.equal(getRecord(track), null);
  assert(warnings.some(message => message.includes('Sitzung')));
});

test('an interrupted SDK backup cannot roll a saved course back to its parent', async t => {
  const { start, cloud } = await setup(t);
  const browser = device(), track = makeTrack();
  const session = start(browser, a);
  const { id, revision } = saveTrack(track);
  session.flush();
  const parent = cloud.getItem(session.key);
  saveTrack({ ...track, name: 'Latest' }, { id, expected: revision });
  session.flush();
  cloud.setItem(session.key, parent);
  const retry = start(browser, a);
  retry.flush();
  assert.equal(listTracks().length, 1);
  assert.equal(retry.read().tracks[0].track.name, 'Latest');
});

test('a second device resumes a cup with its score and drawn schedule but no live race or replay', async t => {
  const { start } = await setup(t);
  const { addPlayer, command, createGame, finish, tickGame } = await import('../shared/rules.js');
  const { resumeSeries, seriesRound } = await import('../client/series.js');
  const first = start(device(), a);
  const game = createGame({ format: 'cup', shuffle: true });
  const player = { id: 'local', name: 'Fahrer' };
  addPlayer(game, player);
  command(game, 'local', { kind: 'start' });
  tickGame(game, 3);
  finish(game, 'local', 33);
  saveResume({ game, car: { x: 42 }, completedRun: { inputs: 'private' } });
  first.flush();
  assert.doesNotMatch(JSON.stringify(first.read()), /private|phaseAt|deadline|inputs/);
  start(device(), a);
  assert.equal(seriesRound(), 2);
  const resumed = resumeSeries(player).game;
  assert.equal(resumed.phase, 'countdown');
  assert.equal(resumed.round, 2);
  assert.deepEqual(resumed.schedule, game.schedule);
  assert.equal(resumed.players[0].points, 10);
  assert.equal(resumed.players[0].wins, 1);
});

test('a full course budget still allows a new best and never removes saved tracks', async t => {
  const { start, warnings } = await setup(t);
  const { COURSES, getCourse } = await import('../shared/courses.js');
  const first = start(device(), a);
  for (let i = 0; i < 30; i++) saveTrack(getCourse(COURSES[0].id));
  recordRun(makeTrack(), 17, []);
  first.flush();
  const doc = first.read();
  assert.equal(listTracks().length, 30);
  assert(doc.tracks.length > 0 && doc.tracks.length < 30);
  assert.equal(Object.values(doc.records)[0].time, 17);
  assert.match(warnings.at(-1), /Streckenlimit/);
});

test('SDK writes are batched, re-read before a commit, and cancelled when the account changes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { start, writes, cloud } = await setup(t);
  const browser = device(), session = start(browser, a);
  const track = makeTrack();
  recordRun(track, 22, [[0]]);
  store('settings', { volume: .7 });
  store('settings', { volume: .4 });
  t.mock.timers.tick(999);
  assert.equal(writes.length, 0);
  const key = Object.keys(driver.saves.read(RECORDS))[0];
  cloud.setItem(session.key, JSON.stringify({
    version: 1, records: { [key]: { time: 17, splits: [8, 17] } }, tracks: [],
  }));
  t.mock.timers.tick(1);
  assert.equal(writes.length, 1);
  assert.equal(session.read().records[key].time, 17);
  assert.equal(session.read().settings.volume, .4);
  recordRun(track, 12, [[0]]);
  start(browser, b);
  t.mock.timers.tick(2000);
  assert.equal(writes.length, 1);
});

test('the serialized SDK budget preserves previous records and keeps overflow locally', async t => {
  const { start, warnings, writes } = await setup(t);
  const browser = device(), first = start(browser, a);
  const track = makeTrack();
  recordRun(track, 26, []);
  first.flush();
  const records = driver.saves.read(RECORDS);
  for (let i = 0; i < 500; i++) {
    const layout = 'br1|coast' + '|straight,1,1,0,0,0'.repeat(110) + '|straight,' + i + ',2,0,0,0';
    records[JSON.stringify([layout, 'br-bicycle-v7', 'standard'])] = { time: 30, splits: [] };
  }
  driver.saves.write(RECORDS, records);
  recordRun(track, 20, []);
  first.flush();
  const doc = first.read();
  const size = () => Buffer.byteLength(JSON.stringify({ [first.key]: JSON.stringify(doc) }));
  assert(size() <= 900 * 1024);
  const local = driver.saves.read(RECORDS);
  assert.equal(Object.keys(local).length, 501);
  const count = Object.keys(doc.records).length;
  assert(count > 1 && count < 501, 'fill the remaining space with new times');
  assert.equal(Object.values(doc.records)[0].time, 20);
  const omitted = Object.keys(local).find(key => !Object.hasOwn(doc.records, key));
  doc.records[omitted] = local[omitted];
  assert(size() > 900 * 1024, 'another record would exceed the SDK budget');
  const before = writes.length;
  first.flush();
  assert.equal(writes.length, before, 'an unchanged overflow must not trigger another upload');
  assert.match(warnings.at(-1), /voll/);
});

test('sharing decisions stay on this device and queued uploads respect revocation and driver changes', async t => {
  const { start, writes } = await setup(t);
  const browser = device(), other = device();
  const key = 'buildrace.publication.v1';
  const save = start(browser, a);
  assert.equal(publicationChoice(), null);
  driver.saves.write(key, true);
  const original = runIdentity();
  store('profile', { name: 'Pilot A' });
  save.flush();
  assert.equal(canPublish(), true);
  assert.ok(writes.length);
  for (const value of writes) {
    assert.ok(!value.includes(original));
    assert.ok(!value.includes('publication'));
  }
  const send = () => guestRequest('community/tracks', { publication: 1 }, undefined, true);
  const pending = send();
  driver.saves.write(key, false);
  await assert.rejects(pending, /Keine Veröffentlichung/);
  driver.saves.write(key, true);
  const beforeSwitch = send();
  start(browser, b);
  await assert.rejects(beforeSwitch, /Fahrerprofil gewechselt/);
  assert.equal(canPublish(), false);
  assert.notEqual(runIdentity(), original);
  driver.saves.write(key, false);
  start(browser, a);
  assert.equal(canPublish(), true);
  assert.notEqual(runIdentity(), original, 'SDK guest credentials are scoped to one login');
  start(other, a);
  assert.equal(publicationChoice(), null);
  start(browser, b);
  assert.equal(publicationChoice(), false);
  start(browser, null);
  const guest = runIdentity();
  start(browser, null);
  assert.equal(runIdentity(), guest);
  rememberGuest('a'.repeat(48));
  driver.saves.write(key, true);
  const oldGuest = send();
  rememberGuest('b'.repeat(48));
  await assert.rejects(oldGuest, /Fahrerprofil gewechselt/);
});
