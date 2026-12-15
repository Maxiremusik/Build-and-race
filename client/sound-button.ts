import { icon } from './icons';

export function paintMute(button: HTMLButtonElement, muted: boolean, forced: boolean) {
  const action = muted ? 'Spielton einschalten' : 'Spielton stummschalten';
  const title = forced ? 'CrazyGames hat den Ton deaktiviert · ' + action : action;
  if (button.title === title) return;
  button.title = title;
  button.setAttribute('aria-label', button.title);
  button.setAttribute('aria-pressed', String(muted));
  button.innerHTML = icon(muted || forced ? 'muted' : 'sound');
}
