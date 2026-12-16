import { reportButton } from './reports.js';
import { tr } from './i18n.js';
import './leaderboard.css';
import { icon } from './icons';
import { fetchBoard, boardTime, rulesLabel } from './leaderboard.js';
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

function timeSummary(label, row, caption, cls) {
  const box = node('div', null, 'board-stat ' + cls);
  box.append(node('span', label), node('strong', boardTime(row.time)), node('small', caption + rulesLabel(row.ruleset)));
  return box;
}

function standings(board, watch) {
  const card = node('section', null, 'board-standings');
  const personal = board.personal;
  const leader = board.entries[0];
  if (!leader) {
    card.append(node('h2', tr('Noch keine Bestzeit')),
      node('p', tr('Starte ein Zeitfahren. Nach der Fahrt kannst du deine Zeit für diese Rangliste veröffentlichen.'), 'muted'));
    return card;
  }
  const summary = node('div', null, 'board-summary');
  const recordHolder = board.entries[1]?.rank === 1 ? tr('Geteilter Platz 1') : leader.name;
  summary.append(timeSummary(tr('Streckenrekord'), leader, recordHolder, 'board-record'));
  if (personal) summary.append(timeSummary(tr('Deine Bestzeit'), personal, `${tr('Platz')} ` + personal.rank, 'board-personal'));
  card.append(summary);

  const ranks = table([tr('Platz'), tr('Fahrer'), tr('Zielzeit'), tr('Zur Spitze'), 'Replay'], 'rank-table');
  const body = ranks.createTBody();
  function addRow(row) {
    const item = body.insertRow();
    if (row.isMe) item.className = 'rank-mine';
    const rank = node('span', row.rank, 'rank-number');
    if (row.rank <= 3) rank.classList.add('rank-' + row.rank);
    item.insertCell().append(rank);
    const name = node('th');
    const driver = node('span', row.name);
    name.scope = 'row';
    if (row.isMe) driver.append(node('small', tr('Du'), 'rank-you'));
    const history = rulesLabel(row.ruleset);
    if (history) driver.append(node('small', history.replace(/^ · /, ''), 'rank-history'));
    name.append(driver);
    if (row.reportId) name.append(reportButton(row.name, { run: row.reportId }, ['driver']));
    item.append(name);
    const time = item.insertCell();
    time.append(node('strong', boardTime(row.time)));
    const gap = row.rank === 1 ? '—' : splitDelta(row.time, leader.time);
    if (row.rank > 1) time.append(node('small', gap, 'rank-mobile-gap'));
    item.insertCell().textContent = gap;
    const action = item.insertCell();
    if (row.replayId) {
      const button = node('button', 'Replay', 'rank-watch');
      button.insertAdjacentHTML('afterbegin', icon('play', 12));
      button.type = 'button';
      button.dataset.replay = '';
      button.setAttribute('aria-label', tr('Replay von {name} ansehen').replace('{name}', () => row.name));
      button.onclick = () => watch(row);
      action.append(button);
    } else {
      const unavailable = node('span', tr('Ohne Replay'), 'rank-unavailable');
      unavailable.setAttribute('aria-label', tr('Keine Aufzeichnung vorhanden'));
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

  const drivers = board.entries.filter(row => row.splits?.length);
  if (board.personal?.splits?.length && !drivers.some(row => row.isMe))
    drivers.unshift({ ...board.personal, isMe: true });
  if (!drivers.length) {
    card.append(node('p', tr('Für diese Zeiten wurden keine Zwischenzeiten aufgezeichnet.'), 'muted'));
    return card;
  }
  const { label: driverLabel, select: driver } = labeledSelect(tr('Fahrt A'), 'split-driver');
  const { label: rivalLabel, select: rival } = labeledSelect(tr('Fahrt B'), 'split-reference');
  const fields = node('div', null, 'board-split-filters');
  fields.append(driverLabel);
  drivers.forEach((row, index) => {
    driver.add(new Option('#' + row.rank + ' ' + row.name + (row.isMe ? ` ${tr('· Du')}` : '') + rulesLabel(row.ruleset), String(index)));
  });
  driver.value = String(Math.max(0, drivers.findIndex(row => row.isMe)));
  if (drivers.length > 1) fields.append(rivalLabel);
  const detail = node('div');
  card.append(fields, detail);
  function render() {
    const chosen = drivers[Number(driver.value)];
    const other = rival.options.length ? drivers[Number(rival.value)] : null;
    const count = chosen.splits.length;
    const results = table([tr('Abschnitt'), other ? tr('Zeit A') : tr('Zeit'), ...(other ? [tr('Zeit B'), 'A − B'] : [])], 'split-table');
    const body = results.createTBody();
    function add(label, time, reference, group) {
      const row = group.insertRow();
      const name = node('th', label);
      name.scope = 'row';
      row.append(name);
      row.insertCell().textContent = boardTime(time);
      if (other) {
        row.insertCell().textContent = boardTime(reference);
        const cell = row.insertCell();
        if (Number.isFinite(reference) && Number.isFinite(time)) {
          const diff = time - reference;
          cell.textContent = splitDelta(time, reference);
          if (Math.round(diff * 1000) !== 0) cell.className = diff < 0 ? 'split-ahead' : 'split-behind';
        } else cell.textContent = '—';
      }
    }
    for (let i = 0; i < count; i++) {
      const end = i < count - 1 ? 'CP ' + (i + 1) : tr('Ziel');
      add((i ? 'CP ' + i : tr('Start')) + ' → ' + end,
        sectorTime(chosen.splits, i), sectorTime(other?.splits, i), body);
    }
    add(tr('Gesamt'), chosen.time, other?.time, results.createTFoot());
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

function boardViews(board, watch) {
  const sheet = node('div', null, 'board-sheet');
  const ranking = standings(board, watch);
  if (!board.entries.length) {
    sheet.append(ranking);
    return sheet;
  }
  const panes = [ranking, splitComparison(board)];
  const bar = node('div', null, 'board-bar');
  const tabs = node('div', null, 'board-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', tr('Ranglistenansicht'));
  function select(index) {
    panes.forEach((pane, i) => {
      const tab = tabs.children[i];
      pane.hidden = i !== index;
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute('aria-selected', String(i === index));
    });
  }
  [tr('Platzierungen'), tr('Sektorvergleich')].forEach((label, i) => {
    const tab = node('button', label);
    tab.type = 'button';
    tab.id = 'board-tab-' + i;
    tab.setAttribute('role', 'tab');
    const pane = panes[i];
    pane.id = 'board-pane-' + i;
    pane.setAttribute('role', 'tabpanel');
    pane.tabIndex = 0;
    pane.setAttribute('aria-labelledby', tab.id);
    tab.setAttribute('aria-controls', pane.id);
    tab.onclick = () => select(i);
    tab.onkeydown = event => {
      const next = { ArrowRight: 1 - i, ArrowLeft: 1 - i, Home: 0, End: 1 }[event.key];
      if (next == null) return;
      event.preventDefault();
      select(next);
      tabs.children[next].focus();
    };
    tabs.append(tab);
  });
  select(0);
  bar.append(tabs, node('span', board.total > board.entries.length ?
    'Top ' + board.entries.length + ' ' + tr('von') + ' ' + board.total : board.total + ' ' + (board.total === 1 ? tr('Fahrer') : tr('Fahrer insgesamt')), 'board-count'));
  sheet.append(bar, ...panes);
  return sheet;
}

export function mountLeaderboard(panel, { entry, signal, graphics, onChallenge }) {
  async function load() {
    panel.setAttribute('aria-busy', 'true');
    panel.replaceChildren(node('p', tr('Zeiten werden geladen …'), 'muted'));
    try {
      const board = await fetchBoard(entry.track, signal);
      if (signal.aborted) return;
      panel.replaceChildren(boardViews(board, row =>
        openReplay({ entry, board, row, signal, graphics, onChallenge })));
    } catch {
      if (signal.aborted) return;
      const retry = node('button', tr('Erneut laden'), 'secondary');
      retry.type = 'button';
      retry.onclick = load;
      panel.replaceChildren(node('p', tr('Die Rangliste ist gerade nicht erreichbar. Dein Zeitfahren ist lokal spielbar.'), 'muted'), retry);
    } finally {
      if (!signal.aborted) panel.setAttribute('aria-busy', 'false');
    }
  }
  load();
}
