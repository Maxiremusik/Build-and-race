import { tr } from './i18n.js';
import { icon } from './icons';

export function paintMute(button: HTMLButtonElement, muted: boolean, forced: boolean) {
  const action = muted ? tr('Spielton einschalten') : tr('Spielton stummschalten');
  const title = forced ? `${tr('CrazyGames hat den Ton deaktiviert ·')} ` + action : action;
  if (button.title === title) return;
  button.title = title;
  button.setAttribute('aria-label', button.title);
  button.setAttribute('aria-pressed', String(muted));
  button.innerHTML = icon(muted || forced ? 'muted' : 'sound');
}
