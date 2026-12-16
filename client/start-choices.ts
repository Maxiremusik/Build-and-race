import { driver } from './driver.js';
import { icon } from './icons';
import { tr } from './i18n.js';
import { privacyEntry } from './privacy.js';
import { followViewport } from './viewport.js';

export function hintDescription() {
  return tr('Dein Browser merkt sich Tipps, Trainingsschritte und deine Lieblingsbauteile im Editor.');
}

export function syncDescription() {
  return tr('CrazyGames erhält auch ältere Spielstände mit Fahrername, Auto, Einstellungen, Bestzeiten, Zwischenzeiten, Rennserien und Strecken. Beim Anmelden kann dein Gastspielstand ins Konto übernommen werden.');
}

type Choices = {
  hints: boolean;
  sync: boolean;
  sharing: boolean;
  portal: boolean;
  onStorage: (hints: boolean, sync: boolean) => void;
  onSharing: (share: boolean) => void;
  onFinish: () => void;
};

// Keep a single modal open so the intro and its audio wait for both answers.
// Each answer takes effect independently. Closing skips unanswered questions.
export function showChoices({ hints, sync, sharing, portal, onStorage, onSharing, onFinish }: Choices) {
  const storage = hints || sync;
  const popup = document.createElement('dialog');
  popup.className = 'storage-popup';
  popup.setAttribute('aria-labelledby', 'storage-title');
  const lifetime = new AbortController();
  const { signal } = lifetime;

  function dismiss() {
    lifetime.abort();
    popup.close();
    popup.remove();
  }
  function finish() {
    dismiss();
    onFinish();
  }
  function render(step: number, title: string, content: string, footer = '') {
    popup.innerHTML = `
      <header class="dlg-top">
        <h2 class="dlg-title" tabindex="-1" autofocus id="storage-title">
          ${storage && sharing ? `<small>${step} / 2</small>` : ''}${title}
        </h2>
        <button class="ico" type="button" data-dismiss aria-label="${tr('Schliessen')}">${icon('close')}</button>
      </header>
      <div class="dlg-body">${content}</div>${footer}`;
    popup.querySelector<HTMLButtonElement>('[data-dismiss]')!.onclick = finish;
    if (popup.open) popup.querySelector('h2')!.focus();
  }
  function storageStep() {
    const both = hints && sync;
    const oneRemaining = portal && !both;
    const feature = (key: string, glyph: string, title: string, info: string) => {
      const value = driver.options.choice(key);
      const status = value === undefined ? '' : `<em>${value ? tr('Aktiv') : tr('Inaktiv')}</em>`;
      return `<div class="storage-feature">${icon(glyph, 22)}
        <div><strong>${title}</strong> ${status}<p>${info}</p></div></div>`;
    };
    render(1, tr('Was dürfen wir speichern?'), `
      <div class="storage-features">
        ${hints ? feature('hints', 'star', tr('Tipps und Favoriten'), hintDescription()) : ''}
        ${sync ? feature('sync', 'refresh', tr('Spielstand bei CrazyGames'),
          tr('CrazyGames gleicht deine Spielstände mit Name, Auto, Zeiten und Strecken ab.')) : ''}
      </div>
      <p class="storage-note">${tr('Dein Fortschritt bleibt auf diesem Gerät gespeichert.')}
        ${portal ? tr('Die Verbindung zu CrazyGames startet beim Laden.') : ''}</p>
      `, `<div><div class="choice-links">${privacyEntry()}
        ${both ? `<button class="storage-entry" data-customize aria-expanded="false" aria-controls="single-purpose">${tr('Einzeln auswählen')}</button>` : ''}
      </div>
      <footer>
        ${both ? `<div id="single-purpose" hidden>
          <button class="secondary" data-hints>${tr('Nur Tipps und Favoriten')}</button>
          <button class="secondary" data-sync>${tr('Nur Spielstand abgleichen')}</button>
        </div>` : ''}
        <button class="secondary" data-reject>${oneRemaining ? tr('Ablehnen') : tr('Alle ablehnen')}</button>
        <button class="secondary" data-accept>${oneRemaining ? tr('Erlauben') : tr('Alle akzeptieren')}</button>
      </footer></div>`);
    function save(allowHints: boolean, allowSync: boolean) {
      onStorage(allowHints, allowSync);
      if (sharing && !driver.options.answered('autoShare')) sharingStep();
      else finish();
    }
    popup.querySelector<HTMLButtonElement>('[data-reject]')!.onclick = () => save(false, false);
    popup.querySelector<HTMLButtonElement>('[data-accept]')!.onclick = () => save(hints, sync);
    if (both) {
      const customize = popup.querySelector<HTMLButtonElement>('[data-customize]')!;
      const single = popup.querySelector<HTMLElement>('#single-purpose')!;
      customize.onclick = () => {
        single.hidden = !single.hidden;
        customize.setAttribute('aria-expanded', String(!single.hidden));
      };
      popup.querySelector<HTMLButtonElement>('[data-hints]')!.onclick = () => save(true, false);
      popup.querySelector<HTMLButtonElement>('[data-sync]')!.onclick = () => save(false, true);
    }
  }
  function sharingStep() {
    const answer = (share: boolean, label: string, description: string) => `
      <button class="secondary sharing-answer" data-share="${share}" aria-label="${label}" aria-describedby="share-${share}">
        ${icon(share ? 'podium' : 'lock', 24)}
        <span><strong>${label}</strong><span id="share-${share}">${description}</span></span>
        ${icon('right', 20)}
      </button>`;
    render(2, tr('Solo-Bestzeiten teilen?'), `
      ${answer(false, tr('Privat bleiben'), tr('Du entscheidest nach jeder Fahrt selbst, ob du sie teilst.'))}
      ${answer(true, tr('Automatisch teilen'), tr('In der Rangliste sehen alle deinen Spitznamen, deine Best- und Zwischenzeiten, dein Auto und dein Replay.'))}
      <p class="storage-note">${tr('Beim automatischen Teilen prüft der Server nach jeder Solofahrt die Strecke und deine Eingaben. Du kannst die Automatik im Fahrerprofil ausschalten. Frühere Einträge bleiben öffentlich.')}</p>
      ${privacyEntry()}`);
    for (const button of popup.querySelectorAll<HTMLButtonElement>('[data-share]')) {
      button.onclick = () => {
        onSharing(button.dataset.share === 'true');
        finish();
      };
    }
  }
  if (storage) storageStep();
  else sharingStep();
  popup.addEventListener('keydown', event => event.stopPropagation());
  popup.addEventListener('cancel', finish);
  driver.lifetime.signal.addEventListener('abort', dismiss, { signal });
  document.body.append(popup);
  followViewport(popup, signal);
  popup.showModal();
  return dismiss;
}
