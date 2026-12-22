import { tr } from './i18n.js';
import { node } from './markup.js';
import { formatDuration, sectorTime, splitDelta } from './sector-times.js';

export function raceTable(headings, cls) {
  const el = node('table', null, cls);
  const header = el.createTHead().insertRow();
  for (const heading of headings) {
    const cell = node('th', heading);
    cell.scope = 'col';
    header.append(cell);
  }
  return el;
}

export function sectorLabel(index, checkpoints) {
  const start = index ? 'CP ' + index : tr('Start');
  const end = index === checkpoints ? tr('Ziel') : 'CP ' + (index + 1);
  return start + ' → ' + end;
}

// An unfinished race can have fewer splits than checkpoints. Only a full
// leaderboard run supplies a total time for the footer.
export function sectorTable({ className, columns, run, reference, checkpoints = run.splits.length - 1 }) {
  const table = raceTable([tr('Abschnitt'), ...columns], className);
  function add(group, label, time, other) {
    const row = group.insertRow();
    const heading = node('th', label);
    heading.scope = 'row';
    row.append(heading);
    row.insertCell().textContent = formatDuration(time);
    if (!reference) return;
    row.insertCell().textContent = formatDuration(other);
    const delta = row.insertCell();
    delta.textContent = splitDelta(time, other) || '—';
    if (Number.isFinite(time) && Number.isFinite(other) && Math.round(time * 1000) !== Math.round(other * 1000))
      delta.className = time < other ? 'ahead' : 'behind';
  }
  const body = table.createTBody();
  for (let i = 0; i < run.splits.length; i++)
    add(body, sectorLabel(i, checkpoints), sectorTime(run.splits, i), sectorTime(reference?.splits, i));
  if (run.time != null) add(table.createTFoot(), tr('Gesamt'), run.time, reference?.time);
  return table;
}
