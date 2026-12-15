import { language } from './i18n.js';
import { platform } from './session.js';

// A second Vite import can skip an already attempted CSS preload. Share the
// entire result with the warm-up and retry in a fresh document on user request.
let play, renderer;
export class GameLoadError extends Error {}

function failed(cause) {
  throw new GameLoadError('Game module download failed', { cause });
}

export const loadPlay = () => play ??= platform.loading(() => import('./play.js')).catch(failed);
export const loadRenderer = () => renderer ??= platform.loading(() => import('./render.js')).catch(failed);
export const loadErrorMarkup = () => document.getElementById(
  language === 'en' ? 'load-error-en' : 'load-error',
).innerHTML;
