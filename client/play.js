import { errorText, raceGoal, reactionText, tr } from './i18n.js';
import {
  createGame,
  addPlayer,
  command,
  tickGame,
  activeTrack,
  finish,
  standings,
  seriesComplete,
  DEFAULT_SETTINGS,
} from '../shared/rules.js';
import { validateTrack } from '../shared/tiles.js';
import { COURSES, getCourse } from '../shared/courses.js';
import { RaceMap } from './minimap.js';
import { courseArt } from './worlds.js';
import { icon } from './icons';
import { followViewport, isolatePanel } from './viewport.js';
import { takeTip, turnHint } from './tips.js';
import { STEP, createWorld, resetWorld, spawnCar, stepCar, sampleSurface, fullRestartRequested, attemptSeconds, FinishRollout } from '../shared/physics.js';
import { WorldView } from './render.js';
import { resumeSeries } from './series.js';
import { mountEditor } from './editor.js';
import { isLocalTrack, readDraft } from './storage.js';
import { backendEnabled } from './backend.js';
import { fetchBoard, submitRun, rulesLabel } from './leaderboard.js';
import { captureSplits } from '../shared/replay.js';
import { compatibleRival, formatDuration, keySector, sectorTime, splitDelta } from './sector-times.js';
import { newRecording, recordControls, capturePose, restoreRecording } from './run-recording.js';
import {
  getRecord,
  courseGoal,
  hasGhostTrace,
  isSeriesCourse,
  mergeFinished,
  recordRun,
  ghostPose,
  clearResume,
  readResume,
  saveResume,
} from './progress.js';
import { approachingBend, createTipWindow, driveHint, gateDirection, headsetHint, resetHint } from './guidance.js';
import { mountLesson } from './lesson.js';
import { DriveInput } from './input.js';
import { GameAudio } from './audio.js';
import { driver } from './driver.js';
import { autoShare, runIdentity, requirePublication } from './publication.js';
import { privacyEntry } from './privacy.js';
import { platform } from './session.js';
import { paintMute } from './sound-button';
import { RaceHighlights } from './highlights.js';
import { RaceVR } from './xr-race.js';
import './play.css';
import './results.css';
import './lesson.css';

const neutral = () => ({
  gas: 0,
  steer: 0,
  brake: 0,
  handbrake: false,
  respawn: false,
});
const formatTime = (sec) => formatDuration(sec, 2);
const text = (tag, cls, value) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.textContent = value;
  return el;
};
const el = (cls) => text('div', cls, '');
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const drivePhases = ['race', 'practice', 'time'];
function button(title, fn, cls = '') {
  const b = text('button', cls, title);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
}
function raceTool(symbol, title, fn) {
  const control = button('', fn, 'br-tool br-' + symbol);
  control.title = title;
  control.setAttribute('aria-label', title);
  control.innerHTML = icon(symbol, 19);
  control.append(text('span', '', title));
  return control;
}
function poseBetween(a, b, t) {
  const value = { ...b };
  for (const k of [
    'x',
    'y',
    'z',
    'pitch',
    'roll',
    'speed',
    'steerAngle',
    'wheelTravel',
    'spring',
  ])
    value[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t;
  value.yaw =
    a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t;
  return value;
}

export function startPlay(options) {
  const { root, mode, net, onExit, onFullscreen, onSettings } = options;
  let settings = { ...options.settings },
    profile = {
      id: 'local',
      name: tr('Fahrer'),
      car: 'sport',
      color: '#e87548',
      ...options.profile,
    };
  const online = mode === 'online',
    single = mode === 'single',
    free = mode === 'editor',
    timeTrial = mode === 'time',
    training = timeTrial && options.training;
  const labels = {
    lobby: 'Lobby',
    race: tr('Rennen'),
    countdown: tr('Startaufstellung'),
    results: tr('Rundenergebnis'),
    final: tr('Gesamtwertung'),
    editor: tr('Streckeneditor'),
    practice: tr('Testfahrt'),
    time: tr('Zeitfahren'),
    trialResult: tr('Zeitfahren'),
  };
  const me = online ? net.id : profile.id;
  const owner = driver;
  let recordingOwner;
  let game,
    clock = 0,
    tick = 0,
    world,
    car,
    track = options.track,
    editorView = options.view,
    trackId = options.trackId;
  let saved = single && options.resume ? readResume() : null;
  if (single && options.series) saved = resumeSeries(profile);
  if (free && options.resume) {
    const draft = readDraft();
    if (draft) {
      track = draft.track;
      editorView = draft.view;
      trackId = draft.trackId;
    }
  }
  if (online) game = net.state;
  else if (single) {
    if (saved) {
      game = saved.game;
      trackId = saved.trackId;
      clock = saved.clock || 0;
    } else {
      const rules = Object.fromEntries(
        Object.entries(settings).filter(([key]) =>
          Object.hasOwn(DEFAULT_SETTINGS, key),
        ),
      );
      game = createGame(
        { ...rules, online: false },
        rules.mapId === 'custom' ? track : undefined,
      );
      const joined = addPlayer(game, { ...profile, id: me });
      if (!joined.ok) throw Error(joined.error);
      const started = command(game, me, { kind: 'start' }, clock);
      if (!started.ok) throw Error(started.error);
    }
  } else {
    track ??= free
      ? {
          schema: 1,
          name: tr('Neue Strecke'),
          theme: settings.theme || 'coast',
          tiles: [],
        }
      : getCourse(options.mapId || COURSES[0].id);
    game = {
      phase: free ? 'editor' : 'time',
      track,
      players: [{ ...profile, id: me }],
      round: 1,
      phaseAt: 0,
      deadline: timeTrial && !training ? 360 : Infinity,
      settings,
      revision: 0,
    };
  }
  let lastPhase = '',
    lastTrack = null,
    lastRevision = -1,
    lastStamp = '',
    localEntry,
    record,
    rival,
    targetRun,
    attemptSplits = [],
    trialResult,
    resultsHostId,
    recording,
    onlineAttemptStart = 0,
    lastRecordedFrame = 0,
    placement,
    placementView,
    placementRequest;
  let editor,
    overlay,
    menuOpen = false,
    hidden = document.hidden,
    lostFocus = !document.hasFocus(),
    pageHidden = false,
    disposed = false,
    unsub,
    vr,
    seq = 0;
  let sendTimer = null,
    networkControl = neutral(),
    predictedRespawn = false;
  let lastFrame,
    previousPose,
    frames = [],
    playbackTime,
    sinceSnapshot = 0,
    snapshotPeriod = 1 / (net?.snapshotHz || 20),
    prediction = [],
    predTick = 0,
    smoothedError = { x: 0, y: 0, z: 0, yaw: 0 },
    lastInput = neutral(),
    frameAccumulator = 0;
  let hudAt = 0,
    saveAt = clock,
    lastCountdown = '',
    prepareGrid = false,
    measuredInput = false,
    flashUntil = 0,
    simTime = 0,
    carId = me;
  const finishRollouts = new Map();
  // Palm Sprint has little road past the flag. Present just the crossing
  // in slow motion on the first lap, after the actual run has ended.
  const finishRate = training ? 1 / 8 : 1;
  const firstFinishDuration = 1.6;
  let highlights, replay, displayedFinish;
  function watchingFinish() {
    const rollout = finishRollouts.get(carId);
    return !!rollout && !rollout.done;
  }
  const abort = new AbortController();
  const wrap = el('br-play');
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => !!settings.reducedMotion || motionPreference.matches;
  wrap.classList.toggle('br-reduced-motion', reduced());
  root.replaceChildren(wrap);
  const fitViewport = followViewport(wrap, abort.signal);
  const portrait = window.matchMedia('(orientation: portrait) and (max-width: 540px)');
  const viewport = el('br-world');
  wrap.append(viewport);
  const view = new WorldView(viewport, {
    theme: game.track?.theme || game.settings.theme,
    quality: settings.quality || 'auto',
    weather: settings.weather,
  });
  view.cameraStyle = [0, 1, 2].includes(settings.cameraStyle) ? settings.cameraStyle : 0;
  const canvas = viewport.querySelector('canvas');
  view.setEffects?.(reduced(), settings.cameraShake !== false);
  const hud = el('br-hud');
  hud.innerHTML = `<div class="br-chip br-stage"><span class="br-led"></span><span></span></div><div class="br-chip br-lap"></div><div class="br-chip br-net"></div>`;
  const stage = hud.querySelector('.br-stage span:last-child'),
    lap = hud.querySelector('.br-lap'),
    connection = hud.querySelector('.br-net');
  const guide = el('br-guide');
  guide.setAttribute('role', 'status');
  guide.setAttribute('aria-atomic', 'true');
  guide.hidden = true;
  const showTip = createTipWindow(owner);
  const showHeadsetTip = createTipWindow(owner);
  let initialHelp = !options.controlsLearned && !options.resume;
  let missedGate;
  const toolbar = el('br-race-tools'),
    toastBox = el('br-toast'),
    banner = el('br-countdown');
  toastBox.setAttribute('role', 'status');
  const gauge = el('br-gauge');
  gauge.innerHTML = `<span>${tr('TEMPO')}</span><strong>000</strong><small>KM/H</small>`;
  const dash = el('br-dash');
  dash.innerHTML =
    `<div><small>${tr('ZEIT')}</small><b>0:00.00</b></div><div><small>CHECKPOINT</small><b>—</b></div><div><small>POSITION</small><b>—</b></div>`;
  const timing = el('br-timing');
  const ghostTime = text('span', 'br-ghost-time', '');
  const sectorLive = text('span', 'br-sector-live', '');
  timing.append(ghostTime, sectorLive);
  dash.append(timing);
  const map = new RaceMap();
  const gridIntro = el('br-grid-intro');
  const gridSeries = text('small', '', ''),
    gridTrack = text('strong', '', '');
  gridIntro.append(gridSeries, gridTrack);
  gridIntro.hidden = true;
  const finishBanner = el('br-finish-banner');
  finishBanner.hidden = true;
  finishBanner.setAttribute('role', 'status');
  finishBanner.setAttribute('aria-atomic', 'true');
  const finishCourse = text('small', '', '');
  const finishTitle = text('strong', '', '');
  const finishTime = text('b', '', '');
  const finishClock = el('br-finish-clock');
  finishClock.append(text('small', '', tr('Fahrzeit')), finishTime);
  finishBanner.append(finishCourse, finishTitle, finishClock);
  const touch = el('br-touch'),
    editorHost = el('br-editor-host');
  wrap.append(
    hud,
    toolbar,
    banner,
    gridIntro,
    guide,
    finishBanner,
    map.node,
    dash,
    gauge,
    touch,
    editorHost,
    toastBox,
  );
  const audio = options.gestureAudio ?? new GameAudio(0);
  for (const event of ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click'])
    window.addEventListener(event, e => {
      if (e.isTrusted && !platform.state.interrupted) audio.unlock();
    }, { signal: abort.signal });
  const mute = button('', () => {
    settings.muted = !settings.muted;
    options.onMuted?.(settings.muted);
    updateSound();
  }, 'br-mute');
  const input = new DriveInput(touch, settings, {
    device: platform.state.sdkDevice ? platform.state.device : undefined,
    camera: changeCamera,
    menu: toggleMenu,
    allow(action) {
      if (!lesson?.waiting) return true;
      if (!lesson.allow(action)) return false;
      resetClock();
      syncSession();
      if (lesson.complete) {
        takeTip('brake', owner);
        updateVRButtons();
      }
      audio.cue('build');
      return true;
    },
    onDrive() {
      if (initialHelp) options.onLearnControls?.();
      initialHelp = false;
      if (wrap.dataset.hint === 'start') paintHint('', '');
    },
    active: () => !vr.session && !paused() &&
      (isDriving() || (game.phase === 'countdown' && !localEntry?.spectator)),
    neutral: () => { if (!vr?.session) releaseInput(); },
  });
  const lesson = training ? mountLesson(wrap, settings, abort.signal) : null;
  const xrEntry = button(tr('VR starten'), enterVR);
  xrEntry.dataset.xrEnter = '';
  xrEntry.hidden = true;
  let xrSendAt = 0, xrWelcomeUntil = 0, feedbackPose;
  let xrLastMode = 'none', xrMenuReset = null;
  const isResult = () => ['results', 'final', 'trialResult'].includes(game.phase);
  const canEnterVR = () => drivePhases.includes(game.phase) || game.phase === 'countdown';
  // Browser focus and tab visibility are independent. The headset owns
  // visibility while it is presenting, even if its 2D mirror loses focus.
  function interrupted() {
    return platform.state.interrupted || (vr.session || vr.pending
      ? !vr.ready || !vr.tracked
      : hidden || pageHidden || lostFocus);
  }
  function paused() {
    return menuOpen || interrupted() || (online && net.status !== 'connected');
  }
  function updateSound() {
    const forced = platform.state.muteAudio;
    paintMute(mute, !!settings.muted, forced);
    audio.level(paused() || lesson?.waiting || forced || settings.muted ? 0 : settings.volume ?? 0.55);
  }
  function syncSession() {
    if (disposed) return;
    updateSound();
    platform.setScene({
      phase: game.phase, online, connected: net?.status === 'connected',
      // Lesson prompts are interactive. Report them from the first drawn
      // frame, even while the practice clock waits for the correct key.
      // Focus changes only count when they actually open the pause menu.
      paused: !ready || menuOpen || !!((vr.session || vr.pending) && interrupted()),
      spectator: !localEntry || localEntry.spectator, replay: !!replay,
      finished: car?.finished || finishRollouts.has(me) || localEntry?.finishTime != null,
      completed: !watchingFinish() && (localEntry?.finishTime != null || trialResult?.time != null),
    });
  }
  function releaseInput() {
    predictedRespawn = false;
    lastInput = networkControl = neutral();
    if (online) seq = net.input(networkControl);
  }
  function clearControls() {
    input.reset();
    vr?.controls.reset();
    xrMenuReset = null;
    if (vr?.session) releaseInput();
  }
  function resetClock() {
    frameAccumulator = 0;
    lastAt = performance.now();
    hudAt = 0;
  }
  function pauseFromHeadset() {
    clearControls();
    resetClock();
    if (!menuOpen && canEnterVR()) toggleMenu();
    syncSession();
    if (single) persist();
  }
  function updateVRButtons() {
    const available = (!lesson || lesson.complete) && vr.supported && canEnterVR() && !vr.session;
    for (const entry of wrap.querySelectorAll('[data-xr-enter]')) {
      entry.hidden = !available;
      entry.disabled = vr.pending;
      entry.textContent = vr.pending ? tr('VR startet…') : tr('VR starten');
    }
  }
  function enterVR() {
    clearControls();
    audio.unlock();
    void vr.enter();
  }
  vr = new RaceVR(view, {
    settings: () => settings, canEnter: canEnterVR, toast,
    onChange() {
      updateVRButtons();
      syncSession();
    },
    onEnter(session) {
      if (menuOpen) removePanel();
      clearControls();
      audio.setXRActive(session);
      feedbackPose = null;
      xrSendAt = 0;
      xrLastMode = 'none';
      hudAt = 0;
      lastAt = performance.now();
      xrWelcomeUntil = lastAt + 10000;
      frameAccumulator = 0;
      wrap.classList.add('br-immersive');
    },
    onTrackingLost: pauseFromHeadset,
    onExit() {
      showHeadsetTip('');
      wrap.classList.remove('br-immersive');
      audio.setXRActive(false);
      lostFocus = !document.hasFocus();
      hidden = document.hidden;
      pauseFromHeadset();
      fitViewport();
      hudAt = 0;
    },
    onAction: xrAction,
  });
  function xrAction(action) {
    switch (action) {
      case 'menu':
      case 'resume': toggleMenu(); break;
      case 'recenter': view.recenterXR(); toast(tr('Sitz zentriert')); break;
      case 'respawn':
      case 'restart':
        if (menuOpen && isDriving()) {
          toggleMenu();
          xrMenuReset = action;
        }
        break;
      case 'comfort':
        settings.xrComfort = settings.xrComfort === false;
        view.setXRComfort(settings.xrComfort);
        options.onVRPreferences?.({ xrComfort: settings.xrComfort, xrHaptics: settings.xrHaptics !== false });
        break;
      case 'haptics':
        settings.xrHaptics = settings.xrHaptics === false;
        vr.controls.setHaptics(settings.xrHaptics);
        options.onVRPreferences?.({ xrComfort: settings.xrComfort !== false, xrHaptics: settings.xrHaptics });
        break;
      case 'watch': nextSpectator(); break;
      case 'end': void vr.end(); break;
      case 'next': overlay?.querySelector('.br-primary')?.click(); break;
      case 'standings': overlay?.querySelector('.br-overall-link')?.click(); break;
      case 'editor': returnToEditor(); break;
      case 'exit': exit(); break;
    }
    hudAt = 0;
  }
  function nextSpectator() {
    const ids = Object.keys(lastFrame?.cars || {});
    if (!ids.length) return;
    carId = ids[(ids.indexOf(carId) + 1) % ids.length];
    view.setTarget(carId);
  }
  function xrMenu(inputMode) {
    if (menuOpen) {
      const actions = [{ id: 'resume', label: tr('Weiterspielen') }];
      if (isDriving()) {
        if (car.checkpoint > 0 && inputMode === 'hands')
          actions.push({ id: 'respawn', label: tr('Zum Checkpoint') });
        // Keep the established controller menu positions. A is its checkpoint shortcut.
        if (inputMode === 'hands') actions.push({ id: 'restart', label: tr('Vom Start fahren') });
      }
      actions.push({ id: 'recenter', label: tr('Sitz zentrieren') },
        { id: 'comfort', label: settings.xrComfort !== false ? tr('Horizont · stabil') : tr('Horizont · mit Fahrzeug') });
      if (inputMode === 'controllers')
        actions.push({ id: 'haptics', label: settings.xrHaptics !== false ? tr('Vibration · an') : tr('Vibration · aus') });
      if (localEntry?.spectator) actions.push({ id: 'watch', label: tr('Fahrzeug wechseln') });
      actions.push({ id: 'end', label: tr('Zur Browseransicht') });
      if (isDriving() && inputMode === 'controllers')
        actions.push({ id: 'restart', label: tr('Vom Start fahren') });
      if (free) actions.push({ id: 'editor', label: tr('Zum Streckeneditor') });
      actions.push({ id: 'exit', label: online ? tr('Raum verlassen') : tr('Hauptmenü') });
      return {
        title: tr('Rennmenü'), subtitle: online ? tr('Online · Das Rennen läuft weiter') : tr('Rennen pausiert'), actions,
        handTracking: vr.session.enabledFeatures?.includes('hand-tracking') ?? (typeof XRHand !== 'undefined'),
      };
    }
    if (!isResult() || !overlay) return null;
    const primary = overlay.querySelector('.br-primary');
    const actions = primary ? [{ id: 'next', label: primary.textContent }] : [];
    const overall = overlay.querySelector('.br-overall-link');
    if (overall) actions.push({ id: 'standings', label: overall.textContent });
    actions.push({ id: 'end', label: tr('Zur Browseransicht') }, { id: 'exit', label: online ? tr('Raum verlassen') : tr('Hauptmenü') });
    const rows = Array.from(overlay.querySelector('.br-table tbody')?.rows || [], (row) => {
      const [place, name, value, points] = [...row.cells].map(cell => cell.textContent);
      return { place, name, value, points, own: row.classList.contains('own') };
    });
    if (game.phase === 'trialResult') {
      rows.push(`${tr('Zeit')}   ` + formatDuration(trialResult?.time), `${tr('Bestzeit')}   ` + formatDuration(record?.time));
    }
    const subtitle = placement?.message ? active().name + ' · ' + placement.message : active().name;
    return { title: overlay.querySelector('h2').textContent, subtitle, rows, actions };
  }
  function clearToast() {
    toastBox.classList.remove('show');
    toastBox.textContent = '';
    flashUntil = 0;
  }
  function toast(value, duration = 3000) {
    if (!value || disposed || replay) return;
    paintHint('', '');
    toastBox.textContent = String(value);
    toastBox.classList.add('show');
    flashUntil = performance.now() + duration;
  }
  function showCheckpointReset() {
    toast(tr('Zurück am Checkpoint. Die Zeit läuft weiter.'));
    hudAt = 0;
  }
  function changeCamera() {
    if (vr?.session) { view.recenterXR(); return; }
    toast(view.cycleCamera(), 1500);
    options.onCameraStyle?.(view.cameraStyle);
  }
  function isDriving() {
    return (
      drivePhases.includes(game.phase) &&
      localEntry && !localEntry.spectator && localEntry.finishTime == null &&
      !finishRollouts.has(me) && !car?.finished
    );
  }
  let resumeInMemory = false;
  function persist() {
    if (!single || game.phase === 'final' || disposed) return;
    const persisted = saveResume({
      game,
      trackId,
      clock,
      tick,
      car,
      obstacleTicks: world?.obstacleTicks,
      recordingOwner,
      recording: game.phase === 'race' ? recording : undefined,
      splits: game.phase === 'race' ? attemptSplits : undefined,
      completedRun: game.phase === 'results' && placement?.name
        ? { name: placement.name, inputs: placement.inputs, privateRun: true,
            rank: placement.rank, total: placement.total, best: placement.best,
            ruleset: placement.ruleset, confirmed: placement.confirmed, car: placement.car, color: placement.color,
            splits: attemptSplits, target: targetRun && {
              time: targetRun.time, splits: targetRun.splits,
            } }
        : undefined,
    });
    // Keep retrying the autosave without covering the HUD every two seconds.
    if (!persisted && !resumeInMemory)
      toast(tr('Die genaue Rennposition bleibt nur für diese Sitzung erhalten.'));
    resumeInMemory = !persisted;
  }
  async function dispatch(op) {
    const reply = online ? await net.command(op) : command(game, me, op, clock);
    if (!reply.ok) toast(errorText(reply.error));
    else if (!online) {
      sync();
      persist();
    }
    return reply;
  }
  let restorePanelFocus;
  function removePanel() {
    overlay?.remove();
    restorePanelFocus?.();
    restorePanelFocus = null;
    overlay = null;
    menuOpen = false;
  }
  function panel(kicker, title, heading) {
    removePanel();
    clearToast();
    paintHint('', '');
    overlay = el('br-overlay');
    const box = el('br-dialog');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', title);
    (heading || box).append(text('small', 'br-kicker', kicker), text('h2', '', title));
    overlay.append(box);
    wrap.append(overlay);
    restorePanelFocus = isolatePanel(overlay);
    return box;
  }
  function toggleMenu() {
    if (disposed || platform.state.interrupted || document.querySelector('dialog[open]')) return;
    if (replay) return stopHighlights();
    if (menuOpen) {
      if (interrupted()) return;
      removePanel();
      resetClock();
      if (isResult() && !watchingFinish()) showResults();
      syncSession();
      return;
    }
    if (isResult() && !watchingFinish()) return;
    const box = panel(
      online ? tr('ONLINE · PARTIE LÄUFT WEITER') : tr('LOKAL · PAUSIERT'),
      game.phase === 'editor' ? tr('Streckeneditor') : tr('Rennmenü'),
    );
    box.classList.add('br-pause');
    menuOpen = true;
    clearControls();
    resetClock();
    syncSession();
    if (online) box.append(text('p', '', tr('Die Serverzeit läuft weiter. Dein Fahrzeug erhält keine Steuereingaben.')));
    if (canEnterVR() && !vr.session && portrait.matches && takeTip('rotate', owner)) {
      const hint = text('p', 'br-turn-hint', turnHint());
      box.append(hint);
      setTimeout(() => hint.remove(), 10000);
    }
    const resume = button(tr('Weiterspielen'), toggleMenu, 'br-primary');
    resume.insertAdjacentHTML('afterbegin', icon('play', 16));
    box.append(resume);
    const autoGas = button('', () => {
      settings.gasAuto = !settings.gasAuto;
      options.onGasAuto?.(settings.gasAuto);
      input.configure(settings);
      updateAutoGas();
    }, 'br-auto-gas');
    function updateAutoGas() {
      autoGas.textContent = settings.gasAuto ? tr('Auto-Gas · an') : tr('Auto-Gas · aus');
      autoGas.setAttribute('aria-pressed', String(!!settings.gasAuto));
    }
    if (canEnterVR()) {
      updateAutoGas();
      if (!localEntry?.spectator) box.append(autoGas);
      const entry = button(tr('VR starten'), enterVR);
      entry.dataset.xrEnter = '';
      box.append(entry);
      updateVRButtons();
    }
    if (onSettings)
      box.append(
        button(tr('Einstellungen'), async () => {
          const next = await onSettings(settings);
          if (disposed || !next) return;
          settings = { ...settings, ...next };
          wrap.classList.toggle('br-reduced-motion', reduced());
          input.configure(settings);
          lesson?.configure(settings);
          updateAutoGas();
          updateSound();
          view.setQuality(settings.quality);
          view.setWeather(settings.weather);
          view.setEffects?.(
            reduced(),
            settings.cameraShake !== false,
          );
        }),
      );
    if (online) {
      const reactions = el('br-reactions');
      reactions.hidden = platform.state.disableChat;
      for (const quick of ['Bereit', 'GG', 'Viel Glück!'])
        reactions.append(
          button(reactionText(quick), () => {
            if (platform.state.disableChat) return;
            net.reaction(quick);
            toggleMenu();
          }),
        );
      box.append(reactions);
    }
    if (onFullscreen)
      box.append(
        button(fullscreenLabel(), async (e) => {
          const control = e.currentTarget;
          await onFullscreen();
          control.textContent = fullscreenLabel();
        }, 'br-fullscreen'),
      );
    if (free && game.phase === 'practice')
      box.append(button(tr('Zurück zum Editor'), returnToEditor));
    const leave = button(online ? tr('Raum verlassen') : tr('Zum Hauptmenü'), exit, 'br-leave');
    leave.insertAdjacentHTML('afterbegin', icon('left', 18));
    box.append(leave);
    resume.focus({ preventScroll: true });
  }
  function fullscreenLabel() {
    return document.fullscreenElement || document.webkitFullscreenElement
      ? tr('Vollbild verlassen')
      : document.body.classList.contains('focus-view')
        ? tr('Bildschirmmodus verlassen')
        : document.fullscreenEnabled || document.webkitFullscreenEnabled
          ? tr('Vollbild')
          : tr('Bildschirmfüllender Modus');
  }
  function exit() {
    if (disposed) return;
    persist();
    if (online) net.leave();
    dispose();
    onExit?.();
  }
  function editorCleanup() {
    if (editor) {
      editorView = editor.getView();
      editor.destroy();
      editor = null;
    }
    editorHost.replaceChildren();
  }
  function returnToEditor() {
    if (vr.session) void vr.end();
    removePanel();
    game.phase = 'editor';
    sync();
  }
  function startPractice() {
    const check = validateTrack(game.track);
    if (check?.ok === false || check === false) {
      toast(errorText(check.error));
      return;
    }
    game.phase = 'practice';
    game.phaseAt = clock;
    sync();
  }
  function createEditor() {
    editor = mountEditor({
      root: editorHost,
      canvas,
      renderer: view,
      getGame: () => game,
      trackId: editorView ? editorView.trackId : trackId,
      trackRevision: editorView ? editorView.trackRevision : options.trackRevision,
      author: profile.name,
      onTrackChange: (t) => {
        if (t.theme !== game.track.theme) view.setTheme(t.theme, false);
        game.track = t;
        game.revision++;
        lastTrack = t;
        lastRevision = game.revision;
        view.setTrack(t.tiles);
        audio.cue('build');
      },
      isPaused: paused,
      onTest: startPractice,
      lesson: options.lesson,
      lessonFinished: options.lessonFinished,
      preserveDraft: options.preserveDraft,
      onSkipLesson: options.onSkipLesson,
      onExit: () => toggleMenu(),
      onFullscreen,
      getFullscreenLabel: fullscreenLabel,
      view: editorView,
    });
  }
  function changePhase(key) {
    stopHighlights();
    clearToast();
    const phase = game.phase;
    const before = lastPhase;
    finishRollouts.clear();
    displayFinish(null);
    input.refreshDevices();
    editorCleanup();
    // A server countdown can end while the player is still in the menu.
    if (!menuOpen || !canEnterVR()) removePanel();
    // Throttle held on the starting grid should engage on the first race tick.
    const launching = before === 'countdown' && phase === 'race';
    if (launching) input.pendingResets = 0;
    else clearControls();
    if (!isResult()) feedbackPose = null;
    hudAt = 0;
    lastPhase = phase;
    lastStamp = key;
    const building = phase === 'editor';
    hud.hidden = building || isResult();
    toolbar.hidden = building;
    const onGrid = phase === 'countdown';
    prepareGrid = single && onGrid;
    measuredInput = false;
    if (!launching) paintHint('', '');
    missedGate = null;
    wrap.classList.toggle('br-on-grid', onGrid);
    if (!isResult()) highlights = undefined;
    gridIntro.hidden = !onGrid;
    map.node.hidden = !(drivePhases.includes(phase) || onGrid);
    if (onGrid) {
      gridSeries.textContent = online
        ? seriesLabel() + ' ' + tr('· Rennen') + ' ' + game.round + ' / ' + game.settings.rounds
        : raceGoal(active());
      gridTrack.textContent = game.track.name;
    }
    if (!launching) touch.hidden = true;
    editorHost.hidden = !building;
    dash.hidden = true;
    gauge.hidden = true;
    banner.hidden = true;
    toolbar.replaceChildren();
    networkControl = neutral();
    predictedRespawn = false;
    frames = [];
    playbackTime = undefined;
    sinceSnapshot = 0;
    snapshotPeriod = 1 / (net?.snapshotHz || 20);
    prediction = [];
    lastFrame = null;
    smoothedError = { x: 0, y: 0, z: 0, yaw: 0 };
    previousPose = null;
    lastCountdown = '';
    frameAccumulator = 0;
    if (phase === 'lobby' && online) {
      view.setMode('editor');
      world = car = null;
      view.setCars([]);
      if (options.onLobby) {
        dispose();
        options.onLobby(net);
        return;
      }
      showLobby();
    } else if (building) {
      car = world = null;
      view.setCars([]);
      view.setMode('editor');
      createEditor();
      audio.silence();
    } else {
      view.setMode('drive');
      if (['race', 'countdown', 'time', 'practice'].includes(phase)) {
        placementRequest?.abort();
        placement = placementView = undefined;
        world = createWorld(active());
        const slot = Math.max(
          0,
          game.players
            .filter((p) => !p.spectator)
            .findIndex((p) => p.id === me),
        );
        car = spawnCar(world, slot);
        tick = 0;
        predTick = 0;
        carId = me;
        if (saved?.car && phase === saved.game.phase) {
          car = saved.car;
          tick = saved.tick;
          Object.assign(world.obstacleTicks || {}, saved.obstacleTicks || {});
        }
        view.setTarget(me);
        if (phase === 'time' || phase === 'race') {
          record = getRecord(active());
          if (record && !hasGhostTrace(record)) delete record.samples;
          rival = timeTrial ? compatibleRival(options.rival, active()) : null;
          targetRun = rival || record;
          if (saved?.car && tick > 0) {
            highlights = new RaceHighlights();
            recordingOwner = saved.recordingOwner;
            recording = restoreRecording(saved.recording, tick);
            const splits = recording?.splits ?? saved.splits;
            attemptSplits = Array.isArray(splits) ? splits : [];
            if (recording) recording.splits = attemptSplits;
          } else beginLocalRecording();
          onlineAttemptStart = 0;
          lastRecordedFrame = 0;
        }
        touch.hidden =
          !(drivePhases.includes(phase) || onGrid) || localEntry?.spectator;
        dash.hidden = false;
        gauge.hidden = false;
        if (!localEntry?.spectator)
          toolbar.append(
            raceTool('reset', tr('Zurücksetzen'), () => {
              if (!lesson?.waiting) input.requestRespawn();
            }),
          );
        if (localEntry?.spectator)
          toolbar.append(
            button(tr('Fahrzeug wechseln'), nextSpectator),
          );
        toolbar.append(
          raceTool('camera', tr('Kamera'), changeCamera),
          mute,
          xrEntry,
          button(tr('Menü'), toggleMenu),
        );
        updateVRButtons();
        if (free) toolbar.append(raceTool('stack', tr('Zum Editor'), returnToEditor));
        if (phase === 'race' && before === 'countdown') {
          audio.cue('go');
          vr.feedback('go');
          if (!menuOpen && guide.hidden) toast(tr('LOS'), 1000);
        }
      }
      if (['results', 'final', 'trialResult'].includes(phase)) {
        audio.silence();
        if (saved?.completedRun && !placement) {
          recordingOwner = saved.recordingOwner;
          placement = { ...saved.completedRun, track: active(), privateRun: false, retry: false, busy: false };
          attemptSplits = saved.completedRun.splits || [];
          targetRun = saved.completedRun.target;
          placement.confirmed = backendEnabled && placement.confirmed && recordingOwner === runIdentity(owner);
          if (!backendEnabled) placement.message = tr('Lokale Zielzeit');
          else if (placement.confirmed) placement.message = rankMessage(placement);
          else if (placement.inputs) offerPlacement(placement);
          else placement.message = tr('Zeit und Replay wurden nicht hochgeladen.');
        }
        if (online && phase === 'results' && localEntry?.finishTime != null && !placement) {
          // The server can confirm a finish even if this client missed poses
          // during a reconnect. Count the course without inventing a ghost.
          if (isSeriesCourse(active(), currentMapId())) mergeFinished({}, [currentMapId()]);
          placement = { track: active(), online: true };
          void loadPlacement(placement);
        }
        showResults();
        if (phase === 'final' && single) clearResume();
      }
    }
    if (single && !saved) persist();
  }
  function active() {
    return single || online ? activeTrack(game) : game.track;
  }
  function seriesLabel() {
    return (
      { single: tr('Einzelrennen'), best3: tr('Best of Three'), cup: tr('Meisterschaft') }[
        game.settings.format
      ] || tr('Rennen')
    );
  }
  function currentMapId() {
    if (free) return undefined;
    if (timeTrial)
      return options.mapId || (!options.track ? COURSES[0].id : undefined);
    return game.schedule?.[game.round - 1] || game.settings.mapId;
  }
  function sync() {
    if (disposed || !game) return;
    localEntry = game.players.find((p) => p.id === me);
    if (online && displayedFinish) updateFinishTitle();
    const phaseKey =
      game.phase + '|' + (game.phaseAt || 0) + '|' + (game.round || 0);
    const changed = phaseKey !== lastStamp;
    if (isResult() && watchingFinish()) return syncSession();
    const current = active();
    // Each published race geometry stays immutable through countdown, driving and scoring.
    const revision = game.version || game.revision;
    if (
      !lastTrack ||
      lastRevision !== revision ||
      (free && lastTrack !== current)
    ) {
      if (lastTrack?.theme !== current.theme) view.setTheme(current.theme, false);
      view.setTrack(current.tiles, currentMapId());
      lastTrack = current;
      lastRevision = revision;
      if (!free) map.setTrack(current, currentMapId());
    }
    if (free && changed && game.phase === 'practice') map.setTrack(current);
    if (changed) changePhase(phaseKey);
    else if (editor) editor.update();
    else if (game.phase === 'lobby' && online) showLobby();
    else if (online && isResult() && resultsHostId !== game.hostId) {
      stopHighlights();
      showResults();
    }
    stage.textContent = localEntry?.spectator
      ? tr('Zuschauen')
      : training ? tr('Erste Fahrt') : labels[game.phase] || game.phase;
    lap.textContent =
      single || online
        ? seriesLabel() + ' · ' + game.round + ' / ' + game.settings.rounds
        : current.name;
    saved = null;
    if (canEnterVR() && !vr.session && !vr.pending && !options.xrSession &&
        interrupted() && !menuOpen) toggleMenu();
    syncSession();
  }
  function showLobby() {
    const box = panel(`${tr('PRIVATER RAUM')} ` + net.code, 'Lobby');
    for (const p of game.players)
      box.append(
        text(
          'p',
          '',
          p.name +
            ' · ' +
            (p.connected ? tr('Verbunden') : 'Offline') +
            (p.ready ? ` ${tr('· Bereit')}` : ''),
        ),
      );
    box.append(button(tr('Bereit'), () => dispatch({ kind: 'ready' })));
    if (game.hostId === me)
      box.append(
        button(
          tr('Partie starten'),
          async () => {
            const r = await dispatch({ kind: 'start' });
            if (!r.ok) toast(errorText(r.error));
          },
          'br-primary',
        ),
      );
    box.append(button(tr('Raum verlassen'), exit));
  }
  function resultTable(rows, overall) {
    const table = document.createElement('table');
    table.className = 'br-table';
    table.setAttribute('aria-label', overall ? tr('Gesamtwertung') : tr('Platzierungen im Rennen'));
    const heading = table.createTHead().insertRow();
    const scoreLabel = overall ? tr('Siege') : online ? tr('Ab Rennstart') : tr('Fahrzeit');
    for (const label of [tr('Rang'), tr('Fahrer'), scoreLabel, tr('Punkte')]) {
      const th = text('th', '', label);
      th.scope = 'col';
      heading.append(th);
    }
    const body = table.createTBody();
    for (const p of rows) {
      const row = body.insertRow();
      if (p.id === me) {
        row.className = 'own';
        row.setAttribute('aria-current', 'true');
      }
      row.insertCell().textContent = p.place ?? 'DNF';
      const driver = text('th', '', p.name);
      driver.scope = 'row';
      row.append(driver);
      const time = online ? p.time : p.personalTime ?? p.time;
      row.insertCell().textContent = overall ? p.wins : formatDuration(time);
      row.insertCell().textContent = p.points;
    }
    return table;
  }
  function restartSolo() {
    const replayId = currentMapId();
    if (game.phase === 'results') {
      const next = command(game, me, { kind: 'next' }, clock);
      if (!next.ok) return toast(errorText(next.error));
    }
    const fresh = command(game, me, { kind: 'new' }, clock);
    if (!fresh.ok) return toast(errorText(fresh.error));
    if (game.settings.format === 'single' && game.settings.shuffle) {
      const same = command(game, me, { kind: 'settings', settings: { mapId: replayId, shuffle: false } }, clock);
      if (!same.ok) return toast(errorText(same.error));
    }
    clearResume();
    return dispatch({ kind: 'start' });
  }
  function showResults() {
    if (training && trialResult?.time != null) {
      const result = { ...trialResult, inputs: placement?.inputs, marker: recordingOwner };
      dispose();
      options.onFirstResult(result, { shareRevision: placement?.shareRevision });
      return;
    }
    resultsHostId = game.hostId;
    hudAt = 0;
    const final = game.phase === 'final', tt = game.phase === 'trialResult';
    const soloRace = single && game.settings.format === 'single';
    const course = active();
    const rows = final ? standings(game) : game.results || [];
    const own = rows.find(p => p.id === me);
    const solo = !final && (tt || soloRace);
    const timedOut = solo && (tt ? trialResult?.time : own?.time) == null;
    const best = solo ? getRecord(course) : null;
    const rematch = timedOut ? tr('Erneut versuchen') :
      !rival && settings.showGhost !== false && hasGhostTrace(best) ? tr('Schlag deinen Ghost') : tr('Erneut fahren');
    const hero = text('header', 'br-result-hero', '');
    const art = document.createElement('img');
    art.alt = '';
    art.src = courseArt(currentMapId(), course.theme);
    hero.append(art);
    let title = final ? tr('Gesamtwertung') : tr('Rundenergebnis');
    let kicker = final ? seriesLabel() : course.name + ` ${tr('· Rennen')} ` + game.round + ' / ' + game.settings.rounds;
    if (soloRace) {
      kicker = tr('Gegen die Uhr') + ' · ' + course.name;
      if (timedOut) title = tr('Zeitlimit erreicht');
      else if (!final && best && Math.round(best.time * 1000) === Math.round(own.personalTime * 1000) &&
          (targetRun == null || best.time < targetRun.time)) title = tr('Neue Bestzeit');
    }
    if (tt) {
      kicker = `${tr('Zeitfahren ·')} ` + course.name;
      title = trialResult?.time == null ? tr('Zeitlimit erreicht') : trialResult.improved ? tr('Neue Bestzeit') : tr('Ziel erreicht');
    }
    const box = panel(kicker, title, hero);
    box.classList.add('br-result-dialog');
    if (own || (tt && trialResult?.time != null)) {
      const stat = el('br-result-stat');
      const timed = tt || soloRace;
      const time = tt ? trialResult.time : localEntry?.personalTime ?? localEntry?.finishTime;
      let value = own?.place ?? 'DNF';
      if (timed) value = time == null ? 'DNF' : formatDuration(time);
      stat.append(text('small', '', timed ? tr('Fahrzeit') : tr('Dein Rang')),
        text('strong', timed ? 'br-finish-time' : '', value));
      hero.append(stat);
    }
    const scroll = el('br-result-scroll'), body = el('br-result-body');
    const actions = text('footer', 'br-result-actions', '');
    scroll.append(hero, body);
    box.append(scroll, actions);
    function action(title, symbol, fn, primary = false) {
      const control = button(title, fn, primary ? 'br-primary' : '');
      control.insertAdjacentHTML('afterbegin', icon(symbol, 16));
      actions.append(control);
      return control;
    }
    if (timedOut && settings.driveHints !== false && takeTip('brake', owner))
      body.append(text('p', 'br-retry-tip', tr('Bremse vor der Kurve und gib am Ausgang wieder Gas.')));
    if (solo && attemptSplits.length) appendKeySector(body);
    if (soloRace && !final && own?.personalTime != null && targetRun?.time != null)
      body.append(text('p', 'br-rival-result', tr('Persönliche Bestzeit ·') + ' ' +
        formatDuration(targetRun.time) + '　' + splitDelta(own.personalTime, targetRun.time)));
    if (tt) {
      if (!trialResult?.improved && record?.time != null)
        body.append(text('p', '', `${tr('Persönliche Bestzeit ·')} ` + formatDuration(record.time)));
      if (rival && trialResult?.time != null)
        body.append(text('p', 'br-rival-result', `${tr('Gegen')} ` + rival.name + '　' +
          splitDelta(trialResult.time, rival.time) + '　(Ghost ' + formatDuration(rival.time) + ')'));
      if (trialResult?.saved === false)
        body.append(text('p', '', tr('Der Rekord konnte nicht dauerhaft gespeichert werden.')));
      if (trialResult?.ghostSaved === false)
        body.append(text('p', '', tr('Zeit und Abschnitte gespeichert. Für die Ghost-Spur fehlt Gerätespeicher.')));
      action(rematch, 'refresh', () => {
        game.phase = 'time';
        game.phaseAt = clock;
        game.deadline = clock + 360;
        sync();
      }, true);
    } else {
      body.append(resultTable(rows, final));
      if (online && !final && own?.personalTime != null)
        body.append(text('p', 'br-sub', `${tr('Deine Fahrzeit ab dem letzten Start beträgt')} ` +
          formatDuration(own.personalTime)));
      if (!final && !seriesComplete(game)) {
        const nextId = game.schedule[game.round];
        const nextName = COURSES.find(course => course.id === nextId)?.name || game.track.name;
        const schedule = el('br-next-track');
        schedule.append(text('small', '', tr('Nächste Strecke')), text('b', '', nextName));
        body.append(schedule);
      }
      if (me === game.hostId) {
        if (soloRace || final)
          action(solo ? rematch : tr('Neue Partie'), 'refresh',
            online ? () => dispatch({ kind: 'new' }) : restartSolo, true);
        if (!final) {
          const next = () => dispatch({ kind: 'next' });
          if (soloRace)
            body.append(button(tr('Zur Gesamtwertung'), next, 'br-overall-link'));
          else
            action(seriesComplete(game) ? tr('Zur Gesamtwertung') : tr('Nächstes Rennen'), 'arrow', next, true);
        }
      } else if (online) {
        const waiting = seriesComplete(game) ? tr('Die Gesamtwertung öffnet sich automatisch.') :
          tr('Das nächste Rennen startet automatisch.');
        body.append(text('p', 'br-sub', final ? tr('Die Spielleitung kann eine neue Partie starten.') : waiting));
      }
    }
    if (solo) {
      const mapId = currentMapId();
      const official = isSeriesCourse(course, mapId);
      if (official && !timedOut && !rival && options.onNextTrack) {
        const { course: next } = courseGoal(mapId);
        if (next) {
          const control = action(tr('Nächste Strecke'), 'arrow', () => options.onNextTrack(next, tt));
          control.title = next.name;
        }
      }
      if (options.onEditTrack && (official || isLocalTrack(trackId, course)))
        action(tr('Diese Strecke bearbeiten'), 'stack', () => options.onEditTrack(course));
    }
    if (placement) {
      placementView = el('br-placement');
      body.append(placementView);
      paintPlacement();
    }
    if (!final && !tt && game.settings.rounds > 1) {
      const series = text('details', 'br-sector-results', '');
      series.append(text('summary', '', tr('Gesamtstand')), resultTable(standings(game), true));
      body.append(series);
    }
    if (!final && !localEntry?.spectator && attemptSplits.some(Number.isFinite))
      appendSectorResults(body, !!rival);
    if (!online && options.onRankings) {
      action(tr('Streckenrangliste'), 'podium', () => {
        dispose();
        options.onRankings(course);
      });
    }
    const clips = highlights?.clips();
    if (clips?.length && world && !localEntry?.spectator) {
      const watch = action(tr('Highlights ansehen'), 'play', () => playHighlights(clips, watch));
    }
    action(online ? tr('Raum verlassen') : tr('Hauptmenü'), 'left', exit);
    box.tabIndex = -1;
    box.focus({ preventScroll: true });
  }
  function playHighlights(clips, watch) {
    if (vr.session || vr.pending || replay || !isResult()) return;
    const bar = el('br-highlights');
    const label = text('strong', '', '');
    const speed = text('span', '', '');
    const back = button(tr('Zurück'), stopHighlights);
    const progress = el('br-highlight-progress');
    bar.append(label, speed, mute, back, progress);
    replay = {
      clips, watch, bar, label, speed, progress, index: 0, tick: null,
      style: view.cameraStyle, weather: view.weatherTime, sky: view.skyCycle.elapsed,
    };
    overlay.hidden = hud.hidden = true;
    clearToast();
    wrap.append(bar);
    view.cameraStyle = 0;
    back.focus();
    syncSession();
  }
  function stopHighlights() {
    if (!replay) return;
    audio.silence();
    replay.bar.remove();
    overlay.hidden = false;
    hud.hidden = isResult();
    replay.watch.focus({ preventScroll: true });
    view.cameraStyle = replay.style;
    view.weatherTime = replay.weather;
    view.skyCycle.elapsed = replay.sky;
    view.replayOrbit = view.replayTime = null;
    view.setMode('drive');
    replay = null;
    syncSession();
  }
  function drawHighlights(dt) {
    const { clips, index } = replay;
    const { samples, name } = clips[index];
    const start = samples[0].tick, end = samples.at(-1).tick;
    if (replay.tick === null) {
      view.setMode('drive');
      view.resetReplayCamera();
      replay.tick = start;
      replay.label.textContent = tr(name) + (clips.length > 1 ? ' · ' + (index + 1) + '/' + clips.length : '');
    } else replay.tick = Math.min(end, replay.tick + dt * .8 / STEP);
    const t = replay.tick;
    const i = Math.max(1, samples.findIndex(s => s.tick >= t));
    const a = samples[i - 1], b = samples[i];
    const pose = poseBetween(a, b, (t - a.tick) / (b.tick - a.tick));
    const fraction = (t - start) / (end - start);
    if (!settings.reducedMotion) {
      view.replayOrbit.angle = (index ? -1 : 1) * (.65 - .55 * fraction);
      view.replayOrbit.elevation = .18 + .17 * fraction;
    }
    replay.progress.style.transform = 'scaleX(' + (index + fraction) / clips.length + ')';
    replay.speed.textContent = Math.round(pose.speed * 3.6) + ' km/h';
    view.replayTime = Math.max(0, replay.weather - ((online ? lastRecordedFrame : tick) - t) * STEP);
    view.setCars([shape(me, pose)]);
    view.draw(dt, t * STEP, world);
    audio.updateView(view.camera.matrixWorld, view.cars, me, true, 0, view.conditions, view.sheltered);
    if (t === end) {
      if (++replay.index === clips.length) stopHighlights();
      else replay.tick = null;
    }
  }
  function sectorLabel(i, checkpoints) {
    return (i === 0 ? tr('Start') : 'CP ' + i) + ' → ' + (i === checkpoints ? tr('Ziel') : 'CP ' + (i + 1));
  }
  function appendKeySector(box) {
    const sector = keySector(attemptSplits, targetRun?.splits);
    if (!sector) return;
    const { index, time, other, difference } = sector;
    const label = difference == null ? tr('Längster Abschnitt') : difference > 0 ? tr('Hier kannst du Zeit holen') :
      difference < 0 ? tr('Zeit gewonnen') : tr('Gleich schnell');
    const checkpoints = active().tiles.filter(tile => tile.type === 'checkpoint').length;
    const line = text('p', 'br-key-sector', label + ' · ' + sectorLabel(index, checkpoints) + '　');
    line.append(text('strong', difference > 0 ? 'behind' : 'ahead', other == null ? formatDuration(time) : splitDelta(time, other)));
    box.append(line);
  }
  function appendSectorResults(box, open) {
    const details = text('details', 'br-sector-results', '');
    details.open = open;
    details.append(text('summary', '', tr('Abschnittszeiten')));
    const table = document.createElement('table');
    table.className = 'br-sectors';
    const hasReference = targetRun?.splits?.some(Number.isFinite);
    if (hasReference)
      table.createCaption().textContent = `${tr('Vergleich mit')} ` + (rival?.name || tr('deiner bisherigen Bestzeit'));
    const header = table.createTHead().insertRow();
    for (const value of hasReference ? [tr('Abschnitt'), tr('Du'), tr('Referenz'), tr('Differenz')] : [tr('Abschnitt'), tr('Du')])
      header.append(text('th', '', value));
    const body = table.createTBody();
    const checkpoints = active().tiles.filter(tile => tile.type === 'checkpoint').length;
    for (let i = 0; i < attemptSplits.length; i++) {
      const row = body.insertRow();
      row.append(text('th', '', sectorLabel(i, checkpoints)));
      const own = sectorTime(attemptSplits, i);
      row.insertCell().textContent = formatDuration(own);
      if (hasReference) {
        const other = sectorTime(targetRun.splits, i);
        row.insertCell().textContent = formatDuration(other);
        const change = row.insertCell();
        change.textContent = splitDelta(own, other) || '—';
        if (own != null && other != null && own !== other)
          change.className = own < other ? 'ahead' : 'behind';
      }
    }
    details.append(table);
    box.append(details);
  }
  function beginLocalRecording() {
    attemptSplits = [];
    if (free || localEntry?.spectator) { recording = undefined; return; }
    highlights = new RaceHighlights();
    if (!online && backendEnabled) recordingOwner = runIdentity(owner);
    recording = newRecording();
    recording.splits = attemptSplits;
    capturePose(recording, 0, car);
  }
  function paintPlacement() {
    if (!placementView || !placement) return;
    placementView.classList.toggle('confirmed', !!placement.confirmed);
    const status = text('p', 'br-sub', placement.message);
    status.setAttribute('role', 'status');
    placementView.replaceChildren(status);
    if (!backendEnabled) return;
    if (placement.privateRun && !placement.busy && !placement.confirmed) {
      placementView.insertAdjacentHTML('beforeend', privacyEntry());
      placementView.append(button(placement.retry ? tr('Veröffentlichung erneut versuchen') : tr('Zeit, Name und Replay veröffentlichen'),
        () => loadPlacement(placement), 'br-share-run'));
    } else if (placement.retry)
      placementView.append(button(tr('Rangliste erneut abrufen'), () => loadPlacement(placement)));
  }
  function rankMessage(run) {
    if (!run.rank) return tr('Öffentlich gewertet.');
    return tr('Dein Streckenrang:') + ' ' + run.rank + ' / ' + run.total +
      ' ' + tr('· Bestzeit') + ' ' + formatDuration(run.best) + rulesLabel(run.ruleset);
  }
  function offerPlacement(run) {
    if (!backendEnabled) {
      run.message = tr('Lokale Zielzeit');
      return;
    }
    run.privateRun = recordingOwner === runIdentity(owner);
    run.message = run.privateRun ? tr('Nicht veröffentlicht. Nur beim Teilen gehen Strecke und Eingaben zur Prüfung an den Spielserver.')
      : tr('Nicht veröffentlicht · Diese Fahrt gehört zu einer früheren Sitzung.');
  }
  async function loadPlacement(run, automatic = false) {
    if (!backendEnabled || run !== placement || run.busy || owner !== driver || disposed ||
        (!run.online && recordingOwner !== runIdentity(owner))) return;
    placementRequest?.abort();
    placementRequest = new AbortController();
    const signal = placementRequest.signal;
    run.busy = true;
    run.retry = false;
    run.message = run.online ? tr('Streckenrang wird geladen …') : tr('Deine Fahrt wird geprüft …');
    if (run === placement) paintPlacement();
    try {
      if (!run.online && !automatic) {
        if (await requirePublication(run.name) !== owner || disposed || run !== placement) return;
      }
      const board = run.online
        ? await fetchBoard(run.track, signal)
        : await submitRun(run.track, run.name, run.inputs, signal, { car: run.car, color: run.color, marker: recordingOwner, automatic });
      if (signal.aborted || owner !== driver || disposed || run !== placement) return;
      if (board.personal) {
        run.ruleset = board.personal.ruleset;
        run.rank = board.personal.rank;
        run.total = board.total;
        run.best = board.personal.time;
        run.message = rankMessage(run);
      } else run.message = tr('Noch kein Eintrag auf dieser Strecke.');
      run.confirmed = !!board.personal;
      run.retry = !run.confirmed && run.online;
      if (run.confirmed) delete run.inputs;
    } catch (error) {
      if (signal.aborted || owner !== driver || disposed || run !== placement) return;
      run.message = error.message === 'Keine Veröffentlichung.'
        ? tr('Nicht veröffentlicht. Nur beim Teilen gehen Strecke und Eingaben zur Prüfung an den Spielserver.')
        : (run.online ? '' : tr('Lokale Zielzeit') + ' · ') + tr('Streckenrang offen ·') + ' ' + errorText(error.message);
      run.retry = error.message !== 'Keine Veröffentlichung.';
    } finally {
      run.busy = false;
      if (run === placement && !disposed) { paintPlacement(); persist(); }
    }
  }
  function completeLocalRun() {
    const elapsed = car.finishTick * STEP;
    if (!recording || recording.inputTicks !== tick) {
      placement = { message: tr('Diese fortgesetzte Fahrt hat keine vollständige Aufzeichnung.') };
      const outcome = recordRun(active(), elapsed, [], attemptSplits, currentMapId() || 'custom');
      record = outcome.record;
      return { time: elapsed, ...outcome };
    }
    capturePose(recording, car.finishTick, car, true);
    const outcome = recordRun(active(), elapsed, recording.samples, attemptSplits, currentMapId() || 'custom');
    record = outcome.record;
    placement = { track: active(), name: profile.name, car: profile.car, color: profile.color, inputs: recording.inputs };
    offerPlacement(placement);
    // Training shows its own results after the finish animation. Carry only
    // the grant that was active at the finish across that delay.
    if (placement.privateRun && autoShare(owner)) {
      if (training) placement.shareRevision = owner.publicationRevision;
      else void loadPlacement(placement, true);
    }
    return { time: elapsed, ...outcome };
  }
  function endTrial(success) {
    trialResult = success ? completeLocalRun() : { improved: false, time: null };
    game.phase = 'trialResult';
    sync();
  }
  function updateFinishTitle() {
    const driver = game.players.find(p => p.id === carId);
    const won = driver?.finishTime != null && !game.players.some(p =>
      !p.spectator && p.finishTime != null && p.finishTime < driver.finishTime);
    const title = won ? tr('Sieg!') : timeTrial && trialResult?.improved ? tr('Neue Bestzeit!') : tr('Ziel erreicht!');
    if (finishTitle.textContent !== title) finishTitle.textContent = title;
  }
  function displayFinish(rollout) {
    if (rollout === displayedFinish) return;
    displayedFinish = rollout;
    finishBanner.hidden = !rollout;
    wrap.classList.toggle('br-finishing', !!rollout);
    if (!rollout) return;
    const driver = game.players.find(p => p.id === carId);
    finishCourse.textContent = localEntry?.spectator && driver ? driver.name + ' · ' + active().name : active().name;
    updateFinishTitle();
    finishTime.textContent = formatDuration(attemptSeconds(rollout.pose, rollout.tick));
  }
  function beginFinishRollout(id, pose, tick) {
    if (finishRollouts.has(id)) return;
    const rollout = new FinishRollout(world, pose, tick, training ? firstFinishDuration * finishRate : undefined);
    if (training) frameAccumulator = 0;
    finishRollouts.set(id, rollout);
    if (id === me) syncSession();
    if (id === carId && !rollout.done) {
      if (menuOpen) removePanel();
      touch.hidden = true;
      audio.cue('finish');
      hudAt = 0;
    }
  }
  function advanceFinishRollouts() {
    if (!finishRollouts.size) return;
    for (const [id, rollout] of finishRollouts) {
      if (rollout.done) continue;
      rollout.step();
      if (id !== carId) continue;
      const { pose, previous } = rollout;
      if (pose.hitTick === rollout.tick || (pose.grounded && !previous.grounded && previous.vy < -3)) {
        audio.cue('impact');
        vr.feedback('impact');
      }
    }
    if (watchingFinish()) return;
    if (free) {
      if (options.lesson) options.lessonFinished = true;
      returnToEditor();
    }
    else if (isResult() && game.phase !== lastPhase) sync();
  }
  function localStep() {
    // Keep the solo result available while choosing a follow-up. Series and
    // network races still advance on their existing clocks.
    if (single && game.phase === 'results' && game.settings.format === 'single') return;
    clock += STEP;
    if (single) {
      const old = game.phase;
      tickGame(game, clock);
      if (game.phase !== old) sync();
    }
    if (!drivePhases.includes(game.phase) || !world || !car || car.finished) return;
    if (timeTrial && clock >= game.deadline) {
      audio.cue('finish');
      endTrial(false);
      return;
    }
    lastInput = sampleControls(STEP);
    lesson?.apply(lastInput);
    if (fullRestartRequested(car, lastInput, tick + 1)) {
      resetWorld(world);
      car = spawnCar(world, car.slot);
      tick = 0;
      previousPose = feedbackPose = null;
      view.resetChase = true;
      view.tyreMarks?.clear();
      // The reset consumes this input sample. Timing and replay both start from
      // the identical stationary grid state at tick zero on the next step.
      if (single || (timeTrial && !training))
        game.deadline = clock + (single ? game.settings.raceTime : 360);
      beginLocalRecording();
      hudAt = 0;
      missedGate = null;
      toast(tr('Du startest neu. Die Zeit beginnt bei null.'));
      if (single) persist();
      return;
    }
    tick++;
    const prevSpeed = car.speed,
      falls = car.respawns;
    previousPose = { ...car };
    if (recording && (single || timeTrial)) lastInput = recordControls(recording, lastInput);
    stepCar(world, car, lastInput, tick, STEP);
    if (lesson && !lesson.complete) lesson.advance(map.progress(car));
    if (!measuredInput && (lastInput.gas || lastInput.brake || lastInput.steer || lastInput.handbrake)) {
      measuredInput = true;
      performance.clearMarks('race-input');
      performance.mark('race-input');
    }
    highlights?.capture(world, tick, car);
    if (!free && (car.checkpoint !== previousPose.checkpoint || car.finished))
      captureSplits(attemptSplits, car);
    if (lastInput.respawn && car.lastCheckpointResetTick === tick)
      showCheckpointReset();
    else if (car.respawns > falls || Math.abs(prevSpeed) - Math.abs(car.speed) > 7) {
      if (car.respawns > falls) toast(tr('Dein Auto ist wieder auf der Strecke. Die Zeit läuft weiter.'));
      audio.cue('impact');
    }
    if (recording && !car.finished) capturePose(recording, tick, car);
    if (car.finished) {
      beginFinishRollout(me, car, tick);
      if (single) {
        completeLocalRun();
        finish(
          game,
          me,
          Math.max(game.phaseAt, clock - (tick - car.finishTick) * STEP),
          attemptSeconds(car, tick),
        );
        sync();
        persist();
      } else if (timeTrial) endTrial(true);
    }
  }
  function sampleControls(seconds) {
    if (vr.session) {
      const active = !paused() && isDriving();
      const cmd = vr.controls.sample(active, seconds);
      if (active && xrMenuReset) {
        cmd.respawn = true;
        if (xrMenuReset === 'restart') cmd.restart = true;
        xrMenuReset = null;
      }
      return cmd;
    }
    return input.sample(!paused() && isDriving(), seconds);
  }
  function collectFrame(f) {
    if (!f || f.phase !== game.phase ||
        Math.abs((f.phaseAt || 0) - (game.phaseAt || 0)) > 0.01) return;
    const prior = frames.at(-1);
    if (prior && f.time <= prior.time) return;
    if (f.phase === 'race' && !localEntry?.spectator && f.cars?.[me])
      collectOwnPose(f.tick, f.cars[me]);
    if (f.phase === 'race')
      for (const [id, pose] of Object.entries(f.cars))
        if (pose.finished) beginFinishRollout(id, pose, f.tick);
    if (prior && f.time - prior.time > Math.max(0.5, 3 / (net.snapshotHz || 20))) {
      resetPlayback();
    } else if (prior) {
      snapshotPeriod += (clamp(f.time - prior.time, STEP, 1) - snapshotPeriod) * 0.25;
    }
    sinceSnapshot = 0;
    frames.push(f);
    if (frames.length > 32) frames.shift();
  }
  function resetPlayback() {
    frames = [];
    playbackTime = undefined;
    lastFrame = previousPose = null;
    predTick = 0;
    prediction = [];
    smoothedError = { x: 0, y: 0, z: 0, yaw: 0 };
    view.resetChase = true;
  }
  function collectOwnPose(serverTick, own) {
    const start = own.runStartTick || 0;
    if (onlineAttemptStart !== start) {
      highlights = new RaceHighlights();
      onlineAttemptStart = start;
      lastRecordedFrame = start;
      attemptSplits = [];
      recording = newRecording();
      capturePose(recording, 0, { ...spawnCar(world, own.slot), respawns: own.respawns });
    }
    highlights?.capture(world, serverTick, own);
    // A reconnect or suspended browser can miss large parts of the route. The
    // server still ranks the run, but such samples cannot describe a fair ghost.
    if (serverTick - lastRecordedFrame > Math.max(60, 180 / (net.snapshotHz || 20)))
      recording = undefined;
    lastRecordedFrame = serverTick;
    captureSplits(attemptSplits, own);
    if (!recording) return;
    capturePose(recording, (own.finishTick ?? serverTick) - start, own, own.finished);
    if (own.finished) {
      const outcome = recordRun(active(), attemptSeconds(own, serverTick), recording.samples, attemptSplits, currentMapId() || 'custom');
      record = outcome.record;
      recording = undefined;
    }
  }
  function acceptFrame(f) {
    if (
      !f ||
      f === lastFrame ||
      f.phase !== game.phase ||
      Math.abs((f.phaseAt || 0) - (game.phaseAt || 0)) > 0.01
    )
      return;
    const priorOwn = lastFrame?.cars?.[me];
    lastFrame = f;
    collectFrame(f);
    const own = f.cars?.[me];
    if (world && f.obstacles) world.obstacleTicks = { ...f.obstacles };
    if (!own || !world) return;
    if (priorOwn && own.runStartTick > priorOwn.runStartTick)
      toast(tr('Zurück am Start. Die Rennuhr läuft weiter.'));
    else if (priorOwn && own.lastCheckpointResetTick > priorOwn.lastCheckpointResetTick)
      showCheckpointReset();
    else if (priorOwn && own.respawns > priorOwn.respawns)
      toast(tr('Dein Auto ist wieder auf der Strecke. Die Zeit läuft weiter.'));
    const predicted = { ...own };
    // Compare at the same simulation tick. A late snapshot must not wind a
    // moving prediction back to an earlier position every time it arrives.
    const transit = drivePhases.includes(game.phase)
      ? clamp(net.now() - f.time, 0, 0.45)
      : 0;
    const target = Math.max(predTick, f.tick + Math.floor(transit / STEP));
    const ack = f.acks?.[me] ?? -1;
    const held = prediction.find((p) => p.seq === ack)?.controls ?? networkControl;
    for (let t = f.tick + 1; t <= target; t++) {
      const sample = prediction.find((p) => p.tick === t);
      const cmd = sample && sample.seq >= ack ? sample.controls : { ...held, respawn: false };
      stepCar(world, predicted, cmd, t, STEP);
    }
    const dx = (car?.x ?? predicted.x) - predicted.x,
      dz = (car?.z ?? predicted.z) - predicted.z;
    if (priorOwn && Math.hypot(dx, dz) < 4 + 0.2 * predicted.speed && car?.respawns === predicted.respawns) {
      const dy = car.y - predicted.y;
      const angle = car.yaw - predicted.yaw;
      const yawError = Math.atan2(Math.sin(angle), Math.cos(angle));
      smoothedError.x += dx;
      smoothedError.z += dz;
      smoothedError.y += dy;
      smoothedError.yaw += yawError;
      // Translate both interpolation endpoints into the corrected frame. The
      // presentation offset then decays continuously across render frames.
      if (previousPose) {
        previousPose.x -= dx;
        previousPose.y -= dy;
        previousPose.z -= dz;
        previousPose.yaw -= yawError;
      }
    } else {
      smoothedError = { x: 0, y: 0, z: 0, yaw: 0 };
      previousPose = null;
    }
    car = predicted;
    predTick = target;
    prediction = prediction.filter((p) => p.tick > f.tick);
  }
  function sendControls() {
    if (
      disposed ||
      !online ||
      !world ||
      !drivePhases.includes(game.phase) ||
      localEntry?.spectator ||
      net.status !== 'connected'
    )
      return;
    const cmd = sampleControls(0.05);
    if (cmd.respawn) predictedRespawn = true;
    networkControl = cmd;
    seq = net.input(cmd);
  }
  function onlineStep() {
    if (
      !world ||
      !drivePhases.includes(game.phase) ||
      localEntry?.spectator ||
      !lastFrame?.cars?.[me]
    )
      return;
    const horizon = Math.ceil((0.45 + Math.max(0.1, 2 * snapshotPeriod)) / STEP);
    if (predTick >= lastFrame.tick + horizon) {
      previousPose = null;
      return;
    }
    const cmd = { ...networkControl, respawn: predictedRespawn };
    predictedRespawn = false;
    lastInput = cmd;
    previousPose = { ...car };
    predTick++;
    prediction.push({ tick: predTick, seq, controls: cmd });
    if (prediction.length > horizon + 2) prediction.shift();
    stepCar(world, car, cmd, predTick, STEP);
  }
  function shape(id, pose) {
    const p = game.players.find((p) => p.id === id) || profile;
    const rollout = finishRollouts.get(id);
    if (rollout) pose = rollout.done ? rollout.pose
      : poseBetween(rollout.previous, rollout.pose, clamp(frameAccumulator / STEP, 0, 1));
    return { ...pose, id, model: p.car, color: p.color };
  }
  function interpolatedCar() {
    return previousPose && previousPose.respawns === car.respawns
      ? poseBetween(previousPose, car, clamp(frameAccumulator / STEP, 0, 1))
      : car;
  }
  function drawCars(dt) {
    if (!world) return;
    const now = online ? net.now() : clock;
    let rendered = [];
    if (online) {
      if (frames.length) {
        const newest = frames.at(-1).time;
        // Run behind the received stream, including on a high-latency link.
        // Ping corrections affect the race clock, never an opponent's trajectory.
        const available = Math.min(newest, newest + sinceSnapshot - Math.max(0.1, 2 * snapshotPeriod));
        if (playbackTime === undefined || playbackTime < frames[0].time) {
          playbackTime = Math.max(frames[0].time, available);
        } else {
          const rate = clamp(1 + 3 * (available - playbackTime - dt), 0.85, 1.15);
          playbackTime = Math.min(newest, playbackTime + dt * rate);
        }
        sinceSnapshot += dt;
      }
      const playback = playbackTime ?? now;
      let i = frames.findIndex((f) => f.time >= playback);
      if (i < 0) i = frames.length - 1;
      const b = frames[i],
        a = frames[Math.max(0, i - 1)] || b;
      if (b)
        for (const [id, pose] of Object.entries(b.cars || {})) {
          if (id === me && !localEntry?.spectator && car) {
            const smooth = interpolatedCar();
            const decay = Math.exp(-dt * 12);
            for (const k of ['x', 'y', 'z', 'yaw']) smoothedError[k] *= decay;
            if (car.grounded) {
              // Reconciliation can arrive mid-landing. Move the correction
              // along the deck rather than carrying a stale airborne Y through it.
              const deck = sampleSurface(world, car.x, car.z, car.y + 0.45, predTick);
              smoothedError.y = deck
                ? smoothedError.x * deck.sx + smoothedError.z * deck.sz
                : 0;
            }
            rendered.push(
              shape(id, {
                ...smooth,
                x: smooth.x + smoothedError.x,
                z: smooth.z + smoothedError.z,
                y: smooth.y + smoothedError.y,
                yaw: smooth.yaw + smoothedError.yaw,
              }),
            );
          } else {
            const prev = a?.cars?.[id];
            const t =
              a === b
                ? 1
                : clamp((playback - a.time) / (b.time - a.time), 0, 1);
            rendered.push(
              shape(
                id,
                prev && prev.respawns === pose.respawns
                  ? poseBetween(prev, pose, t)
                  : prev && t < 1 ? prev : pose,
              ),
            );
          }
        }
      if (!b && !localEntry?.spectator && car) rendered.push(shape(me, car));
      if (localEntry?.spectator && rendered.length) {
        if (!rendered.find((p) => p.id === carId)) carId = rendered[0].id;
        view.setTarget(carId);
      }
      simTime = lastFrame
        ? lastFrame.tick * STEP + clamp(now - lastFrame.time, 0, 0.1)
        : 0;
    } else {
      if (car) {
        // Render between completed ticks on high-refresh screens. Respawns start a new path.
        rendered.push(shape(me, interpolatedCar()));
      }
      simTime = tick * STEP;
    }
    if ((rival || settings.showGhost !== false) && (game.phase === 'time' || game.phase === 'race') &&
        (!online || (net.status === 'connected' && lastFrame)) &&
        !localEntry?.spectator && car && !car.finished && !finishRollouts.has(me) && targetRun?.samples?.length) {
      const ownTick = (online ? predTick : tick) - (car.runStartTick || 0);
      const pose = ghostPose(targetRun.samples, Math.max(0, ownTick - 1 + frameAccumulator / STEP));
      if (pose) {
        const ghost = shape('ghost', pose);
        rendered.push({ ...ghost, model: rival?.car || ghost.model, color: '#9fefea', ghost: true });
      }
    }
    view.gridRemaining = game.phase === 'countdown' ? game.deadline - now : 0;
    if (game.phase === 'countdown') simTime = 0;
    const rollout = finishRollouts.get(carId);
    displayFinish(rollout && !rollout.done ? rollout : null);
    view.finishElapsed = rollout && !reduced() ? (rollout.tick - rollout.pose.finishTick) * STEP : 0;
    if (training && rollout && !reduced()) {
      // Ease into a rear three-quarter shot, clear of the finish gate posts.
      const elapsed = (rollout.tick - Math.ceil(rollout.pose.finishTick)) * STEP + frameAccumulator;
      const progress = clamp(elapsed / (finishRate * firstFinishDuration), 0, 1);
      view.finishElapsed = 0.7 * Math.sin(progress * Math.PI / 2);
    }
    if (displayedFinish) simTime = Math.max(simTime, rollout.tick * STEP);
    view.setCars(rendered);
  }
  function paintHint(kind, message) {
    if (!showTip(kind, performance.now())) kind = message = '';
    if (guide.textContent !== message) guide.textContent = message;
    if (guide.hidden !== !message) guide.hidden = !message;
    if (wrap.dataset.hint !== kind) wrap.dataset.hint = kind;
  }
  function updateGuide(onGrid, elapsedTicks, checkpoint) {
    if (prepareGrid || lesson?.waiting || vr.session || paused() || localEntry?.spectator || (!onGrid && !isDriving())) {
      checkpoint.removeAttribute('data-direction');
      return paintHint('', '');
    }
    const next = world.checkpoints[car.checkpoint] || world.finish;
    const previous = world.checkpoints[car.checkpoint - 1] || world.start;
    const direction = onGrid ? null : gateDirection(car, next, map.location, missedGate === next, previous);
    missedGate = direction?.passed ? next : null;
    // The live arrow still points to the gate after its explanation expires.
    if (!direction) checkpoint.removeAttribute('data-direction');
    else if (checkpoint.dataset.direction !== direction.arrow) checkpoint.dataset.direction = direction.arrow;
    const touch = wrap.classList.contains('br-has-touch');
    const reset = toolbar.querySelector('.br-reset');
    if (reset) {
      const title = resetHint(car, elapsedTicks, touch ? '↺' : input.keyLabel('respawn'));
      if (reset.title !== title) reset.title = title;
    }
    if (settings.driveHints === false || flashUntil || (lesson && !lesson.complete))
      return paintHint('', '');
    const brake = !onGrid && !training && !lastInput.brake &&
      (!owner.seenTips.has('brake') || wrap.dataset.hint === 'brake') &&
      approachingBend(car, map, active());
    paintHint(...driveHint({
      car, input, touch, direction, brake,
      initial: initialHelp && car.speed < .8 && !free && !training,
      gate: next === world.finish ? null : car.checkpoint + 1,
    }));
  }
  function updateHud() {
    const phase = lastPhase;
    const now = online ? net.now() : clock;
    connection.textContent = online
      ? net.status === 'reconnecting'
        ? tr('Verbindungsaufbau…')
        : net.status === 'closed'
          ? tr('Getrennt')
          : Math.round(net.rtt || 0) + ' ms'
      : tr('Lokal');
    if (phase === 'countdown' && !prepareGrid) {
      const s = Math.max(1, Math.ceil(game.deadline - now));
      banner.hidden = false;
      banner.textContent = s;
      if (String(s) !== lastCountdown) {
        lastCountdown = String(s);
        audio.cue('count');
        vr.feedback('countdown');
      }
    } else banner.hidden = true;
    if (dash.hidden) return;
    const timed = (phase === 'time' || phase === 'race') && !localEntry?.spectator;
    const showTarget = timed && Number.isFinite(targetRun?.time);
    const index = attemptSplits.length - 1;
    const sector = timed && index >= 0 ? sectorTime(attemptSplits, index) : null;
    timing.hidden = !showTarget && sector == null;
    wrap.classList.toggle('br-with-timing', !timing.hidden);
    ghostTime.hidden = !showTarget;
    sectorLive.hidden = sector == null;
    if (showTarget) {
      const label = rival ? 'Ghost' : settings.showGhost !== false && targetRun.samples?.length
        ? tr('Persönlicher Ghost') : tr('Persönliche Bestzeit');
      ghostTime.textContent = label + ' · ' + formatDuration(targetRun.time) +
        (rival ? ' · ' + rival.name : '');
    }
    if (sector != null) {
      const other = sectorTime(targetRun?.splits, index);
      const delta = splitDelta(sector, other);
      sectorLive.textContent = (index === world.checkpoints.length ? tr('Ziel') : 'CP ' + (index + 1)) +
        ' · ' + formatDuration(sector) + (delta ? '　' + delta : '');
      sectorLive.dataset.pace = other == null || other === sector ? '' : sector < other ? 'ahead' : 'behind';
    }
    const watched = finishRollouts.get(carId)?.pose ??
      (online && localEntry?.spectator ? lastFrame?.cars?.[carId] : car);
    map.paint(watched, online ? lastFrame?.cars : undefined);
    const speed = Math.round(Math.abs(watched?.speed || 0) * 3.6);
    gauge.querySelector('strong').textContent = String(speed).padStart(3, '0');
    const watchedPlayer = localEntry?.spectator
      ? game.players.find((p) => p.id === carId)
      : localEntry;
    const watchedTick = online
      ? localEntry?.spectator ? lastFrame?.tick ?? 0 : predTick
      : tick;
    const duration = (phase === 'race' ? watchedPlayer?.personalTime : null) ??
      (watched ? attemptSeconds(watched, watchedTick) : 0);
    const fields = dash.querySelectorAll('b');
    const remaining = game.deadline - now;
    fields[0].textContent =
      formatTime(phase === 'countdown' ? 0 : duration) +
      (Number.isFinite(remaining) &&
      remaining < 15 &&
      remaining > 0 &&
      !watched?.finished &&
      phase !== 'countdown'
        ? ' · ' + Math.ceil(remaining) + 's'
        : '');
    updateGuide(phase === 'countdown', watchedTick, fields[1]);
    const total = world.checkpoints.length;
    fields[1].textContent =
      (watched?.checkpoint || 0) >= total
        ? tr('Ziel')
        : 1 + (watched?.checkpoint || 0) + ' / ' + total;
    const label = dash.querySelectorAll('small')[2];
    if (online && phase === 'race') {
      label.textContent = 'POSITION';
      const poses = lastFrame?.cars || {};
      const progress = Object.fromEntries(
        Object.entries(poses).map(([id, pose]) => [id, map.progress(pose)]),
      );
      const racers = game.players
        .filter((p) => !p.spectator)
        .sort((a, b) => {
          if (a.finishTime != null || b.finishTime != null)
            return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
          const ac = poses[a.id],
            bc = poses[b.id];
          const diff = (bc?.checkpoint || 0) - (ac?.checkpoint || 0);
          if (diff) return diff;
          if (progress[b.id] != null && progress[a.id] != null)
            return progress[b.id] - progress[a.id];
          const gate =
            world?.checkpoints?.[ac?.checkpoint || 0] || world?.finish;
          if (!gate || !ac || !bc) return 0;
          return (
            Math.hypot(ac.x - gate.cx, ac.z - gate.cz) -
            Math.hypot(bc.x - gate.cx, bc.z - gate.cz)
          );
        });
      fields[2].textContent =
        1 +
        racers.findIndex((p) => p.id === (localEntry?.spectator ? carId : me)) +
        ' / ' +
        racers.length;
    } else {
      label.textContent = showTarget ? (rival ? 'GHOST' : tr('BESTZEIT')) : tr('ZIEL');
      fields[2].textContent = showTarget ? formatTime(targetRun.time) :
        free ? tr('Testfahrt') : tr('Gegen die Uhr');
    }
  }
  function updateHeadsetHUD(timestamp) {
    const fields = dash.querySelectorAll('b');
    const { mode, status, hands, menuProgress, missingPedal } = vr.controls;
    if (mode !== 'none' && mode !== xrLastMode) {
      xrLastMode = mode;
      xrWelcomeUntil = timestamp + 12000;
    }
    // Preserve the last useful directions while a device temporarily drops out.
    const drivingHands = xrLastMode === 'hands' && !localEntry?.spectator;
    const menu = xrMenu(xrLastMode);
    let tip = '';
    let message = displayedFinish ? finishTitle.textContent + ' · ' + finishTime.textContent :
      timestamp < flashUntil ? toastBox.textContent : '';
    if (vr.tracked && drivingHands &&
        (mode === 'none' || status === 'waiting' || status === 'lost')) {
      message = tr('Beide Hände vor dir zeigen\nKurz öffnen und ruhig halten');
    } else if (vr.tracked && drivingHands && status === 'release') {
      message = tr('Lenkrad ausrichten\nBeide Hände locker öffnen');
    } else if (!message && vr.tracked) {
      if (mode === 'none') {
        const features = vr.session.enabledFeatures;
        message = features && !features.includes('hand-tracking')
          ? tr('Touch-Controller aufnehmen\nHandtracking ist in dieser Sitzung aus')
          : tr('Hände zeigen oder Controller aufnehmen');
      } else if (mode === 'controllers' && (!hands.left || !hands.right)) {
        message = tr('Beide Touch-Controller aufnehmen');
      } else if (!menu && settings.driveHints !== false && !localEntry?.spectator &&
                 timestamp < xrWelcomeUntil && Math.abs(car?.speed || 0) < 7) {
        if (drivingHands && status === 'ready') tip = 'hands';
        if (mode === 'controllers' && banner.hidden) tip = 'controllers';
      }
    }
    if (showHeadsetTip(tip, timestamp)) message = headsetHint(tip);
    vr.hud.update({
      ghostTime: !dash.hidden && !ghostTime.hidden ? ghostTime.textContent : '',
      sectorTime: !dash.hidden && !sectorLive.hidden ? sectorLive.textContent : '',
      speed: Number(gauge.querySelector('strong').textContent),
      time: fields[0].textContent, checkpoint: fields[1].textContent,
      position: fields[2].textContent, positionLabel: dash.querySelectorAll('small')[2].textContent,
      round: lap.textContent, connection: connection.textContent,
      countdown: banner.hidden ? '' : banner.textContent,
      message, inputMode: xrLastMode, pedals: drivingHands ? lastInput : null,
      missingPedal: drivingHands ? missingPedal : null,
      menuProgress: drivingHands ? menuProgress : 0,
      sector: map.next.textContent, distance: map.distance.textContent,
      map: map.canvas, menu,
    }, timestamp);
  }
  function updateRoadFeedback() {
    if (!car || localEntry?.spectator || (!drivePhases.includes(game.phase) && !isResult()) ||
        !vr.tracked || (!vr.controls.hands.left && !vr.controls.hands.right)) return;
    const before = feedbackPose;
    if (before) {
      if (car.finished && !before.finished) vr.feedback('finish');
      else if (car.respawns > before.respawns || Math.abs(before.speed) - Math.abs(car.speed) > 7) vr.feedback('impact');
      else if (car.checkpoint > before.checkpoint) vr.feedback('checkpoint');
      else if (!before.grounded && car.grounded && before.vy < -1.4) vr.feedback('land');
    }
    feedbackPose = { finished: car.finished, respawns: car.respawns, speed: car.speed,
      checkpoint: car.checkpoint, grounded: car.grounded, vy: car.vy };
  }
  function handleFocus() {
    if (vr.session || vr.pending) return;
    resetClock();
    if (interrupted()) {
      if (replay) stopHighlights();
      if (!menuOpen && (canEnterVR() || watchingFinish())) toggleMenu();
      else clearControls();
      if (single) persist();
    } else fitViewport();
    // Only the explicit resume action closes a menu. In particular, focus
    // and pageshow must not undo a previous manual pause.
    syncSession();
  }
  let lastAt = performance.now(), ready = false;
  function loop(timestamp, xrFrame) {
    if (disposed) return;
    // Only the local grid waits for the GPU. Drop both the construction time
    // and the final wait interval, never touching server time or race ticks.
    const loadingGrid = prepareGrid || !!view.gridFence;
    const elapsed = loadingGrid ? 0 : clamp((timestamp - lastAt) / 1000, 0, 1);
    const dt = Math.min(0.12, elapsed);
    if (view.gridFence && !view.gridReady() && !xrFrame) return;
    lastAt = loadingGrid ? performance.now() : timestamp;
    const inHeadset = !!(vr.ready && xrFrame);
    if (inHeadset) {
      const tracked = vr.tracked;
      vr.update(xrFrame, menuOpen || (isResult() && !watchingFinish()));
      if (disposed) return;
      if (tracked !== vr.tracked) syncSession();
      if (online && timestamp >= xrSendAt) {
        sendControls();
        xrSendAt = timestamp - xrSendAt >= 50 ? timestamp + 50 : xrSendAt + 50;
      }
    }
    if (online && net.state && net.state !== game) {
      game = net.state;
      sync();
    }
    const running = vr.session || vr.pending ? inHeadset && vr.tracked : !hidden;
    if (running && (online || (!paused() && !replay && !lesson?.waiting))) {
      frameAccumulator += elapsed * (training && watchingFinish() ? finishRate : 1);
      while (!prepareGrid && frameAccumulator >= STEP) {
        frameAccumulator -= STEP;
        advanceFinishRollouts();
        if (disposed) return;
        if (online) onlineStep();
        else localStep();
        if (lesson?.waiting) {
          previousPose = null;
          resetClock();
          syncSession();
          break;
        }
      }
    }
    if (disposed) return;
    if (online) acceptFrame(net.frame);
    if (replay) {
      if (!paused()) drawHighlights(elapsed);
      return;
    }
    if (!hidden || inHeadset) {
      // Some browsers update a restored or zoomed viewport without sending an event.
      if (timestamp > hudAt && !inHeadset) fitViewport();
      const showWorld =
        (!isResult() || watchingFinish()) &&
        (!menuOpen || online);
      if (showWorld && !editor) drawCars(dt);
      if (timestamp > hudAt) {
        updateHud();
        if (inHeadset) updateHeadsetHUD(timestamp);
        if (editor) editor.update();
        hudAt = timestamp + 120;
      }
      // The compositor needs a freshly tracked stereo frame even while the
      // car is paused or a result panel is open.
      view.xrHandWheelAngle = inHeadset && vr.tracked && !menuOpen && !localEntry?.spectator && canEnterVR()
        ? vr.controls.wheelAngle : null;
      view.xrHandSources = inHeadset && vr.tracked && vr.controls.mode === 'hands' ? vr.controls.renderHands : null;
      if (showWorld || inHeadset || view.needsRedraw)
        view.draw(showWorld || inHeadset ? dt : 0, editor ? 0 : simTime, editor ? undefined : world, xrFrame);
      if (!ready && (showWorld || menuOpen)) {
        ready = true;
        options.onReady?.();
        syncSession();
      }
      if (showWorld && prepareGrid) {
        if (!inHeadset) view.prepareGrid();
        prepareGrid = false;
        hudAt = 0;
      }
      const rollout = finishRollouts.get(view.target);
      const audible = showWorld && !editor && !paused() && !lesson?.waiting &&
        (rollout ? !rollout.done : canEnterVR());
      audio.updateView(inHeadset ? view.xrHead.matrixWorld : view.camera.matrixWorld,
        view.cars, view.target, audible, isDriving() && !rollout ? lastInput.gas : 0,
        view.conditions, view.sheltered);
      if (inHeadset) updateRoadFeedback();
    }
    if (single && clock - saveAt > 2) {
      persist();
      saveAt = clock;
    }
    if (flashUntil && timestamp > flashUntil) clearToast();
  }
  function dispose() {
    if (disposed) return;
    persist();
    disposed = true;
    placementRequest?.abort();
    offPlatform();
    platform.setScene({ phase: 'hub' });
    view.renderer.setAnimationLoop(null);
    // Three schedules the next frame after our callback returns. Exiting from
    // an in-headset action can dispose this scene inside that very callback.
    queueMicrotask(() => view.renderer.setAnimationLoop(null));
    vr.dispose();
    abort.abort();
    clearInterval(sendTimer);
    unsub?.();
    editorCleanup();
    audio.dispose();
    input.dispose();
    view.dispose();
    wrap.remove();
  }
  const offPlatform = platform.subscribe((state, previous) => {
    if (disposed) return;
    const reactions = overlay?.querySelector('.br-reactions');
    if (reactions) reactions.hidden = state.disableChat;
    if (state.interrupted !== previous.interrupted) {
      wrap.inert = state.interrupted;
      clearControls();
      resetClock();
    }
    updateSound();
  });
  const events = { signal: abort.signal };
  // The portal may rotate the frame without a screen.orientation event.
  portrait.addEventListener('change', () => {
    if (vr.session || vr.pending || !canEnterVR() || replay || watchingFinish()) return;
    if (portrait.matches && !menuOpen) toggleMenu();
    else clearControls();
  }, events);
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    handleFocus();
  }, events);
  window.addEventListener('pagehide', () => {
    pageHidden = true;
    handleFocus();
  }, events);
  window.addEventListener('pageshow', () => {
    pageHidden = false;
    hidden = document.hidden;
    lostFocus = !document.hasFocus();
    handleFocus();
  }, events);
  window.addEventListener('blur', () => {
    lostFocus = true;
    handleFocus();
  }, events);
  window.addEventListener('focus', () => {
    lostFocus = false;
    handleFocus();
  }, events);
  document.addEventListener(
    'fullscreenchange',
    () => {
      if (menuOpen) {
        const btn = overlay.querySelector('.br-fullscreen');
        if (btn) btn.textContent = fullscreenLabel();
      }
    },
    { signal: abort.signal },
  );
  if (online && net.subscribe)
    unsub = net.subscribe({
      onStatus: (status) => {
        if (status === 'closed') return queueMicrotask(exit);
        if (status === 'connected') {
          // The following onState determines whether this is still our race.
          // Never resume gameplay from the pre-disconnect snapshot.
          resetPlayback();
        } else {
          recording = undefined;
          clearControls();
          syncSession();
        }
      },
      onFrame: collectFrame,
      onState: (g) => {
        game = g;
        sync();
      },
      onReaction: (r) =>
        !menuOpen && !isResult() && !platform.state.disableChat && toast(
          typeof r === 'string' ? r : (r?.name || '') + ' ' + reactionText(r?.text || ''),
        ),
      onError: (e) => toast(errorText(e?.message || e)),
    });
  sync();
  if (online) sendTimer = setInterval(() => { if (!vr.session) sendControls(); }, 50);
  view.renderer.setAnimationLoop(loop);
  if (options.xrSession) void vr.enter(options.xrSession);
  return { dispose };
}
