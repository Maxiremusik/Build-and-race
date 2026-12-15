import { getPlatformProfile } from '../shared/platform.js';
import { legalFetch } from './backend.js';
import { driver } from './driver.js';
import { icon } from './icons.ts';
import { language, tr } from './i18n.js';
import { followViewport } from './viewport.js';

const resource = () => language === 'en' ? 'datenschutz?lang=en' : 'datenschutz';

export function privacyEntry() {
  const label = tr('Datenschutz');
  if (getPlatformProfile() === 'crazygames')
    return `<button type="button" class="privacy-entry" aria-haspopup="dialog">${label}</button>`;
  return `<a class="privacy-entry" href="/${resource()}" target="_blank" rel="noopener noreferrer" aria-label="${tr('Datenschutz (neuer Tab)')}">${label}${icon('go', 16)}</a>`;
}

// Stack over the current settings, publication prompt or result. The browser
// restores focus to the trigger without rebuilding any of those views.
export function showPrivacy() {
  const dialog = document.createElement('dialog');
  dialog.className = 'privacy-dialog';
  dialog.setAttribute('aria-label', tr('Datenschutz'));
  dialog.addEventListener('keydown', event => event.stopPropagation());
  const header = document.createElement('header');
  header.className = 'dlg-top';
  const heading = document.createElement('h2');
  heading.className = 'dlg-title';
  heading.textContent = tr('Datenschutz');
  const close = document.createElement('button');
  close.className = 'linkbtn';
  close.textContent = tr('Schliessen');
  close.onclick = () => dialog.close();
  header.append(heading, close);
  const content = document.createElement('div');
  content.className = 'dlg-body';
  dialog.append(header, content);
  document.body.append(dialog);

  const lifetime = new AbortController();
  const { signal } = lifetime;
  followViewport(dialog, signal);
  driver.lifetime.signal.addEventListener('abort', () => dialog.close(), { signal });
  dialog.onclose = () => {
    lifetime.abort();
    dialog.remove();
  };
  dialog.showModal();

  async function load() {
    content.textContent = tr('Angaben werden geladen …');
    try {
      const response = await legalFetch('datenschutz', signal, language);
      if (!response.ok) throw Error();
      const { intro, warning, sections } = await response.json();
      const add = (parent, tag, text) => {
        const el = document.createElement(tag);
        el.textContent = text;
        parent.append(el);
        return el;
      };
      content.replaceChildren();
      add(content, 'p', intro);
      if (warning) add(content, 'p', warning).className = 'draft';
      for (const [index, [title, ...paragraphs]] of sections.entries()) {
        const details = document.createElement('details');
        details.open = index === 0;
        add(details, 'summary', title);
        for (const paragraph of paragraphs) add(details, 'p', paragraph);
        content.append(details);
      }
    } catch {
      if (signal.aborted) return;
      content.textContent = tr('Die Angaben konnten nicht geladen werden.');
      content.setAttribute('role', 'alert');
      const retry = document.createElement('button');
      retry.className = 'secondary';
      retry.textContent = tr('Erneut versuchen');
      retry.onclick = () => {
        close.focus();
        content.removeAttribute('role');
        void load();
      };
      content.append(retry);
    }
  }
  void load();
}
