import { PUBLICATION_VERSION } from '../shared/publication.js';
import { driver } from './driver.js';
import { followViewport } from './viewport.js';
import { tr } from './i18n.js';
import { privacyEntry } from './privacy.js';
import { writeChecked } from './web-storage.js';

const choiceKey = 'buildrace.publication.v' + PUBLICATION_VERSION;

// This local decision never travels with a cloud save or an exported track.
export function publicationChoice(owner = driver) {
  if (owner.sessionChoice !== undefined) return owner.sessionChoice;
  try {
    const value = owner.choices.getItem(owner.choicePrefix + choiceKey);
    return value === 'true' ? true : value === 'false' ? false : null;
  } catch { return null; }
}

export function canPublish(owner = driver, revision = owner.publicationRevision) {
  return owner === driver && revision === owner.publicationRevision && publicationChoice(owner) === true;
}

// A manual publication grant from an older session never enables automatic uploads.
export function autoShare(owner = driver, revision = owner.publicationRevision) {
  return owner === driver && revision === owner.publicationRevision && owner.options.allowed('autoShare');
}

export function setAutoShare(enabled) {
  invalidatePublication();
  driver.options.set('autoShare', enabled);
}

export function invalidatePublication() {
  driver.publication.abort();
  driver.publication = new AbortController();
  driver.publicationRevision++;
}

export function publicationChanged(key) {
  if (key === null || key === driver.choicePrefix + choiceKey) invalidatePublication();
}

export function setPublication(allow) {
  invalidatePublication();
  if (!allow && autoShare()) driver.options.set('autoShare', false);
  const key = driver.choicePrefix + choiceKey;
  try {
    writeChecked(driver.choices, key, JSON.stringify(allow));
    driver.sessionChoice = undefined;
  } catch {
    // Keep failed writes out of the save overlay shared between logins.
    driver.sessionChoice = allow;
    try { writeChecked(driver.choices, key, null); } catch {}
    driver.warn('Speicherwahl nur für diese Sitzung geändert. Prüfe sie beim nächsten Start.');
  }
}

export function resetRecordingOwner() {
  driver.runId = undefined;
  try { writeChecked(driver.credentials, 'br.local-driver', null); }
  catch { driver.runId = newRunId(); }
}

const newRunId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  n => n.toString(16).padStart(2, '0')).join('');

// Separate, non-secret marker for the lifetime of this guest's credentials.
// An SDK login uses memory-only credentials. Never put a bearer in a resume.
export function runIdentity(owner = driver) {
  const key = 'br.local-driver';
  if (owner.runId) return owner.runId;
  try {
    const saved = owner.credentials.getItem(key);
    if (saved) return saved;
  } catch {}
  const fresh = newRunId();
  try { writeChecked(owner.credentials, key, fresh); }
  catch { owner.runId = fresh; }
  return fresh;
}

// A separate native modal preserves the open editor, race result or invite.
export function decision(title, paragraphs, actions) {
  const owner = driver;
  const dialog = document.createElement('dialog');
  dialog.className = 'decision';
  dialog.setAttribute('aria-label', title);
  dialog.addEventListener('keydown', event => event.stopPropagation());
  const heading = document.createElement('h2');
  heading.textContent = title;
  // Keep the explanation in view when the buttons are below the fold.
  heading.tabIndex = -1;
  heading.autofocus = true;
  dialog.append(heading);
  for (const text of paragraphs) {
    const p = document.createElement('p');
    p.textContent = text;
    dialog.append(p);
  }
  dialog.insertAdjacentHTML('beforeend', privacyEntry());
  const bar = document.createElement('div');
  bar.className = 'form-actions';
  for (const [id, label] of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.dataset.decision = id;
    button.textContent = label;
    button.onclick = () => dialog.close(id);
    bar.append(button);
  }
  dialog.append(bar);
  document.body.append(dialog);
  const viewport = new AbortController();
  followViewport(dialog, viewport.signal);
  return new Promise(resolve => {
    const cancel = () => dialog.close();
    owner.lifetime.signal.addEventListener('abort', cancel);
    dialog.onclose = () => {
      owner.lifetime.signal.removeEventListener('abort', cancel);
      viewport.abort();
      dialog.remove();
      resolve(owner === driver ? dialog.returnValue : '');
    };
    dialog.showModal();
  });
}

export const friendsNotice = () => tr('Deine Lobby steht nicht in der öffentlichen Liste. CrazyGames erhält den Raumcode, damit Freunde beitreten können. Auch andere mit dem Code können mitspielen.');

export async function choosePublication(name, friends = false) {
  const owner = driver;
  const current = publicationChoice();
  const choice = await decision(tr('Was wird öffentlich?'), [
    current === null ? tr('Noch keine Freigabe') : current ? tr('Freigabe aktiv') : tr('Freigabe abgelehnt'),
    tr('Spitzname genügt. Verwende keine persönlichen Daten.') + ' ' + tr('Fahrername') + ' · ' + name,
    ...(friends ? [friendsNotice()] : []),
    autoShare() ? tr('Automatisches Teilen ist aktiv. „Privat bleiben“ schaltet es aus.') : tr('Solo bleibt privat. Nur beim Teilen sendest du Strecke und Eingaben. Andere sehen Name, Bestzeit, Sektoren, Auto und Replay.'),
    tr('In der Lobby sehen Mitspieler deinen Namen (angemeldet den CrazyGames-Namen), deine Fahrt und die gewählte Strecke. In offenen Räumen sind Host und Kurs öffentlich. Online-Bestzeiten und Replays erscheinen auch aus privaten Räumen in der Rangliste.'),
    tr('Veröffentlichte Kurse zeigen Name, Titel und Layout. Der Server braucht deinen Gastschlüssel zur Zuordnung und Eingaben zur Prüfung. Beides bleibt für andere unsichtbar.'),
    tr('Teile nur Inhalte, die du veröffentlichen darfst. Keine persönlichen Angaben, Beleidigungen, Hassbotschaften oder sexuellen Inhalte.'),
    tr('Die Wahl gilt für dieses Profil auf diesem Gerät. Im Fahrerprofil kannst du sie ändern und eine Löschung beantragen. Widerruf und lokales Löschen entfernen keine Veröffentlichungen.'),
  ], [
    ['deny', tr('Privat bleiben')], ['allow', tr('Freigeben')], ['cancel', tr('Abbrechen')],
  ]);
  if (owner !== driver || (choice !== 'allow' && choice !== 'deny')) return;
  setPublication(choice === 'allow');
  return choice === 'allow';
}

export async function requirePublication(name, friends = false) {
  const owner = driver;
  if (!canPublish(owner)) {
    const allowed = await choosePublication(name, friends);
    if (!allowed || !canPublish(owner)) throw Error('Keine Veröffentlichung.');
  }
  return owner;
}
