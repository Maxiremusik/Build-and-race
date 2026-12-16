import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlatform } from '../client/platform.js';
import { driver, selectDriver } from '../client/driver.js';
import { guestKey, guestRequest, rememberGuest } from '../client/guest-api.js';
import { getRecord, recordRun } from '../client/progress.js';
import { listTracks, saveTrack } from '../client/storage.js';
import { makeTrack } from '../shared/tiles.js';

function fixture(options = {}) {
  const events = [], auth = new Set(), settings = new Set();
  const sdk = {
    game: {
      settings: { muteAudio: true },
      addSettingsChangeListener: fn => settings.add(fn),
      removeSettingsChangeListener: fn => settings.delete(fn),
      loadingStart: () => events.push('loadingStart'),
      loadingStop: () => events.push('loadingStop'),
      gameplayStart: () => events.push('start'),
      gameplayStop: () => events.push('stop'),
    },
    user: {
      systemInfo: { locale: 'de-AT', device: { type: 'tablet' } },
      addAuthListener: fn => auth.add(fn),
      removeAuthListener: fn => auth.delete(fn),
      getUser: async () => null,
    },
    ad: { requestAd: () => events.push('ad') },
  };
  const platform = createPlatform('crazygames', { load: () => sdk, ...options });
  return { platform, sdk, events, auth, settings };
}

test('web never loads the SDK and neither web nor Basic Launch requests ads', async () => {
  let calls = 0;
  const web = createPlatform('web', { load: () => calls++, requestAd: () => calls++ });
  const { platform, events } = fixture();
  for (const session of [web, platform]) {
    await session.init();
    session.setScene({ phase: 'race' });
    session.setScene({ phase: 'results', completed: true });
    assert.equal(await session.midgame(), false);
    session.dispose();
  }
  assert.equal(calls, 0);
  assert.deepEqual(events, ['start', 'stop']);
});

test('one initialization, one listener per module and no stale user response after a login', async () => {
  const { platform, sdk, auth, settings } = fixture();
  const lookup = Promise.withResolvers(), started = Promise.withResolvers();
  sdk.user.getUser = () => { started.resolve(); return lookup.promise; };
  const init = platform.init();
  assert.equal(platform.init(), init);
  await started.promise;
  assert.equal(auth.size, 1);
  assert.equal(settings.size, 1);
  const [update] = settings, [login] = auth;
  assert.equal(platform.state.device, 'tablet');
  assert.equal(platform.state.locale, 'de-AT');
  assert.equal(platform.state.muteAudio, true);
  update({ disableChat: true });
  assert.equal(platform.state.muteAudio, true);
  update({ muteAudio: false });
  assert.equal(platform.state.muteAudio, false);
  assert.equal(platform.state.disableChat, true);
  login({ userId: 'a', username: 'Pilot' });
  lookup.resolve({ userId: 'stale' });
  await init;
  assert.equal(platform.state.account.id, 'a');
  login({ userId: 'b', username: 'Pilot' });
  assert.equal(platform.state.account.id, 'b');
  login(null);
  assert.equal(platform.state.account, null);
  platform.dispose();
  platform.dispose();
  update({ muteAudio: true });
  login({ userId: 'late' });
  assert.equal(platform.state.account, null);
  assert.equal(platform.state.muteAudio, false);
  assert.equal(settings.size + auth.size, 0);
});

test('blocked, missing, disabled, rejected and timed-out hosts leave a playable local session', async () => {
  const late = Promise.withResolvers();
  const { sdk, events, auth } = fixture();
  const browser = { language: 'fr-FR', maxTouchPoints: 3 };
  for (const load of [
    () => { throw Error('blocked'); }, () => Promise.reject(Error('offline')),
    () => ({}), () => ({ ...sdk, environment: 'disabled' }), () => late.promise,
    () => ({ user: { getUser: () => Promise.reject(Error('userCancelled')) } }),
  ]) {
    const session = createPlatform('crazygames', { load, timeout: 5, browser });
    await session.init();
    assert.equal(session.state.account, null);
    assert.equal(session.state.locale, 'en');
    assert.equal(session.state.device, 'mobile');
    session.setScene({ phase: 'time' });
  }
  late.resolve(sdk);
  await late.promise;
  assert.deepEqual(events, []);
  assert.equal(auth.size, 0);
});

test('the browser language is used when a portal has no locale', async () => {
  for (const load of [() => Promise.reject(Error('blocked')), () => ({ init() {} })]) {
    const session = createPlatform('crazygames', { load, browser: { language: 'de-DE' } });
    await session.init();
    assert.equal(session.state.locale, 'de');
    session.dispose();
  }
});

test('late user responses and host errors cannot roll back the session', async () => {
  const { platform, sdk, auth } = fixture({ timeout: 5 });
  const late = Promise.withResolvers();
  sdk.user.getUser = () => late.promise;
  sdk.game.gameplayStart = () => { throw Error('missing'); };
  sdk.game.gameplayStop = () => Promise.reject(Error('missing'));
  await platform.init();
  late.resolve({ username: 'Delayed' });
  await late.promise;
  assert.equal(platform.state.account, null);
  const [login] = auth;
  login({ username: 'Pilot' });
  assert.deepEqual(platform.state.account, { id: null, name: 'Pilot' });
  platform.setScene({ phase: 'race' });
  platform.dispose();
});

test('overlapping imports report the actual loading interval, including failed downloads', async () => {
  const { platform, events } = fixture();
  const task = Promise.withResolvers();
  const wait = platform.loading(() => task.promise);
  await platform.init();
  await assert.rejects(platform.loading(async () => { throw Error('404'); }), /404/);
  assert.deepEqual(events, ['loadingStart']);
  task.resolve();
  await wait;
  assert.deepEqual(events, ['loadingStart', 'loadingStop']);
});

test('start, overlapping pauses, deliberate resume and finish emit exactly four events', async () => {
  const { platform, events } = fixture();
  await platform.init();
  const race = { phase: 'race' };
  for (const phase of ['hub', 'lobby', 'editor', 'countdown']) platform.setScene({ phase });
  platform.setScene(race);
  platform.setScene({ ...race, respawn: true });
  platform.setScene(race);
  for (let i = 0; i < 3; i++) platform.setScene({ ...race, paused: true });
  platform.setScene(race);
  platform.setScene({ ...race, finished: true });
  platform.setScene({ phase: 'results' });
  platform.setScene({ phase: 'results', replay: true });
  platform.dispose();
  assert.deepEqual(events, ['start', 'stop', 'start', 'stop']);
});

test('late initialization, practice, retry, spectator, disconnect, reconnect and exit', async () => {
  const { platform, events } = fixture();
  platform.setScene({ phase: 'time' });
  platform.setScene({ phase: 'trialResult' });
  platform.setScene({ phase: 'practice' });
  await platform.init();
  platform.setScene({ phase: 'editor' });
  platform.setScene({ phase: 'time' });
  platform.setScene({ phase: 'trialResult' });
  platform.setScene({ phase: 'time' });
  platform.setScene({ phase: 'hub' });
  assert.deepEqual(events, ['start', 'stop', 'start', 'stop', 'start', 'stop']);
  events.length = 0;
  const race = { phase: 'race', online: true, connected: true };
  platform.setScene({ ...race, spectator: true });
  platform.setScene({ ...race, replay: true });
  assert.deepEqual(events, []);
  platform.setScene(race);
  platform.setScene({ ...race, connected: false });
  platform.setScene({ ...race, paused: true });
  platform.setScene(race);
  platform.dispose();
  assert.deepEqual(events, ['start', 'stop', 'start', 'stop']);
});

test('only a completed offline run can interrupt for an injected test ad, at most once', async () => {
  let callbacks;
  const { platform, events } = fixture({ requestAd: (type, handlers) => {
    assert.equal(type, 'midgame');
    callbacks = handlers;
  } });
  await platform.init();
  const end = { phase: 'results', completed: true };
  for (const scene of [
    { ...end, online: true }, { ...end, paused: true }, { ...end, replay: true },
    { ...end, completed: false }, { ...end, spectator: true },
    ...['race', 'editor', 'practice', 'countdown', 'hub'].map(phase => ({ phase })),
  ]) {
    platform.setScene(scene);
    assert.equal(await platform.midgame(), false);
  }
  assert.equal(callbacks, undefined);
  platform.setScene(end);
  const breaks = [];
  platform.subscribe(s => breaks.push(s.interrupted));
  const ad = platform.midgame();
  assert.equal(platform.state.interrupted, true);
  assert.equal(await platform.midgame(), false);
  callbacks.adStarted();
  callbacks.adStarted();
  platform.setScene({ ...end, paused: true });
  assert.equal(platform.state.interrupted, true);
  callbacks.adFinished();
  callbacks.adError();
  assert.equal(await ad, true);
  platform.setScene(end);
  assert.equal(await platform.midgame(), false);
  assert.deepEqual(breaks, [true, false]);
  assert.equal(platform.state.muteAudio, true);
  assert.deepEqual(events, ['start', 'stop', 'start', 'stop']);
});

test('blocked, failed, skipped, cancelled and expired test ads always release the interruption', async () => {
  for (const requestAd of [
    () => { throw Error('blocked'); }, () => Promise.reject(Error('failed')),
    () => false, (_, cb) => cb.adFinished(), (_, cb) => cb.adError(), () => {},
  ]) {
    const { platform, events } = fixture({ requestAd, adTimeout: 5 });
    await platform.init();
    platform.setScene({ phase: 'trialResult', completed: true });
    assert.equal(await platform.midgame(), false);
    assert.equal(platform.state.interrupted, false);
    assert.deepEqual(events, []);
  }
  const { platform } = fixture({ requestAd: () => {} });
  await platform.init();
  platform.setScene({ phase: 'results', completed: true });
  const pending = platform.midgame();
  platform.setScene({ phase: 'hub' });
  assert.equal(await pending, false);
  assert.equal(platform.state.interrupted, false);
});

test('guest saves, tracks, HTTP replies and room tickets stay with the originating driver', async t => {
  const data = new Map();
  globalThis.localStorage = {
    get length() { return data.size; },
    key: i => [...data.keys()][i],
    getItem: key => data.get(key),
    setItem: (key, value) => data.set(key, value),
  };
  globalThis.location = new URL('https://game.example/crazygames/');
  t.after(() => { selectDriver(null); delete globalThis.localStorage; delete globalThis.location; });
  const track = makeTrack();
  rememberGuest('guest');
  recordRun(track, 10, []);
  saveTrack(track);
  const reply = Promise.withResolvers();
  const request = t.mock.method(globalThis, 'fetch', () => reply.promise);
  const pending = guestRequest('test');
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url.href, 'https://game.example/api/test');
  assert.equal(options.mode, 'same-origin');
  assert.equal(options.headers.Authorization, 'Bearer guest');
  selectDriver({ id: 'a', name: 'Pilot' });
  reply.resolve(Response.json({ guestKey: 'late' }));
  await assert.rejects(pending, /Fahrerprofil/);
  assert.equal(guestKey(), null);
  assert.equal(getRecord(track), null);
  assert.deepEqual(listTracks(), []);
  rememberGuest('login');
  driver.tickets.setItem('br.room.TEST', 'ticket');
  recordRun(track, 11, []);
  selectDriver({ id: 'b', name: 'Pilot' });
  assert.equal(guestKey(), null);
  assert.equal(driver.tickets.getItem('br.room.TEST'), null);
  assert.equal(getRecord(track), null);
  selectDriver({ id: 'a', name: 'Pilot' });
  assert.equal(getRecord(track).time, 11);
  assert.equal(guestKey(), null);
  selectDriver({ name: 'Pilot' });
  recordRun(track, 12, []);
  selectDriver({ name: 'Pilot' });
  assert.equal(getRecord(track), null);
  selectDriver(null);
  assert.equal(guestKey(), 'guest');
  assert.equal(getRecord(track).time, 10);
  assert.equal(listTracks().length, 1);
});
