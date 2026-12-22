import { driver } from './driver.js';
import { icon } from './icons';
import { tr } from './i18n.js';
import { privacyEntry } from './privacy.js';
import { followViewport } from './viewport.js';

export function hintDescription() {
  return tr('Dein Browser merkt sich Tipps, Trainingsschritte und deine Lieblingsbauteile im Editor.');
}

type Choices = {
  hints: boolean;
  sharing: boolean;
  onStorage: (enabled: boolean) => void;
  onSharing: (share: boolean) => void;
  onFinish: () => void;
};

// Keep a single modal open so the intro and its audio wait for both answers.
// Each answer takes effect independently. Closing skips unanswered questions.
export function showChoices({ hints, sharing, onStorage, onSharing, onFinish }: Choices) {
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
          ${hints && sharing ? `<small>${step} / 2</small>` : ''}${title}
        </h2>
        <button class="ico" type="button" data-dismiss aria-label="${tr('Schliessen')}">${icon('close')}</button>
      </header>
      <div class="dlg-body">${content}</div>${footer}`;
    popup.querySelector<HTMLButtonElement>('[data-dismiss]')!.onclick = finish;
    if (popup.open) popup.querySelector('h2')!.focus();
  }
  function storageStep() {
    const value = driver.options.choice('hints');
    const status = value === undefined ? '' : `<em>${value ? tr('Aktiv') : tr('Inaktiv')}</em>`;
    render(1, tr('Was dürfen wir speichern?'), `
      <div class="storage-feature">${icon('star', 22)}
        <div><strong>${tr('Tipps und Favoriten')}</strong> ${status}<p>${hintDescription()}</p></div>
      </div>
      <p class="storage-note">${tr('Dein Fortschritt bleibt auf diesem Gerät gespeichert.')}</p>`, `<div><div class="choice-links">${privacyEntry()}</div>
      <footer>
        <button class="secondary" data-reject>${tr('Ablehnen')}</button>
        <button class="secondary" data-accept>${tr('Erlauben')}</button>
      </footer></div>`);
    function save(enabled: boolean) {
      onStorage(enabled);
      if (sharing && !driver.options.answered('autoShare')) sharingStep();
      else finish();
    }
    popup.querySelector<HTMLButtonElement>('[data-reject]')!.onclick = () => save(false);
    popup.querySelector<HTMLButtonElement>('[data-accept]')!.onclick = () => save(true);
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
  if (hints) storageStep();
  else sharingStep();
  popup.addEventListener('keydown', event => event.stopPropagation());
  popup.addEventListener('cancel', finish);
  driver.lifetime.signal.addEventListener('abort', dismiss, { signal });
  document.body.append(popup);
  followViewport(popup, signal);
  popup.showModal();
  return dismiss;
}
