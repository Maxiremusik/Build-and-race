import { PUBLICATION_CHOICE } from './storage-options.js';
import { driver } from './driver.js';
import { followViewport } from './viewport.js';
import { tr } from './i18n.js';
import { privacyEntry } from './privacy.js';
import { writeChecked } from './web-storage.js';

// This local decision never travels with a cloud save or an exported track.
export function publicationChoice(owner = driver) {
  return owner.options.choice(PUBLICATION_CHOICE) ?? null;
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

export function publicationChanged(event) {
  if (driver.options.affectedBy(PUBLICATION_CHOICE, event) || driver.options.affectedBy('autoShare', event))
    invalidatePublication();
}

export function setPublication(allow) {
  invalidatePublication();
  if (!allow && autoShare()) driver.options.set('autoShare', false);
  driver.options.set(PUBLICATION_CHOICE, allow);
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

export async function requirePublication(name, { lobby = false, friends = false } = {}) {
  const owner = driver;
  if (!canPublish(owner)) {
    // Joining a room (including an automatic invitation) is not a request
    // to revise a previous answer. Only an explicit change may ask again.
    const allowed = lobby && owner.options.answered(PUBLICATION_CHOICE)
      ? false : await choosePublication(name, friends);
    if (lobby && allowed === false) throw Error('Freigabe erforderlich.');
    if (!allowed || !canPublish(owner)) throw Error('Keine Veröffentlichung.');
  }
  return owner;
}
