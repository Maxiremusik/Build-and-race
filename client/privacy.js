import { icon } from './icons.ts';
import { language, tr } from './i18n.js';

const resource = () => language === 'en' ? 'datenschutz?lang=en' : 'datenschutz';

export function privacyEntry() {
  const label = tr('Datenschutz');
  return `<a class="privacy-entry" href="/${resource()}" target="_blank" rel="noopener noreferrer" aria-label="${tr('Datenschutz (neuer Tab)')}">${label}${icon('go', 16)}</a>`;
}
