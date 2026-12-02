import { RULESET, STEP, createWorld } from '../shared/physics.js';
import { versionOf } from '../shared/tiles.js';
import { ghostPose } from './progress.js';
import { boardTime, fetchBoardReplay } from './leaderboard.js';
import { MAX_SAMPLES } from '../shared/replay.js';

export async function openReplay({ entry, board, row, signal, quality, onChallenge }) {
  if (signal.aborted) return;
  const controller = new AbortController();
  const dialog = document.createElement('dialog');
  dialog.className = 'replay-dialog';
  dialog.setAttribute('aria-labelledby', 'replay-title');
  dialog.innerHTML = `<header><div><p class="replay-course"></p><h2 id="replay-title"></h2></div>
    <button class="secondary" type="button" data-replay-close>Schließen</button></header>
    <div class="replay-stage"><p role="status">Aufzeichnung wird geladen …</p></div>
    <div class="replay-controls" hidden>
      <div class="replay-timebar"><span class="replay-elapsed"></span>
      <input type="range" min="0" step="any" value="0" aria-label="Wiedergabeposition" data-replay-seek>
      <span class="replay-duration"></span></div>
      <div class="replay-actions"><button type="button" class="secondary" data-replay-toggle>Pause</button>
      <button type="button" class="primary" data-replay-challenge hidden>Gegen Ghost fahren</button></div>
    </div>`;
  const part = selector => dialog.querySelector(selector);
  part('.replay-course').textContent = entry.track.name;
  part('h2').textContent = 'Replay von ' + row.name;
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
    const [replay, { WorldView }] = await Promise.all([
      fetchBoardReplay(row.replayId, controller.signal),
      import('./render.js'),
    ]);
    if (signal.aborted || !dialog.open) return;
    if (replay.layout !== board.layout || replay.ruleset !== board.ruleset ||
        replay.mode !== board.mode || replay.time !== row.time ||
        !Number.isFinite(replay.time) || replay.time <= 0 || !Array.isArray(replay.samples) ||
        replay.samples.length < 2 || replay.samples.length > MAX_SAMPLES)
      throw Error('Die Aufzeichnung passt nicht zu diesem Ranglisteneintrag.');

    const world = createWorld(entry.track);
    stage.replaceChildren();
    view = new WorldView(stage, { theme: entry.track.theme, quality });
    view.setTrack(entry.track.tiles, entry.mapId);
    view.setMode('drive');
    view.setEffects(true, false);
    view.setTarget('replay');
    part('.replay-controls').hidden = false;
    seek.max = replay.time;
    part('.replay-duration').textContent = boardTime(replay.time);
    let time = 0, playing = true, previous;
    function paint(dt = 0) {
      if (!dialog.open) return;
      const end = replay.samples.at(-1)[0];
      const tick = time >= replay.time ? end : Math.min(end, time / STEP);
      const pose = ghostPose(replay.samples, tick);
      view.setCars([{ ...pose, id: 'replay', model: replay.car || 'sport', color: replay.color || '#ff763c' }]);
      view.draw(dt, time + (replay.startTick || 0) * STEP, world);
      seek.value = time;
      elapsed.textContent = boardTime(time);
    }
    function frame(now) {
      if (!playing || !dialog.open) return;
      const dt = previous == null ? 0 : (now - previous) / 1000;
      previous = now;
      time = Math.min(replay.time, time + dt);
      paint(dt);
      if (time >= replay.time) pause();
      else raf = requestAnimationFrame(frame);
    }
    function pause() {
      playing = false;
      cancelAnimationFrame(raf);
      toggle.textContent = time >= replay.time ? 'Erneut ansehen' : 'Weiter';
    }
    toggle.onclick = () => {
      if (playing) return pause();
      if (time >= replay.time) { time = 0; view.resetChase = true; }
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
      paint();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal: controller.signal });
    if (board.ruleset === RULESET && board.mode === 'standard' && onChallenge) {
      challenge.hidden = false;
      challenge.onclick = () => {
        close();
        onChallenge({ ...replay, trackVersion: versionOf(entry.track) });
      };
    }
    resize = new ResizeObserver(() => { if (!playing) paint(); });
    resize.observe(stage);
    raf = requestAnimationFrame(frame);
  } catch (error) {
    if (signal.aborted || !dialog.open) return;
    view?.dispose();
    stage.replaceChildren();
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.textContent = error.message || 'Die Aufzeichnung konnte nicht geladen werden.';
    stage.append(message);
    part('.replay-controls').hidden = true;
  }
}
