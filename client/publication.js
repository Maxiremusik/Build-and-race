import { PUBLICATION_VERSION } from '../shared/publication.js';
import { driver } from './driver.js';
import { tr } from './i18n.js';

const choiceKey = 'buildrace.publication.v' + PUBLICATION_VERSION;

// This local decision never travels with a cloud save or an exported track.
export function publicationChoice(owner = driver) {
  const value = owner.saves.read(choiceKey);
  return typeof value === 'boolean' ? value : null;
}

export function canPublish(owner = driver) {
  return owner === driver && publicationChoice(owner) === true;
}

// Separate, non-secret marker for the lifetime of this guest's credentials.
// An SDK login uses memory-only credentials. Never put a bearer in a resume.
export function runIdentity(owner = driver) {
  if (owner.runId) return owner.runId;
  const key = 'br.local-driver';
  try { owner.runId = owner.credentials.getItem(key); } catch {}
  if (!owner.runId) {
    owner.runId = Array.from(crypto.getRandomValues(new Uint8Array(16)),
      n => n.toString(16).padStart(2, '0')).join('');
    try { owner.credentials.setItem(key, owner.runId); } catch {}
  }
  return owner.runId;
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
  return new Promise(resolve => {
    const cancel = () => dialog.close();
    owner.lifetime.signal.addEventListener('abort', cancel);
    dialog.onclose = () => {
      owner.lifetime.signal.removeEventListener('abort', cancel);
      dialog.remove();
      resolve(owner === driver ? dialog.returnValue : '');
    };
    dialog.showModal();
  });
}

export async function choosePublication(name) {
  const owner = driver;
  const choice = await decision(tr('Was wird öffentlich?'), [
    tr('Spitzname genügt. Verwende keine persönlichen Daten.') + ' ' + tr('Fahrername') + ' · ' + name,
    tr('Solo bleibt privat. Nur beim Teilen sendest du Strecke und Eingaben. Andere sehen Name, Bestzeit, Sektoren, Auto und Replay.'),
    tr('In der Lobby sehen Mitspieler deinen Namen (angemeldet den CrazyGames-Namen), deine Fahrt und die gewählte Strecke. In offenen Räumen sind Host und Kurs öffentlich. Online-Bestzeiten und Replays erscheinen auch aus privaten Räumen in der Rangliste.'),
    tr('Veröffentlichte Kurse zeigen Name, Titel und Layout. Der Server braucht deinen Gastschlüssel zur Zuordnung und Eingaben zur Prüfung. Beides bleibt für andere unsichtbar.'),
    tr('Die Wahl gilt für dieses Profil auf diesem Gerät. Im Fahrerprofil kannst du sie ändern und eine Löschung beantragen. Widerruf und lokales Löschen entfernen keine Veröffentlichungen.'),
  ], [
    ['deny', tr('Privat bleiben')], ['allow', tr('Freigeben')], ['cancel', tr('Abbrechen')],
  ]);
  if (owner !== driver || (choice !== 'allow' && choice !== 'deny')) return;
  owner.saves.write(choiceKey, choice === 'allow');
  return choice === 'allow';
}

export async function requirePublication(name) {
  const owner = driver;
  if (!canPublish(owner)) {
    const allowed = await choosePublication(name);
    if (!allowed || !canPublish(owner)) throw Error('Keine Veröffentlichung.');
  }
  return owner;
}
