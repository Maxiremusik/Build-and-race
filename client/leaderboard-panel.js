import './leaderboard.css';
import { RULESET } from '../shared/physics.js';
import { fetchBoard, boardTime } from './leaderboard.js';
import { sectorTime, splitDelta } from './sector-times.js';
import { openReplay } from './leaderboard-replay.js';

function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

function table(headings, cls) {
  const el = node('table', null, cls);
  const header = el.createTHead().insertRow();
  for (const heading of headings) {
    const cell = node('th', heading);
    cell.scope = 'col';
    header.append(cell);
  }
  return el;
}

function labeledSelect(text, id) {
  const label = node('label', text, 'field');
  const select = node('select');
  select.id = id;
  label.append(select);
  return { label, select };
}

function standings(board, watch) {
  const card = node('section', null, 'board-standings');
  const title = node('div', null, 'board-section-title');
  title.append(node('h2', 'Bestzeiten'), node('span', board.total > board.entries.length ?
    'Top ' + board.entries.length + ' von ' + board.total : board.total + ' Fahrer'));
  card.append(title);

  const personal = board.personal;
  if (personal) {
    const banner = node('div', null, 'board-personal');
    banner.append(node('span', 'Deine Bestzeit'), node('strong', boardTime(personal.time)),
      node('span', 'Platz ' + personal.rank));
    card.append(banner);
  }
  if (!board.entries.length) {
    card.append(node('p', 'Für diese Wertung liegt noch keine Zielzeit vor.', 'board-empty'));
    return card;
  }
  const ranks = table(['Platz', 'Fahrer', 'Zielzeit', 'Abstand', 'Fahrt'], 'rank-table');
  const body = ranks.createTBody();
  function addRow(row) {
    const item = body.insertRow();
    if (row.isMe) item.className = 'rank-mine';
    const rank = node('span', row.rank, 'rank-number');
    if (row.rank <= 3) rank.classList.add('rank-podium');
    item.insertCell().append(rank);
    const name = node('th', row.name);
    name.scope = 'row';
    item.append(name);
    item.insertCell().textContent = boardTime(row.time);
    item.insertCell().textContent = row.rank === 1 ? '—' : splitDelta(row.time, board.entries[0].time).replace('.', ',');
    const action = item.insertCell();
    if (row.replayId) {
      const button = node('button', 'Replay', 'rank-watch');
      button.type = 'button';
      button.dataset.replay = '';
      button.setAttribute('aria-label', 'Replay von ' + row.name + ' ansehen');
      button.onclick = () => watch(row);
      action.append(button);
    } else {
      const unavailable = node('span', '—');
      unavailable.setAttribute('aria-label', 'Keine Aufzeichnung vorhanden');
      action.append(unavailable);
    }
  }
  board.entries.forEach(addRow);
  if (personal && !board.entries.some(row => row.isMe))
    addRow({ ...personal, isMe: true });
  card.append(ranks);
  return card;
}

function splitComparison(board) {
  const card = node('section', null, 'board-splits');
  card.append(node('h2', 'Sektorvergleich'));
  const drivers = board.entries.filter(row => row.splits?.length);
  if (board.personal?.splits?.length && !drivers.some(row => row.isMe))
    drivers.unshift({ ...board.personal, isMe: true });
  if (!drivers.length) {
    card.append(node('p', 'Für diese Zeiten wurden keine Zwischenzeiten aufgezeichnet.', 'muted'));
    return card;
  }
  const { label: driverLabel, select: driver } = labeledSelect('Fahrt', 'split-driver');
  const { label: rivalLabel, select: rival } = labeledSelect('Vergleichsfahrt', 'split-reference');
  const fields = node('div', null, 'board-split-filters');
  fields.append(driverLabel);
  drivers.forEach((row, index) => {
    driver.add(new Option('#' + row.rank + ' ' + row.name + (row.isMe ? ' · Du' : ''), String(index)));
  });
  driver.value = String(Math.max(0, drivers.findIndex(row => row.isMe)));
  if (drivers.length > 1) fields.append(rivalLabel);
  const detail = node('div');
  card.append(fields, detail);
  function render() {
    const chosen = drivers[Number(driver.value)];
    const other = rival.options.length ? drivers[Number(rival.value)] : null;
    const count = chosen.splits.length;
    const results = table(['Sektor', 'Zeit', ...(other ? ['Differenz'] : [])], 'split-table');
    const body = results.createTBody();
    function add(label, time, reference, group) {
      const tr = group.insertRow();
      const name = node('th', label);
      name.scope = 'row';
      tr.append(name);
      tr.insertCell().textContent = boardTime(time);
      if (other) {
        const cell = tr.insertCell();
        if (Number.isFinite(reference) && Number.isFinite(time)) {
          const diff = time - reference;
          cell.textContent = splitDelta(time, reference).replace('.', ',');
          if (Math.round(diff * 1000) !== 0) cell.className = diff < 0 ? 'split-ahead' : 'split-behind';
        } else cell.textContent = '—';
      }
    }
    for (let i = 0; i < count; i++) {
      const end = i < count - 1 ? 'CP ' + (i + 1) : 'Ziel';
      add((i ? 'CP ' + i : 'Start') + ' → ' + end,
        sectorTime(chosen.splits, i), sectorTime(other?.splits, i), body);
    }
    add('Gesamt', chosen.time, other?.time, results.createTFoot());
    detail.replaceChildren(results);
  }
  function choose() {
    const previous = rival.value;
    rival.replaceChildren();
    for (const opt of driver.options) {
      if (opt.value !== driver.value) rival.add(new Option(opt.text, opt.value));
    }
    if (previous && previous !== driver.value) rival.value = previous;
    render();
  }
  driver.onchange = choose;
  rival.onchange = render;
  choose();
  return card;
}

export function mountLeaderboard(panel, { entry, mode, signal, quality, onChallenge }) {
  let request;
  signal.addEventListener('abort', () => request?.abort(), { once: true });

  async function load(ruleset) {
    request?.abort();
    const current = request = new AbortController();
    panel.setAttribute('aria-busy', 'true');
    panel.replaceChildren(node('p', 'Zeiten werden geladen …', 'muted'));
    try {
      const board = await fetchBoard(entry.track, mode, current.signal, ruleset);
      if (current.signal.aborted) return;
      const versions = board.versions || [board.ruleset];
      panel.replaceChildren();
      if (versions.length > 1) {
        const { label, select } = labeledSelect('Regelversion', 'ranking-ruleset');
        for (const version of versions) {
          select.add(new Option((version === RULESET ? 'Aktuell' : 'Archiv') + ' · ' + version,
            version, false, version === board.ruleset));
        }
        select.onchange = () => load(select.value);
        panel.append(label);
      }
      const columns = node('div', null, 'board-analysis');
      columns.append(standings(board, row =>
        openReplay({ entry, board, row, signal: current.signal, quality, onChallenge })));
      if (board.entries.length) columns.append(splitComparison(board));
      panel.append(columns);
      const archived = board.ruleset !== RULESET;
      panel.closest('.leaderboard')?.classList.toggle('board-archived', archived);
    } catch {
      if (current.signal.aborted) return;
      const retry = node('button', 'Erneut laden', 'secondary');
      retry.type = 'button';
      retry.onclick = () => load(ruleset);
      panel.replaceChildren(node('p', 'Die Rangliste ist gerade nicht erreichbar. Dein Zeitfahren ist lokal spielbar.', 'muted'), retry);
    } finally {
      if (!current.signal.aborted) panel.setAttribute('aria-busy', 'false');
    }
  }
  load();
}
