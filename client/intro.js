import { tr } from './i18n.js';
import { asset } from './worlds.js';
import { icon } from './icons';
import { privacyEntry } from './privacy.js';
import './intro.css';

export const gridImage = new URL('./media/palm-grid.webp', import.meta.url).href;

const scenes = [
  ['Neon Switchback', asset('previews/neon-switchback.webp')],
  ['Streckeneditor', new URL('./media/track-editor.webp', import.meta.url).href],
  ['Skyport Rush', asset('previews/skyport-rush.webp')],
  ['Palm Sprint', gridImage],
];
const seconds = 8;

export function playIntro(welcome, { brand, platform, portal, resumeNote, volume, reducedMotion, lifetime }) {
  const stills = reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = document.createElement('section');
  layer.className = 'intro';
  layer.setAttribute('aria-label', 'Build & Race · Intro');
  layer.innerHTML = `
    <div class="intro-stills" aria-hidden="true"></div>
    <video muted playsinline disablepictureinpicture aria-hidden="true" hidden></video>
    <header>
      <div class="brand" inert>${brand}</div>
      <button class="ico" data-sound hidden>${icon('sound')}</button>
      <button class="secondary" data-skip>${tr('Überspringen')} ${icon('right', 16)}</button>
    </header>
    <div class="intro-bottom">
      <div class="intro-caption" aria-hidden="true">
        <span></span><strong></strong>
      </div>
      ${portal ? `<div class="intro-start">
        <button type="button" class="primary" data-first-drive>${icon('play', 18)} ${tr('Losfahren')}</button>
        <div>${resumeNote} ${tr('CrazyGames erhält Start und Ende deiner Fahrt.')} ${privacyEntry()}</div>
      </div>` : ''}
    </div>
    <div class="intro-timeline" aria-hidden="true">${'<i></i>'.repeat(scenes.length)}</div>`;
  welcome.inert = true;
  welcome.before(layer);
  const video = layer.querySelector('video');
  const sound = layer.querySelector('[data-sound]');
  const screen = layer.querySelector('.intro-stills');
  const caption = layer.querySelector('.intro-caption');
  const bars = layer.querySelectorAll('.intro-timeline i');
  const abort = new AbortController();
  const { signal } = abort;
  let current = -1;
  let fallback = stills;
  let started = performance.now();
  let frame;

  function useStills() {
    fallback = true;
    video.hidden = true;
    sound.hidden = true;
    video.pause();
    current = -1;
  }

  function controls() {
    if (platform.state.muteAudio) video.muted = true;
    sound.hidden = platform.state.muteAudio || !volume || video.hidden;
    sound.setAttribute('aria-label', video.muted ? tr('Intro mit Ton') : tr('Intro stummschalten'));
    sound.classList.toggle('muted', video.muted);
  }

  function show(time) {
    // The first animation timestamp can predate setup in this same frame.
    const progress = Math.max(0, time) * scenes.length / seconds;
    const index = Math.min(scenes.length - 1, Math.floor(progress));
    if (current !== index) {
      current = index;
      caption.querySelector('span').textContent = '0' + (index + 1) + ' / 0' + scenes.length;
      caption.querySelector('strong').textContent = index === 1 ? tr('Streckeneditor') : scenes[index][0];
      if (video.hidden) screen.style.backgroundImage = 'url("' + scenes[index][1] + '")';
      if (fallback && index + 1 < scenes.length) new Image().src = scenes[index + 1][1];
      bars.forEach((b, i) => b.classList.toggle('past', i < index));
    }
    if (!stills) bars[index].style.setProperty('--played', (progress - index) * 100 + '%');
    else bars[index].classList.add('past');
  }

  return new Promise((resolve) => {
    function finish(drive = false) {
      if (signal.aborted) return;
      abort.abort();
      cancelAnimationFrame(frame);
      video.pause();
      video.removeAttribute('src');
      video.load();
      layer.remove();
      welcome.inert = false;
      welcome.classList.add('arrive');
      resolve(drive);
    }
    function advance(now) {
      const elapsed = (now - started) / 1000;
      if (!fallback && video.hidden && elapsed > 1.6) useStills();
      // Never trap a player behind a stalled or unsupported movie.
      if (elapsed >= (fallback ? seconds : seconds + 3)) return finish();
      show(fallback ? elapsed : video.currentTime);
      frame = requestAnimationFrame(advance);
    }
    lifetime.addEventListener('abort', () => finish(), { signal });
    layer.querySelector('[data-skip]').onclick = () => finish();
    layer.querySelector('[data-first-drive]')?.addEventListener('click', () => finish(true), { signal });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) finish();
    }, { signal });
    if (!stills) {
      video.muted = true;
      video.volume = volume;
      video.addEventListener('playing', () => {
        if (fallback || !video.hidden) return;
        started = performance.now();
        video.hidden = false;
        controls();
      }, { signal });
      video.addEventListener('ended', () => finish(), { signal });
      video.addEventListener('error', useStills, { signal });
      window.addEventListener('blur', () => {
        video.muted = true;
        controls();
      }, { signal });
      sound.onclick = () => {
        video.muted = !video.muted;
        controls();
      };
      signal.addEventListener('abort', platform.subscribe(controls), { once: true });
    }
    show(0);
    function start() {
      if (signal.aborted) return;
      started = performance.now();
      if (!stills) {
        video.src = new URL('./media/first-lap.mp4', import.meta.url).href;
        video.play().catch(useStills);
      }
      frame = requestAnimationFrame(advance);
    }
    // The first frame is the background while the player reads the startup dialog.
    queueMicrotask(() => {
      const popup = document.querySelector('dialog[open]');
      if (popup) popup.addEventListener('close', start, { once: true, signal });
      else start();
    });
  });
}
