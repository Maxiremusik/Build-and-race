import { driver } from './driver.js';
import { apiFetch } from './backend.js';
import { guestKey, guestRequest } from './guest-api.js';
import { tr, errorText } from './i18n.js';
import { canPublish, choosePublication, publicationChoice } from './publication.js';
import { platformProfile } from './session.js';
import { followViewport } from './viewport.js';

function element(tag, text, cls = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}

export function closePublicDialog() {
  document.querySelector('dialog.public-dialog[open]')?.close();
}

// A separate native dialog also works over the editor, the finish screen and
// an already open track briefing. Escape cancels without granting anything.
function ask(title, paragraphs, choices) {
  closePublicDialog();
  const owner = driver;
  const dialog = document.createElement('dialog');
  dialog.className = 'public-dialog';
  dialog.setAttribute('aria-label', title);
  const heading = element('h2', title, 'dlg-title');
  heading.tabIndex = -1;
  heading.autofocus = true;
  dialog.append(heading);
  for (const text of paragraphs) dialog.append(element('p', text));
  const actions = element('div', '', 'form-actions');
  for (const [value, label] of choices) {
    const button = element('button', label, 'secondary');
    button.type = 'button';
    button.dataset.choice = value;
    button.onclick = () => dialog.close(value);
    actions.append(button);
  }
  dialog.append(actions);
  document.body.append(dialog);
  const controller = new AbortController();
  followViewport(dialog, controller.signal);
  return new Promise(resolve => {
    dialog.onclose = () => {
      controller.abort();
      dialog.remove();
      resolve(driver === owner ? dialog.returnValue : '');
    };
    dialog.showModal();
  });
}

export async function publicationDialog() {
  const current = publicationChoice();
  const status = current === 'allow' ? tr('Freigabe aktiv') :
    current === 'deny' ? tr('Freigabe abgelehnt') : tr('Noch keine Freigabe');
  const answer = await ask(tr('Online-Freigabe'), [
    status + ' · ' + tr('Verwende einen Spitznamen ohne persönliche Angaben.'),
    tr('Solo bleibt privat. Nur wenn du eine Fahrt teilst, prüft der Server Strecke und Eingaben. Öffentlich sind Fahrername, Bestzeit, Sektoren und Replay mit Auto und Farbe.'),
    tr('Online sehen Mitspieler deinen Namen, dein Auto, die Fahrt und den Kurs. Auch in privaten Räumen werden Bestzeiten und Replays automatisch öffentlich. Öffentliche Lobbys zeigen Host, Kurs, Raumcode und Fahrerzahl.'),
    tr('Veröffentlichte Strecken zeigen allen deinen Fahrernamen, Titel und Layout. Bewertungen zählen ohne Namen. Der Server nutzt Gastschlüssel und Eingaben zur Zuordnung und Prüfung. Andere sehen sie nicht.'),
    ...(platformProfile === 'crazygames' ? [tr('Die private Spielstandsicherung bei CrazyGames ist unabhängig von dieser Freigabe.')] : []),
    tr('Im Fahrerprofil kannst du die Freigabe ändern und Löschung beantragen. Widerruf und Löschen der Browserdaten entfernen keine veröffentlichten Einträge.'),
  ], [['deny', tr('Ablehnen')], ['allow', tr('Freigeben')]]);
  if (answer) choosePublication(answer === 'allow');
  return answer === 'allow';
}

export async function requestPublication() {
  const owner = driver;
  if (!canPublish() && !await publicationDialog()) return false;
  return canPublish(owner);
}

export async function requestDeletion() {
  const owner = driver;
  const message = tr('Für Auskunft, Berichtigung oder bei verlorenem Zugang nutze den Kontakt im Impressum. Gib niemals Schlüssel weiter.');
  const ok = [['', tr('Schliessen')]];
  if (!guestKey()) return ask(tr('Löschung beantragen'), [tr('Kein Gastschlüssel in diesem Profil.'), message], ok);
  const answer = await ask(tr('Löschung beantragen'), [
    tr('Der Betreiber erhält einen Antrag für dieses Gastprofil mit Zeiten, Replays, Strecken, Archiv und Bewertungen. Deine lokalen Daten bleiben erhalten.'), message,
  ], [['', tr('Abbrechen')], ['delete', tr('Antrag senden')]]);
  if (answer !== 'delete' || owner !== driver) return;
  try {
    const result = await guestRequest('community/deletion', { confirm: true }, undefined, true);
    await ask(tr('Antrag gesendet'), [tr('Vorgangsnummer') + ' · ' + result.id, message], ok);
  } catch (error) {
    if (owner === driver) await ask(tr('Aktion fehlgeschlagen.'), [errorText(error.message)], ok);
  }
}

export function reportButton(target, label, kinds) {
  const button = element('button', tr('Melden'), 'linkbtn report');
  button.type = 'button';
  button.dataset.report = '';
  button.setAttribute('aria-label', tr('Melden') + ' · ' + label);
  button.onclick = async () => {
    const categories = { driver: tr('Fahrername'), title: tr('Streckentitel'), layout: tr('Streckenlayout') };
    const kind = await ask(tr('Inhalt melden'), [
      label, tr('Wähle den problematischen Inhalt. Wir senden nur die Kategorie und den Verweis auf den Eintrag.'),
    ], [['', tr('Abbrechen')], ...kinds.map(k => [k, categories[k]])]);
    if (!kind || !button.isConnected) return;
    button.disabled = true;
    try {
      const response = await apiFetch('community/reports', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, ...target }),
      });
      if (!response.ok) throw Error();
      button.textContent = tr('Gemeldet');
    } catch { button.textContent = tr('Erneut versuchen'); }
    finally { button.disabled = false; }
  };
  return button;
}
