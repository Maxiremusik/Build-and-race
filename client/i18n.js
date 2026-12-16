import { english } from './messages.js';

// Use the German source text as a stable lookup key, including for older
// servers. Only pass UI copy here, never driver, track or account names.
export let language = 'en';

export function resolveLanguage(...preferences) {
  for (const preference of preferences) {
    if (typeof preference !== 'string') continue;
    const code = preference.trim().toLowerCase().split(/[-_]/)[0];
    if (code === 'de' || code === 'en') return code;
  }
  return 'en';
}

export function setLanguage(...preferences) {
  language = resolveLanguage(...preferences);
  document.documentElement.lang = language;
}

export function tr(key) {
  if (!Object.hasOwn(english, key)) {
    console.warn('Missing translation', key);
    return key;
  }
  return language === 'en' ? english[key] : key;
}

// The server also sends connection close reasons and validation failures.
// Keep unrecognized browser diagnostics intact.
export function errorText(message) {
  if (!message) return tr('Aktion fehlgeschlagen.');
  // Validation also runs on the server. Give players the next action
  // without changing the errors sent to existing clients.
  if (message === 'Belegt oder geschützt: Collider und Fahrraum überlappen.')
    return tr('Hier ist zu wenig Platz. Wähle ein anderes Feld oder ändere die Höhe.');
  if (message === 'Start, Ziel und mindestens ein Checkpoint erforderlich.')
    return tr('Setze einen Start, mindestens einen Checkpoint und ein Ziel.');
  if (Object.hasOwn(english, message)) return tr(message);
  const range = 'Einstellung ausserhalb des erlaubten Bereichs:';
  if (message.startsWith(range)) return tr(range) + message.slice(range.length);
  if (message === 'TimeoutError' || /timed out|timeout/i.test(message)) return tr('Zeitlimit für die Anfrage erreicht.');
  if (message === 'Failed to fetch' || message === 'Load failed' ||
      message.includes('NetworkError')) return tr('Keine Verbindung.');
  return message;
}

export const reactionText = text => text === 'GG' ? text : tr(text);

export const decimal = value => language === 'de' ? value.replace('.', ',') : value;

export function raceGoal(track) {
  const count = track.tiles.filter(tile => tile.type === 'checkpoint').length;
  return tr('Gegen die Uhr') + (count ? ' · ' + count + (count === 1 ? ' Checkpoint' : ' Checkpoints') : '');
}
