import { decimal, errorText, tr } from './i18n.js';
import { STEP, createWorld } from '../shared/physics.js';
import { versionOf } from '../shared/tiles.js';
import { ghostPose, hasGhostTrace } from './progress.js';
import { formatDuration } from './sector-times.js';
import { fetchBoardReplay } from './leaderboard.js';
import { GameLoadError, loadErrorMarkup, loadRenderer } from './game-modules.js';
import { icon } from './icons';

// Orbit a moving or paused car with one pointer, pinch with two.
function bindReplayCamera(canvas, view, redraw, reset) {
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', tr('Kamera um das Fahrzeug'));
  canvas.setAttribute('aria-describedby', 'replay-camera-hint');
  const pointers = new Map();
  function span() {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.onpointerdown = event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  canvas.onpointermove = event => {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const before = pointers.size === 2 ? span() : 0;
    const dx = event.clientX - point.x, dy = event.clientY - point.y;
    point.x = event.clientX;
    point.y = event.clientY;
    if (pointers.size === 1) view.orbit(dx, dy);
    else if (before > 0) view.zoom(before / span());
    redraw();
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture =
    event => pointers.delete(event.pointerId);
  canvas.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    view.zoom(event.deltaY > 0 ? 1.12 : 1 / 1.12);
    redraw();
  }, { passive: false });
  canvas.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowLeft': view.orbit(-20, 0); break;
      case 'ArrowRight': view.orbit(20, 0); break;
      case 'ArrowUp': view.orbit(0, 15); break;
      case 'ArrowDown': view.orbit(0, -15); break;
      case '+': case '=': view.zoom(1 / 1.15); break;
      case '-': view.zoom(1.15); break;
      case 'Home': view.resetReplayCamera(); break;
      default: return;
    }
    event.preventDefault();
    redraw();
  };
  reset.onclick = () => { view.resetReplayCamera(); redraw(); };
}

export async function openReplay({ entry, board, row, signal, graphics, onChallenge }) {
  if (signal.aborted) return;
  const controller = new AbortController();
  const dialog = document.createElement('dialog');
  dialog.className = 'replay-dialog';
  dialog.setAttribute('aria-labelledby', 'replay-title');
  dialog.innerHTML = `<header><div><p class="replay-course"></p><h2 id="replay-title"></h2></div>
    <button class="secondary replay-close" type="button" aria-label="${tr('Replay schließen')}" title="${tr('Schließen')}" data-replay-close>${icon('close')}</button></header>
    <div class="replay-stage"><p role="status">${tr('Aufzeichnung wird geladen …')}</p></div>
    <div class="replay-controls" hidden>
      <div class="replay-camera-tools"><span id="replay-camera-hint">${tr('Ziehen oder Pfeiltasten zum Drehen · Mit zwei Fingern, Mausrad oder +/− zoomen')}</span>
      <button type="button" class="rank-watch" data-replay-reset>${tr('Ansicht zurücksetzen')}</button></div>
      <div class="replay-timebar"><span class="replay-elapsed"></span>
      <input type="range" min="0" step="any" value="0" aria-label="${tr('Wiedergabeposition')}" data-replay-seek>
      <span class="replay-duration"></span></div>
      <div class="replay-actions"><button type="button" class="secondary" data-replay-toggle>Pause</button>
      <select aria-label="${tr('Wiedergabegeschwindigkeit')}" data-replay-speed>
        <option value=".5">${decimal('0.5')}×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
      <button type="button" class="primary" data-replay-challenge hidden>${icon('flag', 16)} ${tr('Gegen Ghost fahren')}</button></div>
    </div>`;
  const part = selector => dialog.querySelector(selector);
  part('.replay-course').textContent = entry.track.name + ` ${tr('· Platz')} ` + row.rank;
  part('h2').textContent = `${tr('Replay von')} ` + row.name;
  const stage = part('.replay-stage');
  const seek = part('[data-replay-seek]');
  const toggle = part('[data-replay-toggle]');
  const challenge = part('[data-replay-challenge]');
  const elapsed = part('.replay-elapsed');
  const close = () => dialog.close();
  let raf, view, resize;
  function cleanUp() {
    controller.abort();
    cancelAnimationFrame(raf);
    resize?.disconnect();
    view?.dispose();
    signal.removeEventListener('abort', close);
    dialog.remove();
  }
  dialog.addEventListener('close', cleanUp, { once: true });
  signal.addEventListener('abort', close, { once: true });
  part('[data-replay-close]').onclick = close;
  document.body.append(dialog);
  dialog.showModal();
  try {
    const [replay, { startQuality, WorldView }] = await Promise.all([
      fetchBoardReplay(row.replayId, controller.signal),
      loadRenderer(),
    ]);
    if (signal.aborted || !dialog.open) return;
    if (replay.layout !== board.layout || replay.mode !== board.mode ||
        replay.time !== row.time || !hasGhostTrace(replay))
      throw Error(tr('Die Aufzeichnung passt nicht zu diesem Ranglisteneintrag.'));

    const world = createWorld(entry.track);
    stage.replaceChildren();
    view = new WorldView(stage, { theme: entry.track.theme, ...graphics, quality: startQuality(graphics.quality) });
    view.setTrack(entry.track.tiles, entry.mapId);
    view.setMode('drive');
    view.setEffects(graphics.reducedMotion, false);
    view.setTarget('replay');
    view.resetReplayCamera();
    part('.replay-controls').hidden = false;
    seek.max = replay.time;
    part('.replay-duration').textContent = formatDuration(replay.time);
    const speed = part('[data-replay-speed]');
    let time = 0, playing = true, waiting = true, previous;
    const limit = performance.now() + 8000;
    function paint(dt = 0) {
      if (!dialog.open) return;
      const end = replay.samples.at(-1)[0];
      const tick = time >= replay.time ? end : Math.min(end, time / STEP);
      const pose = ghostPose(replay.samples, tick);
      view.setCars([{ ...pose, id: 'replay', model: replay.car || 'sport', color: replay.color || '#ff763c' }]);
      view.replayTime = time;
      view.draw(dt, time + (replay.startTick || 0) * STEP, world);
      seek.value = time;
      elapsed.textContent = formatDuration(time);
    }
    function frame(now) {
      if (!playing || !dialog.open) return;
      // Like the start grid: hold the first picture until its textures and
      // models are there, but never for long on a slow connection.
      waiting &&= !view.loaded && now < limit;
      const dt = previous == null || waiting ? 0 : (now - previous) / 1000;
      previous = now;
      time = Math.min(replay.time, time + dt * Number(speed.value));
      paint(dt);
      if (time >= replay.time) pause();
      else raf = requestAnimationFrame(frame);
    }
    function pause() {
      playing = false;
      cancelAnimationFrame(raf);
      toggle.textContent = time >= replay.time ? tr('Erneut ansehen') : tr('Weiter');
    }
    toggle.onclick = () => {
      if (playing) return pause();
      if (time >= replay.time) { time = 0; view.resetChase = true; view.tyreMarks?.clear(); }
      previous = undefined;
      playing = true;
      toggle.textContent = 'Pause';
      raf = requestAnimationFrame(frame);
    };
    seek.oninput = () => {
      time = Number(seek.value);
      pause();
      view.resetChase = true;
      view.tyreMarks?.clear();
      redrawPaused();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal: controller.signal });
    if (onChallenge) {
      challenge.hidden = false;
      challenge.onclick = () => {
        close();
        onChallenge({ ...replay, trackVersion: versionOf(entry.track) });
      };
    }
    // A paused picture still takes in the textures and models that arrive late.
    let settling = 0;
    function settle() {
      if (playing || !dialog.open) return;
      paint();
      settling = view.loaded ? 0 : requestAnimationFrame(settle);
    }
    const redrawPaused = () => {
      if (playing) return;
      cancelAnimationFrame(settling);
      settle();
    };
    bindReplayCamera(stage.querySelector('canvas'), view, redrawPaused, part('[data-replay-reset]'));
    resize = new ResizeObserver(redrawPaused);
    resize.observe(stage);
    raf = requestAnimationFrame(frame);
  } catch (error) {
    if (signal.aborted || !dialog.open) return;
    view?.dispose();
    stage.replaceChildren();
    if (error instanceof GameLoadError) {
      stage.innerHTML = loadErrorMarkup();
      return;
    }
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.textContent = errorText(error.message || 'Die Aufzeichnung konnte nicht geladen werden.');
    stage.append(message);
    part('.replay-controls').hidden = true;
  }
}
