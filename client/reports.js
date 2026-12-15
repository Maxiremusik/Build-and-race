import { apiFetch } from './backend.js';
import { driver } from './driver.js';
import { guestRequest } from './guest-api.js';
import { tr, errorText } from './i18n.js';
import { decision } from './publication.js';

export function reportButton(label, reference, kinds) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'linkbtn report';
  button.textContent = tr('Melden');
  button.setAttribute('aria-label', tr('Melden') + ' · ' + label);
  const reasons = { driver: tr('Fahrername'), title: tr('Streckentitel'), layout: tr('Streckenlayout') };
  button.onclick = async () => {
    const owner = driver;
    const kind = await decision(tr('Inhalt melden'), [
      label, tr('Was soll geprüft werden? Wir senden nur die Auswahl und den Verweis auf den Eintrag.'),
    ], [...kinds.map(key => [key, reasons[key]]), ['cancel', tr('Abbrechen')]]);
    if (!kinds.includes(kind) || driver !== owner) return;
    button.disabled = true;
    try {
      const response = await apiFetch('community/reports', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, ...reference }),
      });
      if (!response.ok) throw Error((await response.json()).error);
      button.textContent = tr('Gemeldet');
      button.removeAttribute('aria-label');
    } catch (error) {
      button.disabled = false;
      button.textContent = errorText(error.message);
    }
  };
  return button;
}

export async function requestErasure(button) {
  const owner = driver;
  const choice = await decision(tr('Serverdaten löschen lassen?'), [
    tr('Der Betreiber erhält deine Anfrage für dieses Gastprofil samt Kursen, Wertungen, Replays, Stimmen und Rennarchiv. Lokale und CrazyGames-Spielstände bleiben erhalten.'),
    tr('Fragen oder frühere Gastprofile? Nutze Impressum und Kontakt. Teile niemals deinen Gastschlüssel.'),
  ], [['cancel', tr('Abbrechen')], ['erase', tr('Löschung beantragen')]]);
  if (choice !== 'erase' || owner !== driver) return;
  button.disabled = true;
  try {
    const { receipt } = await guestRequest('community/erasure', { confirm: true }, undefined, true);
    button.textContent = tr('Löschung beantragt');
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.style.overflowWrap = 'anywhere';
    status.textContent = tr('Vorgangsnummer') + ' · ' + receipt;
    button.after(status);
  } catch (error) {
    button.textContent = errorText(error.message);
    button.disabled = false;
  }
}
