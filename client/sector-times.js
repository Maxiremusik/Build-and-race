import { decimal } from './i18n.js';
import { versionOf } from '../shared/tiles.js';

const millis = (seconds) => Math.round(seconds * 1000);

export function sectorTime(splits, index) {
  const end = splits?.[index];
  const start = index === 0 ? 0 : splits?.[index - 1];
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return (millis(end) - millis(start)) / 1000;
}

export function formatDuration(seconds, precision = 3) {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const unit = 10 ** precision;
  const value = Math.round(seconds * unit);
  const minutes = Math.floor(value / (60 * unit));
  const whole = String(Math.floor(value / unit) % 60).padStart(2, '0');
  return decimal(minutes + ':' + whole + '.' + String(value % unit).padStart(precision, '0'));
}

export function splitDelta(time, reference) {
  if (!Number.isFinite(time) || !Number.isFinite(reference)) return '';
  const difference = millis(time) - millis(reference);
  const sign = difference < 0 ? '−' : difference > 0 ? '+' : '±';
  return sign + decimal((Math.abs(difference) / 1000).toFixed(3)) + ' s';
}

export function compatibleRival(replay, track) {
  // A rival follows time-stamped poses, so older verified runs need no physics replay.
  return replay?.mode === 'standard' &&
    replay.trackVersion === versionOf(track) && Number.isFinite(replay.time) &&
    replay.time > 0 && Array.isArray(replay.samples) && replay.samples.length > 0
    ? replay : null;
}
