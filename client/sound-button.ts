import { tr } from './i18n.js';
import { icon } from './icons';

export function paintMute(button: HTMLButtonElement, muted: boolean) {
  const title = muted ? tr('Spielton einschalten') : tr('Spielton stummschalten');
  if (button.title === title) return;
  button.title = title;
  button.setAttribute('aria-label', button.title);
  button.setAttribute('aria-pressed', String(muted));
  button.innerHTML = icon(muted ? 'muted' : 'sound');
}
