import { decimal, errorText, language, raceGoal, reactionText, resolveLanguage, setLanguage, tr } from './i18n.js';
import './hub.css';
import { backendEnabled, cancelGameRequests, disableBackend, legalFetch } from './backend.js';
import { version as releaseVersion } from '../package.json';
import { platform, platformProfile } from './session.js';
import { driver, selectDriver } from './driver.js';
import { autoShare, setAutoShare, invalidatePublication, canPublish, choosePublication, decision, friendsNotice, requirePublication, publicationChanged, publicationChoice, resetRecordingOwner } from './publication.js';
import { reportButton, requestErasure } from './reports.js';
import { privacyEntry, showPrivacy } from './privacy.js';
import { syncProgress } from './data-sync.js';
import { lookup, store } from './preferences.js';
import { actionKeys, assignKey, bindable, keyLabel } from './bindings.js';
import { paintMute } from './sound-button';
import { icon } from './icons';
import { followViewport } from './viewport.js';
import { rememberCurrentTips, takeTip, turnHint } from './tips.js';
import { cloneTrack, validateTrack, versionOf } from '../shared/tiles.js';
import {
  COURSES,
  getCourse,
  getCourseLine,
  getCourseBranches,
  getCourseSectors,
} from '../shared/courses.js';
import { DEFAULT_SETTINGS } from '../shared/rules.js';
import { listTracks, readDraft, rememberEditorIntro, saveTrack, unsavedDraft } from './storage.js';
import { firstBuild } from './first-build.js';
import { seriesRound } from './series.js';
import { courseGoal, getRecord, hasResume, readResume } from './progress.js';
import { formatDuration } from './sector-times.js';
import { connectRoom, roomTicket } from './net.js';
import { gridImage, playIntro } from './intro.js';
import { submitRun } from './leaderboard.js';
import { mountLeaderboard } from './leaderboard-panel.js';
import { requestRaceXR, supportsRaceXR, xrErrorText } from './xr-session.js';
import { GameAudio } from './audio.js';
import { invalidateCommunity, communityEntry, fetchPublicRooms, mountCommunityPages, mountCommunitySelect, publishTrack, mountRating } from './community.js';
import { GameLoadError, loadErrorMarkup, loadPlay, loadRenderer } from './game-modules.js';
import { asset, backgroundChoices, courseArt, cover, world } from './worlds.js';
import { coursePreview } from './minimap.js';

document.documentElement.dataset.platform = platformProfile;
const portal = platformProfile === 'crazygames';
const ownFullscreen = platformProfile === 'web' && window.self === window.top;
const app = document.querySelector<HTMLElement>('#app')!,
  dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
followViewport(dialog);
document.addEventListener('click', event => {
  if (event.target instanceof Element && event.target.closest('button.privacy-entry')) showPrivacy();
});
let toastTimer = 0;
let toastTarget: HTMLElement | null = null;
let pickedCourse = false;
function readDriver() {
  const savedSettings = lookup('settings', {});
  setLanguage(savedSettings.language, platform.state.locale);
  const profile = Object.assign(
    { name: 'Gastfahrer', nameConfirmed: false, car: 'sport', color: '#ff683d' },
    lookup('profile', {}),
  );
  // Preserve chosen names from profiles that predate nameConfirmed.
  if (profile.name && profile.name !== 'Gastfahrer') profile.nameConfirmed = true;
  const settings = Object.assign(
    {
      volume: 0.45,
      muted: false,
      language: 'auto',
      quality: 'auto',
      weather: 'dynamic',
      reducedMotion: false,
      cameraShake: false,
      showGhost: true,
      driveHints: true,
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
  const savedRace = lookup('race-series-2', {});
  const gameOptions = { ...DEFAULT_SETTINGS, ...savedRace };
  if (gameOptions.mapId !== 'custom' && !COURSES.some((c) => c.id === gameOptions.mapId))
    gameOptions.mapId = DEFAULT_SETTINGS.mapId;
  // Keep the quick race separate from the saved series and its cup order.
  const selectedCustom = lookup('selected-course-2', '');
  let featured = gameOptions.mapId;
  let customQuick;
  if (portal) {
    const save = readResume();
    const resume = save?.game;
    const current = resume?.schedule[resume.round - 1];
    const firstVisit = !startsInHub();
    const invitation = backendEnabled && initialInvite;
    const quick = lookup('portal-course', '');
    if (quick && COURSES.some(course => course.id === quick)) featured = quick;
    else if (!invitation && !savedRace.mapId) {
      if (current) featured = current;
      else if (firstVisit && !resume && !selectedCustom) featured = 'palm-sprint';
    }
    if (featured === 'custom') {
      const local = listTracks().find(entry => entry.id === selectedCustom);
      if (local && validateTrack(local.track).ok) customQuick = local;
      else if (current === 'custom') customQuick = { track: resume.track, id: save.trackId };
    }
  }
  const courseIndex = Math.max(0, COURSES.findIndex(c => c.id === featured));
  return { profile, settings, gameOptions, selectedCustom, courseIndex, customQuick };
}
let profile, settings, gameOptions, selectedCustom, courseIndex: number, customQuick: any;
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
let refreshView: () => void = home;
let dismissStoragePopup: (() => void) | undefined;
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
    (vrAvailable ? '' : ' hidden') + '>' + icon('headset', 22) + `${tr('In VR fahren')}</button>`;
}
const chosen = () => COURSES[courseIndex];
const quickEntry = () => customQuick || courseEntry(chosen());
function report(err: any) {
  if (err?.name === 'AbortError') return;
  notice(err instanceof SyntaxError ? tr('Ungültiges JSON.') : errorText(err?.message ?? String(err)));
  console.error(err);
}
function clearNotice() {
  clearTimeout(toastTimer);
  if (toastTarget) toastTarget.textContent = '';
  toastTarget = null;
}
function notice(s: string) {
  clearNotice();
  toastTarget = document.querySelector<HTMLElement>('#dialog[open] .dlg-feedback') ??
    document.querySelector<HTMLElement>('#notice')!;
  toastTarget.textContent = s;
  toastTimer = window.setTimeout(clearNotice, 4200);
}
let dialogLife = new AbortController();
dialog.addEventListener('cancel', () => dialogLife.abort());
function closeDialog() {
  dialogLife.abort();
  if (dialog.open) dialog.close();
}
function modal(title: string, contents: string, onClose?: () => void) {
  closeDialog();
  clearNotice();
  dialogLife = new AbortController();
  dialog.innerHTML =
    '<div class="dlg"><div class="dlg-top"><h2 class="dlg-title" id="dialog-title">' +
    esc(title) +
    '</h2>' +
    btn('close', icon('close'), 'ico') +
    '<div class="dlg-feedback" role="status"></div></div><div class="dlg-body">' +
    contents +
    '</div></div>';
  dialog.querySelector('button')!.setAttribute('aria-label', tr('Schliessen'));
  act('close', closeDialog, dialog);
  dialog.onclose = () => {
    if (dialog.open) return; // queued close event from the previous modal
    dialogLife.abort();
    if (toastTarget && dialog.contains(toastTarget)) clearNotice();
    dialog.onclose = null;
    onClose?.();
  };
  dialog.showModal();
  dialog.scrollTop = 0;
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
  store('profile', profile.nameConfirmed ? profile : { ...profile, name: 'Gastfahrer' });
}
const originalTitle = document.title;
const description = document.querySelector<HTMLMetaElement>('meta[name=description]')!;
const originalDescription = description.content;
const originalIntro = app.querySelector('.game-intro')!.textContent!;
const soloIntro = 'Fahre die acht Kurse, schlage deine Bestzeit und baue eigene Strecken im Editor.';
const intro = () => tr(backendEnabled ? originalIntro : soloIntro);
function localizePage() {
  if (portal && !profile.nameConfirmed) profile.name = tr('Gastfahrer');
  document.title = tr(originalTitle);
  description.content = backendEnabled ? tr(originalDescription) : intro();
  outlines.clear();
}
function imprintEntry() {
  const label = tr('Impressum und Kontakt');
  return portal ? btn('imprint', label, 'imprint-entry') :
    `<a class="imprint-entry" href="/impressum" target="_blank" rel="noopener" aria-label="${tr('Impressum und Kontakt (neuer Tab)')}">${label}${icon('go', 16)}</a>`;
}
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
const fullButton = () => !ownFullscreen ? '' : `<button class="ico" data-act="full" aria-label="${tr('Vollbild')}" title="${tr('Vollbild')}">` +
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
    (localStatus === 'ready' ? tr('Lokal spielbereit') : tr('Spielressourcen laden …')) + '</span></span>';
}
async function showImprint() {
  modal(tr('Impressum und Kontakt'),
    `<div class="imprint" aria-live="polite">${tr('Angaben werden geladen …')}</div>`);
  const content = dialog.querySelector<HTMLElement>('.imprint')!;
  try {
    const response = await legalFetch('impressum', dialogLife.signal);
    if (!response.ok) throw Error();
    const sections: [string, string][] = await response.json();
    content.innerHTML = sections.map(([title, text]) =>
      `<h3>${esc(tr(title))}</h3><p>${esc(title === 'Hinweis' ? tr(text) : text)}</p>`).join('');
    const licenses = document.createElement('details');
    licenses.innerHTML = `<summary>${tr('Lizenzen')}</summary><pre></pre>`;
    content.append(licenses);
    const target = licenses.querySelector('pre')!;
    const signal = dialogLife.signal;
    licenses.ontoggle = async () => {
      if (!licenses.open || licenses.dataset.loaded || signal.aborted) return;
      licenses.dataset.loaded = 'true';
      target.textContent = tr('Angaben werden geladen …');
      try {
        const response = await fetch('/licenses.txt', {
          mode: 'same-origin', credentials: 'omit', redirect: 'error',
          signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        });
        if (!response.ok) throw Error();
        target.textContent = await response.text();
      } catch {
        delete licenses.dataset.loaded;
        target.textContent = tr('Die Angaben konnten nicht geladen werden.');
      }
    };
  } catch {
    content.innerHTML = `<p>${tr('Die Angaben konnten nicht geladen werden.')}</p>` +
      btn('retry-imprint', tr('Erneut versuchen'));
    act('retry-imprint', showImprint, content);
  }
}

function header(tab: string) {
  return (
    '<header class="mast">' +
    (tab === 'hub' ? `<h1>${brand}</h1>` : brand) +
    `<nav class="navs" aria-label="${tr('Hauptnavigation')}">` +
    navigation
      .filter(([id]) => backendEnabled || id !== 'rankings')
      .map(
        ([id, t, i]) =>
          '<button ' +
          (id === tab ? 'aria-current="page" ' : '') +
          'data-act="' +
          id +
          '">' +
          icon(i, 19) +
          tr(t) +
          '</button>',
      )
      .join('') +
    '</nav><div class="actions">' + btn('mute', '', 'ico') + fullButton() +
    `<button class="ico" data-act="settings" aria-label="${tr('Einstellungen')}" title="${tr('Einstellungen')}">` +
    icon('settings', 21) +
    `</button><button class="avatar" data-act="profile" aria-label="${tr('Fahrerprofil bearbeiten')} · ${esc(profile.name)}" title="${tr('Fahrerprofil bearbeiten')}"><span>` +
    icon('user', 18) +
    '</span><strong>' +
    esc(profile.name) +
    '</strong></button></div></header>'
  );
}
function resetView(sameLobby = false) {
  // SDK invites can leave the start screen without a click inside the app.
  dismissStoragePopup?.();
  if (!sameLobby) clearNotice();
  refreshView = home;
  cancelGameRequests();
  invalidateCommunity();
  renderEpoch++;
  boardRequest?.abort();
  cancelAnimationFrame(raf);
  garage?.dispose();
  garage = null;
  roomOff?.();
  roomOff = null;
}
function shell(tab: string, body: string, extra = '', redraw: () => void = home) {
  const keyboardNavigation = app.contains(document.activeElement) && document.activeElement?.matches(':focus-visible');
  resetView(tab === 'lobby' && scene === tab);
  if (scene !== tab) window.scrollTo(0, 0);
  scene = tab;
  refreshView = redraw;
  const title = tab === 'result' ? 'Erste Fahrt geschafft' : navigation.find(([id]) => id === tab)?.[1] ?? 'Lobby';
  document.title = tab === 'hub' ? tr(originalTitle) : 'Build & Race · ' + tr(title);
  app.innerHTML =
    header(tab) + '<main class="shell ' + extra + '">' + body +
    `<footer class="footer-line">${tab === 'hub' ? '<p class="game-intro">' + intro() + '</p>' : ''}
      <div class="legal-links">${privacyEntry()}${imprintEntry()}
        ${tab === 'hub' ? `<button class="storage-entry" data-act="storage" aria-haspopup="dialog">${tr('Speicheroptionen')}</button>` : ''}
      </div>${readyStatus()}</footer></main>`;
  act('storage', () => showStoragePopup());
  act('imprint', showImprint);
  act('home', (event) => {
    event!.preventDefault();
    goHome();
  });
  // Re-selecting a section also returns to its top, without scrolling on a live lobby update.
  const navigate = (page: () => void) => () => away(() => {
    page();
    window.scrollTo(0, 0);
  });
  act('hub', goHome);
  act('garage', navigate(showGarage));
  act('tracks', navigate(() => library()));
  act('rankings', navigate(() => rankings()));
  act('settings', preferences);
  act('mute', () => setMuted(!settings.muted));
  updateHubControls();
  act('full', fullscreen);
  act('profile', editProfile);
  fullLabel();
  if (keyboardNavigation) app.querySelector<HTMLElement>('.navs [aria-current]')?.focus({ preventScroll: true });
}
function away(go: () => any) {
  if (room) {
    modal(
      tr('Lobby verlassen?'),
      `<p>${tr('Dein Platz in diesem Raum wird freigegeben.')}</p>` +
        '<div class="form-actions">' + btn('stay', tr('In der Lobby bleiben'), 'primary') +
        btn('leave', tr('Lobby verlassen')) + '</div>',
    );
    act('stay', closeDialog, dialog);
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
  // The SDK has already delivered this invite. Keep only the live room
  // in the frame URL so a reload after leaving cannot reopen the old invite.
  if (portal && new URLSearchParams(url.searchParams.get('czy_invite_params') || '').has('room')) {
    for (const key of ['czy_invite', 'czy_invite_params', 'czy_invited_by']) url.searchParams.delete(key);
    if (url.searchParams.get('utm_source') === 'invite') url.searchParams.delete('utm_source');
  }
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(history.state, '', url);
}
function leaveRoom() {
  roomOff?.();
  roomOff = null;
  platform.leftRoom();
  room?.leave();
  room = null;
  updateRoomUrl();
}
window.addEventListener('storage', event => {
  publicationChanged(event.key);
  if (event.key && driver.options.affectedBy('autoShare', event)) invalidatePublication();
  if (event.key === 'br.guest' && event.oldValue && !platform.state.account) resetRecordingOwner();
});
function goHome() {
  away(() => {
    home();
    window.scrollTo(0, 0);
  });
}
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.repeat || event.defaultPrevented || document.fullscreenElement ||
      document.querySelector('dialog[open]') || !app.querySelector('.mast') ||
      (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) return;
  if (document.body.classList.contains('focus-view')) void fullscreen();
  else if (scene !== 'hub') goHome();
});
function fullLabel() {
  const el = document.querySelector<HTMLElement>('[data-act=full]');
  const s = document.fullscreenElement
    ? tr('Vollbild verlassen')
    : document.body.classList.contains('focus-view')
      ? tr('Bildschirmmodus verlassen')
      : tr('Vollbild');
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
    notice(on ? tr('Bildschirmfüllender Modus aktiv') : tr('Bildschirmmodus beendet'));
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
  (n / 1000).toLocaleString(language, {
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
    `<svg class="route-outline" aria-label="${tr('Streckenverlauf')}" viewBox="0 0 100 56"><polyline points="` +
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
  return `<span class="difficulty" data-level="${level}"><i aria-hidden="true"></i>${esc(tr(label))}</span>`;
}
function trackCard(entry: any, i: number, finished: string[], intent = 'browse') {
  const t = entry.track || entry.community, c = entry.spec, publication = entry.community;
  const label = c || publication ? world(t.theme).name : tr('Eigene Strecke');
  const meta = publication?.hidden ? tr('Nur für dich sichtbar') : publication ? `${tr('Von')} ` + esc(publication.author) : c
    ? '<span>' + km(c.length) + '</span>' + difficulty(c.difficulty)
    : new Date(entry.updated).toLocaleDateString(language);
  const unfinished = !c && !publication && !validateTrack(t).ok;
  const progress = c && finished.includes(c.id)
    ? `<span class="track-done">${icon('check', 15)}${tr('Geschafft')}</span>`
    : unfinished ? `<span class="track-draft">${tr('Im Bau')}</span>` : '';
  const action = intent === 'editor' ? icon('copy', 16) + tr('Als Vorlage nehmen') :
    intent === 'time' && !unfinished ? icon('play', 14) + tr('Zeitfahren starten') : '';
  return (
    '<button class="track-card" data-track="' +
    i +
    '"><span class="course-cover"><img class="track-img" loading="lazy" src="' +
    (safePreview(entry.preview) || courseArt(entry.mapId, t.theme)) +
    '" alt=""><span class="tag">' +
    (c?.isNew ? `${tr('Neu ·')} ` : '') + esc(label) +
    '</span>' +
    (c ? outline(c.id) : '') +
    '</span><span class="track-info"><span><b>' +
    esc(t.name) +
    '</b><small>' +
    meta + progress +
    '</small></span>' +
    (publication ? '<span class="card-votes" role="img" aria-label="' + publication.likes +
      (publication.likes === 1 ? ' Like, ' : ' Likes, ') + publication.dislikes +
      (publication.dislikes === 1 ? ' Dislike' : ' Dislikes') + '">' + icon('like', 15) + publication.likes +
      icon('dislike', 15) + publication.dislikes + '</span>' : icon('right', 18)) +
    '</span>' + (action ? '<span class="track-action">' + action + '</span>' : '') + '</button>'
  );
}
async function directRace(entry: any, vrButton?: HTMLButtonElement) {
  const check = validateTrack(entry.track);
  if (!check.ok) {
    notice(errorText(check.error));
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
  if (portal && entry.mapId && (customQuick || chosen().id !== entry.mapId)) {
    courseIndex = COURSES.findIndex(course => course.id === entry.mapId);
    customQuick = undefined;
    store('portal-course', entry.mapId);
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
    trackId: entry.id,
    mapId,
    xrSession,
    gestureAudio,
  });
}
const narrowPortrait = matchMedia('(orientation: portrait) and (max-width: 540px)');
function showTurnHint() {
  const hero = app.querySelector('.hero');
  if (!hero) return;
  if (!narrowPortrait.matches) {
    app.querySelector('.turn-hint')?.remove();
    return;
  }
  if (app.querySelector('.turn-hint') || !takeTip('rotate')) return;
  hero.insertAdjacentHTML('beforebegin', `<button type="button" class="turn-hint" data-act="dismiss-turn"
    aria-label="${turnHint()} ${tr('Hinweis ausblenden')}">
    ${icon('rotate', 21)}<span>${turnHint()}</span>${icon('close', 18)}
  </button>`);
  const hint = app.querySelector<HTMLButtonElement>('.turn-hint')!;
  setTimeout(() => {
    if (document.activeElement !== hint) hint.remove();
    else hint.addEventListener('blur', () => hint.remove(), { once: true });
  }, 10000);
  act('dismiss-turn', (event) => {
    (event!.currentTarget as HTMLElement).remove();
    app.querySelector<HTMLElement>('[data-act=quick]')!.focus({ preventScroll: true });
  });
}
narrowPortrait.addEventListener('change', showTurnHint);
function home() {
  const goal = courseGoal();
  const goalLabel = goal.finished.length === COURSES.length ? tr('Schlag deine Bestzeit') : tr('Nächste Strecke');
  shell(
    'hub',
    `<section class="hero" aria-label="${tr('Strecke für den Schnellstart')}">
      <img class="hero-art" alt="">
      <div class="hero-body">
        <div class="hero-info" aria-live="polite" aria-atomic="true"></div>
        <div class="hero-buttons">
          ${btn('quick', icon('play', 16) + tr('Rennen fahren'), 'primary')}
          ${btn('quick-build', icon('stack', 19) + tr('Strecke bauen'))}
          ${vrEntry()}
          ${backendEnabled ? btn('start', icon('people', 19) + tr('Lobby erstellen')) : ''}
        </div>
      </div>
      <div class="hero-loc">
        <button data-act="prev" aria-label="${tr('Vorherige Strecke')}" class="angle">${icon('left')}</button>
        <b></b>
        <button data-act="next" aria-label="${tr('Nächste Strecke')}" class="angle">${icon('right')}</button>
      </div>
    </section>
    <div class="course-progress">
      <strong>${icon('flag', 18)}${goal.finished.length}/${COURSES.length} ${tr('Strecken geschafft')}</strong>
      <div aria-hidden="true">${COURSES.map((_, i) => i < goal.finished.length ? '<i class="done"></i>' : '<i></i>').join('')}</div>
      ${btn('goal', goalLabel + ' · ' + esc(goal.course.name) +
        (goal.best ? ' · ' + formatDuration(goal.best) : '') + icon('arrow', 18), 'linkbtn')}
    </div>
    <section aria-labelledby="modes-title">
      <div class="strip-title"><h2 id="modes-title">${tr('Spielmodi')}</h2></div>
      <div class="mode-grid">
        ${modes.filter(([id]) => backendEnabled || id !== 'online').map(([id, title, text, i, color]) => `
          <button class="mode-card" style="--accent:${color}" data-act="mode-${id}">
            <span class="mode-head">
              <span class="mode-symbol">${icon(i, 26)}</span>${icon('right', 18)}
            </span>
            <b class="mode-title">${tr(title)}</b>
            <small>${tr(text)}</small>
          </button>`).join('')}
      </div>
    </section>
    <section aria-labelledby="courses-title">
      <div class="strip-title"><h2 id="courses-title">${tr('Strecken')}</h2>
        ${btn('library', `${tr('Zur Bibliothek')} ` + icon('arrow', 18), 'linkbtn')}
      </div>
      <div class="track-grid" data-series-grid>
        ${COURSES.map((v, i) => trackCard(courseEntry(v), i, goal.finished)).join('')}
        ${btn('build', icon('plus', 26) + tr('Strecke bauen'), 'build-track')}
      </div>
    </section>`,
  );
  // Leave the navigation, focused controls and track library in place when cycling.
  function showCourse(index: number, explicit = false) {
    courseIndex = (index + COURSES.length) % COURSES.length;
    const c = chosen();
    if (explicit) {
      pickedCourse = true;
      customQuick = undefined;
      if (portal) store('portal-course', c.id);
    }
    if (customQuick) {
      const { track, preview } = customQuick;
      app.querySelector<HTMLImageElement>('.hero-art')!.src = safePreview(preview) || cover(track.theme);
      app.querySelector('.hero-loc b')!.textContent = '★';
      app.querySelector('.hero-info')!.innerHTML = `
        <div class="eyebrow">${tr('Eigene Strecke')}</div>
        <h2 class="custom-title">${esc(track.name)}</h2>
        <div class="race-goal">${icon('timer', 16)}${raceGoal(track)}</div>`;
      return;
    }
    const number = (n: number) => String(n).padStart(2, '0');
    app.querySelector<HTMLImageElement>('.hero-art')!.src = courseArt(c.id, c.theme);
    app.querySelector('.hero-loc b')!.innerHTML =
      `${number(courseIndex + 1)} <span>/ ${number(COURSES.length)}</span>`;
    app.querySelector('.hero-info')!.innerHTML = `
      <div class="eyebrow">
        ${c.isNew ? `<span class="badge">${tr('Neu')}</span>` : ''}
        ${icon('pin', 16)}${esc(world(c.theme).name)}
      </div>
      <h2>${esc(c.name.toUpperCase())}</h2>
      <div class="hero-stats">
        <span>${icon('road', 18)}${km(c.length)}</span>
        ${difficulty(c.difficulty)}
        <span>${icon('flag', 18)}${tr('Punkt zu Punkt')}</span>
      </div>
      <div class="race-goal">${icon('timer', 16)}${raceGoal(getCourse(c.id))}</div>`;
  }
  showCourse(courseIndex);
  act('prev', () => showCourse(courseIndex - 1, true));
  act('next', () => showCourse(courseIndex + 1, true));
  app.querySelector('.hero-loc')!.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') showCourse(courseIndex - 1, true);
    else if (event.key === 'ArrowRight') showCourse(courseIndex + 1, true);
    else if (event.key === 'Home') showCourse(0, true);
    else if (event.key === 'End') showCourse(COURSES.length - 1, true);
    else return;
    event.preventDefault();
  });
  showTurnHint();
  act('quick', () => directRace(quickEntry()));
  act('goal', () => directRace(courseEntry(goal.course)));
  act('quick-build', editorOptions);
  act('vr-drive', (e) => directRace(quickEntry(), e!.currentTarget as HTMLButtonElement), app);
  act('start', () => onlineForm(true, '', quickEntry()));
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

function updateWelcomeDescription() {
  const description = app.querySelector('#welcome-description');
  if (!description) return;
  const training = app.querySelector('.welcome.first-drive');
  const resumeNote = portal && lookup('portal-hub', null) === null
    ? tr('Nach deiner Wahl merkt sich dieser Browser den Race Hub als Startziel.') : '';
  if (backendEnabled && autoShare()) {
    description.textContent = [resumeNote, tr('Solofahrten werden automatisch geteilt. Verwende einen Spitznamen.')].filter(Boolean).join(' ');
  } else {
    description.textContent = portal ? resumeNote || tr('Als Gast kannst du direkt ins Fahrtraining auf Palm Sprint starten.') :
      training ? (backendEnabled ? tr('Mit „Losfahren“ startest du das Training. Deine Zeit bleibt privat, bis du sie teilst.') :
        tr('Mit „Losfahren“ startest du das Training auf Palm Sprint.')) :
      backendEnabled ? tr('Wähle einen Spitznamen. Solofahrten bleiben privat, bis du sie teilst.') : tr('Wähle einen Spitznamen für deine lokalen Fahrten.');
  }
  return resumeNote;
}

async function welcomeDriver(invite: string | null, training: boolean, lifetime: AbortSignal) {
  const welcome = app.querySelector<HTMLElement>('.welcome')!;
  welcome.hidden = false;
  welcome.classList.toggle('first-drive', training);
  welcome.classList.toggle('still', settings.reducedMotion);
  app.querySelector('.game-intro')!.textContent = intro();
  app.querySelector('.welcome-title')!.innerHTML =
    training ? `${tr('Wie heißt')}<br> <span>${tr('du?')}</span>` :
      `${tr('3D-Rennen')}<br> <span>${tr('im Browser')}</span>`;
  app.querySelector('label[for=welcome-name]')!.textContent = tr('Fahrername');
  const resumeNote = updateWelcomeDescription() || '';
  app.querySelector('.welcome-location small')!.textContent = tr('Küsteninsel');
  app.querySelector('.legal-links')!.innerHTML = privacyEntry() + imprintEntry();
  // Enhance the initial HTML in place. Returning drivers skip the welcome image.
  app.querySelector<HTMLImageElement>('.welcome-art')!.src = training ? gridImage : cover('coast');
  if (document.fullscreenEnabled)
    app.querySelector('header')!.insertAdjacentHTML('beforeend', fullButton());
  app.querySelector('.welcome-location')!.insertAdjacentHTML('beforeend', outline('palm-sprint'));
  app.querySelector('.name-field')!.insertAdjacentHTML('afterbegin', icon('user', 21));
  const submit = app.querySelector<HTMLButtonElement>('#welcome-profile button')!;
  submit.textContent = training ? tr('Losfahren') : invite ? tr('Weiter zur Lobby') : tr('Zum Race Hub');
  submit.insertAdjacentHTML('beforeend', icon('arrow', 21));
  if (training) {
    const actions = document.createElement('div');
    actions.className = 'welcome-actions';
    submit.replaceWith(actions);
    actions.append(submit);
    actions.insertAdjacentHTML('beforeend',
      `<button type="button" class="secondary skip-drive">${tr('Zum Race Hub')}</button>`);
    const driveNow = await playIntro(welcome, {
      portal, resumeNote,
      brand: welcome.querySelector('.brand')!.innerHTML,
      platform, volume: settings.muted ? 0 : settings.volume,
      reducedMotion: settings.reducedMotion, lifetime,
    });
    if (!welcome.isConnected) return false;
    if (driveNow) {
      // An immediate training run never overwrites a returning name.
      return true;
    }
  }
  submit.disabled = false;
  act('full', fullscreen);
  act('imprint', showImprint);
  const name = app.querySelector<HTMLInputElement>('#welcome-name')!;
  name.disabled = false;
  name.placeholder = tr('Namen eingeben');
  name.title = tr('Gib einen Namen mit 1 bis 24 Zeichen ein.');
  act('home', (event) => {
    event!.preventDefault();
    name.focus();
  });
  if (portal) {
    // The SDK display name is private until a driver chooses a public name.
    name.value = tr('Gastfahrer');
    name.addEventListener('focus', () => name.select(), { once: true });
  } else if (matchMedia('(pointer: fine)').matches) name.focus({ preventScroll: true });
  const counter = app.querySelector<HTMLElement>('[data-count]')!;
  const count = () => { counter.textContent = name.value.length + ' / ' + name.maxLength; };
  count();
  name.oninput = count;
  return new Promise<boolean>((resolve) => {
    const form = welcome.querySelector('form')!;
    function confirm(start: boolean) {
      if (!form.reportValidity()) return;
      // A portal guest visiting the hub may still import an existing cloud save.
      // Don't replace its name with a default from this device.
      if (!portal || start || name.value.trim() !== tr('Gastfahrer')) {
        profile.name = name.value.trim();
        profile.nameConfirmed = true;
        saveProfile();
      }
      resolve(start);
    }
    form.onsubmit = event => {
      event.preventDefault();
      confirm(training);
    };
    form.querySelector<HTMLButtonElement>('.skip-drive')?.addEventListener('click', () => confirm(false));
    // Sandboxed portals can allow scripts while disallowing form submission.
    if (portal) {
      submit.type = 'button';
      submit.onclick = () => confirm(training);
      name.onkeydown = event => {
        if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault();
          confirm(training);
        }
      };
    }
  });
}

function sessionNote() {
  const account = platform.state.account;
  return account && !account.id && !driver.options.allowed('sync')
    ? '<p role="status">' + tr('Dein CrazyGames-Profil ist nur für diese Sitzung verfügbar.') + '</p>' : '';
}
function editProfile() {
  modal(
    tr('Fahrerprofil'),
    (driver.warning ? '<p role="status">' + esc(tr(driver.warning)) + '</p>' : '') +
    (platform.state.account ? '<p>CrazyGames · ' + esc(platform.state.account.name) + '</p>' : '') + sessionNote() +
    `<label class="field">${backendEnabled ? tr('Öffentlicher Fahrername') : tr('Fahrername')}<input id="pname" maxlength="24" value="` +
      esc(profile.name) +
      `"></label><label class="field">${tr('Fahrzeug')}<select id="pmodel">` +
      Object.entries(models)
        .map(
          ([id, label]) =>
            '<option value="' +
            id +
            '" ' +
            (profile.car === id ? 'selected' : '') +
            '>' +
            tr(label) +
            '</option>',
        )
        .join('') +
      `</select></label><label class="field">${tr('Lackierung')}<input id="pcolor" type="color" value="` +
      esc(profile.color) +
      '"></label>' +
      btn('save', tr('Speichern'), 'primary') +
      (backendEnabled ? '<section class="publication-controls"><h3>' + tr('Veröffentlichungen') + '</h3>' +
      '<p data-choice role="status"></p>' +
      btn('publication', tr('Freigabe ändern'), 'linkbtn') +
      btn('erasure', tr('Löschung beantragen'), 'linkbtn') +
      privacyEntry() +
      '<p class="muted">' + tr('Widerruf und lokales Löschen entfernen keine Veröffentlichungen. Kontakt findest du im Impressum.') + '</p></section>' : privacyEntry()),
  );
  const status = dialog.querySelector<HTMLElement>('[data-choice]');
  function updateChoice() {
    if (!status) return;
    const choice = publicationChoice();
    status.textContent = autoShare() ? tr('Solofahrten werden automatisch geteilt.') : choice === null ? tr('Noch keine Freigabe') :
      choice ? tr('Freigegeben · Solo nur auf Klick') : tr('Privat');
  }
  updateChoice();
  act('publication', async () => {
    const owner = driver;
    const allowed = await choosePublication(profile.name);
    if (driver !== owner) return;
    if (allowed === false && room) {
      closeDialog();
      leaveRoom();
      home();
    } else updateChoice();
  }, dialog);
  act('erasure', event => requestErasure(event!.currentTarget), dialog);
  act(
    'save',
    async () => {
      const next = {
        name:
          dialog.querySelector<HTMLInputElement>('#pname')!.value.trim() ||
          tr('Gastfahrer'),
        car: dialog.querySelector<HTMLSelectElement>('#pmodel')!.value,
        color: dialog.querySelector<HTMLInputElement>('#pcolor')!.value,
      };
      if (room && scene === 'lobby') {
        const owner = driver;
        const { signal } = dialogLife;
        const r = await room.command({ kind: 'profile', ...next, name: platform.state.account?.name || next.name });
        if (driver !== owner || signal.aborted) return;
        if (!r.ok) {
          notice(errorText(r.error));
          return;
        }
      }
      Object.assign(profile, next, { nameConfirmed: true });
      saveProfile();
      closeDialog();
      if (scene === 'garage') showGarage();
      else {
        const avatar = app.querySelector<HTMLElement>('.avatar')!;
        avatar.querySelector('strong')!.textContent = profile.name;
        avatar.setAttribute('aria-label', tr('Fahrerprofil bearbeiten') + ' · ' + profile.name);
      }
    },
    dialog,
  );
}
function localEntry() {
  return listTracks().find((e) => e.id === selectedCustom);
}
function communityGroup(selected?: { id: number, name: string }) {
  return `<optgroup data-community-options label="${tr('Community · meiste Likes zuerst')}">` +
    (selected ? '<option selected value="community-' + esc(selected.id) + '">' + esc(selected.name) + '</option>' : '') +
    '</optgroup>';
}
const communityPager = '<div class="community-pager" data-community-pages></div>';
function raceFields(s: any, dis = false, currentTrack?: any, communityId?: number) {
  const saved = listTracks().filter((x) => validateTrack(x.track).ok);
  const d = dis ? ' disabled' : '';
  const publication = backendEnabled && s.mapId === 'custom' && !currentTrack && selectedCustom?.id ? selectedCustom : undefined;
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
    `<label class="field">${tr('Rennformat')}<select data-rule="format"` +
    d +
    '>' +
    Object.entries(formats)
      .map(([k, t]) => opt(k, tr(t), s.format))
      .join('') +
    '</select><small data-format-note>' +
    esc(tr(formatNotes[s.format])) +
    `</small></label><label class="field">${tr('Strecke')}<select data-course` +
    d +
    '>' +
    COURSES.map((c) => opt(c.id, c.name + ' · ' + km(c.length), selected)).join(
      '',
    ) +
    (s.mapId === 'custom' && currentTrack
      ? opt('shared', currentTrack.name + (communityId ? ' · Community' : ` ${tr('· Eigene Strecke')}`), selected)
      : '') +
    (saved.length
      ? `<optgroup label="${tr('Deine Strecken')}">` +
        saved.map((e) => opt('local-' + e.id, e.name, selected)).join('') +
        '</optgroup>'
      : '') +
    (!backendEnabled || dis ? '' : communityGroup(publication)) + '</select></label>' + (!backendEnabled || dis ? '' : communityPager) +
    '<label class="check"><input data-rule="shuffle" type="checkbox" ' +
    (s.shuffle ? 'checked' : '') +
    d +
    `> ${tr('Strecken zufällig auswählen')}</label><label class="field">${tr('Rennzeitlimit (Sekunden)')}<input data-rule="raceTime" type="number" min="5" max="1200" value="` +
    s.raceTime +
    '"' +
    d +
    '></label>'
  );
}
function wireRaceFields(area: ParentNode) {
  const pages = area.querySelector('[data-community-pages]');
  if (pages) mountCommunitySelect(area.querySelector('[data-course]'), pages, area === dialog ? dialogLife.signal : undefined);
  const sel = area.querySelector<HTMLSelectElement>('[data-rule=format]');
  if (sel)
    sel.onchange = () => {
      area.querySelector('[data-format-note]')!.textContent =
        tr(formatNotes[sel.value]);
    };
}
async function choices(area: ParentNode, online = false) {
  const out: Record<string, any> = {};
  area.querySelectorAll<HTMLInputElement>('[data-rule]').forEach((e) => {
    if (!e.reportValidity()) throw Error(tr('Renneinstellungen prüfen.'));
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
    const { track, community } = await communityEntry(communityId, dialogLife.signal);
    selectedCustom = { id: community.id, name: track.name };
    store('selected-course-2', selectedCustom);
    return { settings: { ...out, mapId: 'custom' }, track };
  }
  if (key.startsWith('local-')) {
    const entry = listTracks().find((e) => e.id === key.slice(6));
    if (!entry) throw Error(tr('Eigene Strecke nicht gefunden.'));
    if (!online) {
      selectedCustom = entry.id;
      store('selected-course-2', selectedCustom);
    }
    return { settings: { ...out, mapId: 'custom' }, track: entry.track, trackId: entry.id };
  }
  return { settings: { ...out, mapId: key }, track: undefined };
}
function soloOptions() {
  const round = seriesRound();
  modal(
    tr('Singleplayer'),
    raceFields(gameOptions) +
      '<div class="form-actions">' +
      btn('solo-go', icon('play', 15) + ` ${tr('Rennen starten')}`, 'primary') +
      (hasResume() ? btn('resume', tr('Serie fortsetzen')) :
        round ? btn('series', tr('Serie ab Runde {round} fortsetzen').replace('{round}', String(round))) : '') +
      '</div>',
  );
  wireRaceFields(dialog);
  if (pickedCourse || (portal && !customQuick && (gameOptions.mapId !== 'custom' || lookup('portal-course', '')))) {
    const course = dialog.querySelector<HTMLSelectElement>('[data-course]')!;
    const format = dialog.querySelector<HTMLSelectElement>('[data-rule=format]')!;
    const seriesCourse = course.value;
    let explicit = false;
    const suggest = () => {
      if (!explicit) course.value = format.value === 'single' ? chosen().id : seriesCourse;
    };
    suggest();
    course.onchange = () => { explicit = true; };
    format.addEventListener('change', suggest);
  }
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
      pickedCourse = false;
      if (gameOptions.mapId !== 'custom')
        courseIndex = COURSES.findIndex(course => course.id === gameOptions.mapId);
      if (portal) {
        if (gameOptions.mapId === 'custom') courseIndex = 0;
        store('portal-course', '');
        customQuick = c.track ? { track: c.track, id: c.trackId } : undefined;
      }
      launch('single', { track: c.track, trackId: c.trackId });
    },
    dialog,
  );
  act('resume', () => launch('single', { resume: true }), dialog);
  act('series', () => launch('single', { series: true }), dialog);
}
function editorOptions() {
  const theme = () => dialog.querySelector<HTMLInputElement>('[name=background]:checked')!.value;
  modal(
    tr('Streckeneditor'),
    btn('lesson', icon('stack') + tr('Erste Bauaufgabe · Schließe die Lücke'), 'primary') +
      backgroundChoices(chosen().theme, tr('Umgebung für die neue Strecke')) + '<div class="form-actions">' +
      btn('empty', tr('Leeres Baufeld')) +
      btn('examples', tr('Vorlage wählen')) +
      (readDraft() ? btn('draft', tr('Entwurf fortsetzen')) : '') +
      '</div>',
  );
  act('lesson', () => launch('editor', {
    lesson: true, preserveDraft: true, track: firstBuild(tr('Mein erster Sprint'), theme()),
  }), dialog);
  act(
    'empty',
    () =>
      launch('editor', {
        track: {
          schema: 1,
          name: tr('Neue Strecke'),
          theme: theme(),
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
function onlineForm(createOnly = false, prefill = '', entry?: any) {
  if (!backendEnabled) return;
  const course = entry?.track;
  modal(
    createOnly ? tr('Lobby erstellen') : tr('Multiplayer'),
    `${createOnly && course ? `<div class="room-preview">
        <img src="${safePreview(entry.preview) || courseArt(entry.mapId, course.theme)}" alt="">
        <div><small>${tr('Gewählte Strecke ·')} ${esc(world(course.theme).name)}</small>
        <strong>${esc(course.name)}</strong></div>
      </div>` : ''}
      <label class="field">${tr('Fahrername')}<input id="netname" maxlength="24" ${platform.state.account?.name ? 'readonly' : ''} value="${esc(platform.state.account?.name || profile.name)}"></label>
      <div class="room-privacy muted"><span>${tr('Online sind Name, Bestzeit und Replay öffentlich, auch bei privatem Raumcode.')}</span> ${privacyEntry()}</div>
      <p id="netmsg" class="muted" role="status"></p>
      ${createOnly ? '' : `
        <div class="room-action">
          <label class="field">${tr('Raumcode')}
            <input id="code" maxlength="6" autocapitalize="characters" spellcheck="false" autocomplete="off"
              aria-describedby="netmsg" enterkeyhint="go" placeholder="${tr('Code eingeben')}" value="${esc(prefill)}">
          </label>
          ${btn('join', tr('Beitreten'), prefill ? 'primary' : 'secondary')}
        </div>
      <section class="public-rooms">
        <div class="strip-title">
          <h3>${tr('Öffentliche Lobbys')}</h3>
          ${btn('reload-rooms', icon('refresh', 16) + ` ${tr('Aktualisieren')}`, 'linkbtn')}
        </div>
        <div data-rooms aria-live="polite"></div>
        ${btn('play-solo', icon('play', 15) + tr('Solo fahren'))}
      </section>`}
      <div class="room-action">
        <label class="field">${tr('Sichtbarkeit der neuen Lobby')}
          <select id="room-visibility">
            <option value="private">${tr('Privat · mit Raumcode')}</option>
            <option value="public">${tr('Öffentlich · in der Lobbyliste')}</option>
          </select>
        </label>
        ${btn('create', tr('Lobby erstellen'), prefill ? 'secondary' : 'primary')}
      </div>
      ${createOnly ? btn('find-room', icon('people', 17) + tr('Einer Lobby beitreten'), 'linkbtn') : ''}`,
  );
  const { signal } = dialogLife;
  const codeField = dialog.querySelector<HTMLInputElement>('#code');
  const message = dialog.querySelector<HTMLElement>('#netmsg')!;
  function invalidCode(text: string) {
    message.textContent = text;
    codeField?.setAttribute('aria-invalid', 'true');
    codeField?.focus();
  }
  act('find-room', () => {
    const name = dialog.querySelector<HTMLInputElement>('#netname')!.value;
    onlineForm();
    dialog.querySelector<HTMLInputElement>('#netname')!.value = name;
    dialog.querySelector<HTMLInputElement>('#code')!.focus();
  }, dialog);
  act('play-solo', () => directRace(entry || quickEntry()), dialog);
  let joining = false;
  const join = async (code = '', fromList = false) => {
    if (joining || signal.aborted) return;
    if (code && !/^[a-z0-9]{6}$/i.test(code)) {
      invalidCode(tr('Prüfe den sechsstelligen Raumcode.'));
      return;
    }
    joining = true;
    if (!platform.state.account?.name) {
      profile.name = dialog.querySelector<HTMLInputElement>('#netname')!.value.trim() || tr('Gastfahrer');
      profile.nameConfirmed = true;
      saveProfile();
    }
    const controls = dialog.querySelectorAll<HTMLButtonElement>(
      '.room-action button, [data-act=find-room], [data-act=play-solo], [data-room]');
    controls.forEach(button => button.disabled = true);
    message.textContent = tr('Verbindung wird aufgebaut …');
    message.scrollIntoView({ block: 'nearest' });
    try {
      const listed = dialog.querySelector<HTMLSelectElement>('#room-visibility')!.value === 'public';
      await openRoom(code, {
        entry: entry ?? (pickedCourse ? courseEntry(chosen()) : undefined),
        visibility: listed ? 'public' : 'private',
        signal, fromList,
      });
    } catch (e) {
      if (signal.aborted) return;
      joining = false;
      message.textContent = roomError(e.message);
      message.scrollIntoView({ block: 'nearest' });
      if (fromList) dialog.querySelector<HTMLButtonElement>('[data-act=reload-rooms]')?.click();
      controls.forEach(button => button.disabled = false);
    }
  };
  act('create', () => join(), dialog);
  const rooms = dialog.querySelector<HTMLElement>('[data-rooms]');
  if (rooms) {
    const refresh = async () => {
      const reload = dialog.querySelector<HTMLButtonElement>('[data-act=reload-rooms]')!;
      reload.disabled = true;
      rooms.textContent = tr('Lobbys werden geladen …');
      try {
        const result = await fetchPublicRooms(signal);
        if (signal.aborted) return;
        rooms.innerHTML = result.rooms.map((r) =>
          '<button class="public-room" type="button" data-room="' + esc(r.code) + '"><img alt="" src="' +
          cover(r.theme) + '"><span><b>' +
          esc(r.track) + '</b><small>' + tr('Offen') + ' · Host ' + esc(r.host) + '</small></span><span>' +
          esc(r.occupied ?? r.drivers) + ' / 8 ' + icon('right', 15) + '</span></button>').join('') ||
          tr('Zurzeit wartet keine öffentliche Lobby auf Fahrer.');
      } catch {
        if (!signal.aborted) rooms.textContent = tr('Die Lobbyliste ist gerade nicht erreichbar.');
      } finally { reload.disabled = false; }
    };
    rooms.onclick = (event) => {
      const row = (event.target as Element).closest<HTMLElement>('[data-room]');
      if (row) void join(row.dataset.room, true);
    };
    act('reload-rooms', refresh, dialog);
    void refresh();
  }
  if (codeField) {
    const enter = () => {
      if (codeField.value.trim()) return join(codeField.value.trim().toUpperCase());
      invalidCode(tr('Gib den Raumcode deiner Freunde ein.'));
    };
    act('join', enter, dialog);
    codeField.oninput = () => {
      codeField.removeAttribute('aria-invalid');
      if (!joining) message.textContent = '';
    };
    codeField.onkeydown = (event) => {
      if (event.key === 'Enter') void enter();
    };
  }
  return join;
}
function roomError(message: string) {
  if (message === 'Raum nicht gefunden') return tr('Raum geschlossen oder Code falsch. Prüfe den Code oder fahre solo.');
  if (message === 'Wiederbeitritt ungültig') return tr('Raumticket abgelaufen. Bitte erneut beitreten.');
  return errorText(message);
}
async function startFriendsLobby() {
  modal(tr('Private Lobby'), '<p>' + friendsNotice() + '</p>' + privacyEntry() +
    '<p role="status">' + tr('Verbindung wird aufgebaut …') + '</p>');
  const { signal } = dialogLife;
  try {
    await openRoom('', { visibility: 'friends', signal });
  } catch (error) {
    if (signal.aborted) return;
    closeDialog();
    notice(roomError(error.message));
  }
}
async function openRoom(code: string, { entry, visibility, signal, fromList = false }: {
  entry?: any, visibility: 'private' | 'public' | 'friends', signal: AbortSignal, fromList?: boolean
}) {
  // The SDK requests a new unlisted party. Neither a previous custom course
  // nor a saved cup or race duration belongs in that invitation.
  const friends = !code && visibility === 'friends';
  if (friends) entry = { mapId: 'palm-sprint' };
  const explicitCourse = !!entry;
  if (!code && !entry && gameOptions.mapId === 'custom')
    entry = selectedCustom?.id ? { community: selectedCustom } : localEntry();
  const owner = driver;
  const net = await connectRoom({
    ...profile,
    name: platform.state.account?.name || profile.name,
    code,
    signal,
    fromList,
    listed: visibility === 'public',
    friends,
    settings: {
      ...(friends ? DEFAULT_SETTINGS : gameOptions),
      ...(explicitCourse ? { shuffle: false } : {}),
      mapId: entry ? entry.mapId || 'custom' : gameOptions.mapId === 'custom' ? COURSES[0].id : gameOptions.mapId,
      online: true,
    },
    track: entry && !entry.mapId && !entry.community ? entry.track : undefined,
    communityId: entry?.community?.id,
    onReaction: (m: any) => {
      if (scene === 'lobby' && !document.querySelector('dialog[open]') && !platform.state.disableChat)
        notice((m.name || 'Lobby') + ' · ' + reactionText(m.text));
    },
  });
  if (owner !== driver || signal?.aborted || room) return net.leave();
  room = net;
  // An ordinary private code stays private. Only the driver who launched
  // the party may expose its code to friends, including after reconnecting.
  const reportRoom = () => {
    const available = (net.listed || net.friends) && net.status === 'connected' &&
      net.state.phase === 'lobby' && net.state.players.length < 8;
    platform.updateRoom(net.roomId, available ? net.code : null);
  };
  net.subscribe({
    onState: reportRoom,
    onError: message => { if (scene === 'lobby') notice(roomError(message)); },
    onStatus: status => {
      if (status === 'closed') platform.leftRoom();
      else reportRoom();
    },
  });
  reportRoom();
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
  const connected = g.players.filter(p => p.connected).length;
  const me = g.players.find(p => p.id === net.id);
  const w = world(g.track.theme);
  const wishes = new Map<string, { name: string, count: number }>();
  for (const p of g.players) {
    if (!p.connected || !p.suggestion) continue;
    const { key, name } = p.suggestion;
    const wish = wishes.get(key) ?? { name, count: 0 };
    wish.count++;
    wishes.set(key, wish);
  }
  const preferred = me?.suggestion;
  const publicChoice = !host && net.listed
    ? `<label class="field">${tr('Dein Streckenwunsch')}<select data-suggest><option value="">${tr('Kein Wunsch')}</option>` +
      COURSES.map(c => '<option value="' + c.id + '"' + (preferred?.key === c.id ? ' selected' : '') + '>' +
        esc(c.name) + '</option>').join('') +
      communityGroup(preferred?.key.startsWith('community-')
        ? { id: Number(preferred.key.slice(10)), name: preferred.name } : undefined) +
      '</select></label><div class="community-pager" data-wish-pages></div>' : '';
  shell(
    'lobby',
    '<div class="page-head"><h1 class="page-title">' + (net.listed ? tr('Öffentliche Lobby') : tr('Private Lobby')) + '</h1>' +
      '<div class="form-actions">' +
      btn('exitroom', icon('left', 16) + tr('Lobby verlassen')) + '</div>' +
      '</div><div class="layout2"><section class="panel"><div class="lobby-course"><img class="lobby-img" src="' +
      courseArt(g.settings.mapId, w.id) +
      `" alt=""><div><small>${tr('Gewählte Strecke ·')} ` + esc(w.name) + '</small><b>' + esc(g.track.name) +
      `</b></div></div><div class="page-head"><div><span class="micro">${tr('Raumcode')}</span><div class="room-code">` +
      esc(net.code) +
      '</div></div>' +
      (g.players.length < 8 ? btn('invite', icon('copy', 16) + ` ${tr('Einladung kopieren')}`) : tr('Raum voll')) +
      '</div>' + (net.friends ? '<p class="muted">' + friendsNotice() + '</p>' : '') +
      `<h2>${tr('Fahrerfeld ·')} ` +
      g.players.length +
      ' / 8</h2>' +
      g.players
        .map(
          (p) =>
            '<div class="person"><div><b>' +
            esc(p.name) +
            '</b>' + (p.id === net.id ? ` <span class="me">${tr('Du')}</span>` : '') + ' <small>' +
            esc(models[p.car] ? tr(models[p.car]) : p.car) +
            ' · ' +
            (p.id === g.hostId ? 'Host' : tr('Gast')) +
            '</small></div><small>' +
            (p.connected ? (p.ready ? tr('✓ Bereit') : tr('Verbunden')) : tr('Getrennt')) +
            (' · <span data-ping="' +
              esc(p.id) +
              '">' +
              ((p.id === net.id ? net.rtt : p.ping) ?? '…') +
              '</span> ms') +
            '</small></div>',
        )
        .join('') +
      (connected < 2 ? `<p id="waiting" class="muted">${tr('Zum Start sind zwei verbundene Fahrer nötig.')}</p>` : '') +
      '<div class="form-actions room-controls">' +
      (host
        ? btn('startmatch', icon('play', 14) + ` ${tr('Partie starten')}`, 'primary')
        : btn('ready', (me?.ready ? icon('check', 16) : '') + tr('Bereit'), 'primary')) +
      btn('react', tr('Viel Glück!')) +
      btn('archive', tr('Mein Rennarchiv')) +
      '</div>' +
      (connected === 1 ? btn('leave-solo', icon('play', 14) + tr('Lobby verlassen und solo fahren'), 'linkbtn') : '') +
      `</section><section class="panel"><h2>${tr('Partieeinstellungen')}</h2>` +
      raceFields(g.settings, !host, g.track, g.communityId) +
      (host ? btn('apply', tr('Einstellungen übernehmen')) : '') +
      (net.listed && (!host || wishes.size) ? `<section class="room-wishes"><h3>${tr('Streckenwünsche')}</h3>` + publicChoice +
        Array.from(wishes).sort((a,b) => b[1].count - a[1].count).map(([key, wish]) =>
          '<div class="person"><span><b>' + esc(wish.name) + '</b><small> · ' + wish.count +
          (wish.count === 1 ? ` ${tr('Stimme')}` : ` ${tr('Stimmen')}`) + '</small></span>' +
          (host ? btn('choose-' + key, tr('Übernehmen')) : '') + '</div>').join('') + '</section>' : '') +
      '</section></div>',
    'sub-page lobby',
    lobby,
  );
  if (host && connected < 2) {
    const start = app.querySelector<HTMLButtonElement>('[data-act=startmatch]')!;
    start.disabled = true;
    start.setAttribute('aria-describedby', 'waiting');
  }
  app.querySelector('[data-act=ready]')?.setAttribute('aria-pressed', String(!!me?.ready));
  for (const player of g.players) {
    if (player.id === net.id) continue;
    app.querySelector('[data-ping="' + player.id + '"]')?.closest('.person')?.append(
      reportButton(player.name, { room: net.code, player: player.id }, ['driver']));
  }
  if (g.settings.mapId === 'custom') app.querySelector('.lobby-course')!.after(
    reportButton(g.track.name, { room: net.code, revision: g.revision }, ['title', 'layout']));
  wireRaceFields(app);
  const command = async (a: any) => {
    const r = await net.command(a);
    if (!r.ok && room === net && scene === 'lobby') notice(errorText(r.error));
  };
  const suggest = app.querySelector<HTMLSelectElement>('[data-suggest]');
  if (suggest) {
    mountCommunitySelect(suggest, app.querySelector('[data-wish-pages]'));
    suggest.onchange = async () => {
      suggest.disabled = true;
      const result = await net.command({ kind: 'suggest', course: suggest.value });
      if (!result.ok) {
        suggest.value = preferred?.key ?? '';
        notice(errorText(result.error));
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
    else notice(errorText(applied.error));
  });
  act('ready', () => command({ kind: 'ready' }));
  act('react', () => !platform.state.disableChat && net.reaction('Viel Glück!'));
  act('apply', async () => command({ kind: 'settings', ...await choices(app, true) }));
  act('exitroom', () => {
    leaveRoom();
    home();
  });
  act('leave-solo', () => {
    leaveRoom();
    void directRace({ track: g.track, mapId: g.settings.mapId });
  });
  act('invite', async () => {
    const invite = platform.inviteLink(net.code);
    const value = invite || net.code;
    try {
      await navigator.clipboard.writeText(value);
      if (room === net && scene === 'lobby' && !dialog.open)
        notice(invite ? tr('Einladungslink kopiert.') : tr('Raumcode kopiert. Teile ihn im Spiel.'));
    } catch {
      if (room !== net || scene !== 'lobby' || dialog.open) return;
      modal(invite ? tr('Einladungslink') : tr('Raumcode'),
        `<label class="field">${invite ? tr('Link kopieren') : tr('Raumcode')}<input readonly value="${esc(value)}"></label>`);
      dialog.querySelector('input')!.select();
    }
  });
  roomOff = net.subscribe({
    onPing: (pings: any) => {
      for (const el of app.querySelectorAll<HTMLElement>('[data-ping]'))
        el.textContent = String(pings[el.dataset.ping!] ?? '…');
    },
    onArchive: (a: any) => {
      modal(
        tr('Mein Rennarchiv'),
        `<h3>${tr('Gefahrene Strecken')}</h3><p class="muted">${tr('Eine Strecke auswählen, um eine Kopie lokal zu speichern.')}</p><div class="archive-list">` +
          (a.tracks
            .map((t: any, i: number) =>
              btn('arch-' + i, esc(t.name) + ' ' + icon('copy', 15)),
            )
            .join('') || `<p>${tr('Noch keine Strecke.')}</p>`) +
          `</div><h3>${tr('Meine Rennergebnisse')}</h3>` +
          a.results
            .slice(0, 12)
            .map(
              (r: any) =>
                `<div class="person">${tr('Runde')} ` +
                esc(r.round) +
                '<small>' +
                esc(
                  r.summary.result?.time != null
                    ? decimal(Number(r.summary.result.time).toFixed(2)) + ' s'
                    : 'DNF',
                ) +
                ' · ' +
                esc(r.summary.points) +
                ` ${tr('Gesamtpunkte')}</small></div>`,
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
        if (saveTrack(t).saved) notice(tr('Strecke in deiner Bibliothek gespeichert.'));
        else notice(tr('Strecke nur in dieser Sitzung verfügbar. Bitte als JSON sichern.'));
      } else notice(errorText(v.error));
    },
    onState: (next: any) => {
      if (scene !== 'lobby') return;
      if (next.revision !== g.revision) invalidateCommunity();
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
      const active = document.activeElement;
      const focusKey = active && app.contains(active) && ['data-rule', 'data-course', 'data-suggest', 'data-act']
        .find(key => active.hasAttribute(key));
      const focusValue = focusKey ? active.getAttribute(focusKey) : null;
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
      if (focusKey && focusValue !== null && next.phase === 'lobby')
        app.querySelector<HTMLElement>(`[${focusKey}="${CSS.escape(focusValue)}"]`)?.focus({ preventScroll: true });
    },
    onStatus: (s: string) => {
      if (s === 'closed') {
        closeDialog();
        leaveRoom();
        home();
        notice(net.closeReason ? roomError(net.closeReason) : tr('Raum geschlossen'));
      } else notice(s === 'connected' ? tr('Verbunden') : tr('Verbindung wird wiederhergestellt …'));
    },
  });
}
function library(intent = 'browse', scope = 'all', search = '') {
  const view = { scope, search };
  let communityComplete = false;
  const saved = listTracks();
  const entries = [...COURSES.map(courseEntry), ...saved];
  const { finished } = courseGoal();
  const scopes = [['all', 'Alle'], ['series', 'Serie'], ['own', 'Eigene']];
  if (backendEnabled) scopes.push(['community', 'Community']);
  shell(
    'tracks',
    '<div class="page-head"><h1 class="page-title">' +
      (intent === 'time'
        ? tr('Zeitfahren')
        : intent === 'editor'
          ? tr('Vorlage wählen')
          : tr('Streckenbibliothek')) +
      '</h1>' +
      `<button class="secondary" data-act="import" title="${tr('JSON importieren')}">
        ${icon('upload', 17)}<span>${tr('JSON importieren')}</span>
      </button>` +
      '</div><input type="file" accept="application/json,.json" hidden id="file">' +
      (intent === 'time' ? `<p class="muted">${tr('Wähle eine Strecke, um das Zeitfahren zu starten.')}</p>` :
        intent === 'editor' ? `<p class="muted">${tr('Wähle eine Strecke als Vorlage für den Editor.')}</p>` : '') +
      `<div class="library-tools" role="search" aria-label="${tr('Strecken filtern')}">
        <div class="library-scopes">${scopes.map(([id, title]) =>
          `<button type="button" data-scope="${id}">${tr(title)}</button>`).join('')}</div>
        <label class="track-search">${icon('search', 18)}
          <input type="search" maxlength="80" value="${esc(search)}" autocomplete="off"
            aria-label="${tr('Strecken suchen')}" placeholder="${tr('Name, Umgebung, Schwierigkeit …')}">
        </label>
      </div>
      <div class="library-empty" hidden>
        <span role="status">${tr('Keine passenden Strecken in der Auswahl.')}</span>
        ${btn('reset-filter', tr('Filter zurücksetzen'), 'linkbtn')}
      </div>
      <section data-section="series"><div class="strip-title"><h2>${tr('Serienstrecken')}</h2></div>
      <div class="track-grid" data-series-grid>` +
      entries.slice(0, COURSES.length).map((e, i) => trackCard(e, i, finished, intent)).join('') +
      `</div></section><section data-section="own"><div class="strip-title"><h2>${tr('Eigene Strecken')}</h2>` +
      btn('new', icon('plus', 18) + ` ${tr('Strecke bauen')}`, 'linkbtn') +
      '</div>' +
      (saved.length
        ? '<div class="track-grid">' +
          saved.map((e, i) => trackCard(e, COURSES.length + i, finished, intent)).join('') +
          '</div>'
        : `<p class="muted">${tr('Im Editor gespeicherte Strecken findest du hier.')}</p>`) +
      '</section>' +
      (backendEnabled ? `<section data-section="community" aria-labelledby="community-heading"><div class="strip-title"><h2 id="community-heading">${tr('Community-Strecken')}</h2>` +
      `<small>${tr('Meiste Likes zuerst')}</small></div><div class="track-grid" data-community-grid></div>` +
      communityPager + '</section>' : ''),
    'sub-page',
    () => library(intent, view.scope, view.search),
  );
  const input = app.querySelector<HTMLInputElement>('.track-search input')!;
  const filters = app.querySelectorAll<HTMLButtonElement>('[data-scope]');
  const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ß', 'ss');
  function filterTracks() {
    view.search = input.value;
    const words = normalize(view.search.trim()).split(/\s+/);
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scope === view.scope)));
    let hits = 0;
    app.querySelectorAll<HTMLElement>('[data-section]').forEach(section => {
      const category = section.dataset.section;
      const included = view.scope === 'all' || view.scope === category;
      let count = 0;
      section.querySelectorAll<HTMLElement>('[data-track]').forEach(card => {
        const { track, spec, community } = entries[Number(card.dataset.track)];
        const source = track ?? community;
        const text = normalize([source.name, world(source.theme).name, community?.author,
          spec && tr(spec.difficulty)].join(' '));
        card.hidden = !words.every(word => text.includes(word));
        if (!card.hidden) count++;
      });
      // Keep the pager and retry button accessible. Once all pages have
      // arrived, a search needs only one empty state for the whole library.
      const canLoad = category === 'community' && !communityComplete;
      section.hidden = !included || (!!words[0] && !count && !canLoad);
      if (included) hits += count;
    });
    app.querySelector<HTMLElement>('.library-empty')!.hidden = !words[0] || hits > 0;
  }
  filters.forEach(button => button.onclick = () => {
    view.scope = button.dataset.scope!;
    filterTracks();
  });
  input.oninput = filterTracks;
  act('reset-filter', () => {
    input.value = '';
    view.scope = 'all';
    filterTracks();
    input.focus();
  });
  filterTracks();
  const grid = app.querySelector<HTMLElement>('[data-community-grid]')!;
  function refreshCommunity() {
    if (!grid?.isConnected) return;
    const controls = app.querySelector('[data-community-pages]')!;
    grid.replaceChildren();
    entries.length = COURSES.length + saved.length;
    communityComplete = false;
    filterTracks();
    mountCommunityPages(controls, (items, hasMore) => {
      communityComplete = !hasMore;
      for (const community of items) {
        const entry = { community };
        const index = entries.push(entry) - 1;
        grid.insertAdjacentHTML('beforeend', trackCard(entry, index, finished, intent));
      }
      filterTracks();
    });
  }
  refreshCommunity();
  app.querySelector<HTMLElement>('.shell')!.onclick = async (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-track]');
    if (!button || button.hasAttribute('aria-busy')) return;
    let entry = entries[Number(button.dataset.track)];
    button.setAttribute('aria-busy', 'true');
    try {
      if (entry.community) entry = await communityEntry(entry.community.id);
      if (!button.isConnected || button.closest('[hidden]') || document.querySelector('dialog[open]')) return;
      if (intent === 'browse' || (intent === 'time' && !validateTrack(entry.track).ok)) trackDetails(entry, refreshCommunity);
      else if (intent === 'editor') await editCopy(entry.track);
      else await launch(intent, { track: entry.track, trackId: entry.id, mapId: entry.mapId });
    } catch (error) { if (button.isConnected) report(error); }
    finally { button.removeAttribute('aria-busy'); }
  };
  act('new', editorOptions);
  act('import', () => app.querySelector<HTMLInputElement>('#file')!.click());
  app.querySelector<HTMLInputElement>('#file')!.onchange = async (ev) => {
    try {
      const field = ev.target as HTMLInputElement;
      const f = field.files?.[0];
      if (!f) return;
      field.value = '';
      if (f.size > 512000) throw new Error(tr('Datei zu gross.'));
      const track = JSON.parse(await f.text()),
        r = validateTrack(track, { playable: false });
      if (!r.ok) throw new Error(r.error);
      if (!(ev.target as HTMLElement).isConnected) return;
      const saved = saveTrack(track).saved;
      library(intent, 'own');
      app.querySelector<HTMLElement>('[data-section=own] [data-track]')?.focus();
      notice(saved ? tr('Strecke importiert.') : tr('Strecke nur für diese Sitzung importiert. JSON-Datei behalten.'));
    } catch (e) {
      if ((ev.target as HTMLElement).isConnected) report(e);
    }
  };
}
function firstResult(
  run: { time: number, saved?: boolean, inputs?: number[][], marker?: string },
  { rank, shareRevision }: { rank?: number | null, shareRevision?: number },
) {
  playing = null;
  const owner = driver;
  const entry = courseEntry(COURSES.find(course => course.id === 'palm-sprint'));
  const share = backendEnabled && run.inputs && run.marker && rank === undefined;
  const resultText = () => rank !== undefined
    ? (rank === null ? tr('Öffentlich gewertet.') : tr('Dein Streckenrang:') + ' ' + rank)
    : (run.saved === false ? tr('Der Rekord konnte nicht dauerhaft gespeichert werden.') : tr('Lokale Zielzeit'));
  shell(backendEnabled ? 'rankings' : 'result', `
    <section class="board-layout">
      <div class="board-course">
        <img alt="" src="${gridImage}">
        <div class="board-course-info"><p class="board-kicker">${icon('flag', 18)} ${tr('Erste Fahrt geschafft')}</p>
          <h1>Palm Sprint</h1>
          <p class="board-facts">${tr('Fahrzeit')} <strong>${formatDuration(run.time)}</strong></p>
        </div>
      </div>
      <div class="first-actions">
        ${btn('another', tr('Andere Strecke spielen') + ' ' + icon('arrow'), 'primary')}
        ${btn('back', tr('Zum Race Hub'))}
      </div>
    </section>
    ${backendEnabled ? `<div class="strip-title"><h2>${tr('Rangliste')}</h2>
      ${share ? btn('publish-time', tr('Zeit, Name und Replay veröffentlichen'), 'linkbtn') : ''}
    </div>` : ''}
    <p class="first-status" role="status">${resultText()}</p>
    ${backendEnabled ? '<section id="board-results" aria-live="polite"></section>' : ''}`,
    'leaderboard first-result', () => firstResult(run, { rank }));
  act('another', () => library());
  act('back', home);
  if (!backendEnabled) return;
  const panel = app.querySelector<HTMLElement>('#board-results')!;
  function load() {
    boardRequest?.abort();
    boardRequest = new AbortController();
    mountLeaderboard(panel, {
      entry, signal: boardRequest.signal, graphics: settings,
      onChallenge: rival => launch('time', { track: entry.track, mapId: entry.mapId, rival }),
    });
  }
  load();
  const publish = app.querySelector<HTMLButtonElement>('[data-act=publish-time]')!;
  const status = app.querySelector<HTMLElement>('.first-status')!;
  if (!publish) return;
  async function shareTime(automatic: boolean) {
    const { signal } = boardRequest!;
    publish.disabled = true;
    try {
      if (!automatic && (await requirePublication(profile.name) !== owner || signal.aborted)) return;
      status.textContent = tr('Deine Fahrt wird geprüft …');
      const board = await submitRun(entry.track, profile.name, run.inputs, signal, {
        car: profile.car, color: profile.color, marker: run.marker, automatic,
      });
      if (signal.aborted) return;
      publish.remove();
      rank = board.personal?.rank ?? null;
      status.textContent = resultText();
      load();
    } catch (error) {
      if (signal.aborted) return;
      status.textContent = error.message === 'Keine Veröffentlichung.'
        ? tr('Nicht veröffentlicht. Nur beim Teilen gehen Strecke und Eingaben zur Prüfung an den Spielserver.')
        : tr('Streckenrang offen ·') + ' ' + errorText(error.message);
      publish.disabled = false;
    }
  }
  publish.onclick = () => void shareTime(false);
  if (shareRevision !== undefined && autoShare(owner, shareRevision)) void shareTime(true);
}

function rankings(requested = selectedBoard || courseEntry(chosen())) {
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
  const options = entries.map((entry, i) =>
    '<option value="' + i + '"' + (i === index ? ' selected' : '') + '>' +
    esc(entry.track.name) + '</option>').join('');
  const checkpoints = selectedBoard.track.tiles.filter((tile) => tile.type === 'checkpoint').length;
  const asset = selectedBoard.mapId ? courseArt(selectedBoard.mapId, selectedBoard.track.theme) :
    safePreview(selectedBoard.preview) || cover(selectedBoard.track.theme);
  shell('rankings',
    '<section class="board-layout"><div class="board-course"><img alt="" src="' + asset + '">' +
    '<div class="board-course-info"><p class="board-kicker">' + icon('podium', 17) + ` ${tr('Streckenrangliste')}</p>` +
    '<h1>' + esc(selectedBoard.track.name) + '</h1><p class="board-facts">' +
    '<span>' + icon('pin', 15) + esc(world(selectedBoard.track.theme).name) + '</span>' +
    (selectedBoard.spec ? '<span>' + icon('road', 16) + km(selectedBoard.spec.length) + '</span>' : '') +
    '<span>' + icon('flag', 15) + checkpoints + (checkpoints === 1 ? ` ${tr('Checkpoint')}` : ' Checkpoints') + '</span></p></div>' +
    (selectedBoard.mapId ? outline(selectedBoard.mapId) : '') + '</div>' +
    `<div class="board-controls"><label class="field">${tr('Strecke')}<select id="ranking-course">` +
    options + communityGroup(selectedBoard.community) + '</select></label>' +
    btn('board-drive', icon('play', 15) + ` ${tr('Zeit angreifen')}`, 'primary') +
    communityPager + '</div></section><section id="board-results" aria-live="polite" aria-busy="true">' +
    `<p class="muted">${tr('Zeiten werden geladen …')}</p></section>`, 'sub-page leaderboard', rankings);
  const select = app.querySelector<HTMLSelectElement>('#ranking-course')!;
  mountCommunitySelect(select, app.querySelector('[data-community-pages]'));
  if (!selectedBoard.mapId) app.querySelector('.board-course')!.append(coursePreview(selectedBoard.track));
  select.onchange = async () => {
    const key = select.value;
    try {
      const entry = key.startsWith('community-') ? await communityEntry(key.slice(10)) : entries[Number(key)];
      if (select.isConnected && select.value === key) {
        rankings(entry);
        app.querySelector<HTMLElement>('#ranking-course')!.focus({ preventScroll: true });
      }
    } catch (error) {
      if (select.isConnected && select.value === key) {
        select.value = selectedBoard.community ? 'community-' + selectedBoard.community.id : String(index);
        report(error);
      }
    }
  };
  act('board-drive', () => launch('time', { track: selectedBoard.track, trackId: selectedBoard.id, mapId: selectedBoard.mapId }));
  const panel = app.querySelector<HTMLElement>('#board-results')!;
  const controller = boardRequest = new AbortController();
  const entry = selectedBoard;
  const { quality, weather, reducedMotion } = settings;
  mountLeaderboard(panel, {
    entry, signal: controller.signal, graphics: { quality, weather, reducedMotion },
    onChallenge: (rival) => launch('time', { track: entry.track, trackId: entry.id, mapId: entry.mapId, rival }),
  });
}

function trackDetails(entry: any, refreshCommunity?: () => void) {
  const t = entry.track;
  const rec = getRecord(t);
  const c = entry.spec;
  const check = validateTrack(t);
  const actions = check.ok
    ? btn('drive', icon('play', 15) + ` ${tr('Rennen fahren')}`, 'primary') + vrEntry() +
      (!backendEnabled || entry.community?.hidden ? '' : btn('host-here', icon('people', 16) + ` ${tr('Lobby erstellen')}`)) +
      btn('timetrial', icon('timer', 16) + ` ${tr('Zeitfahren')}`) +
      (backendEnabled ? btn('course-ranking', icon('podium', 16) + ` ${tr('Rangliste')}`) : '') +
      btn('edit', icon('stack', 16) + ` ${tr('Im Editor öffnen')}`) +
      (backendEnabled && entry.id ? `<p class="muted">${tr('Bei öffentlichen Strecken sehen alle deinen Fahrernamen, den Titel und das Layout.')} ${privacyEntry()}</p>` +
        btn('publish', icon('globe', 16) + ` ${tr('Veröffentlichen')}`) : '')
    : btn('edit', icon('stack', 16) + tr('Strecke im Editor fertigstellen'), 'primary');
  modal(
    t.name,
    '<div class="track-detail"><div class="detail-cover"><img class="cover" src="' +
      (c
        ? asset('previews/' + c.id + '.webp') + '?v=' + releaseVersion + '-worlds-2'
        : safePreview(entry.preview) || cover(t.theme)) +
      '" alt=""></div><div class="course-facts"><b>' +
      (c?.isNew ? `${tr('Neu ·')} ` : '') + world(t.theme).name +
      '</b>' +
      (c
        ? '<span>' +
          km(c.length) +
          '</span>' + difficulty(c.difficulty)
        : '<span>' + t.tiles.length + ` ${tr('Teile')}</span>`) +
      '</div>' +
      (c
        ? '<p class="course-description">' +
          esc(tr(c.description)) +
          '</p><div class="stage-briefing"><div class="brief-route">' +
          outline(c.id) +
          '</div><ol>' +
          getCourseSectors(c.id)
            .map(
              (v, i) =>
                '<li><span>' +
                String(i + 1).padStart(2, '0') +
                '</span><b>' +
                esc(tr(v.name)) +
                '</b><small>' +
                km(v.distance) +
                '</small></li>',
            )
            .join('') +
          '</ol></div>'
        : '') +
      (entry.community?.hidden ? '<p class="community-rating muted">' + tr('Zur Prüfung gespeichert. Nur für dich sichtbar.') + '</p>' :
        entry.community ? `<div class="community-rating"><span>${tr('Von')} ` + esc(entry.community.author) +
        `</span><div role="group" aria-label="${tr('Strecke bewerten')}" data-rating></div></div>` : '') +
      '<div class="track-goals">' + (check.ok ?
        '<p class="race-goal">' + icon('flag', 17) + raceGoal(t) + '</p>' +
        '<p class="record muted">' + icon('timer', 17) +
        (rec ? `${tr('Persönliche Bestzeit ·')} ` + formatDuration(rec.time) : tr('Noch keine persönliche Bestzeit.')) +
        '</p>' : '<p class="track-draft">' + esc(errorText(check.error)) + '</p>') +
      '</div><div class="form-actions">' + actions +
      '</div></div><p data-vr-error data-track-status role="status"></p>',
  );
  if (!c && t.tiles.length) dialog.querySelector('.detail-cover')!.append(coursePreview(t));
  if (entry.community && !entry.community.hidden) {
    const rating = dialog.querySelector('[data-rating]')!;
    mountRating(rating, entry.community, refreshCommunity, dialogLife.signal);
    rating.after(reportButton(t.name, { trackId: entry.community.id }, ['driver', 'title', 'layout']));
  }
  act('publish', async (event) => {
    const button = event!.currentTarget as HTMLButtonElement;
    const feedback = dialog.querySelector<HTMLElement>('[data-track-status]')!;
    const valid = validateTrack(t);
    if (!valid.ok) { feedback.textContent = errorText(valid.error); return; }
    button.disabled = true;
    feedback.textContent = tr('Strecke wird veröffentlicht …');
    try {
      const community = await publishTrack(t, profile.name, dialogLife.signal);
      if (!button.isConnected || !dialog.open) return;
      const message = community.hidden ? tr('Zur Prüfung gespeichert. Nur für dich sichtbar.') : tr('Strecke veröffentlicht.');
      feedback.textContent = message;
      refreshCommunity?.();
      trackDetails({ track: { ...t, name: community.name }, community }, refreshCommunity);
      notice(message);
    } catch (error) { feedback.textContent = errorText(error.message); }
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
        notice(errorText(checked.error));
        return;
      }
      onlineForm(true, '', entry);
    },
    dialog,
  );
  act(
    'timetrial',
    () => launch('time', { track: t, trackId: entry.id, mapId: entry.mapId }),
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
    ['#ff683d', tr('Koralle')], ['#ffc857', tr('Goldgelb')], ['#79cdb6', 'Mint'],
    ['#76adf2', tr('Hellblau')], ['#c985dd', tr('Flieder')], ['#e8e6d8', tr('Elfenbein')],
    ['#454952', tr('Graphit')],
  ];
  const paintName = () => colours.find(([colour]) => colour === profile.color)?.[1] ?? '';
  const race = quickEntry();
  shell(
    'garage',
    `<div class="page-head"><h1 class="page-title">${tr('Garage')}</h1></div><div class="layout2"><section class="panel">` +
      '<div class="garage-view"></div><div class="garage-tools" hidden>' +
      '<button type="button" class="secondary" data-act="cockpit" aria-pressed="false">' + icon('wheel') + ` ${tr('Cockpitansicht')}</button>` +
      `<span class="muted" id="garage-hint">${tr('Zum Drehen ziehen oder Pfeiltasten nutzen.')}</span></div></section>` +
      `<section class="panel"><h2 id="garage-model">${tr('Fahrzeug')}</h2><div class="choice-row" role="group" aria-labelledby="garage-model">` +
      Object.entries(models).map(([id, name]) =>
        '<button type="button" class="button" data-act="car-' + id + '" aria-pressed="' +
        (profile.car === id) + '">' + tr(name) + '</button>',
      ).join('') +
      `</div><h2 id="garage-paint">${tr('Lackierung')}<span aria-live="polite">${paintName()}</span></h2>` +
      '<div class="swatches" role="group" aria-labelledby="garage-paint">' +
      colours.map(([colour, name], i) =>
        '<button type="button" data-act="paint-' + i + '" style="--swatch:' + colour +
        '" aria-label="' + name + '" title="' + name + '" aria-pressed="' + (profile.color === colour) + '"></button>',
      ).join('') +
      `</div><p class="muted">${tr('Alle Modelle fahren gleich schnell. Deine Auswahl wird automatisch gespeichert.')}</p>` +
      btn('garage-drive', icon('play', 16) + tr('Rennen fahren') + ' · ' + esc(race.track.name), 'primary') +
      '</section></div>',
    'sub-page',
    showGarage,
  );
  const container = app.querySelector<HTMLElement>('.garage-view')!;
  const cockpitButton = app.querySelector<HTMLButtonElement>('[data-act="cockpit"]')!;
  act('garage-drive', () => directRace(race));
  let cockpit = false;
  function updateSelection() {
    saveProfile();
    garage?.setGarage(profile.car, profile.color, cockpit);
    app.querySelector('#garage-paint span')!.textContent = paintName();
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
      else {
        console.error(error);
        container.textContent = tr('Die 3D-Vorschau ist nicht verfügbar.');
      }
    }
    return;
  }
  app.querySelector<HTMLElement>('.garage-tools')!.hidden = false;
  container.tabIndex = 0;
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', tr('Fahrzeugvorschau'));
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
function startsInHub() {
  return lookup('portal-hub', null) ?? lookup('portal-visited', false);
}

function hintDescription() {
  return tr('Dieser Browser merkt sich bekannte Tipps, Trainingsschritte, Favoriten und zuletzt genutzte Bauteile.');
}

function syncDescription() {
  return tr('Auch bisherige Spielstände mit CrazyGames austauschen. Dazu gehören Fahrername, Auto, Einstellungen, Bestzeiten mit Streckenlayout und Sektoren, Serien und eigene Strecken. Beim Anmelden kann CrazyGames Gastdaten ins Konto übernehmen.');
}

function sharingLabel() {
  return tr('Solofahrten nach Zieleinlauf automatisch öffentlich teilen');
}

function sharingDescription() {
  return tr('Der Server prüft Strecke und Eingaben. Andere sehen Spitzname, Bestzeit, Sektoren, Auto und Replay. Nutze einen Spitznamen. Ausschalten entfernt keine Einträge.');
}

function applyStorageChoice(purpose: string, enabled: boolean) {
  if (purpose === 'autoShare') setAutoShare(enabled);
  else driver.options.set(purpose, enabled);
  if (purpose === 'hints' && enabled) {
    if (driver.controlsLearned) store('controls-learned', true);
    rememberCurrentTips(driver);
    rememberEditorIntro();
  }
}

function showStoragePopup(welcome?: AbortController) {
  const owner = driver;
  const storage = portal ? ['hints', 'sync'] : ['hints'];
  const purposes = backendEnabled ? [...storage, 'autoShare'] : storage;
  if (welcome && purposes.every(key => owner.options.choice(key) !== undefined)) return;
  const scope = portal ? tr('„Accept all“ erlaubt Bedienhilfen und den Abgleich mit CrazyGames.') :
    tr('„Accept all“ erlaubt das Speichern der Bedienhilfen.');
  const popup = document.createElement('dialog');
  popup.className = 'storage-popup';
  popup.setAttribute('aria-labelledby', 'storage-title');
  popup.setAttribute('aria-describedby', 'storage-info');
  const option = (key: string, title: string, description: string) =>
    `<div class="storage-choice"><label><input type="checkbox" name="${key}" aria-describedby="${key}-info"` +
    `${owner.options.allowed(key) ? ' checked' : ''}> ${title}</label><p id="${key}-info">${description}</p></div>`;
  const visibility = (shared: boolean, label: string) =>
    `<label><input type="radio" name="autoShare" value="${shared}" aria-describedby="visibility-info"` +
    `${owner.options.allowed('autoShare') === shared ? ' checked' : ''}>${icon(shared ? 'globe' : 'lock', 17)} ${label}</label>`;
  popup.innerHTML = `
    <header class="dlg-top">
      <h2 class="dlg-title" id="storage-title">${backendEnabled ? tr('Speichern & Teilen') : tr('Speicheroptionen')}</h2>
      ${privacyEntry()}
      <button class="ico" type="button" data-dismiss autofocus aria-label="${tr('Schliessen')}">${icon('close')}</button>
    </header>
    <div class="dlg-body">
      ${backendEnabled ? `<fieldset class="solo-visibility">
        <legend>${tr('Deine Solofahrten')}</legend>
        <div>${visibility(false, tr('Privat'))}${visibility(true, tr('Öffentlich'))}</div>
        <p id="visibility-info" aria-live="polite">
          <span>${tr('Du entscheidest nach jeder Fahrt, ob du deine Zeit und dein Replay teilst.')}</span>
          <span>${tr('Nach jeder Fahrt prüft der Server automatisch Strecke und Eingaben. Deine Bestzeit mit Spitznamen, Sektoren, Auto und Replay wird öffentlich. Frühere Einträge bleiben bestehen.')}</span>
        </p>
      </fieldset>` : ''}
      ${option('hints', tr('Bedienhilfen merken'), hintDescription())}
      ${portal ? option('sync', tr('Spielstand mit CrazyGames abgleichen'), syncDescription()) : ''}
      <p id="storage-info">${tr('Du kannst alles ablehnen und trotzdem spielen. Das Spiel speichert deinen Fortschritt auch dann lokal.')}
        ${portal ? tr('CrazyGames startet seine Schnittstelle schon beim Laden.') : ''}
        ${tr('Deine Wahl kannst du jederzeit im Race Hub unter „Speicheroptionen“ ändern.')}</p>
    </div>
    <footer>
      <p id="accept-scope">${scope}</p>
      <button type="button" class="secondary" data-reject>${tr('Alle ablehnen')}</button>
      <button type="button" class="secondary" data-save>${tr('Auswahl speichern')}</button>
      <button type="button" class="secondary" data-accept lang="en" aria-describedby="accept-scope">Accept all</button>
    </footer>`;
  const lifetime = new AbortController();
  const { signal } = lifetime;
  function dismiss() {
    dismissStoragePopup = undefined;
    lifetime.abort();
    popup.close();
    popup.remove();
  }
  function save(mode: 'reject' | 'selection' | 'accept') {
    if (driver !== owner) return;
    let syncChanged = false;
    for (const input of popup.querySelectorAll<HTMLInputElement>('input[type=checkbox], input[value=true]')) {
      // Public posting always requires its own opt-in, even on "Accept all".
      const acceptStorage = mode === 'accept' && storage.includes(input.name);
      const enabled = mode !== 'reject' && (acceptStorage || input.checked);
      const current = owner.options.choice(input.name);
      if (current === enabled) continue;
      // Never regrant from an untouched checkbox after a cross-tab withdrawal.
      if (mode !== 'reject' && input.checked === input.defaultChecked) {
        if (input.defaultChecked || (current !== undefined && !acceptStorage)) continue;
      }
      applyStorageChoice(input.name, enabled);
      if (input.name === 'sync') syncChanged = true;
    }
    dismiss();
    updateWelcomeDescription();
    if (syncChanged) {
      syncProgress(platform);
      if (owner.options.allowed('sync')) {
        restoreDriver();
        if (scene === 'hub') home();
        else if (welcome && app.querySelector('.welcome') && (profile.nameConfirmed || courseGoal().finished.length ||
          selectedCustom || lookup('race-series-2', {}).mapId || seriesRound())) {
          // A restored save takes priority over the guest introduction.
          welcome.abort();
          home();
        }
      }
    }
  }
  popup.querySelector('[data-dismiss]')!.addEventListener('click', dismiss);
  popup.querySelector('[data-save]')!.addEventListener('click', () => save('selection'));
  popup.querySelector('[data-accept]')!.addEventListener('click', () => save('accept'));
  popup.querySelector('[data-reject]')!.addEventListener('click', () => save('reject'));
  popup.addEventListener('keydown', event => event.stopPropagation());
  popup.addEventListener('cancel', dismiss);
  owner.lifetime.signal.addEventListener('abort', dismiss, { signal });
  dismissStoragePopup = dismiss;
  document.body.append(popup);
  followViewport(popup, signal);
  popup.showModal();
}

function storageOptionsMarkup() {
  const choice = (purpose: string, title: string, description: string) => {
    const enabled = driver.options.allowed(purpose);
    const radio = (value: boolean, label: string) =>
      `<label class="check"><input type="radio" name="${purpose}" value="${value}"` +
      `${value === enabled ? ' checked' : ''}> ${label}</label>`;
    return `<fieldset><legend>${title}</legend><p>${description}</p><div class="fields">` +
      radio(false, tr('Ablehnen')) + radio(true, tr('Erlauben')) + '</div></fieldset>';
  };
  return `<details class="pref-section storage-options"><summary>${tr('Speicheroptionen')}</summary>` +
    sessionNote() +
    `<p>${tr('Deine Wahl gilt für dieses Profil in diesem Browser. Du kannst sie hier jederzeit ändern. Ausschalten stoppt die gewählte Funktion. Vorhandene Daten bleiben erhalten.')}</p>` +
    (portal ? `<label class="check"><input type="checkbox" id="portal-hub"${startsInHub() ? ' checked' : ''}> ` +
      tr('Nach dem Start oder Überspringen des Fahrtrainings direkt im Race Hub weitermachen. Nur in diesem Browser.') + '</label>' : '') +
    (backendEnabled ? choice('autoShare', sharingLabel(), sharingDescription()) : '') +
    choice('hints', tr('Bedienhilfen merken'),
      hintDescription()) +
    (portal ? choice('sync', tr('Spielstand mit CrazyGames abgleichen'),
      syncDescription()) : '') +
    '</details>';
}

function preferences() {
  return new Promise((resolve) => {
    const owner = driver;
    const s = { ...settings, bindings: { ...settings.bindings } };
    const controls = {
      gas: tr('Gas'), brake: tr('Bremse'), left: tr('Links'), right: tr('Rechts'),
      handbrake: tr('Handbremse'), respawn: tr('Zurücksetzen'), camera: tr('Kamera'),
    };
    const select = (key: string, title: string, choices: Record<string, string>) =>
      '<label class="field">' + title + '<select data-pref="' + key + '">' +
      Object.entries(choices).map(([value, label]) =>
        '<option value="' + value + '"' + (s[key] === value ? ' selected' : '') + '>' + label + '</option>',
      ).join('') + '</select></label>';
    const qualityNotes = {
      auto: tr('Passt Auflösung und Details an die Bildrate an.'),
      low: tr('Weniger Regentropfen und eine kleinere Auflösung. Spart Rechenleistung durch einfachere Schatten.'),
      medium: tr('Dynamische Schatten und mehr Regentropfen.'),
      high: tr('Feine Schatten und Spiegelungen von Autos und Umgebung auf nassem Asphalt.'),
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
      tr('Einstellungen'),
      '<div id="pref-game" tabindex="-1">' +
      (scene === 'play' ? '' : select('language', tr('Sprache'), {
        auto: tr('Automatisch') + ' · ' + (resolveLanguage(platform.state.locale, navigator.language) === 'de' ? 'Deutsch' : 'English'),
        de: 'Deutsch', en: 'English',
      })) +
      (scene === 'hub' ? storageOptionsMarkup() : '') +
      privacyEntry() + '</div>' +
      `<h3 id="pref-media" tabindex="-1">${tr('Bild &amp; Ton')}</h3><div class="fields graphics-prefs">` +
        select('quality', tr('Grafikqualität'), {
          auto: tr('Automatisch'), low: tr('Niedrig'), medium: tr('Mittel'), high: tr('Hoch'),
        }) +
        select('weather', tr('Wetter'), {
          dynamic: tr('Wechselhaft'), clear: tr('Klar'), overcast: tr('Bewölkt'), rain: tr('Regen'), fog: tr('Nebel'),
        }) +
        '</div><div class="graphics-note muted"><span aria-live="polite" data-quality-note></span> ' +
        `${tr('Das Wetter ändert nur Bild und Ton. Die Bodenhaftung bleibt gleich.')}</div>` +
        range('volume', tr('Lautstärke'), 0, 1) +
        ck('reducedMotion', tr('Reduzierte Kamerabewegung')) +
        ck('cameraShake', tr('Kameraerschütterungen')) +
        ck('showGhost', tr('Eigene Bestfahrt als Ghost anzeigen')) +
        '<details class="pref-section vr-prefs"' + (vrAvailable ? ' open' : '') + '><summary id="pref-vr">' +
        icon('headset', 21) + ` ${tr('VR-Cockpit')}</summary><p>` +
        (!window.isSecureContext ? `${tr('Öffne deine Spiel-Domain auf der Quest 3 über HTTPS.')} ` : '') +
        `<strong>${tr('Handtracking.')}</strong> ${tr('Lege die Controller ab. Halte beide Hände locker vor dem Oberkörper wie am Lenkrad, Daumen und Zeigefinger zunächst auseinander. Drehe zum Lenken beide Hände. Berühre rechts mit dem Daumen den Zeigefinger für Gas, links für die Bremse. Links Daumen und Mittelfinger kurz zusammenhalten öffnet das Menü.')}</p>` +
        `<p><strong>${tr('Touch-Plus-Controller.')}</strong> ${tr('Lenke mit dem linken Stick oder halte den linken Griff für das Zweihandlenkrad. Rechter Trigger gibt Gas, linker Trigger bremst. X zentriert den Sitz, B öffnet das Menü.')}</p>` +
        ck('xrComfort', tr('Horizont im Cockpit stabilisieren')) +
        ck('xrHaptics', tr('Controller-Vibration')) +
        select('xrQuality', tr('VR-Auflösung ab dem nächsten VR-Start'), {
          performance: tr('Leistung'), balanced: tr('Ausgewogen'), quality: 'Details',
        }) + '</details>' +
        `<h3 id="pref-drive" tabindex="-1">${tr('Fahrsteuerung')}</h3>` +
        ck('driveHints', tr('Jeden Fahrtipp einmal anzeigen')) +
        '<details class="pref-section driving-help"><summary>' + tr('Steuerung nachlesen') + '</summary>' +
        '<p data-drive-keys></p>' +
        '<p>' + tr('Auf dem Handy hältst du GAS gedrückt und ziehst den Regler nach links oder rechts. Mit Auto-Gas musst du nur lenken und bremsen.') + '</p>' +
        '<p>' + tr('Fahre der Reihe nach durch alle Checkpoints. Der Pfeil neben der Nummer zeigt dir bei Bedarf den Weg zurück.') + '</p>' +
        '<p data-drive-reset></p></details>' +
        ck('gasAuto', tr('Automatisch Gas geben')) +
        ck('controlsLeftHanded', tr('Pedale auf der linken Seite')) +
        range('sensitivity', tr('Lenkempfindlichkeit'), 0.3, 2) +
        range('controlSize', tr('Grösse der Touchfelder'), 0.7, 1.5) +
        `<h3 id="pref-keys" tabindex="-1">${tr('Tastenbelegung')}</h3>
          <p class="muted" id="bind-help">${tr('Wähle ein Feld und drücke die gewünschte Taste.')} ${tr('Bereits belegte Tasten werden getauscht.')}</p>
          <div class="fields key-fields">` +
        Object.entries(controls).map(([key, name]) =>
          `<label class="field">${name}<input readonly data-bind="${key}" aria-describedby="bind-help"></label>`,
        ).join('') +
        btn('reset-keys', icon('refresh', 16) + tr('Standardtasten')) + '</div>' +
        '<div class="save-settings">' + btn('saveprefs', tr('Speichern'), 'primary') + '</div>',
      () => resolve(settings),
    );
    const sections = [['game', 'Spiel'], ['media', 'Bild &amp; Ton'], ['vr', 'VR'], ['drive', 'Fahren'], ['keys', 'Tasten']];
    dialog.querySelector('.dlg-top')!.insertAdjacentHTML('beforeend',
      `<nav class="pref-links" aria-label="${tr('Einstellungen')}">` +
      sections.map(([key, name]) =>
        `<button type="button" aria-controls="pref-${key}">${tr(name)}</button>`).join('') + '</nav>');
    dialog.querySelectorAll<HTMLButtonElement>('.pref-links button').forEach(button => {
      button.onclick = () => {
        const section = document.getElementById(button.getAttribute('aria-controls')!)!;
        const details = section.closest('details');
        if (details) details.open = true;
        section.focus({ preventScroll: true });
        section.scrollIntoView({ block: 'start' });
      };
    });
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
    const keys = dialog.querySelectorAll<HTMLInputElement>('[data-bind]');
    const showKeys = () => {
      keys.forEach(field => {
        field.value = actionKeys(field.dataset.bind!, s.bindings).map(keyLabel).join(' / ');
      });
      const key = (name: string) => keyLabel(actionKeys(name, s.bindings)[0]);
      dialog.querySelector<HTMLElement>('[data-drive-keys]')!.textContent =
        tr('Halte {gas} gedrückt, um Gas zu geben. Lenke mit {left} und {right}. Mit {brake} bremst du.')
          .replace('{gas}', key('gas')).replace('{left}', key('left'))
          .replace('{right}', key('right')).replace('{brake}', key('brake'));
      dialog.querySelector<HTMLElement>('[data-drive-reset]')!.textContent =
        tr('Mit {key} oder ↺ kommst du zum letzten Checkpoint zurück. Drücke zweimal innerhalb von 1,2 Sekunden, um neu zu starten.')
          .replace('{key}', key('respawn'));
    };
    showKeys();
    keys.forEach(field => {
      const assign = (code: string) => {
        if (!bindable(code)) return notice(tr('Bitte wähle eine andere Taste.'));
        const action = field.dataset.bind!;
        const other = assignKey(s.bindings, action, code);
        showKeys();
        if (other) notice(tr('Tasten getauscht') + ' · ' + controls[action] + ' ↔ ' + controls[other]);
        else clearNotice();
      };
      // Wait for Shift to be released, so Shift+Tab can move between fields.
      let shift = '';
      field.onblur = () => { shift = ''; };
      field.onkeydown = event => {
        if (event.repeat) return;
        shift = '';
        if (event.code === 'Tab' || event.code === 'Escape' || event.isComposing ||
            event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        if (event.key === 'Shift') shift = event.code;
        else assign(event.code);
      };
      field.onkeyup = event => {
        if (shift && event.code === shift) assign(shift);
        shift = '';
      };
    });
    act('reset-keys', () => {
      s.bindings = {};
      showKeys();
      notice(tr('Standardtasten wiederhergestellt.'));
    }, dialog);
    act(
      'saveprefs',
      () => {
        if (driver !== owner) return;
        // A stale settings form must never re-enable another tab's revoked grant.
        const hub = dialog.querySelector<HTMLInputElement>('#portal-hub');
        if (hub && hub.checked !== hub.defaultChecked) store('portal-hub', hub.checked);
        let startSync = false;
        for (const input of dialog.querySelectorAll<HTMLInputElement>('.storage-options input[type=radio]:checked')) {
          if (input.defaultChecked) continue;
          const enabled = input.value === 'true';
          applyStorageChoice(input.name, enabled);
          if (input.name === 'sync') {
            owner.stop();
            startSync = enabled;
          }
        }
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
        const languageChanged = settings.language !== s.language;
        // Don't give untouched defaults a newer timestamp than a remote save.
        if (JSON.stringify(settings) !== JSON.stringify(s)) {
          Object.assign(settings, s);
          store('settings', settings);
        }
        closeDialog();
        if (startSync) {
          syncProgress(platform);
          restoreDriver();
          home();
        } else if (languageChanged) {
          setLanguage(settings.language, platform.state.locale);
          localizePage();
          refreshView();
        }
        resolve(settings);
      },
      dialog,
    );
  });
}
function editCopy(source: any) {
  const track = cloneTrack(source);
  const suffix = ' · ' + tr('Kopie');
  track.name = track.name.slice(0, 80 - suffix.length) + suffix;
  return launch('editor', { track });
}
async function launch(mode: string, options: any = {}) {
  if (mode === 'editor' && !options.resume && !options.preserveDraft && unsavedDraft()) {
    const answer = await decision(tr('Ungesicherter Entwurf'), [
      tr('Dein Entwurf bleibt erhalten. Speichere die neue Strecke vor dem Verlassen in der Bibliothek.'),
    ], [['cancel', tr('Abbrechen')], ['draft', tr('Entwurf fortsetzen')], ['keep', tr('Separat öffnen')]]);
    if (answer === 'draft') options = { resume: true };
    else if (answer === 'keep') options.preserveDraft = true;
    else return;
  }
  if (mode === 'time' && options.track) {
    const v = validateTrack(options.track);
    if (!v.ok) {
      notice(errorText(v.error));
      return;
    }
  }
  closeDialog();
  playing?.dispose();
  playing = null;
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
  const cover = options.training ? app.querySelector<HTMLElement>('.welcome') : null;
  if (cover) {
    cover.inert = true;
    cover.classList.add('launching');
    cover.querySelector('.primary')!.textContent = tr('Spiel wird geladen');
  } else app.innerHTML =
    `<main class="boot"><div class="loading-card"><h1 class="dlg-title">${tr('Spiel wird geladen')}</h1><p id="loading-label" role="status">${tr('Simulation und Bedienung …')}</p><div class="loadbar"><div style="width:0%"></div></div></div></main>`;
  try {
    let count = 0;
    const loaded = () => {
      if (token === renderEpoch && !cover) {
        count++;
        app.querySelector<HTMLElement>('.loadbar div')!.style.width =
          count * 50 + '%';
        app.querySelector('#loading-label')!.textContent =
          count === 1 ? tr('3D-Ressourcen werden vorbereitet …') : tr('Bereit');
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
    if (options.net?.status === 'closed') {
      options.gestureAudio?.dispose();
      leaveRoom();
      home();
      notice(roomError(options.net.closeReason || 'Raum geschlossen'));
      return;
    }
    const root = document.createElement('main');
    root.className = 'play-root';
    if (cover) app.append(root);
    else app.replaceChildren(root);
    localStatus = 'ready';
    scene = 'play';
    playing = m.startPlay({
      mode, root,
      onReady: () => cover?.remove(),
      settings: { ...settings, ...gameOptions },
      profile: { ...profile },
      controlsLearned: driver.controlsLearned || lookup('controls-learned', false),
      onLearnControls: () => {
        driver.controlsLearned = true;
        store('controls-learned', true);
      },
      onSettings: preferences,
      onEditTrack: editCopy,
      onSkipLesson: () => launch('editor', {
        preserveDraft: !!unsavedDraft(),
        track: { schema: 1, name: tr('Neue Strecke'), theme: options.track.theme, tiles: [] },
      }),
      onNextTrack: (course, timeTrial) => timeTrial
        ? launch('time', courseEntry(course)) : directRace(courseEntry(course)),
      onMuted: setMuted,
      onGasAuto: (enabled: boolean) => {
        settings.gasAuto = enabled;
        store('settings', settings);
      },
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
        const reason = room?.closeReason;
        if (room) updateRoomUrl();
        room = null;
        home();
        if (reason) notice(roomError(reason));
      },
      onLobby: () => {
        playing = null;
        lobby();
      },
      onRankings: !backendEnabled ? undefined : (track) => {
        playing = null;
        rankings({ track });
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
      tr('Spiel konnte nicht starten'),
      '<p>' +
        esc(errorText(e.message)) +
        `</p><p>${tr('Für die 3D-Ansicht müssen WebGL 2 und die Grafikbeschleunigung im Browser verfügbar sein.')}</p>`,
    );
    console.error(e);
  }
}
void updateVRSupport();
(navigator as Navigator & { xr?: EventTarget }).xr?.addEventListener('devicechange', updateVRSupport);
let initialInvite: string | null;
let sdkInvite = false;
let instantMultiplayer = false;
let pendingInvite: string | null = null;
async function acceptInvite(raw: string, direct: boolean) {
  const code = raw.trim().toUpperCase();
  if (!backendEnabled) {
    notice(tr('Einladung nicht verfügbar. Du kannst sofort solo fahren.'));
    return;
  }
  if (!code || code === room?.code || pendingInvite === code ||
      (dialog.open && dialog.querySelector<HTMLInputElement>('#code')?.value.toUpperCase() === code)) return;
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    const message = tr('Prüfe den sechsstelligen Raumcode.');
    if (!room && !playing && !dialog.open) {
      onlineForm(false, code.length <= 6 ? code : '');
      dialog.querySelector('#netmsg')!.textContent = message;
    } else notice(message);
    return;
  }
  const owner = driver;
  pendingInvite = code;
  try {
    if (playing || room) {
      const current = playing, previous = room;
      const answer = await decision(tr('Einladung annehmen?'), [tr('Du verlässt die aktuelle Partie.')],
        [['cancel', tr('Abbrechen')], ['join', tr('Beitreten')]]);
      if (answer !== 'join' || owner !== driver || current !== playing || previous !== room) return;
      playing?.dispose();
      playing = null;
      if (room) leaveRoom();
      home();
    }
    if (scene === 'loading' || document.querySelector('.decision[open]')) {
      notice(tr('Raumcode') + ' · ' + code);
      return;
    }
    const join = onlineForm(false, code);
    if (direct || (canPublish() && roomTicket(code))) await join?.(code);
  } finally {
    if (pendingInvite === code) pendingInvite = null;
  }
}
async function enterHub(firstLoad: boolean, lifetime: AbortSignal) {
  const invite = initialInvite;
  initialInvite = null;
  const friends = instantMultiplayer && backendEnabled;
  instantMultiplayer = false;
  const owner = driver;
  const named = profile.nameConfirmed && profile.name.trim();
  const training = firstLoad && !named && !invite && !friends && !hasResume() &&
    !selectedCustom && !lookup('controls-learned', false) && !courseGoal().finished.length &&
    !(portal && (startsInHub() || lookup('portal-course', '') ||
      lookup('race-series-2', {}).mapId || seriesRound() || readDraft()));
  if (!named && (training || !portal)) {
    const drive = await welcomeDriver(backendEnabled ? invite : null, training, lifetime);
    if (lifetime.aborted || driver !== owner) return;
    // Save only an explicit start or skip. A stored false is a lasting opt-out.
    if (portal && lookup('portal-hub', null) === null) store('portal-hub', true);
    if (drive) {
      await launch('time', { mapId: 'palm-sprint', training: true, onFirstResult: firstResult });
      return;
    }
  }
  home();
  setTimeout(warmUpGame, 150);
  if (invite) await acceptInvite(invite, sdkInvite);
  else if (friends) await startFriendsLobby();
}
function restoreDriver() {
  const { account, locale, device } = platform.state;
  pickedCourse = false;
  ({ profile, settings, gameOptions, selectedCustom, courseIndex, customQuick } = readDriver());
  invalidateCommunity();
  selectedBoard = undefined;
  const { dataset } = document.documentElement;
  dataset.locale = locale;
  localizePage();
  dataset.device = device;
  dataset.driver = account ? 'account' : 'guest';
}
function enterDriver(firstLoad = false) {
  const { account } = platform.state;
  // Loading a save can also change the language used for its warnings.
  selectDriver(account, message => {
    const owner = driver;
    // A background storage warning stays available in the profile. It must
    // not replace feedback on a player's action (e.g. an unavailable invite).
    queueMicrotask(() => { if (owner === driver && !toastTarget) notice(tr(message)); });
  });
  if (portal) syncProgress(platform);
  restoreDriver();
  const welcome = new AbortController();
  driver.lifetime.signal.addEventListener('abort', () => welcome.abort(), { once: true });
  // Do not cover an invitation or the separate multiplayer permission prompt.
  const ask = firstLoad && !initialInvite && !instantMultiplayer;
  void enterHub(firstLoad, welcome.signal).catch(report);
  if (ask) showStoragePopup(welcome);
}

async function start() {
  window.addEventListener('online', () => driver.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) driver.flush();
  });
  window.addEventListener('pagehide', event => {
    driver.flush();
    if (!event.persisted) platform.dispose();
  });
  // Claim the static welcome before the download fallback runs. Keep a
  // pristine copy for account changes, without the previous driver's input.
  const boot = document.getElementById('boot')!;
  boot.removeAttribute('id');
  const welcome = boot.cloneNode(true);
  if (portal) {
    boot.hidden = true;
    const loading = document.createElement('div');
    loading.setAttribute('role', 'status');
    loading.className = 'portal-loading';
    loading.textContent = 'Build & Race …';
    boot.before(loading);
    await platform.init();
    loading.remove();
    if (!boot.isConnected) return;
  }
  if (platform.offline) disableBackend();
  document.documentElement.dataset.backend = backendEnabled ? 'online' : 'solo';
  const invitedRoom = platform.initialRoom();
  sdkInvite = !!invitedRoom;
  initialInvite = invitedRoom || new URL(location.href).searchParams.get('room');
  instantMultiplayer = platform.instantMultiplayer;
  if (instantMultiplayer) {
    // Consume the SDK launch flag once. A reload after leaving this party
    // must not start another one or change unrelated host parameters.
    const url = new URL(location.href);
    if (url.searchParams.has('instantJoin')) {
      url.searchParams.delete('instantJoin');
      history.replaceState(history.state, '', url);
    }
  }
  if (backendEnabled) platform.onRoomInvite(code => { void acceptInvite(code, true).catch(report); });
  enterDriver(true);
  if (portal) window.addEventListener('storage', event => {
    // Rebind only this profile's sync handlers. Leave a running race or editor intact.
    if (driver.options.affectedBy('sync', event)) syncProgress(platform);
  });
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
    document.title = tr(originalTitle);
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
