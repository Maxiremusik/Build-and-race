import { CRAZYGAMES_SDK_URL } from '../shared/platform.js';
import { resolveLanguage } from './i18n.js';

// CrazyGames HTML5 v3. This is the only module that calls the host SDK.
// The normal web profile uses the same session interface with no host attached.
let sdkPromise;

function loadSDK(signal) {
  return sdkPromise ??= new Promise((resolve, reject) => {
    if (window.CrazyGames?.SDK) return resolve(window.CrazyGames.SDK);
    const script = document.createElement('script');
    script.src = CRAZYGAMES_SDK_URL;
    script.referrerPolicy = 'no-referrer';
    script.async = true;
    script.onload = () => resolve(window.CrazyGames?.SDK);
    script.onerror = reject;
    signal.addEventListener('abort', () => {
      script.onload = script.onerror = null;
      script.remove();
      reject(signal.reason);
    }, { once: true });
    document.head.append(script);
  }).then(async sdk => {
    if (signal.aborted) return;
    await sdk.init();
    return sdk;
  });
}

// Individual SDK modules can be absent, throw synchronously or reject.
function optional(call) {
  try {
    const result = call();
    result?.catch?.(() => {});
    return result;
  } catch {}
}

async function bounded(call, ms) {
  let timer;
  try {
    return await Promise.race([
      call(),
      new Promise(resolve => { timer = setTimeout(resolve, ms); }),
    ]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One session per document. Only the portal resolves the initialized HTML5 SDK.
 * Subscribers receive (current, previous) preferences and driver snapshots.
 * loading(task) joins overlapping imports. setScene() replaces the entire race
 * snapshot, so a prior finish, pause or disconnect cannot leak into a new run.
 *
 * @typedef {{phase: string, paused?: boolean, finished?: boolean, online?: boolean,
 *   connected?: boolean, spectator?: boolean, replay?: boolean, completed?: boolean}} Scene
 * @param {'web' | 'crazygames'} profile
 */
export function createPlatform(profile, {
  load = loadSDK, timeout = 8000, browser = globalThis.navigator,
  // Only an explicitly approved build may inject a midgame provider. Basic
  // Launch never accesses SDK.ad, regardless of URL or browser storage.
  requestAd, adTimeout = 30000,
} = {}) {
  const portal = profile === 'crazygames';
  const lifecycle = new AbortController();
  const listeners = new Set(), cleanup = [];
  let state = {
    // Use the browser language until the portal supplies its own locale.
    locale: portal ? resolveLanguage(browser?.language) : browser?.language || 'en',
    device: browser?.maxTouchPoints > 0 ? 'mobile' : 'desktop',
    account: null, muteAudio: false, disableChat: false, interrupted: false,
  };
  let ready, game, getData, identityKnown = false, disposed = false, authRevision = 0;
  let reportedRoom, roomTimer, lastUpdate = -Infinity;
  let offline = false;
  let pendingLoads = 0, loading = false, playing = false;
  /** @type {Scene} */
  let scene = { phase: 'hub' };
  let cancelAd, adOffered = false;

  function patch(values) {
    if (disposed || Object.keys(values).every(k => state[k] === values[k])) return;
    const previous = state;
    state = { ...state, ...values };
    for (const listener of [...listeners]) listener(state, previous);
  }

  function listen(module, add, remove, fn) {
    if (!module) return;
    const off = optional(() => module[add]?.(fn));
    cleanup.push(() => typeof off === 'function' ? off() : module[remove]?.(fn));
  }

  function settingsChanged(settings) {
    const values = {};
    for (const key of ['muteAudio', 'disableChat'])
      if (typeof settings?.[key] === 'boolean') values[key] = settings[key];
    patch(values);
  }

  function userChanged(user) {
    if (disposed || user === undefined) return;
    if (user !== null && typeof user !== 'object') return;
    identityKnown = true;
    authRevision++;
    if (user === null) return patch({ account: null });
    // getUser() can supply only a display name. It never authenticates a
    // request. The SDK itself scopes data for users without a stable ID.
    const validId = value => typeof value === 'string' && value.trim() && value.length <= 256 &&
      value.isWellFormed?.() !== false ? value : null;
    const id = validId(user.userId);
    const name = typeof user.username === 'string' ? user.username.trim().slice(0, 24) : '';
    if (id && state.account?.id === id && state.account.name === name) return;
    // The HTML5 SDK's client-side identifier is only for separating local
    // preferences. Never use it for a save slot, login or server request.
    const choiceId = !id && validId(optional(() => user.__dangerousUserId));
    patch({ account: choiceId ? { id, name, choiceId } : { id, name } });
  }

  async function connect() {
    if (!portal || disposed) return;
    const sdk = await bounded(() => load(lifecycle.signal), timeout);
    if (!sdk) lifecycle.abort();
    if (disposed || !sdk) return;
    offline = optional(() => sdk.game?.isOfflineMode) === true;
    if (optional(() => sdk.environment) === 'disabled') return;
    game = optional(() => sdk.game);
    getData = () => sdk.data;
    const user = optional(() => sdk.user);
    const info = optional(() => user?.systemInfo);
    if (typeof info?.locale === 'string' && info.locale.trim()) patch({ locale: info.locale });
    if (['mobile', 'tablet', 'desktop'].includes(info?.device?.type))
      patch({ device: info.device.type, sdkDevice: true });
    settingsChanged(optional(() => game?.settings));
    listen(game, 'addSettingsChangeListener', 'removeSettingsChangeListener', settingsChanged);
    reconcile();
    const revision = authRevision;
    if (user && optional(() => user.isUserAccountAvailable) !== false) {
      listen(user, 'addAuthListener', 'removeAuthListener', userChanged);
      const current = await bounded(() => user.getUser(), Math.min(2500, timeout));
      if (revision === authRevision) userChanged(current);
    }
  }

  // Reflect current controllability. Never replay transitions that happened
  // before initialization. Countdown and non-interactive scenes don't count.
  function reconcile() {
    if (!game) return;
    const busy = !disposed && pendingLoads > 0;
    const active = !disposed && !busy && !state.interrupted &&
      ['race', 'time', 'practice'].includes(scene.phase) &&
      !scene.paused && !scene.spectator && !scene.finished && !scene.replay &&
      (!scene.online || scene.connected);
    if (playing && !active) optional(() => game.gameplayStop());
    if (busy !== loading) optional(() => busy ? game.loadingStart() : game.loadingStop());
    if (!playing && active) optional(() => game.gameplayStart());
    playing = active;
    loading = busy;
  }

  function canAdvertise() {
    return portal && game && requestAd && !disposed && !pendingLoads && !scene.online &&
      scene.completed && !scene.paused && !scene.spectator && !scene.replay &&
      ['results', 'trialResult'].includes(scene.phase);
  }

  function midgame() {
    if (!canAdvertise() || adOffered) return Promise.resolve(false);
    adOffered = true;
    return new Promise(resolve => {
      let started = false, done = false;
      const finish = success => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        cancelAd = null;
        patch({ interrupted: false });
        reconcile();
        resolve(success);
      };
      const timer = setTimeout(() => finish(false), adTimeout);
      cancelAd = () => finish(false);
      patch({ interrupted: true });
      reconcile();
      try {
        const result = requestAd('midgame', {
          adStarted: () => { started = true; },
          adFinished: () => finish(started),
          adError: () => finish(false),
        });
        Promise.resolve(result).then(shown => {
          if (shown === false) finish(false);
        }, () => finish(false));
      } catch { finish(false); }
    });
  }

  // v3 throttles room updates. Coalesce rapid joins and slot changes, but
  // always send the final state, including a full room or a race start.
  function updateRoom(roomId, code) {
    if (!game || disposed || !roomId) return;
    if (reportedRoom?.roomId === roomId && reportedRoom.code === code) return;
    reportedRoom = { roomId, code };
    clearTimeout(roomTimer);
    function publish() {
      lastUpdate = performance.now();
      optional(() => game.updateRoom({
        roomId, isJoinable: !!code, inviteParams: code ? { room: code } : {},
      }));
    }
    const delay = 275 - (performance.now() - lastUpdate);
    if (delay > 0) roomTimer = setTimeout(publish, delay);
    else publish();
  }

  function leftRoom() {
    if (!reportedRoom) return;
    clearTimeout(roomTimer);
    reportedRoom = undefined;
    optional(() => game.leftRoom());
  }

  return {
    get offline() { return offline; },
    get instantMultiplayer() { return optional(() => game?.isInstantMultiplayer) === true; },
    initialRoom() {
      const room = optional(() => game?.inviteParams?.room) ?? optional(() => game?.getInviteParam('room'));
      return typeof room === 'string' ? room : null;
    },
    onRoomInvite(accept) {
      if (!disposed) listen(game, 'addJoinRoomListener', 'removeJoinRoomListener', params => {
        if (!disposed && typeof params?.room === 'string') accept(params.room);
      });
    },
    inviteLink(code) {
      if (!/^[A-Z0-9]{6}$/.test(code) || disposed) return null;
      if (!portal) return new URL('/?room=' + code, location.origin).href;
      const link = optional(() => game?.inviteLink({ room: code }));
      if (typeof link !== 'string') return null;
      const url = optional(() => new URL(link));
      // A local SDK stub, a disabled SDK or the frame itself is not a portal link.
      if (url?.protocol !== 'https:' || url.username || url.password ||
          !/(^|\.)crazygames\.com$/.test(url.hostname) || url.origin === location.origin) return null;
      if (url.hash || url.pathname.endsWith('/your-game-will-appear-here')) return null;
      const allowed = ['czy_invite', 'utm_source', 'czy_invited_by', 'czy_invite_params', 'room'];
      if ([...url.searchParams.keys()].some(key => !allowed.includes(key))) return null;
      const params = url.searchParams.get('czy_invite_params');
      if (params !== null && params !== 'room=' + code) return null;
      if (params === null && url.searchParams.get('room') !== code) return null;
      return url.href;
    },
    updateRoom,
    leftRoom,
    get state() { return state; },
    // HTML5 v3 preloads data in init(). Its Storage-like API is synchronous.
    // A timeout or failed identity lookup must never become a guest upload.
    progressData(allowed) {
      if (disposed || !identityKnown || !allowed?.()) return null;
      const data = optional(getData);
      if (!data) return null;
      const account = state.account;
      // HTML5 v3 switches the entire data dictionary on login/logout. A new
      // account may receive a copy of the guest dictionary. Keep its key so
      // this hand-off needs neither a second copy nor access to browser saves.
      // Older account saves and wrappers with explicit user IDs take priority.
      const sharedKey = 'buildrace.v1.guest';
      const oldKey = 'buildrace.v1.account';
      const scoped = account && !account.id;
      let key = account?.id ? 'buildrace.v1.user.' + encodeURIComponent(account.id) : sharedKey;
      let reservedBytes = 0;
      function check() {
        if (disposed || !allowed() || (state.account !== account && !(account?.id && account.id === state.account?.id)))
          throw Error('Fahrerprofil gewechselt.');
      }
      function get(name) {
        check();
        const raw = data.getItem(name);
        check();
        if (raw !== null && typeof raw !== 'string') {
          raw?.catch?.(() => {});
          throw Error('Ungültige SDK-Antwort.');
        }
        return raw;
      }
      return {
        get key() { return key; },
        get reservedBytes() { return reservedBytes; },
        read() {
          if (!scoped) return get(key);
          const legacy = get(oldKey);
          const shared = get(sharedKey);
          if (legacy === null) {
            if (key === oldKey) throw Error('Fahrerprofil gewechselt.');
            return shared;
          }
          key = oldKey;
          // Both keys can coexist after an earlier migration. Preserve both
          // and include the escaped companion entry and its comma in quota.
          reservedBytes = shared === null ? 0 :
            new TextEncoder().encode(JSON.stringify({ [sharedKey]: shared })).length - 1;
          return legacy;
        },
        write(raw) {
          check();
          const result = data.setItem(key, raw);
          if (result?.then) {
            result.catch(() => {});
            throw Error('Speicherung nicht bestätigt.');
          }
          check();
          if (result === false || this.read() !== raw) throw Error('Speicherung nicht bestätigt.');
        },
      };
    },
    init: () => ready ??= connect(),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async loading(task) {
      pendingLoads++;
      reconcile();
      try { return await task(); }
      finally { pendingLoads--; reconcile(); }
    },
    /** @param {Scene} next */
    setScene(next) {
      const leaving = scene.phase !== next.phase;
      if (leaving) adOffered = false;
      scene = next;
      // A test ad can itself cause blur. Keep the interruption until its
      // terminal callback, timeout or an actual change of scene.
      if (leaving || scene.replay || scene.online) cancelAd?.();
      reconcile();
    },
    midgame,
    dispose() {
      if (disposed) return;
      cancelAd?.();
      leftRoom();
      disposed = true;
      reconcile();
      game = undefined;
      for (const off of cleanup.splice(0)) optional(off);
      lifecycle.abort();
      listeners.clear();
    },
  };
}
