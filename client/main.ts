import './hub.css';
import { apiFetch } from './backend.js';
import { version as releaseVersion } from '../package.json';
import { platform, platformProfile } from './session.js';
import { driver } from './driver.js';
import { openProgress } from './data-sync.js';
import { lookup, store } from './preferences.js';
import { paintMute } from './sound-button';
import { icon } from './icons';
import { followViewport, turnHint } from './viewport.js';
import { validateTrack, versionOf } from '../shared/tiles.js';
import {
  COURSES,
  getCourse,
  getCourseLine,
  getCourseBranches,
  getCourseSectors,
} from '../shared/courses.js';
import { DEFAULT_SETTINGS } from '../shared/rules.js';
import { listTracks, readDraft, saveTrack } from './storage.js';
import { seriesRound } from './series.js';
import { getRecord, hasResume } from './progress.js';
import { connectRoom, roomTicket } from './net.js';
import { mountLeaderboard } from './leaderboard-panel.js';
import { requestRaceXR, supportsRaceXR, xrErrorText } from './xr-session.js';
import { GameAudio } from './audio.js';
import { communityEntry, fetchPublicRooms, mountCommunityPages, mountCommunitySelect, publishTrack, mountRating } from './community.js';
import { GameLoadError, loadErrorMarkup, loadPlay, loadRenderer } from './game-modules.js';
import { asset, backgroundChoices, courseArt, cover, world } from './worlds.js';
import { coursePreview } from './minimap.js';

document.documentElement.dataset.platform = platformProfile;
const ownFullscreen = platformProfile === 'web' && window.self === window.top;
const app = document.querySelector<HTMLElement>('#app')!,
  dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
followViewport(dialog);
let toastTimer = 0;
function readDriver() {
  const profile = Object.assign(
    { name: 'Gastfahrer', nameConfirmed: false, car: 'sport', color: '#ff683d' },
    lookup('profile', {}),
  );
  const savedSettings = lookup('settings', {});
  const settings = Object.assign(
    {
      volume: 0.45,
      muted: false,
      quality: 'auto',
      weather: 'dynamic',
      reducedMotion: false,
      cameraShake: false,
      showGhost: true,
      cameraStyle: 0,
      xrComfort: true,
      xrHaptics: true,
      xrQuality: 'balanced',
      gasAuto: false,
      sensitivity: 1,
      controlSize: 1,
      controlsLeftHanded: false,
      bindings: {},
    },
    savedSettings,
  );
  const gameOptions = { ...DEFAULT_SETTINGS, ...lookup('race-series-2', {}) };
  if (gameOptions.mapId !== 'custom' && !COURSES.some((c) => c.id === gameOptions.mapId))
    gameOptions.mapId = DEFAULT_SETTINGS.mapId;
  // Local track ID or the public ID and name of a published selection.
  const selectedCustom = lookup('selected-course-2', '');
  const courseIndex = Math.max(0, COURSES.findIndex(c => c.id === gameOptions.mapId));
  return { profile, settings, gameOptions, selectedCustom, courseIndex };
}
let profile, settings, gameOptions, selectedCustom, courseIndex: number;
const formats = {
  single: 'Einzelrennen',
  best3: 'Best of Three',
  cup: 'Strecken-Cup',
};
const formatNotes = {
  single: 'Eine Strecke, ein Zieleinlauf.',
  best3:
    'Zwei Siege entscheiden die Serie. Nach spätestens drei Rennen zählt die Gesamtwertung.',
  cup: 'Ein Lauf pro Serienstrecke. Ein gewählter eigener Kurs eröffnet den Cup mit einem zusätzlichen Lauf.',
};
const models = {
  sport: 'Sportwagen',
  rally: 'Rallye-Auto',
  buggy: 'Buggy',
  muscle: 'Muscle-Car',
  kart: 'Kart',
};
const modes = [
  ['online', 'Multiplayer', 'Lobbys für 2 bis 8 Spieler', 'people', '#ff8059'],
  ['single', 'Singleplayer', 'Rennen, Serie oder Cup', 'wheel', '#78dbc4'],
  ['time', 'Zeitfahren', 'Schlag deine Bestzeit', 'timer', '#ffc465'],
  ['editor', 'Streckeneditor', 'Eigene Strecken bauen', 'stack', '#94baff'],
];
const esc = (v: any) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
const btn = (id: string, str: string, style = 'secondary') =>
  '<button type="button" class="' +
  style +
  '" data-act="' +
  id +
  '">' +
  str +
  '</button>';
const act = (
  id: string,
  fn: (e?: Event) => any,
  scope: ParentNode = document,
) =>
  scope
    .querySelector<HTMLElement>('[data-act="' + id + '"]')
    ?.addEventListener('click', (event) => {
      try {
        Promise.resolve(fn(event)).catch(report);
      } catch (err) {
        report(err);
      }
    });
let localStatus: 'loading' | 'ready' | 'failed' = 'loading';
let boardRequest: AbortController | undefined;
let selectedBoard: any;
let boardMode = 'standard';
let scene = 'home',
  room: any = null,
  roomOff: Function | null = null,
  playing: any,
  garage: any,
  raf = 0,
  renderEpoch = 0;
let vrAvailable = false;
let vrProbe = 0;
async function updateVRSupport() {
  const probe = ++vrProbe;
  const available = await supportsRaceXR();
  if (probe !== vrProbe) return;
  vrAvailable = available;
  document.querySelectorAll<HTMLElement>('[data-vr-entry]').forEach((button) => {
    button.hidden = !available;
  });
}
function vrEntry() {
  return '<button type="button" class="vr-entry" data-vr-entry data-act="vr-drive"' +
    (vrAvailable ? '' : ' hidden') + '>' + icon('headset', 22) + 'In VR fahren</button>';
}
const chosen = () => COURSES[courseIndex];
function report(err: any) {
  notice(err?.message ?? String(err));
  console.error(err);
}
function notice(s: string) {
  const el = document.querySelector('#notice')!;
  el.textContent = s;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.textContent = ''), 4200);
}
function closeDialog() {
  if (dialog.open) dialog.close();
}
function modal(title: string, contents: string, onClose?: () => void) {
  closeDialog();
  dialog.innerHTML =
    '<div class="dlg"><div class="dlg-top"><h2 class="dlg-title" id="dialog-title">' +
    esc(title) +
    '</h2>' +
    btn('close', icon('close'), 'ico') +
    '</div><div class="dlg-body">' +
    contents +
    '</div></div>';
  dialog.querySelector('button')!.setAttribute('aria-label', 'Schliessen');
  act('close', closeDialog, dialog);
  dialog.onclose = () => {
    dialog.onclose = null;
    onClose?.();
  };
  dialog.showModal();
}
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closeDialog();
  }
});
function saveProfile() {
  store('profile', profile);
}
const homeTitle = document.title;
const intro = app.querySelector('.game-intro')!.outerHTML;
if (platformProfile === 'crazygames')
  app.querySelector<HTMLAnchorElement>('.brand')!.href = location.pathname;
const brand = app.querySelector('.brand')!.outerHTML;
function setMuted(muted: boolean) {
  settings.muted = muted;
  store('settings', settings);
  updateHubControls();
}
function updateHubControls() {
  const mute = app.querySelector<HTMLButtonElement>('[data-act=mute]');
  if (mute) paintMute(mute, settings.muted, platform.state.muteAudio);
  const react = app.querySelector<HTMLButtonElement>('[data-act=react]');
  if (react) react.hidden = platform.state.disableChat;
}
const fullButton = !ownFullscreen ? '' : '<button class="ico" data-act="full" aria-label="Vollbild" title="Vollbild">' +
  icon('full', 20) + '</button>';
const navigation = [
  ['hub', 'Race Hub', 'grid'],
  ['garage', 'Garage', 'car'],
  ['tracks', 'Strecken', 'track'],
  ['rankings', 'Rangliste', 'podium'],
];
function readyStatus() {
  if (localStatus === 'failed') return loadErrorMarkup();
  return '<span class="ready" data-local-ready><i class="led"></i><span>' +
    (localStatus === 'ready' ? 'Lokal spielbereit' : 'Spielressourcen laden …') + '</span></span>';
}
// Prepare the portal button before cloning the welcome screen for later logins.
if (platformProfile === 'crazygames')
  app.querySelector('.imprint-entry')!.outerHTML = btn('imprint', 'Impressum und Kontakt', 'imprint-entry');
const imprintEntry = app.querySelector('.imprint-entry')!.outerHTML;

async function showImprint() {
  modal('Impressum und Kontakt',
    '<div class="imprint" aria-live="polite">Angaben werden geladen …</div>');
  const content = dialog.querySelector<HTMLElement>('.imprint')!;
  try {
    const response = await apiFetch('impressum');
    if (!response.ok) throw Error();
    const sections: [string, string][] = await response.json();
    content.innerHTML = sections.map(([title, text]) =>
      `<h3>${esc(title)}</h3><p>${esc(text)}</p>`).join('');
  } catch {
    content.innerHTML = '<p>Die Angaben konnten nicht geladen werden.</p>' +
      btn('retry-imprint', 'Erneut versuchen');
    act('retry-imprint', showImprint, content);
  }
}

function header(tab: string) {
  return (
    '<header class="mast">' +
    (tab === 'hub' ? `<h1>${brand}</h1>` : brand) +
    '<nav class="navs" aria-label="Hauptnavigation">' +
    navigation
      .map(
        ([id, t, i]) =>
          '<button ' +
          (id === tab ? 'aria-current="page" ' : '') +
          'data-act="' +
          id +
          '">' +
          icon(i, 19) +
          t +
          '</button>',
      )
      .join('') +
    '</nav><div class="actions">' + btn('mute', '', 'ico') + fullButton +
    '<button class="ico" data-act="settings" aria-label="Einstellungen" title="Einstellungen">' +
    icon('settings', 21) +
    '</button><button class="avatar" data-act="profile" aria-label="Fahrerprofil bearbeiten" title="Fahrerprofil bearbeiten"><span>' +
    icon('user', 18) +
    '</span><strong>' +
    esc(profile.name) +
    '</strong></button></div></header>'
  );
}
function resetView() {
  renderEpoch++;
  boardRequest?.abort();
  cancelAnimationFrame(raf);
  garage?.dispose();
  garage = null;
  roomOff?.();
  roomOff = null;
}
function shell(tab: string, body: string, extra = '') {
  resetView();
  if (scene !== tab) window.scrollTo(0, 0);
  scene = tab;
  const title = navigation.find(([id]) => id === tab)?.[1] ?? 'Lobby';
  document.title = tab === 'hub' ? homeTitle : 'Build & Race · ' + title;
  app.innerHTML =
    header(tab) + '<main class="shell ' + extra + '">' + body +
    `<footer class="footer-line">${tab === 'hub' ? intro : ''}
      ${imprintEntry}${readyStatus()}</footer></main>`;
  act('imprint', showImprint);
  act('home', (event) => {
    event!.preventDefault();
    goHome();
  });
  act('hub', goHome);
  act('garage', () => away(showGarage));
  act('tracks', () => away(() => library()));
  act('rankings', () => away(() => rankings()));
  act('settings', preferences);
  act('mute', () => setMuted(!settings.muted));
  updateHubControls();
  act('full', fullscreen);
  act('profile', editProfile);
  fullLabel();
}
function away(go: () => any) {
  if (room) {
    modal(
      'Lobby verlassen?',
      '<p>Dein Platz in diesem Raum wird freigegeben.</p>' +
        btn('leave', 'Lobby verlassen', 'primary'),
    );
    act(
      'leave',
      () => {
        closeDialog();
        leaveRoom();
        go();
      },
      dialog,
    );
  } else go();
}
function updateRoomUrl(code?: string) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(history.state, '', url);
}
function leaveRoom() {
  roomOff?.();
  roomOff = null;
  room?.leave();
  room = null;
  updateRoomUrl();
}
function goHome() {
  away(home);
}
function fullLabel() {
  const el = document.querySelector<HTMLElement>('[data-act=full]');
  const s = document.fullscreenElement
    ? 'Vollbild verlassen'
    : document.body.classList.contains('focus-view')
      ? 'Bildschirmmodus verlassen'
      : 'Vollbild';
  if (el) {
    el.title = s;
    el.setAttribute('aria-label', s);
  }
}
async function fullscreen() {
  if (!ownFullscreen) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (
      document.fullscreenEnabled &&
      !document.body.classList.contains('focus-view')
    )
      await document.documentElement.requestFullscreen();
    else throw new Error();
  } catch {
    const on = document.body.classList.toggle('focus-view');
    notice(on ? 'Bildschirmfüllender Modus aktiv' : 'Bildschirmmodus beendet');
  }
  fullLabel();
}
document.addEventListener('fullscreenchange', fullLabel);
function safePreview(value: any) {
  return typeof value === 'string' &&
    /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(value)
    ? value
    : '';
}
const km = (n: number) =>
  (n / 1000).toLocaleString('de-CH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + ' km';
const outlines = new Map<string, string>();
function outline(id: string) {
  if (outlines.has(id)) return outlines.get(id);
  const points = getCourseLine(id);
  if (!points?.length) return '';
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[1]);
  const left = Math.min(...xs),
    bottom = Math.min(...zs),
    w = Math.max(...xs) - left,
    h = Math.max(...zs) - bottom;
  const scale = Math.min(85 / Math.max(1, w), 47 / Math.max(1, h));
  const visible = points.filter((p, i, arr) => {
    if (i === 0 || i === arr.length - 1) return true;
    const a = arr[i - 1],
      b = arr[i + 1];
    return (
      Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) >
      0.001
    );
  });
  const project = ([x, z]: number[]) => [
    (50 - (x - left - w / 2) * scale).toFixed(1),
    (28 - (z - bottom - h / 2) * scale).toFixed(1),
  ];
  const pts = visible.map(project);
  const branch = getCourseBranches(id)
    .map(
      (path) =>
        '<polyline points="' +
        path
          .map(project)
          .map((p) => p.join(','))
          .join(' ') +
        '" fill="none" stroke="#83dbc1" stroke-width="1.4" stroke-dasharray="2 1"/>',
    )
    .join('');
  const str =
    '<svg class="route-outline" aria-label="Streckenverlauf" viewBox="0 0 100 56"><polyline points="' +
    pts.map((p) => p.join(',')).join(' ') +
    '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
    branch +
    '<circle cx="' +
    pts[0][0] +
    '" cy="' +
    pts[0][1] +
    '" r="2.8" fill="#8ae2cc"/><circle cx="' +
    pts.at(-1)[0] +
    '" cy="' +
    pts.at(-1)[1] +
    '" r="2.8" fill="#ff7542"/></svg>';
  outlines.set(id, str);
  return str;
}
function courseEntry(c: any) {
  return {
    track: getCourse(c.id),
    spec: c,
    mapId: c.id,
    id: null,
    preview: courseArt(c.id, c.theme),
  };
}
function difficulty(label: string) {
  const level = ['Leicht', 'Mittel', 'Schwer', 'Extrem schwierig'].indexOf(label) + 1;
  return `<span class="difficulty" data-level="${level}"><i aria-hidden="true"></i>${esc(label)}</span>`;
}
function trackCard(entry: any, i: number) {
  const t = entry.track || entry.community, c = entry.spec, publication = entry.community;
  const label = c || publication ? world(t.theme).name : 'Eigene Strecke';
  const meta = publication ? 'Von ' + esc(publication.author) : c
    ? '<span>' + km(c.length) + '</span>' + difficulty(c.difficulty)
    : new Date(entry.updated).toLocaleDateString('de-CH');
  return (
    '<button class="track-card" data-track="' +
    i +
    '"><span class="course-cover"><img class="track-img" loading="lazy" src="' +
    (safePreview(entry.preview) || courseArt(entry.mapId, t.theme)) +
    '" alt=""><span class="tag">' +
    (c?.isNew ? 'Neu · ' : '') + esc(label) +
    '</span>' +
    (c ? outline(c.id) : '') +
    '</span><span class="track-info"><span><b>' +
    esc(t.name) +
    '</b><small>' +
    meta +
    '</small></span>' +
    (publication ? '<span class="card-votes" role="img" aria-label="' + publication.likes +
      (publication.likes === 1 ? ' Like, ' : ' Likes, ') + publication.dislikes +
      (publication.dislikes === 1 ? ' Dislike' : ' Dislikes') + '">' + icon('like', 15) + publication.likes +
      icon('dislike', 15) + publication.dislikes + '</span>' : icon('right', 18)) +
    '</span></button>'
  );
}
async function directRace(entry: any, vrButton?: HTMLButtonElement) {
  const check = validateTrack(entry.track);
  if (!check.ok) {
    notice(check.error);
    return;
  }
  const mapId = entry.mapId || 'custom';
  let xrSession;
  let gestureAudio: GameAudio | undefined;
  if (vrButton) {
    if (vrButton.disabled) return;
    vrButton.disabled = true;
    const token = renderEpoch;
    try {
      // Unlock the same audio context used in the cockpit before the headset prompt.
      gestureAudio = new GameAudio(0);
      gestureAudio.unlock();
      xrSession = await requestRaceXR();
      if (token !== renderEpoch || !vrButton.isConnected ||
          (dialog.contains(vrButton) && !dialog.open)) {
        gestureAudio.dispose();
        await xrSession.end();
        return;
      }
    } catch (error) {
      gestureAudio?.dispose();
      const inline = dialog.open && dialog.contains(vrButton)
        ? dialog.querySelector<HTMLElement>('[data-vr-error]') : null;
      if (inline) inline.textContent = xrErrorText(error);
      else notice(xrErrorText(error));
      return;
    } finally {
      vrButton.disabled = false;
    }
  }
  await launch('single', {
    settings: {
      ...settings,
      ...gameOptions,
      format: 'single',
      shuffle: false,
      mapId,
    },
    track: mapId === 'custom' ? entry.track : undefined,
    mapId,
    xrSession,
    gestureAudio,
  });
}
function home() {
  const english = platform.state.locale.startsWith('en');
  shell(
    'hub',
    `<button class="turn-hint" data-act="dismiss-turn" lang="${english ? 'en' : 'de'}">
      ${turnHint(platform.state.locale)} ${icon('close', 18)}
    </button>
    <section class="hero" aria-label="Strecke für den Schnellstart">
      <img class="hero-art" alt="">
      <div class="hero-body">
        <div class="hero-info" aria-live="polite" aria-atomic="true"></div>
        <div class="hero-buttons" lang="${english ? 'en' : 'de'}">
          ${vrEntry()}
          ${btn('quick', icon('play', 16) + (english ? 'Play' : 'Rennen fahren'), 'primary')}
          ${btn('quick-build', icon('stack', 19) + (english ? 'Build a track' : 'Strecke bauen'))}
          ${btn('start', icon('people', 19) + (english ? 'Create lobby' : 'Lobby erstellen'))}
        </div>
      </div>
      <div class="hero-loc">
        <button data-act="prev" aria-label="Vorherige Strecke" class="angle">${icon('left')}</button>
        <b></b>
        <button data-act="next" aria-label="Nächste Strecke" class="angle">${icon('right')}</button>
      </div>
    </section>
    <section aria-labelledby="modes-title">
      <div class="strip-title"><h2 id="modes-title">Spielmodi</h2></div>
      <div class="mode-grid">
        ${modes.map(([id, title, text, i, color]) => `
          <button class="mode-card" style="--accent:${color}" data-act="mode-${id}">
            <span class="mode-head">
              <span class="mode-symbol">${icon(i, 26)}</span>${icon('right', 18)}
            </span>
            <b class="mode-title">${title}</b>
            <small>${text}</small>
          </button>`).join('')}
      </div>
    </section>
    <section aria-labelledby="courses-title">
      <div class="strip-title"><h2 id="courses-title">Strecken</h2>
        ${btn('library', 'Zur Bibliothek ' + icon('arrow', 18), 'linkbtn')}
      </div>
      <div class="track-grid" data-series-grid>
        ${COURSES.map((v, i) => trackCard(courseEntry(v), i)).join('')}
        ${btn('build', icon('plus', 26) + 'Strecke bauen', 'build-track')}
      </div>
    </section>`,
  );
  // Leave the navigation, focused controls and track library in place when cycling.
  function showCourse(index: number) {
    courseIndex = (index + COURSES.length) % COURSES.length;
    const c = chosen();
    const number = (n: number) => String(n).padStart(2, '0');
    app.querySelector<HTMLImageElement>('.hero-art')!.src = courseArt(c.id, c.theme);
    app.querySelector('.hero-loc b')!.innerHTML =
      `${number(courseIndex + 1)} <span>/ ${number(COURSES.length)}</span>`;
    app.querySelector('.hero-info')!.innerHTML = `
      <div class="eyebrow">
        ${c.isNew ? '<span class="badge">Neu</span>' : ''}
        ${icon('pin', 16)}${esc(world(c.theme).name)}
      </div>
      <h2>${esc(c.name.toUpperCase())}</h2>
      <div class="hero-stats">
        <span>${icon('road', 18)}${km(c.length)}</span>
        ${difficulty(c.difficulty)}
        <span>${icon('flag', 18)}Punkt zu Punkt</span>
      </div>`;
  }
  showCourse(courseIndex);
  act('prev', () => showCourse(courseIndex - 1));
  act('next', () => showCourse(courseIndex + 1));
  act('dismiss-turn', (event) => (event!.currentTarget as HTMLElement).remove());
  act('quick', () => directRace(courseEntry(chosen())));
  act('quick-build', editorOptions);
  act('vr-drive', (e) => directRace(courseEntry(chosen()), e!.currentTarget as HTMLButtonElement), app);
  act('start', () => onlineForm(true, '', courseEntry(chosen())));
  act('library', () => library());
  act('build', editorOptions);
  act('mode-online', () => onlineForm());
  act('mode-single', soloOptions);
  act('mode-time', () => library('time'));
  act('mode-editor', editorOptions);
  app.querySelectorAll<HTMLElement>('[data-track]').forEach((el) => {
    el.onclick = () => trackDetails(courseEntry(COURSES[+el.dataset.track!]));
  });
}

async function welcomeDriver(invite: string | null) {
  // Older profiles already carry the name the driver chose. Keep their guest identity.
  const existing = typeof profile.name === 'string' ? profile.name.trim() : '';
  if (existing && existing.length <= 24 && (profile.nameConfirmed || existing !== 'Gastfahrer')) return;

  // Enhance the initial HTML in place. Returning drivers skip the welcome image.
  app.querySelector<HTMLImageElement>('.welcome-art')!.src = cover('coast');
  if (document.fullscreenEnabled)
    app.querySelector('header')!.insertAdjacentHTML('beforeend', fullButton);
  app.querySelector('.welcome-location')!.insertAdjacentHTML('beforeend', outline('palm-sprint'));
  app.querySelector('.name-field')!.insertAdjacentHTML('afterbegin', icon('user', 21));
  const submit = app.querySelector<HTMLButtonElement>('#welcome-profile button')!;
  if (invite) submit.textContent = 'Weiter zur Lobby';
  submit.insertAdjacentHTML('beforeend', icon('arrow', 21));
  submit.disabled = false;
  act('full', fullscreen);
  act('imprint', showImprint);
  const name = app.querySelector<HTMLInputElement>('#welcome-name')!;
  name.disabled = false;
  act('home', (event) => {
    event!.preventDefault();
    name.focus();
  });
  // The platform name is only a suggestion. Confirm it before using it publicly.
  name.value = platform.state.account?.name || '';
  if (matchMedia('(pointer: fine)').matches) name.focus({ preventScroll: true });
  const counter = app.querySelector<HTMLElement>('[data-count]')!;
  const count = () => { counter.textContent = name.value.length + ' / ' + name.maxLength; };
  count();
  name.oninput = count;
  await new Promise<void>((resolve) => {
    app.querySelector('form')!.onsubmit = (event) => {
      event.preventDefault();
      profile.name = name.value.trim();
      profile.nameConfirmed = true;
      saveProfile();
      resolve();
    };
  });
}

function editProfile() {
  modal(
    'Fahrerprofil',
    (driver.warning ? '<p role="status">' + esc(driver.warning) + '</p>' : '') +
    (platform.state.account ? '<p>CrazyGames · ' + esc(platform.state.account.name) + '</p>' : '') +
    '<label class="field">Öffentlicher Fahrername<input id="pname" maxlength="24" value="' +
      esc(profile.name) +
      '"></label><label class="field">Fahrzeug<select id="pmodel">' +
      Object.entries(models)
        .map(
          ([id, label]) =>
            '<option value="' +
            id +
            '" ' +
            (profile.car === id ? 'selected' : '') +
            '>' +
            label +
            '</option>',
        )
        .join('') +
      '</select></label><label class="field">Lackierung<input id="pcolor" type="color" value="' +
      esc(profile.color) +
      '"></label>' +
      btn('save', 'Speichern', 'primary'),
  );
  act(
    'save',
    async () => {
      const next = {
        name:
          dialog.querySelector<HTMLInputElement>('#pname')!.value.trim() ||
          'Gastfahrer',
        car: dialog.querySelector<HTMLSelectElement>('#pmodel')!.value,
        color: dialog.querySelector<HTMLInputElement>('#pcolor')!.value,
      };
      if (room && scene === 'lobby') {
        const owner = driver;
        const r = await room.command({ kind: 'profile', ...next });
        if (driver !== owner) return;
        if (!r.ok) {
          notice(r.error);
          return;
        }
      }
      Object.assign(profile, next, { nameConfirmed: true });
      saveProfile();
      closeDialog();
      if (scene === 'hub') home();
      else if (scene === 'garage') showGarage();
      else if (scene === 'tracks') library();
      else if (scene === 'rankings') rankings();
      else if (scene === 'lobby') lobby();
    },
    dialog,
  );
}
function localEntry() {
  return listTracks().find((e) => e.id === selectedCustom);
}
function communityGroup(selected?: { id: number, name: string }) {
  return '<optgroup data-community-options label="Community · meiste Likes zuerst">' +
    (selected ? '<option selected value="community-' + esc(selected.id) + '">' + esc(selected.name) + '</option>' : '') +
    '</optgroup>';
}
const communityPager = '<div class="community-pager" data-community-pages></div>';
function raceFields(s: any, dis = false, currentTrack?: any, communityId?: number) {
  const saved = listTracks().filter((x) => validateTrack(x.track).ok);
  const d = dis ? ' disabled' : '';
  const publication = s.mapId === 'custom' && !currentTrack && selectedCustom?.id ? selectedCustom : undefined;
  let selected = s.mapId;
  if (selected === 'custom')
    selected = currentTrack
      ? 'shared'
      : publication ? 'community-' + publication.id : localEntry()
        ? 'local-' + selectedCustom
        : COURSES[0].id;
  const opt = (v: string, t: string, sel: string) =>
    '<option value="' +
    esc(v) +
    '" ' +
    (v === sel ? 'selected' : '') +
    '>' +
    esc(t) +
    '</option>';
  return (
    '<label class="field">Rennformat<select data-rule="format"' +
    d +
    '>' +
    Object.entries(formats)
      .map(([k, t]) => opt(k, t, s.format))
      .join('') +
    '</select><small data-format-note>' +
    esc(formatNotes[s.format]) +
    '</small></label><label class="field">Strecke<select data-course' +
    d +
    '>' +
    COURSES.map((c) => opt(c.id, c.name + ' · ' + km(c.length), selected)).join(
      '',
    ) +
    (s.mapId === 'custom' && currentTrack
      ? opt('shared', currentTrack.name + (communityId ? ' · Community' : ' · Eigene Strecke'), selected)
      : '') +
    (saved.length
      ? '<optgroup label="Deine Strecken">' +
        saved.map((e) => opt('local-' + e.id, e.name, selected)).join('') +
        '</optgroup>'
      : '') +
    (dis ? '' : communityGroup(publication)) + '</select></label>' + (dis ? '' : communityPager) +
    '<label class="check"><input data-rule="shuffle" type="checkbox" ' +
    (s.shuffle ? 'checked' : '') +
    d +
    '> Strecken zufällig auswählen</label><label class="field">Rennzeitlimit (Sekunden)<input data-rule="raceTime" type="number" min="5" max="1200" value="' +
    s.raceTime +
    '"' +
    d +
    '></label><label class="check"><input data-rule="collisions" type="checkbox" ' +
    (s.collisions ? 'checked' : '') +
    d +
    '> Fahrzeugkollisionen</label>'
  );
}
function wireRaceFields(area: ParentNode) {
  const pages = area.querySelector('[data-community-pages]');
  if (pages) mountCommunitySelect(area.querySelector('[data-course]'), pages);
  const sel = area.querySelector<HTMLSelectElement>('[data-rule=format]');
  if (sel)
    sel.onchange = () => {
      area.querySelector('[data-format-note]')!.textContent =
        formatNotes[sel.value];
    };
}
async function choices(area: ParentNode, online = false) {
  const out: Record<string, any> = {};
  area.querySelectorAll<HTMLInputElement>('[data-rule]').forEach((e) => {
    if (!e.reportValidity()) throw Error('Renneinstellungen prüfen.');
    out[e.dataset.rule!] =
      e.type === 'checkbox'
        ? e.checked
        : e.type === 'number'
          ? Number(e.value)
          : e.value;
  });
  const key = area.querySelector<HTMLSelectElement>('[data-course]')!.value;
  if (key === 'shared')
    return { settings: { ...out, mapId: 'custom' } };
  if (key.startsWith('community-')) {
    const communityId = Number(key.slice(10));
    if (online) return { settings: { ...out, mapId: 'custom' }, communityId };
    const { track, community } = await communityEntry(communityId);
    selectedCustom = { id: community.id, name: track.name };
    store('selected-course-2', selectedCustom);
    return { settings: { ...out, mapId: 'custom' }, track };
  }
  if (key.startsWith('local-')) {
    const entry = listTracks().find((e) => e.id === key.slice(6));
    if (!entry) throw Error('Eigene Strecke nicht gefunden.');
    if (!online) {
      selectedCustom = entry.id;
      store('selected-course-2', selectedCustom);
    }
    return { settings: { ...out, mapId: 'custom' }, track: entry.track };
  }
  return { settings: { ...out, mapId: key }, track: undefined };
}
function soloOptions() {
  const round = seriesRound();
  modal(
    'Singleplayer',
    raceFields(gameOptions) +
      '<div class="form-actions">' +
      btn('solo-go', icon('play', 15) + ' Rennen starten', 'primary') +
      (hasResume() ? btn('resume', 'Serie fortsetzen') :
        round ? btn('series', 'Serie ab Runde ' + round + ' fortsetzen') : '') +
      '</div>',
  );
  wireRaceFields(dialog);
  act(
    'solo-go',
    async (event) => {
      const button = event!.currentTarget as HTMLButtonElement;
      button.disabled = true;
      let c;
      try { c = await choices(dialog); }
      finally { button.disabled = false; }
      if (!button.isConnected || !dialog.open) return;
      Object.assign(gameOptions, c.settings);
      store('race-series-2', gameOptions);
      launch('single', { track: c.track });
    },
    dialog,
  );
  act('resume', () => launch('single', { resume: true }), dialog);
  act('series', () => launch('single', { series: true }), dialog);
}
function editorOptions() {
  modal(
    'Streckeneditor',
    backgroundChoices(chosen().theme, 'Umgebung für die neue Strecke') + '<div class="form-actions">' +
      btn('empty', 'Leeres Baufeld', 'primary') +
      btn('examples', 'Vorlage wählen') +
      (readDraft() ? btn('draft', 'Entwurf fortsetzen') : '') +
      '</div>',
  );
  act(
    'empty',
    () =>
      launch('editor', {
        track: {
          schema: 1,
          name: 'Neue Strecke',
          theme: dialog.querySelector<HTMLInputElement>('[name=background]:checked')!.value,
          tiles: [],
        },
      }),
    dialog,
  );
  act(
    'examples',
    () => {
      closeDialog();
      library('editor');
    },
    dialog,
  );
  act('draft', () => launch('editor', { resume: true }), dialog);
}
function onlineForm(createOnly = false, prefill = '', entry?: any, collisions?: boolean) {
  modal(
    createOnly ? 'Lobby erstellen' : 'Multiplayer',
    `<label class="field">Fahrername<input id="netname" maxlength="24" value="${esc(profile.name)}"></label>
      ${createOnly ? '' : `
        <div class="room-action">
          <label class="field">Raumcode
            <input id="code" maxlength="8" autocapitalize="characters" placeholder="Code eingeben" value="${esc(prefill)}">
          </label>
          ${btn('join', 'Beitreten', prefill ? 'primary' : 'secondary')}
        </div>`}
      <div class="room-action">
        <label class="field">Sichtbarkeit der neuen Lobby
          <select id="room-visibility">
            <option value="private">Privat · mit Raumcode</option>
            <option value="public">Öffentlich · in der Lobbyliste</option>
          </select>
        </label>
        ${btn('create', 'Lobby erstellen', prefill ? 'secondary' : 'primary')}
      </div>
      <p id="netmsg" class="muted" role="status"></p>
      ${createOnly ? '' : `
        <section class="public-rooms">
          <div class="strip-title">
            <h3>Öffentliche Lobbys</h3>
            ${btn('reload-rooms', icon('refresh', 16) + ' Aktualisieren', 'linkbtn')}
          </div>
          <div data-rooms aria-live="polite"></div>
        </section>`}`,
  );
  let joining = false;
  const join = async (code = '') => {
    if (joining) return;
    joining = true;
    profile.name =
      dialog.querySelector<HTMLInputElement>('#netname')!.value.trim() ||
      'Gastfahrer';
    profile.nameConfirmed = true;
    saveProfile();
    dialog
      .querySelectorAll<HTMLButtonElement>('.room-action button')
      .forEach((e) => (e.disabled = true));
    dialog.querySelector('#netmsg')!.textContent =
      'Verbindung wird aufgebaut …';
    try {
      const listed = dialog.querySelector<HTMLSelectElement>('#room-visibility')!.value === 'public';
      await openRoom(code, entry, collisions, listed);
    } catch (e) {
      joining = false;
      const msg = dialog.querySelector('#netmsg');
      if (msg) msg.textContent = e.message;
      dialog
        .querySelectorAll<HTMLButtonElement>('.room-action button')
        .forEach((b) => (b.disabled = false));
    }
  };
  act('create', () => join(), dialog);
  const rooms = dialog.querySelector<HTMLElement>('[data-rooms]');
  if (rooms) {
    const refresh = async () => {
      const reload = dialog.querySelector<HTMLButtonElement>('[data-act=reload-rooms]')!;
      reload.disabled = true;
      rooms.textContent = 'Lobbys werden geladen …';
      try {
        const result = await fetchPublicRooms();
        rooms.innerHTML = result.rooms.map((r) =>
          '<button class="public-room" type="button" data-room="' + esc(r.code) + '"><img alt="" src="' +
          cover(r.theme) + '"><span><b>' +
          esc(r.track) + '</b><small>Host · ' + esc(r.host) + '</small></span><span>' +
          esc(r.drivers) + ' / 8 ' + icon('right', 15) + '</span></button>').join('') ||
          'Zurzeit wartet keine öffentliche Lobby auf Fahrer.';
      } catch {
        rooms.textContent = 'Die Lobbyliste ist gerade nicht erreichbar.';
      } finally { reload.disabled = false; }
    };
    rooms.onclick = (event) => {
      const row = (event.target as Element).closest<HTMLElement>('[data-room]');
      if (row) void join(row.dataset.room);
    };
    act('reload-rooms', refresh, dialog);
    void refresh();
  }
  const code = dialog.querySelector<HTMLInputElement>('#code');
  if (code) {
    const enter = () => {
      if (code.value.trim()) return join(code.value.trim());
      dialog.querySelector('#netmsg')!.textContent = 'Gib den Raumcode deiner Freunde ein.';
      code.focus();
    };
    act('join', enter, dialog);
    code.onkeydown = (event) => {
      if (event.key === 'Enter') void enter();
    };
  }
}
async function openRoom(code: string, entry?: any, collisions?: boolean, listed = false) {
  const explicitCourse = !!entry;
  if (!code && !entry && gameOptions.mapId === 'custom')
    entry = selectedCustom?.id ? { community: selectedCustom } : localEntry();
  const owner = driver;
  const net = await connectRoom({
    ...profile,
    code,
    listed,
    settings: {
      ...gameOptions,
      ...(explicitCourse ? { shuffle: false } : {}),
      ...(collisions === undefined ? {} : { collisions }),
      mapId: entry ? entry.mapId || 'custom' : gameOptions.mapId === 'custom' ? COURSES[0].id : gameOptions.mapId,
      online: true,
    },
    track: entry && !entry.mapId && !entry.community ? entry.track : undefined,
    communityId: entry?.community?.id,
    onError: notice,
    onReaction: (m: any) => {
      if (scene === 'lobby' && !platform.state.disableChat) notice((m.name || 'Lobby') + ' · ' + m.text);
    },
  });
  if (owner !== driver) return net.leave();
  room = net;
  updateRoomUrl(net.code);
  closeDialog();
  lobby();
}
function lobby() {
  const net = room;
  if (!net) return;
  if (net.state.phase !== 'lobby') {
    launch('online', { net });
    return;
  }
  const g = net.state,
    host = g.hostId === net.id;
  const w = world(g.track.theme);
  const wishes = new Map<string, { name: string, count: number }>();
  for (const p of g.players) {
    if (!p.connected || !p.suggestion) continue;
    const { key, name } = p.suggestion;
    const wish = wishes.get(key) ?? { name, count: 0 };
    wish.count++;
    wishes.set(key, wish);
  }
  const preferred = g.players.find(p => p.id === net.id)?.suggestion;
  const publicChoice = !host && net.listed
    ? '<label class="field">Dein Streckenwunsch<select data-suggest><option value="">Kein Wunsch</option>' +
      COURSES.map(c => '<option value="' + c.id + '"' + (preferred?.key === c.id ? ' selected' : '') + '>' +
        esc(c.name) + '</option>').join('') +
      communityGroup(preferred?.key.startsWith('community-')
        ? { id: Number(preferred.key.slice(10)), name: preferred.name } : undefined) +
      '</select></label><div class="community-pager" data-wish-pages></div>' : '';
  shell(
    'lobby',
    '<div class="page-head"><h1 class="page-title">' + (net.listed ? 'Öffentliche Lobby' : 'Private Lobby') + '</h1>' +
      btn('exitroom', 'Lobby verlassen') +
      '</div><div class="layout2"><section class="panel"><div class="lobby-course"><img class="lobby-img" src="' +
      courseArt(g.settings.mapId, w.id) +
      '" alt=""><div><small>Gewählte Strecke · ' + esc(w.name) + '</small><b>' + esc(g.track.name) +
      '</b></div></div><div class="page-head"><div><span class="micro">Raumcode</span><div class="room-code">' +
      esc(net.code) +
      '</div></div>' +
      btn('invite', icon('copy', 16) + ' Einladung kopieren') +
      '</div><h3>Fahrerfeld · ' +
      g.players.length +
      ' / 8</h3>' +
      g.players
        .map(
          (p) =>
            '<div class="person"><div><b>' +
            esc(p.name) +
            '</b> <small>' +
            esc(models[p.car] || p.car) +
            ' · ' +
            (p.id === g.hostId ? 'Host' : 'Gast') +
            '</small></div><small>' +
            (p.connected ? (p.ready ? '✓ Bereit' : 'Verbunden') : 'Getrennt') +
            (' · <span data-ping="' +
              esc(p.id) +
              '">' +
              (p.id === net.id ? net.rtt : (p.ping ?? '…')) +
              '</span> ms') +
            '</small></div>',
        )
        .join('') +
      '<div class="form-actions">' +
      (host
        ? btn('startmatch', icon('play', 14) + ' Partie starten', 'primary')
        : btn('ready', 'Bereit', 'primary')) +
      btn('react', 'Viel Glück!') +
      btn('archive', 'Mein Rennarchiv') +
      '</div><small class="muted">' +
      (g.players.length < 2
        ? 'Zum Start sind zwei verbundene Fahrer nötig.'
        : '') +
      '</small></section><section class="panel"><h3>Partieeinstellungen</h3>' +
      raceFields(g.settings, !host, g.track, g.communityId) +
      (host ? btn('apply', 'Einstellungen übernehmen') : '') +
      (net.listed && (!host || wishes.size) ? '<section class="room-wishes"><h3>Streckenwünsche</h3>' + publicChoice +
        Array.from(wishes).sort((a,b) => b[1].count - a[1].count).map(([key, wish]) =>
          '<div class="person"><span><b>' + esc(wish.name) + '</b><small> · ' + wish.count +
          (wish.count === 1 ? ' Stimme' : ' Stimmen') + '</small></span>' +
          (host ? btn('choose-' + key, 'Übernehmen') : '') + '</div>').join('') + '</section>' : '') +
      '</section></div>',
    'sub-page',
  );
  wireRaceFields(app);
  const command = async (a: any) => {
    const r = await net.command(a);
    if (!r.ok) notice(r.error);
  };
  const suggest = app.querySelector<HTMLSelectElement>('[data-suggest]');
  if (suggest) {
    mountCommunitySelect(suggest, app.querySelector('[data-wish-pages]'));
    suggest.onchange = async () => {
      suggest.disabled = true;
      const result = await net.command({ kind: 'suggest', course: suggest.value });
      if (!result.ok) {
        suggest.value = preferred?.key ?? '';
        notice(result.error);
      }
      suggest.disabled = false;
    };
  }
  if (host) for (const key of wishes.keys()) act('choose-' + key, () => {
    const published = key.startsWith('community-');
    return command({ kind: 'settings', settings: { mapId: published ? 'custom' : key, shuffle: false },
      ...(published && { communityId: Number(key.slice(10)) }) });
  });
  act('archive', () => net.archive());
  act('startmatch', async () => {
    const applied = await net.command({
      kind: 'settings',
      ...await choices(app, true),
    });
    if (applied.ok) await command({ kind: 'start' });
    else notice(applied.error);
  });
  act('ready', () => command({ kind: 'ready' }));
  act('react', () => !platform.state.disableChat && net.reaction('Viel Glück!'));
  act('apply', async () => command({ kind: 'settings', ...await choices(app, true) }));
  act('exitroom', () => {
    leaveRoom();
    home();
  });
  act('invite', async () => {
    // Keep unrelated parameters and fragments private to the current player.
    const invite = new URL(location.pathname, location.origin);
    invite.searchParams.set('room', net.code);
    try {
      await navigator.clipboard.writeText(invite.href);
      notice('Einladungslink kopiert.');
    } catch {
      modal(
        'Einladungslink',
        '<label class="field">Link kopieren<input readonly value="' +
          esc(invite.href) +
          '"></label>',
      );
    }
  });
  roomOff = net.subscribe({
    onPing: (pings: any) => {
      for (const el of app.querySelectorAll<HTMLElement>('[data-ping]'))
        el.textContent = String(pings[el.dataset.ping!] ?? '…');
    },
    onArchive: (a: any) => {
      modal(
        'Mein Rennarchiv',
        '<h3>Gefahrene Strecken</h3><p class="muted">Eine Strecke auswählen, um eine Kopie lokal zu speichern.</p><div class="archive-list">' +
          (a.tracks
            .map((t: any, i: number) =>
              btn('arch-' + i, esc(t.name) + ' ' + icon('copy', 15)),
            )
            .join('') || '<p>Noch keine Strecke.</p>') +
          '</div><h3>Meine Rennergebnisse</h3>' +
          a.results
            .slice(0, 12)
            .map(
              (r: any) =>
                '<div class="person">Runde ' +
                esc(r.round) +
                '<small>' +
                esc(
                  r.summary.result?.time != null
                    ? Number(r.summary.result.time).toFixed(2) + ' s'
                    : 'DNF',
                ) +
                ' · ' +
                esc(r.summary.points) +
                ' Gesamtpunkte</small></div>',
            )
            .join(''),
      );
      a.tracks.forEach((t: any, i: number) =>
        act('arch-' + i, () => net.loadTrack(t.version), dialog),
      );
    },
    onTrack: (t: any) => {
      if (!t) return;
      const v = validateTrack(t);
      if (v.ok) {
        if (saveTrack(t).saved) notice('Strecke in deiner Bibliothek gespeichert.');
        else notice('Strecke nur für diese Sitzung verfügbar. Bitte als JSON sichern.');
      } else notice(v.error);
    },
    onState: (next: any) => {
      if (scene !== 'lobby') return;
      const preserve =
        host &&
        next.phase === 'lobby' &&
        next.hostId === net.id &&
        g.revision === next.revision;
      const fields = preserve
        ? Array.from(
            app.querySelectorAll<HTMLInputElement>('[data-rule],[data-course]'),
          ).map((e) => ({
            key: e.hasAttribute('data-course')
              ? '[data-course]'
              : '[data-rule=' + e.dataset.rule + ']',
            value: e.value,
            checked: e.checked,
            option: e instanceof HTMLSelectElement && e.value.startsWith('community-')
              ? e.selectedOptions[0].cloneNode(true) : null,
          }))
        : [];
      lobby();
      for (const v of fields) {
        const el = app.querySelector<HTMLInputElement>(v.key);
        if (el) {
          if (v.option) el.querySelector('[data-community-options]')?.append(v.option);
          el.value = v.value;
          el.checked = v.checked;
        }
      }
      if (fields.length)
        app
          .querySelector('[data-rule=format]')
          ?.dispatchEvent(new Event('change'));
    },
    onStatus: (s: string) =>
      notice(
        s === 'connected' ? 'Verbunden' : 'Verbindung wird wiederhergestellt …',
      ),
  });
}
function library(intent = 'browse') {
  const saved = listTracks();
  const entries = [...COURSES.map(courseEntry), ...saved];
  shell(
    'tracks',
    '<div class="page-head"><h1 class="page-title">' +
      (intent === 'time'
        ? 'Zeitfahren'
        : intent === 'editor'
          ? 'Vorlage wählen'
          : 'Streckenbibliothek') +
      '</h1>' +
      btn('import', icon('upload', 17) + ' JSON importieren') +
      '</div><input type="file" accept="application/json,.json" hidden id="file">' +
      (intent === 'time' ? '<p class="muted">Wähle eine Strecke, um das Zeitfahren zu starten.</p>' :
        intent === 'editor' ? '<p class="muted">Wähle eine Strecke als Vorlage für den Editor.</p>' : '') +
      '<section aria-labelledby="community-heading"><div class="strip-title"><h2 id="community-heading">Community-Strecken</h2>' +
      '<small>Meiste Likes zuerst</small></div><div class="track-grid" data-community-grid></div>' +
      communityPager + '</section><div class="strip-title"><h2>Serienstrecken</h2></div><div class="track-grid" data-series-grid>' +
      entries.slice(0, COURSES.length).map(trackCard).join('') +
      '</div><div class="strip-title"><h2>Eigene Strecken</h2>' +
      btn('new', icon('plus', 18) + ' Strecke bauen', 'linkbtn') +
      '</div>' +
      (saved.length
        ? '<div class="track-grid">' +
          saved.map((e, i) => trackCard(e, COURSES.length + i)).join('') +
          '</div>'
        : '<p class="muted">Im Editor gespeicherte Strecken findest du hier.</p>'),
    'sub-page',
  );
  const grid = app.querySelector<HTMLElement>('[data-community-grid]')!;
  function refreshCommunity() {
    if (!grid.isConnected) return;
    const controls = app.querySelector('[data-community-pages]')!;
    grid.replaceChildren();
    entries.length = COURSES.length + saved.length;
    mountCommunityPages(controls, (items) => {
      for (const community of items) {
        const entry = { community };
        const index = entries.push(entry) - 1;
        grid.insertAdjacentHTML('beforeend', trackCard(entry, index));
      }
    });
  }
  refreshCommunity();
  app.querySelector<HTMLElement>('.shell')!.onclick = async (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-track]');
    if (!button) return;
    let entry = entries[Number(button.dataset.track)];
    button.disabled = true;
    try {
      if (entry.community) entry = await communityEntry(entry.community.id);
      if (!button.isConnected) return;
      if (intent === 'browse') trackDetails(entry, refreshCommunity);
      else await launch(intent, { track: entry.track, trackId: entry.id, trackRevision: entry.revision ?? entry.updated, mapId: entry.mapId });
    } catch (error) { report(error); }
    finally { button.disabled = false; }
  };
  act('new', editorOptions);
  act('import', () => app.querySelector<HTMLInputElement>('#file')!.click());
  app.querySelector<HTMLInputElement>('#file')!.onchange = async (ev) => {
    try {
      const f = (ev.target as HTMLInputElement).files?.[0];
      if (!f) return;
      if (f.size > 512000) throw new Error('Datei zu gross.');
      const track = JSON.parse(await f.text()),
        r = validateTrack(track, { playable: false });
      if (!r.ok) throw new Error(r.error);
      if (!(ev.target as HTMLElement).isConnected) return;
      const saved = saveTrack(track).saved;
      library(intent);
      notice(saved ? 'Strecke importiert.' : 'Strecke nur für diese Sitzung importiert. JSON-Datei behalten.');
    } catch (e) {
      report(e);
    }
  };
}
function rankings(requested = selectedBoard || courseEntry(chosen()), mode = boardMode) {
  const entries: any[] = [
    ...COURSES.map(courseEntry),
    ...listTracks().filter((item) => validateTrack(item.track).ok),
  ];
  const layout = versionOf(requested.track);
  let index = -1;
  if (!requested.community) {
    index = entries.findIndex((entry) => versionOf(entry.track) === layout);
    if (index < 0) index = entries.push(requested) - 1;
  }
  selectedBoard = requested.community ? requested : entries[index];
  boardMode = mode;
  const options = entries.map((entry, i) =>
    '<option value="' + i + '"' + (i === index ? ' selected' : '') + '>' +
    esc(entry.track.name) + '</option>').join('');
  const checkpoints = selectedBoard.track.tiles.filter((tile) => tile.type === 'checkpoint').length;
  const asset = selectedBoard.mapId ? courseArt(selectedBoard.mapId, selectedBoard.track.theme) :
    safePreview(selectedBoard.preview) || cover(selectedBoard.track.theme);
  shell('rankings',
    '<section class="board-layout"><div class="board-course"><img alt="" src="' + asset + '">' +
    '<div class="board-course-info"><p class="board-kicker">' + icon('podium', 17) + ' Streckenrangliste</p>' +
    '<h1>' + esc(selectedBoard.track.name) + '</h1><p class="board-facts">' +
    '<span>' + icon('pin', 15) + esc(world(selectedBoard.track.theme).name) + '</span>' +
    (selectedBoard.spec ? '<span>' + icon('road', 16) + km(selectedBoard.spec.length) + '</span>' : '') +
    '<span>' + icon('flag', 15) + checkpoints + (checkpoints === 1 ? ' Checkpoint' : ' Checkpoints') + '</span></p></div>' +
    (selectedBoard.mapId ? outline(selectedBoard.mapId) : '') + '</div>' +
    '<div class="board-controls"><label class="field">Strecke<select id="ranking-course">' +
    options + communityGroup(selectedBoard.community) + '</select></label>' +
    '<label class="field">Wertung<select id="ranking-mode">' +
    '<option value="standard"' + (mode === 'standard' ? ' selected' : '') + '>Ohne Kontakt</option>' +
    '<option value="contact"' + (mode === 'contact' ? ' selected' : '') + '>Mit Kontakt</option>' +
    '</select></label>' + (mode === 'standard' ? btn('board-drive', icon('play', 15) + ' Zeit angreifen', 'primary') :
    btn('board-lobby', icon('people', 16) + ' Lobby erstellen')) +
    communityPager + '</div></section><section id="board-results" aria-live="polite" aria-busy="true">' +
    '<p class="muted">Zeiten werden geladen …</p></section>', 'sub-page leaderboard');
  const select = app.querySelector<HTMLSelectElement>('#ranking-course')!;
  mountCommunitySelect(select, app.querySelector('[data-community-pages]'));
  if (!selectedBoard.mapId) app.querySelector('.board-course')!.append(coursePreview(selectedBoard.track));
  select.onchange = async () => {
    const key = select.value;
    try {
      const entry = key.startsWith('community-') ? await communityEntry(key.slice(10)) : entries[Number(key)];
      if (select.isConnected && select.value === key) rankings(entry, mode);
    } catch (error) {
      if (select.isConnected && select.value === key) {
        select.value = selectedBoard.community ? 'community-' + selectedBoard.community.id : String(index);
        report(error);
      }
    }
  };
  app.querySelector<HTMLSelectElement>('#ranking-mode')!.onchange = (e) =>
    rankings(selectedBoard, (e.target as HTMLSelectElement).value);
  act('board-drive', () => launch('time', { track: selectedBoard.track, mapId: selectedBoard.mapId }));
  act('board-lobby', () => onlineForm(true, '', selectedBoard, true));
  const panel = app.querySelector<HTMLElement>('#board-results')!;
  const controller = boardRequest = new AbortController();
  const entry = selectedBoard;
  const { quality, weather, reducedMotion } = settings;
  mountLeaderboard(panel, {
    entry, mode, signal: controller.signal, graphics: { quality, weather, reducedMotion },
    onChallenge: (rival) => launch('time', { track: entry.track, mapId: entry.mapId, rival }),
  });
}

function trackDetails(entry: any, refreshCommunity?: () => void) {
  const t = entry.track;
  const rec = getRecord(t);
  const c = entry.spec;
  const checkpoints = t.tiles.filter(tile => tile.type === 'checkpoint').length;
  modal(
    t.name,
    '<div class="track-detail"><div class="detail-cover"><img class="cover" src="' +
      (c
        ? asset('previews/' + c.id + '.webp') + '?v=' + releaseVersion + '-worlds-2'
        : safePreview(entry.preview) || cover(t.theme)) +
      '" alt=""></div><div class="course-facts"><b>' +
      (c?.isNew ? 'Neu · ' : '') + world(t.theme).name +
      '</b>' +
      (c
        ? '<span>' +
          km(c.length) +
          '</span>' + difficulty(c.difficulty)
        : '<span>' + t.tiles.length + ' Teile</span><span>' + checkpoints +
          (checkpoints === 1 ? ' Checkpoint' : ' Checkpoints') + '</span>') +
      '</div>' +
      (c
        ? '<p class="course-description">' +
          esc(c.description) +
          '</p><div class="stage-briefing"><div class="brief-route">' +
          outline(c.id) +
          '</div><ol>' +
          getCourseSectors(c.id)
            .map(
              (v, i) =>
                '<li><span>' +
                String(i + 1).padStart(2, '0') +
                '</span><b>' +
                esc(v.name) +
                '</b><small>' +
                km(v.distance) +
                '</small></li>',
            )
            .join('') +
          '</ol></div>'
        : '') +
      (entry.community ? '<div class="community-rating"><span>Von ' + esc(entry.community.author) +
        '</span><div role="group" aria-label="Strecke bewerten" data-rating></div></div>' : '') +
      '<p class="record muted">' + icon('timer', 17) +
      (rec
        ? 'Persönliche Bestzeit · ' + Number(rec.time).toFixed(2) + ' s'
        : 'Noch keine persönliche Bestzeit.') +
      '</p><div class="form-actions">' +
      vrEntry() +
      btn('drive', icon('play', 15) + ' Rennen fahren', 'primary') +
      btn('host-here', icon('people', 16) + ' Lobby erstellen') +
      btn('timetrial', icon('timer', 16) + ' Zeitfahren') +
      btn('course-ranking', icon('podium', 16) + ' Rangliste') +
      btn('edit', icon('stack', 16) + ' Im Editor öffnen') +
      (entry.id ? btn('publish', icon('globe', 16) + ' Veröffentlichen') : '') +
      '</div></div><p data-vr-error data-track-status role="status"></p>',
  );
  if (!c && t.tiles.length) dialog.querySelector('.detail-cover')!.append(coursePreview(t));
  if (entry.community) mountRating(dialog.querySelector('[data-rating]'), entry.community, refreshCommunity);
  act('publish', async (event) => {
    const button = event!.currentTarget as HTMLButtonElement;
    const feedback = dialog.querySelector<HTMLElement>('[data-track-status]')!;
    const valid = validateTrack(t);
    if (!valid.ok) { feedback.textContent = valid.error; return; }
    button.disabled = true;
    feedback.textContent = 'Strecke wird veröffentlicht …';
    try {
      const community = await publishTrack(t, profile.name);
      feedback.textContent = 'Strecke veröffentlicht.';
      refreshCommunity?.();
      if (button.isConnected && dialog.open) trackDetails({ track: t, community }, refreshCommunity);
      notice('Strecke veröffentlicht.');
    } catch (error) { feedback.textContent = error.message; }
    finally { button.disabled = false; }
  }, dialog);
  const shot = dialog.querySelector<HTMLImageElement>('img.cover');
  if (shot && c)
    shot.onerror = () => {
      shot.onerror = null;
      shot.src = courseArt(c.id, c.theme);
    };
  act('drive', () => directRace(entry), dialog);
  act('course-ranking', () => { closeDialog(); rankings(entry); }, dialog);
  act('vr-drive', (e) => directRace(entry, e!.currentTarget as HTMLButtonElement), dialog);
  act(
    'host-here',
    () => {
      const checked = validateTrack(t);
      if (!checked.ok) {
        notice(checked.error);
        return;
      }
      onlineForm(true, '', entry);
    },
    dialog,
  );
  act(
    'timetrial',
    () => launch('time', { track: t, mapId: entry.mapId }),
    dialog,
  );
  act(
    'edit',
    () => launch('editor', { track: t, trackId: entry.id, trackRevision: entry.revision ?? entry.updated, mapId: entry.mapId }),
    dialog,
  );
}
async function showGarage() {
  const colours = [
    ['#ff683d', 'Koralle'], ['#ffc857', 'Goldgelb'], ['#79cdb6', 'Mint'],
    ['#76adf2', 'Hellblau'], ['#c985dd', 'Flieder'], ['#e8e6d8', 'Elfenbein'],
    ['#454952', 'Graphit'],
  ];
  shell(
    'garage',
    '<div class="page-head"><h1 class="page-title">Garage</h1></div><div class="layout2"><section class="panel">' +
      '<div class="garage-view"></div><div class="garage-tools" hidden>' +
      '<button type="button" class="secondary" data-act="cockpit" aria-pressed="false">' + icon('wheel') + ' Cockpitansicht</button>' +
      '<span class="muted" id="garage-hint">Zum Drehen ziehen oder Pfeiltasten nutzen.</span></div></section>' +
      '<section class="panel"><h3 id="garage-model">Fahrzeug</h3><div class="choice-row" role="group" aria-labelledby="garage-model">' +
      Object.entries(models).map(([id, name]) =>
        '<button type="button" class="button" data-act="car-' + id + '" aria-pressed="' +
        (profile.car === id) + '">' + name + '</button>',
      ).join('') +
      '</div><h3 id="garage-paint">Lackierung</h3><div class="swatches" role="group" aria-labelledby="garage-paint">' +
      colours.map(([colour, name], i) =>
        '<button type="button" data-act="paint-' + i + '" style="--swatch:' + colour +
        '" aria-label="' + name + '" title="' + name + '" aria-pressed="' + (profile.color === colour) + '"></button>',
      ).join('') +
      '</div><p class="muted">Alle Modelle fahren gleich schnell. Deine Auswahl wird automatisch gespeichert.</p></section></div>',
    'sub-page',
  );
  const container = app.querySelector<HTMLElement>('.garage-view')!;
  const cockpitButton = app.querySelector<HTMLButtonElement>('[data-act="cockpit"]')!;
  let cockpit = false;
  function updateSelection() {
    saveProfile();
    garage?.setGarage(profile.car, profile.color, cockpit);
    for (const b of app.querySelectorAll<HTMLElement>('[data-act^="car-"]'))
      b.setAttribute('aria-pressed', String(b.dataset.act === 'car-' + profile.car));
    colours.forEach(([colour], i) => {
      app.querySelector('[data-act="paint-' + i + '"]')!.setAttribute('aria-pressed', String(profile.color === colour));
    });
  }
  for (const key of Object.keys(models))
    act('car-' + key, () => {
      profile.car = key;
      updateSelection();
    });
  colours.forEach(([colour], i) =>
    act('paint-' + i, () => {
      profile.color = colour;
      updateSelection();
    }),
  );
  const token = renderEpoch;
  try {
    const { WorldView } = await loadRenderer();
    if (token !== renderEpoch) return;
    garage = new WorldView(container, { theme: 'coast', quality: settings.quality });
    garage.setGarage(profile.car, profile.color, cockpit);
  } catch (error) {
    if (token === renderEpoch) {
      garage?.dispose();
      garage = null;
      if (error instanceof GameLoadError) container.innerHTML = loadErrorMarkup();
      else container.textContent = 'Die 3D-Vorschau ist nicht verfügbar. ' + error.message;
    }
    return;
  }
  app.querySelector<HTMLElement>('.garage-tools')!.hidden = false;
  container.tabIndex = 0;
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Fahrzeugvorschau');
  container.setAttribute('aria-describedby', 'garage-hint');
  cockpitButton.onclick = () => {
    cockpit = !cockpit;
    cockpitButton.setAttribute('aria-pressed', String(cockpit));
    garage.setGarage(profile.car, profile.color, cockpit);
  };
  container.onkeydown = (event) => {
    const steps = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    garage.orbit(...step);
  };
  let last = performance.now(),
    px = 0,
    py = 0,
    drag = false;
  container.onpointerdown = (e) => {
    drag = true;
    px = e.clientX;
    py = e.clientY;
    container.setPointerCapture(e.pointerId);
  };
  container.onpointermove = (e) => {
    if (drag) {
      garage.orbit(e.clientX - px, e.clientY - py);
      px = e.clientX;
      py = e.clientY;
    }
  };
  container.onpointerup = container.onpointercancel = () => (drag = false);
  const draw = (t: number) => {
    if (token !== renderEpoch) return;
    const dt = Math.min(0.1, (t - last) / 1000);
    garage.draw(dt, t / 1000);
    last = t;
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}
function preferences() {
  return new Promise((resolve) => {
    const s = { ...settings, bindings: { ...settings.bindings } };
    const select = (key: string, title: string, choices: Record<string, string>) =>
      '<label class="field">' + title + '<select data-pref="' + key + '">' +
      Object.entries(choices).map(([value, label]) =>
        '<option value="' + value + '"' + (s[key] === value ? ' selected' : '') + '>' + label + '</option>',
      ).join('') + '</select></label>';
    const qualityNotes = {
      auto: 'Passt Auflösung und Details an die Bildrate an.',
      low: 'Weniger Regentropfen und eine kleinere Auflösung. Spart Rechenleistung durch einfachere Schatten.',
      medium: 'Dynamische Schatten und mehr Regentropfen.',
      high: 'Feine Schatten und Spiegelungen von Autos und Umgebung auf nassem Asphalt.',
    };
    const ck = (k: string, t: string) =>
      '<label class="check"><input data-pref="' +
      k +
      '" type="checkbox" ' +
      (s[k] ? 'checked' : '') +
      '> ' +
      t +
      '</label>';
    const range = (k: string, t: string, min: number, max: number) =>
      '<label class="field"><span class="range-label">' +
      t + '<span data-percent></span></span>' +
      '<input data-pref="' +
      k +
      '" type="range" value="' +
      s[k] +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step=".05"></label>';
    modal(
      'Einstellungen',
      '<h3>Bild &amp; Ton</h3><div class="fields graphics-prefs">' +
        select('quality', 'Grafikqualität', {
          auto: 'Automatisch', low: 'Niedrig', medium: 'Mittel', high: 'Hoch',
        }) +
        select('weather', 'Wetter', {
          dynamic: 'Wechselhaft', clear: 'Klar', overcast: 'Bewölkt', rain: 'Regen', fog: 'Nebel',
        }) +
        '</div><div class="graphics-note muted"><span aria-live="polite" data-quality-note></span> ' +
        'Das Wetter ändert nur Bild und Ton. Die Bodenhaftung bleibt gleich.</div>' +
        range('volume', 'Lautstärke', 0, 1) +
        ck('reducedMotion', 'Reduzierte Kamerabewegung') +
        ck('cameraShake', 'Kameraerschütterungen') +
        ck('showGhost', 'Eigene Bestfahrt als Ghost anzeigen') +
        '<details class="vr-prefs"' + (vrAvailable ? ' open' : '') + '><summary>' +
        icon('headset', 21) + ' VR-Cockpit</summary><p>' +
        (!window.isSecureContext ? 'Öffne deine Spiel-Domain auf der Quest 3 über HTTPS. ' : '') +
        '<strong>Handtracking.</strong> Lege die Controller ab. Halte beide Hände locker vor dem Oberkörper wie am Lenkrad, Daumen und Zeigefinger zunächst auseinander. Drehe zum Lenken beide Hände. Berühre rechts mit dem Daumen den Zeigefinger für Gas, links für die Bremse. Links Daumen und Mittelfinger kurz zusammenhalten öffnet das Menü.</p>' +
        '<p><strong>Touch-Plus-Controller.</strong> Lenke mit dem linken Stick oder halte den linken Griff für das Zweihandlenkrad. Rechter Trigger gibt Gas, linker Trigger bremst. X zentriert den Sitz, B öffnet das Menü.</p>' +
        ck('xrComfort', 'Horizont im Cockpit stabilisieren') +
        ck('xrHaptics', 'Controller-Vibration') +
        select('xrQuality', 'VR-Auflösung ab dem nächsten VR-Start', {
          performance: 'Leistung', balanced: 'Ausgewogen', quality: 'Details',
        }) + '</details>' +
        '<h3>Fahrsteuerung</h3>' +
        ck('gasAuto', 'Automatisch Gas geben') +
        ck('controlsLeftHanded', 'Pedale auf der linken Seite') +
        range('sensitivity', 'Lenkempfindlichkeit', 0.3, 2) +
        range('controlSize', 'Grösse der Touchfelder', 0.7, 1.5) +
        '<h3>Tastenbelegung</h3><p class="muted">Wähle ein Feld und drücke die gewünschte Taste.</p><div class="fields">' +
        [
          ['gas', 'Gas', 'KeyW'],
          ['brake', 'Bremse', 'KeyS'],
          ['left', 'Links', 'KeyA'],
          ['right', 'Rechts', 'KeyD'],
          ['handbrake', 'Handbremse', 'Space'],
          ['respawn', 'Respawn', 'KeyR'],
          ['camera', 'Kamera', 'KeyC'],
        ]
          .map(
            ([k, t, def]) =>
              '<label class="field">' +
              t +
              '<input readonly data-bind="' +
              k +
              '" value="' +
              esc(s.bindings[k] || def) +
              '"></label>',
          )
          .join('') +
        '</div>' +
        '<div class="save-settings">' + btn('saveprefs', 'Speichern', 'primary') + '</div>',
      () => resolve(settings),
    );
    const quality = dialog.querySelector<HTMLSelectElement>('[data-pref=quality]')!;
    const note = dialog.querySelector<HTMLElement>('[data-quality-note]')!;
    const describeQuality = () => { note.textContent = qualityNotes[quality.value]; };
    quality.onchange = describeQuality;
    describeQuality();
    dialog.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach((input) => {
      const value = input.parentElement!.querySelector<HTMLElement>('[data-percent]')!;
      const update = () => { value.textContent = Math.round(input.valueAsNumber * 100) + ' %'; };
      input.oninput = update;
      update();
    });
    dialog.querySelectorAll<HTMLInputElement>('[data-bind]').forEach(
      (e) =>
        (e.onkeydown = (ev) => {
          if (ev.code === 'Tab' || ev.code === 'Escape') return;
          ev.preventDefault();
          s.bindings[e.dataset.bind!] = ev.code;
          e.value = ev.code;
        }),
    );
    act(
      'saveprefs',
      () => {
        dialog
          .querySelectorAll<HTMLInputElement>('[data-pref]')
          .forEach(
            (e) =>
              (s[e.dataset.pref!] =
                e.type === 'range'
                  ? Number(e.value)
                  : e.type === 'checkbox'
                    ? e.checked
                    : e.value),
          );
        Object.assign(settings, s);
        store('settings', settings);
        closeDialog();
        resolve(settings);
      },
      dialog,
    );
  });
}
async function launch(mode: string, options: any = {}) {
  if (mode === 'time' && options.track) {
    const v = validateTrack(options.track);
    if (!v.ok) {
      notice(v.error);
      return;
    }
  }
  closeDialog();
  resetView();
  scene = 'loading';
  // Keep transient user activation through the module download. Automatic
  // online starts wait for the first actual key, touch or controller action.
  if (!options.gestureAudio && navigator.userActivation?.isActive) {
    options.gestureAudio = new GameAudio(0);
    options.gestureAudio.unlock();
  }
  document.title = 'Build & Race';
  const token = renderEpoch;
  app.innerHTML =
    '<section class="boot"><div class="loading-card"><h2 class="dlg-title">Spiel wird geladen</h2><p id="loading-label">Simulation und Bedienung …</p><div class="loadbar"><div style="width:0%"></div></div></div></section>';
  try {
    let count = 0;
    const loaded = () => {
      if (token === renderEpoch) {
        count++;
        app.querySelector<HTMLElement>('.loadbar div')!.style.width =
          count * 50 + '%';
        app.querySelector('#loading-label')!.textContent =
          count === 1 ? '3D-Ressourcen werden vorbereitet …' : 'Bereit';
      }
    };
    const [m] = await Promise.all([
      loadPlay().then((v) => {
        loaded();
        return v;
      }),
      loadRenderer().then((v) => {
        loaded();
        return v;
      }),
    ]);
    if (token !== renderEpoch) {
      options.gestureAudio?.dispose();
      await options.xrSession?.end().catch(() => {});
      return;
    }
    app.innerHTML = '<section class="play-root"></section>';
    scene = 'play';
    playing = m.startPlay({
      mode,
      root: app.firstElementChild,
      settings: { ...settings, ...gameOptions },
      profile: { ...profile },
      onSettings: preferences,
      onMuted: setMuted,
      onCameraStyle: (style: number) => {
        settings.cameraStyle = style;
        store('settings', settings);
      },
      onVRPreferences: (prefs: { xrComfort: boolean, xrHaptics: boolean }) => {
        settings.xrComfort = prefs.xrComfort;
        settings.xrHaptics = prefs.xrHaptics;
        store('settings', settings);
      },
      onFullscreen: ownFullscreen ? fullscreen : undefined,
      onExit: () => {
        playing = null;
        if (room) updateRoomUrl();
        room = null;
        home();
      },
      onLobby: () => {
        playing = null;
        lobby();
      },
      onRankings: (track, mode = 'standard') => {
        playing = null;
        rankings({ track }, mode);
      },
      ...options,
    });
  } catch (e) {
    options.gestureAudio?.dispose();
    await options.xrSession?.end().catch(() => {});
    if (token !== renderEpoch) return;
    if (options.net) leaveRoom();
    home();
    if (e instanceof GameLoadError) {
      modal('Build & Race', loadErrorMarkup());
      return;
    }
    modal(
      'Spiel konnte nicht starten',
      '<p>' +
        esc(e.message) +
        '</p><p>Für die 3D-Ansicht müssen WebGL 2 und die Grafikbeschleunigung im Browser verfügbar sein.</p>',
    );
    console.error(e);
  }
}
void updateVRSupport();
(navigator as Navigator & { xr?: EventTarget }).xr?.addEventListener('devicechange', updateVRSupport);
async function enterHub() {
  const invite = new URL(location.href).searchParams.get('room');
  const owner = driver;
  await welcomeDriver(invite);
  if (driver !== owner) return;
  home();
  setTimeout(warmUpGame, 150);
  if (!invite) return;
  if (roomTicket(invite)) {
    try {
      await openRoom(invite);
      return;
    } catch (error) {
      if (driver !== owner) return;
      notice(error.message);
    }
  }
  onlineForm(false, invite);
}
let flushProgress = () => {};
function enterDriver() {
  const { account, locale, device } = platform.state;
  const data = platform.progressData();
  flushProgress = openProgress(account, data, notice);
  if (platformProfile === 'crazygames' && !data && !driver.warning)
    driver.warn('CrazyGames-Speicherung nicht verfügbar. Du spielst lokal.');
  ({ profile, settings, gameOptions, selectedCustom, courseIndex } = readDriver());
  selectedBoard = undefined;
  boardMode = 'standard';
  const { dataset } = document.documentElement;
  dataset.locale = locale;
  dataset.device = device;
  dataset.driver = account ? 'account' : 'guest';
  void enterHub().catch(report);
}

async function start() {
  window.addEventListener('online', () => flushProgress());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushProgress();
  });
  window.addEventListener('pagehide', event => {
    flushProgress();
    if (!event.persisted) platform.dispose();
  });
  // Claim the static welcome before the download fallback runs. Keep a
  // pristine copy for account changes, without the previous driver's input.
  const boot = document.getElementById('boot')!;
  boot.removeAttribute('id');
  const welcome = boot.cloneNode(true);
  if (platformProfile === 'crazygames') {
    await platform.init();
    if (!boot.isConnected) return;
  }
  enterDriver();
  platform.subscribe((current, previous) => {
    if (current.account === previous.account ||
        (current.account?.id && current.account.id === previous.account?.id))
      return updateHubControls();
    // Save and detach everything in the old scope before changing storage.
    resetView();
    playing?.dispose();
    playing = null;
    if (room) leaveRoom();
    closeDialog();
    document.title = homeTitle;
    app.replaceChildren(welcome.cloneNode(true));
    enterDriver();
  });
}
void start().catch(report);

// Preload the local game after the hub becomes interactive, including the race styles.
async function warmUpGame() {
  try {
    await Promise.all([loadPlay(), loadRenderer()]);
    localStatus = 'ready';
  } catch {
    localStatus = 'failed';
  }
  const el = app.querySelector('[data-local-ready]');
  if (el) el.outerHTML = readyStatus();
}
