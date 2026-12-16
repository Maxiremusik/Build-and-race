import { errorText, language, tr } from './i18n.js';
import {
  TILE_DEFS,
  CELL,
  LEVEL,
  MAX_HEIGHT,
  editTrack,
  validateTrack,
} from '../shared/tiles.js';
import {
  saveTrack,
  writeDraft,
  editorPreferences,
  saveEditorPreferences,
} from './storage.js';
import { icon, tilePreview } from './editor-art.js';
import { backgroundChoices } from './worlds.js';
import { bridgeState, gap } from './first-build.js';
import { backendEnabled } from './backend.js';
import { publishTrack } from './community.js';
import { privacyEntry } from './privacy.js';
import { isolatePanel } from './viewport.js';
import './editor.css';

const escapeHTML = (text) =>
  String(text ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ],
  );
const defs = Object.values(TILE_DEFS);
const marker = (type) => ['start', 'finish', 'checkpoint'].includes(type);
const button = (action, label, glyph, cls = '') =>
  '<button type="button" data-tool="' +
  action +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '" class="' +
  cls +
  '">' +
  icon(glyph) +
  '<span>' +
  label +
  '</span></button>';
const ib = (action, label, glyph) => button(action, label, glyph, 'ed-square');

export function mountEditor(options) {
  const {
    root,
    canvas,
    renderer,
    getGame,
    onTrackChange,
    onTest,
    onExit,
    onFullscreen,
    lesson,
  } = options;
  const controller = new AbortController();
  const signal = controller.signal;
  const listen = (node, event, fn, extra = {}) =>
    node.addEventListener(event, fn, { ...extra, signal });
  const prefs = editorPreferences();
  let view = options.view || {};
  let type = TILE_DEFS[view.type]
    ? view.type
    : TILE_DEFS.straight
      ? 'straight'
      : defs.find((d) => !marker(d.id)).id;
  let rot = view.rot || 0,
    h = view.h || 0;
  let mode = ['build', 'camera', 'select', 'move', 'copy'].includes(view.mode)
    ? view.mode
    : 'build';
  let category = view.category || 'Alle',
    search = view.search || '',
    multi = !!view.multi;
  let selected = Array.isArray(view.selected) ? [...view.selected] : [];
  let undo = view.history?.undo || [],
    redo = view.history?.redo || [],
    hover = null,
    previewKey = '',
    statusKey = '';
  let top = !!view.top,
    trackId = options.trackId || view.trackId,
    trackRevision = options.trackRevision,
    closed = false,
    pending = false;
  let modal = null, restoreFocus;
  const pointers = new Map();
  let gesture = null;
  let track = () => getGame().track;
  let game = () => getGame();
  const getView = () => ({
    camera: renderer.getCameraState(),
    h,
    rot,
    type,
    top,
    trackId,
    trackRevision,
    mode,
    category,
    search,
    multi,
    selected: [...selected],
  });
  let draftInMemory = false;
  function draft() {
    if (lesson || options.preserveDraft) return;
    try {
      const persisted = writeDraft(track(), getView(), trackId);
      if (!persisted && !draftInMemory)
        notify(tr('Entwurf nur in dieser Sitzung verfügbar. Bitte als JSON sichern.'));
      draftInMemory = !persisted;
    } catch {
      notify(
        tr('Zwischenspeichern fehlgeschlagen. Exportiere die Strecke als JSON.'),
      );
    }
  }
  function clearMessage() {
    clearTimeout(notify.timer);
    q('.ed-message').textContent = '';
  }
  function notify(text) {
    if (closed) return;
    clearMessage();
    q('.ed-message').textContent = errorText(text);
    notify.timer = setTimeout(clearMessage, 4000);
  }
  root.classList.add('br-editor');
  root.innerHTML =
    '<header class="ed-head"><div class="ed-brand">' +
    icon('blocks') +
    '</div><div class="ed-heading"><small>' +
    tr('WERKSTATT') +
    '</small><strong></strong></div><div class="ed-headtools">' +
    button('background', tr('Hintergrund'), 'landscape') +
    button('file', tr('Datei'), 'file') +
    ib('help', tr('Kurzanleitung'), 'help') +
    (onFullscreen ? ib('fullscreen', tr('Vollbild'), 'expand') : '') +
    ib('exit', tr('Menü'), 'exit') +
    '</div></header>' +
    '<aside class="ed-catalog"><div class="ed-cat-head"><span>' +
    icon('blocks') +
    `${tr('Bauteile')}</span>` +
    ib('filters', tr('Bauteile suchen und filtern'), 'search') +
    ib('catalog', tr('Katalog einklappen'), 'down') +
    '</div><div class="ed-catalog-body"><label class="ed-search">' +
    icon('search') +
    `<input type="search" placeholder="${tr('Bauteile suchen')}" aria-label="${tr('Bauteile suchen')}"></label><select class="ed-categories" aria-label="${tr('Kategorie')}"></select>` +
    `<div class="ed-gates" role="group" aria-label="${tr('Pflichttore platzieren')}"></div><div class="ed-parts"></div><div class="ed-foot"><span class="ed-usage"></span>` +
    ib('favorite', tr('Favorit umschalten'), 'star') +
    '</div></div></aside>' +
    '<div class="ed-tools"><div class="ed-toolbar">' +
    button('build', tr('Bauen'), 'blocks') +
    button('select', tr('Auswahl'), 'select') +
    button('camera', tr('Kamera'), 'camera') +
    ib('top', tr('Draufsicht'), 'top') +
    '</div>' +
    '<div class="ed-toolbar ed-transform">' +
    ib('left', tr('Links drehen'), 'rotate') +
    ib('right', tr('Rechts drehen'), 'rotateRight') +
    '<span class="ed-div"></span>' +
    ib('lower', tr('Ebene senken'), 'minus') +
    '<output class="ed-level">0</output>' +
    ib('raise', tr('Ebene heben'), 'plus') +
    '</div></div>' +
    '<div class="ed-bottom"><div class="ed-status"><b></b><span></span></div><div class="ed-actions">' +
    ib('undo', tr('Rückgängig'), 'undo') +
    ib('redo', tr('Wiederholen'), 'redo') +
    button('proceed', tr('Testfahrt'), 'play', 'ed-primary') +
    '</div></div>' +
    '<div class="ed-selection">' +
    ib('multi', tr('Mehrfachauswahl'), 'multi') +
    button('move', tr('Versetzen'), 'move') +
    ib('copy', tr('Kopie platzieren'), 'duplicate') +
    ib('delete', tr('Auswahl löschen'), 'trash') +
    '</div><div class="ed-dialoghost"><div role="status" class="ed-message"></div></div>';
  const q = (selector) => root.querySelector(selector);
  const ea = (selector) => [...root.querySelectorAll(selector)];
  function optTools(name) {
    return q('[data-tool="' + name + '"]');
  }
  if (lesson) {
    // Reuse the normal editor actions and undo stack, restricting the exercise
    // to one cell. Never turn an incomplete lesson into a draft or upload.
    root.classList.add('ed-lesson');
    q('.ed-catalog').hidden = q('.ed-tools').hidden = q('.ed-status').hidden = true;
    q('.ed-heading').setAttribute('role', 'status');
    q('.ed-heading small').textContent = track().name;
    q('.ed-headtools').replaceChildren(optTools('exit'));
    q('.ed-headtools').insertAdjacentHTML('afterbegin', button('skip', tr('Überspringen'), 'close'));
    q('.ed-actions').prepend(q('.ed-parts'), optTools('left'), optTools('right'));
    q('.ed-actions').insertAdjacentHTML('beforeend', button('file', tr('Speichern'), 'file'));
    q('.ed-dialoghost').insertAdjacentHTML('beforebegin',
      button('gap', tr('Teil in die Lücke setzen'), 'blocks', 'ed-gap ed-square'));
    top = true;
    const frame = () => renderer.restoreCameraState({
      x: 0, z: 0, top: true, radius: Math.max(94, 114 * root.clientHeight / root.clientWidth),
    });
    const resize = new ResizeObserver(frame);
    resize.observe(root);
    signal.addEventListener('abort', () => resize.disconnect());
    frame();
  }
  function updateLesson() {
    const state = bridgeState(track());
    const ready = state === 'connected';
    const empty = state === 'empty';
    const cell = optTools('gap');
    cell.hidden = !empty;
    cell.style.setProperty('--rotation', rot * 90 + 'deg');
    cell.dataset.part = type;
    for (const tool of ['left', 'right']) optTools(tool).disabled = !empty;
    for (const part of ea('.ed-part')) part.disabled = !empty;
    optTools('proceed').disabled = !ready;
    optTools('file').hidden = !ready;
    const hint = q('.ed-heading strong');
    let next = cell;
    if (ready) {
      next = optTools(options.lessonFinished && !trackId ? 'file' : 'proceed');
      if (trackId) hint.textContent = tr('Öffne die Strecke in der Bibliothek oder fahre erneut.');
      else if (options.lessonFinished) hint.textContent = tr('Im Ziel! Speichere deine Strecke in der Bibliothek.');
      else hint.textContent = tr('Die Straße ist verbunden. Starte die Testfahrt!');
    } else if (!empty) {
      next = optTools('undo');
      hint.textContent = tr('Das passt noch nicht. Nutze Rückgängig oder Strg+Z.');
    } else if (type !== 'straight') {
      hint.textContent = tr('Wähle die Gerade, um die Lücke zu schließen.');
    } else {
      hint.textContent = rot % 2 === 1 ? tr('Tippe oder klicke auf die Lücke oder drücke Enter.')
        : tr('Drehe die Gerade mit ↶ oder ↷ (Q/E) in Fahrtrichtung.');
    }
    if (!modal) next.focus({ preventScroll: true });
  }
  function pressed(name, on) {
    const el = optTools(name);
    el?.setAttribute('aria-pressed', String(on));
  }
  function tooltip(name, hint) {
    const el = optTools(name);
    if (el) {
      el.title = hint;
      el.setAttribute('aria-label', hint);
    }
  }
  const categories = [
    'Alle',
    ...new Set(defs.map((d) => d.category)),
    'Favoriten',
    'Zuletzt verwendet',
  ];
  q('.ed-categories').innerHTML = categories
    .map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(tr(c))}</option>`)
    .join('');
  q('.ed-categories').value = category;
  q('.ed-search input').value = search;
  const filters = optTools('filters');
  optTools('catalog').setAttribute('aria-expanded', 'true');
  filters.setAttribute('aria-expanded', String(!!search || category !== 'Alle'));
  function footprint(def) {
    const width = 1 + Math.abs(def.sideSpan || 0);
    return width + ' × ' + def.length / CELL;
  }
  function catalogue() {
    let arr = lesson ? [TILE_DEFS.straight, TILE_DEFS.curve90] : defs.filter((d) =>
      tr(d.name).toLocaleLowerCase(language).includes(search.toLocaleLowerCase(language)),
    );
    if (category === 'Favoriten')
      arr = arr.filter((d) => prefs.favorites.includes(d.id));
    else if (category === 'Zuletzt verwendet')
      arr = arr
        .filter((d) => prefs.recent.includes(d.id))
        .sort(
          (a, b) => prefs.recent.indexOf(a.id) - prefs.recent.indexOf(b.id),
        );
    else if (category !== 'Alle')
      arr = arr.filter((d) => d.category === category);
    q('.ed-parts').innerHTML =
      arr
        .map(
          (d) =>
            '<button class="ed-part" type="button" aria-pressed="' +
            (d.id === type) +
            '" data-type="' +
            escapeHTML(d.id) +
            '" title="' +
            escapeHTML(tr(d.name)) +
            ` ${tr('· Raster')} ` +
            footprint(d) +
            '">' +
            tilePreview(d) +
            '<span>' +
            escapeHTML(tr(d.name)) +
            `</span><small>${tr('Raster')} ` +
            footprint(d) +
            (prefs.favorites.includes(d.id) ? ' ★' : '') +
            '</small></button>',
        )
        .join('') || `<div class="ed-no-parts"><p>${tr('Keine passenden Bauteile.')}</p>` +
          button('clearFilters', tr('Filter zurücksetzen'), 'undo') + '</div>';
    pressed('favorite', prefs.favorites.includes(type));
  }
  function candidate(cell) {
    const tile = { type, x: cell.x, z: cell.z, h, rot };
    if (type === 'checkpoint')
      tile.order =
        1 +
        Math.max(
          0,
          ...track()
            .tiles.filter((t) => t.type === 'checkpoint')
            .map((t) => t.order || 0),
        );
    return tile;
  }
  function selectionOp(cell) {
    const first = track().tiles.find((t) => t.id === selected[0]);
    if (!first) return null;
    return {
      kind: mode === 'copy' ? 'duplicate' : 'move',
      ids: [...selected],
      dx: cell.x - first.x,
      dz: cell.z - first.z,
      dh: h - first.h,
    };
  }
  function plan(cell) {
    return mode === 'move' || mode === 'copy'
      ? selectionOp(cell)
      : { kind: 'place', tile: candidate(cell) };
  }
  function indicator(title, detail, flag = '') {
    const key = title + '|' + detail + '|' + flag;
    if (key === statusKey) return;
    statusKey = key;
    q('.ed-status b').textContent = title;
    q('.ed-status span').textContent = detail;
    q('.ed-status').dataset.state = flag;
  }
  function instructions() {
    if (mode === 'camera') return indicator(tr('Kamera'), '');
    if (mode === 'select')
      return indicator(
        selected.length ? selected.length + ` ${tr('ausgewählt')}` : tr('Bauteil auswählen'),
        multi ? tr('Mehrfachauswahl aktiv') : '',
      );
    if (mode === 'move' || mode === 'copy')
      return indicator(
        mode === 'move' ? tr('Auswahl versetzen') : tr('Kopie platzieren'),
        tr('Wähle das neue Feld für das erste markierte Teil.'),
      );
    indicator(
      tr(TILE_DEFS[type].name),
      `${tr('Raster')} ` + footprint(TILE_DEFS[type]),
    );
  }
  function preview(force = false) {
    const key = [
      hover?.x,
      hover?.z,
      mode,
      type,
      rot,
      h,
      selected.join(),
      game().revision,
      track().tiles.length,
    ].join('/');
    if (!force && previewKey === key) return;
    previewKey = key;
    if (!hover || !['build', 'move', 'copy'].includes(mode)) {
      renderer.setPreview(null);
      instructions();
      return;
    }
    const op = plan(hover);
    if (!op) return;
    const result = editTrack(track(), op, game().settings);
    const first = track().tiles.find((t) => t.id === selected[0]);
    const tile =
      mode === 'build'
        ? candidate(hover)
        : { ...first, x: hover.x, z: hover.z, h };
    renderer.setPreview(tile, !!result.ok);
    const adj = neighbor(tile);
    indicator(
      result.ok
        ? mode === 'build'
          ? tr(TILE_DEFS[type].name)
          : tr('Zielfeld frei')
        : tr('Platzierung gesperrt'),
      result.ok
        ? ['X ' + tile.x + ' · Z ' + tile.z + ` ${tr('· Ebene')} ` + h, adj]
            .filter(Boolean)
            .join(' · ')
        : errorText(result.error),
      result.ok ? 'ok' : 'error',
    );
  }
  function neighbor(tile) {
    const conns = (t) =>
      (TILE_DEFS[t.type]?.connectors || [])
        .filter((p) => p && typeof p === 'object')
        .map((p) => {
          const x = p.x ?? p[0],
            z = p.z ?? p[1];
          const a = (t.rot * Math.PI) / 2;
          return [
            t.x * CELL + x * Math.cos(a) + z * Math.sin(a),
            t.z * CELL + z * Math.cos(a) - x * Math.sin(a),
            t.h * LEVEL + (p.y || 0),
          ];
        });
    const ends = conns(tile);
    return track().tiles.some(
      (t) =>
        t.id !== tile.id &&
        conns(t).some((e) =>
          ends.some(
            (v) =>
              Math.abs(e[0] - v[0]) < 0.01 &&
              Math.abs(e[1] - v[1]) < 0.01 &&
              e[2] === v[2],
          ),
        ),
    )
      ? tr('Anschluss passend')
      : '';
  }
  function setMode(value) {
    mode = value;
    if (value === 'build') {
      selected = [];
      multi = false;
    }
    if (value === 'camera') hover = null;
    refreshTools();
    preview(true);
  }
  function refreshTools() {
    for (const m of ['build', 'select', 'camera', 'move', 'copy'])
      pressed(m, mode === m);
    pressed('top', top);
    pressed('multi', multi);
    q('.ed-selection').hidden = !['select', 'copy', 'move'].includes(mode);
    for (const m of ['delete', 'copy', 'move'])
      optTools(m).disabled = !selected.length;
    optTools('undo').disabled = !undo.length;
    optTools('redo').disabled = !redo.length;
    renderer.setSelection(selected);
    q('.ed-level').textContent = 'H ' + h;
    q('.ed-level').title = `${tr('Bauhöhe')} ` + h * LEVEL + ' m';
    renderer.setLevel(h);
  }
  function remember() {
    prefs.recent = [type, ...prefs.recent.filter((id) => id !== type)].slice(
      0,
      14,
    );
    saveEditorPreferences(prefs);
  }
  function replace(next, saveHistory = true) {
    if (saveHistory) {
      undo.push(track());
      if (undo.length > 48) undo.shift();
      redo = [];
    }
    onTrackChange(next);
    draft();
    update(true);
  }
  async function execute(op) {
    if (!op || pending) return;
    pending = true;
    try {
      const res = editTrack(track(), op, game().settings);
      if (res?.ok === false) return notify(res.error || tr('Änderung abgelehnt.'));
      replace(res.track);
      if (op.kind === 'place') remember();
      if (op.kind === 'remove') selected = [];
      if (op.kind === 'duplicate' && res?.ids?.length) selected = res.ids;
      if (['move', 'copy'].includes(mode)) mode = 'select';
      update(true);
    } catch (err) {
      notify(err.message || tr('Änderung fehlgeschlagen.'));
    } finally {
      pending = false;
    }
  }
  function update(force = false) {
    if (closed) return;
    const g = game(),
      t = track();
    if (!t) return;
    selected = selected.filter((id) => t.tiles.some((x) => x.id === id));
    const key = [
      g.revision,
      t.tiles.length,
      t.name,
      selected.join(),
      g.settings?.maxTiles,
    ].join(';');
    const fullLabel = options.getFullscreenLabel?.() || tr('Vollbild');
    tooltip('fullscreen', fullLabel);
    if (!force && key === update.key) return;
    update.key = key;
    if (!lesson) q('.ed-heading strong').textContent = t.name;
    q('.ed-gates').innerHTML = [['start', tr('Start')], ['checkpoint', tr('Checkpoint')], ['finish', tr('Ziel')]].map(([type, label]) => {
      const count = t.tiles.filter(tile => tile.type === type).length;
      return '<button type="button" data-type="' + type + '" data-placed="' + (count > 0) +
        '" aria-label="' + tr('{gate} platzieren, {count} gesetzt').replace('{gate}', label).replace('{count}', count) + '">' +
        '<span>' + icon(count ? 'check' : 'plus') + (type === 'checkpoint' && count ? count : '') +
        '</span>' + label + '</button>';
    }).join('');
    q('.ed-usage').textContent =
      t.tiles.length +
      '/' +
      (g.settings?.maxTiles || 500) +
      ` ${tr('Teile ·')} ` +
      t.tiles.filter((t) => TILE_DEFS[t.type]?.moving).length +
      '/' +
      (g.settings?.maxMoving ?? 20) +
      ' ' + tr('bewegt');
    refreshTools();
    preview(true);
    if (lesson) updateLesson();
  }
  let publishing;
  function closeDialog() {
    publishing?.abort();
    clearMessage();
    const host = q('.ed-dialoghost');
    host.replaceChildren(q('.ed-message'));
    modal = null;
    restoreFocus?.();
    restoreFocus = null;
  }
  function openDialog(name, content) {
    publishing?.abort();
    clearMessage();
    const host = q('.ed-dialoghost');
    const message = q('.ed-message');
    restoreFocus ??= isolatePanel(host);
    modal = name;
    host.innerHTML =
      '<div class="ed-shade"><section role="dialog" aria-modal="true" aria-label="' +
      name +
      '" class="ed-dialog"><div class="ed-dhead"><h2>' +
      name +
      '</h2>' +
      ib('closeDialog', tr('Schliessen'), 'close') +
      '</div>' +
      content +
      '</section></div>';
    q('.ed-dhead').append(message);
    q('.ed-dialog button').focus({ preventScroll: true });
  }
  function help() {
    openDialog(
      tr('Streckenbau'),
      `<ol class="ed-guide"><li><b>${tr('Teil einsetzen')}</b>${tr('Wähle ein Bauteil und tippe auf eine freie Rasterzelle. H 0 entspricht der Grundebene. Mit + und − wechselst du die Höhe.')}</li><li><b>${tr('Fahrwege verbinden')}</b>${tr('Richte die offenen Enden mit den Drehtasten aufeinander aus. Rampen verbinden verschiedene Ebenen. Türkise Markierungen kennzeichnen Anschlüsse.')}</li><li><b>${tr('Perspektive wechseln')}</b>${tr('Ziehe im Kameramodus, um die Ansicht zu drehen. Verschiebe sie mit zwei Fingern oder der rechten Maustaste. Zum Zoomen ziehst du zwei Finger auseinander oder benutzt das Mausrad.')}</li><li><b>${tr('Teile bearbeiten')}</b>${tr('Unter Auswahl kannst du Teile einzeln oder als Gruppe markieren, versetzen, drehen, kopieren oder entfernen.')}</li><li><b>` +
        `${tr('Testfahrt starten')}</b>${tr('Setze einen Start, einen Checkpoint und ein Ziel. Richte alle Tore in Fahrtrichtung aus. Speichere deine Strecke im Dateimenü.')}` +
        '</li></ol>' +
        button('closeDialog', tr('Losbauen'), 'check', 'ed-primary'),
    );
  }
  function files() {
    openDialog(
      tr('Streckendatei'),
      `<label>${tr('Streckenname')}<input class="ed-name" maxlength="80" value="` +
        escapeHTML(track().name) +
        '"></label>' + backgroundChoices(track().theme) +
        button('save', tr('In Bibliothek speichern'), 'check', 'ed-primary') +
        (backendEnabled && !lesson ? `<p class="ed-public-note">${tr('Bei öffentlichen Strecken sehen alle deinen Fahrernamen, den Titel und das Layout.')} ${privacyEntry()}</p>` +
        button('publish', tr('Veröffentlichen'), 'publish') : '') +
        (lesson ? '' : '<div class="ed-io">' +
        button('export', tr('JSON exportieren'), 'file') +
        button('import', tr('JSON importieren'), 'file') +
        '</div><input class="ed-import" type="file" accept=".json,application/json" hidden>'),
    );
    if (lesson) return;
    listen(q('.ed-import'), 'change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        if (file.size > 512 * 1024)
          throw Error(tr('Maximal 512 KiB pro Streckendatei.'));
        const data = JSON.parse(await file.text());
        if (closed || !event.target.isConnected) return;
        const checked = validateTrack(data, { playable: false });
        if (!checked.ok)
          throw Error(checked.error || tr('Ungültige Streckendatei.'));
        trackId = null;
        trackRevision = undefined;
        selected = [];
        closeDialog();
        replace(data);
        notify(tr('Strecke importiert.'));
      } catch (err) {
        if (!closed && event.target.isConnected) notify(err instanceof SyntaxError ? tr('Ungültiges JSON.') : err.message || tr('Datei kann nicht geladen werden.'));
      }
    });
  }
  function fileValues() {
    return {
      ...track(),
      name: q('.ed-name').value.trim() || tr('Neue Strecke'),
      theme: q('[name=background]:checked').value,
    };
  }
  function changeHeight(n) {
    if (mode === 'select' && selected.length) {
      execute({ kind: 'move', ids: selected, dh: n, dx: 0, dz: 0 });
      return;
    }
    h = Math.max(0, Math.min(MAX_HEIGHT, h + n));
    hover = null;
    refreshTools();
    preview(true);
    draft();
  }
  function rotate(n) {
    if (mode === 'select' && selected.length) {
      execute({ kind: 'rotate', ids: selected, turns: n });
      return;
    }
    rot = (rot + n + 4) % 4;
    if (lesson) return updateLesson();
    preview(true);
    draft();
    notify(`${tr('Ausrichtung')} ` + rot * 90 + '°');
  }
  async function action(tool) {
    if (lesson && ['proceed', 'file', 'save'].includes(tool) && bridgeState(track()) !== 'connected') return;
    switch (tool) {
      case 'skip':
        options.onSkipLesson();
        break;
      case 'gap':
        await execute(plan(gap));
        break;
      case 'exit':
        draft();
        onExit();
        break;
      case 'fullscreen':
        await onFullscreen?.();
        break;
      case 'filters': {
        const open = filters.getAttribute('aria-expanded') !== 'true';
        filters.setAttribute('aria-expanded', String(open));
        q('.ed-catalog-body').scrollTop = 0;
        if (open) q('.ed-search input').focus();
        break;
      }
      case 'catalog':
        root.classList.toggle('ed-collapsed');
        optTools('catalog').setAttribute('aria-expanded', String(!root.classList.contains('ed-collapsed')));
        tooltip(
          'catalog',
          root.classList.contains('ed-collapsed')
            ? tr('Katalog ausklappen')
            : tr('Katalog einklappen'),
        );
        break;
      case 'clearFilters':
        q('.ed-search input').value = search = '';
        q('.ed-categories').value = category = 'Alle';
        catalogue();
        q('.ed-search input').focus();
        break;
      case 'help':
        help();
        break;
      case 'file':
        files();
        break;
      case 'background':
        openDialog(tr('Hintergrund wählen'), backgroundChoices(track().theme) +
          button('closeDialog', tr('Fertig'), 'check', 'ed-primary'));
        q('[name=background]:checked').focus();
        listen(q('.background-choices'), 'change', (event) => {
          replace({ ...track(), theme: event.target.value });
        });
        break;
      case 'closeDialog':
        closeDialog();
        break;
      case 'top':
        top = !top;
        renderer.setTop(top);
        refreshTools();
        draft();
        break;
      case 'favorite':
        prefs.favorites = prefs.favorites.includes(type)
          ? prefs.favorites.filter((i) => i !== type)
          : [...prefs.favorites, type];
        saveEditorPreferences(prefs);
        catalogue();
        break;
      case 'select':
      case 'build':
      case 'camera':
        setMode(tool);
        break;
      case 'left':
        rotate(-1);
        break;
      case 'right':
        rotate(1);
        break;
      case 'raise':
        changeHeight(1);
        break;
      case 'lower':
        changeHeight(-1);
        break;
      case 'delete':
        await execute({ kind: 'remove', ids: [...selected] });
        break;
      case 'multi':
        multi = !multi;
        if (!multi) selected = selected.slice(-1);
        refreshTools();
        instructions();
        break;
      case 'move':
      case 'copy':
        if (!selected.length) break;
        h = track().tiles.find((t) => t.id === selected[0])?.h || 0;
        setMode(tool);
        break;
      case 'undo':
      case 'redo': {
        const from = tool === 'undo' ? undo : redo,
          to = tool === 'undo' ? redo : undo;
        if (!from.length) break;
        to.push(track());
        selected = [];
        replace(from.pop(), false);
        break;
      }
      case 'proceed': {
        const result = validateTrack(track(), { playable: true });
        if (!result.ok) {
          notify(result.error || tr('Start, Ziel und Checkpoints prüfen.'));
          break;
        }
        draft();
        onTest(track());
        break;
      }
      case 'saveCopy':
      case 'save': {
        const copy = tool === 'saveCopy';
        const next = copy ? track() : fileValues();
        try {
          replace(next);
          // A frame can block canvas export while track storage still works.
          let preview = '';
          try { preview = renderer.thumbnail(); } catch {}
          const entry = saveTrack(next, {
            id: copy ? undefined : trackId,
            expected: trackRevision,
            preview,
          });
          if (entry.conflict) {
            openDialog(tr('Strecke geändert'),
              '<p>' + tr('Die Bibliothek enthält eine andere Fassung. Beide behalten?') + '</p>' +
              button('saveCopy', tr('Als Kopie speichern'), 'check', 'ed-primary'));
            break;
          }
          trackId = entry.id;
          trackRevision = entry.revision;
          draft();
          closeDialog();
          if (lesson) updateLesson();
          notify(entry.saved ? tr('In der Streckenbibliothek gespeichert.') :
            tr('Strecke nur in dieser Sitzung verfügbar. Bitte als JSON sichern.'));
        } catch (err) {
          notify(`${tr('Speichern fehlgeschlagen:')} ` + err.message);
        }
        break;
      }
      case 'publish': {
        const next = fileValues();
        const valid = validateTrack(next);
        if (!valid.ok) { notify(valid.error); break; }
        const submit = optTools('publish');
        submit.disabled = true;
        replace(next);
        try {
          publishing = new AbortController();
          const publication = await publishTrack(next, options.author, AbortSignal.any([signal, publishing.signal]));
          if (closed || !submit.isConnected) break;
          if (submit.isConnected) closeDialog();
          notify(publication.hidden ? tr('Zur Prüfung gespeichert. Nur für dich sichtbar.') : tr('Strecke veröffentlicht.'));
        } catch (error) {
          if (!closed && submit.isConnected) notify(error.message);
        } finally { submit.disabled = false; }
        break;
      }
      case 'export': {
        const data = fileValues();
        const json = JSON.stringify(data, null, 2);
        // A sandbox can ignore a.click() without throwing or firing an event.
        // Always offer the original text inside the frame, even after a click.
        let failed = false;
        try {
          const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          const a = document.createElement('a');
          a.href = url;
          a.download = (data.name.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 60) || tr('Strecke')) + '.json';
          a.click();
        } catch { failed = true; }
        if (failed || window.self !== window.top) {
          openDialog(tr('JSON exportieren'), '<label>' + tr('Kein Download? Kopiere den Text in eine Datei mit der Endung .json.') +
            '<textarea class="ed-json" rows="6" readonly></textarea></label>' +
            button('selectJson', tr('Text markieren'), 'copy'));
          q('.ed-json').value = json;
        }
        break;
      }
      case 'selectJson':
        q('.ed-json').focus();
        q('.ed-json').select();
        break;
      case 'import':
        q('.ed-import').click();
        break;
    }
  }
  listen(root, 'click', (event) => {
    const b = event.target.closest('button');
    if (b?.disabled) return;
    if (b?.dataset.type) {
      type = b.dataset.type;
      setMode('build');
      catalogue();
      if (lesson) updateLesson();
      draft();
    } else if (b?.dataset.tool) action(b.dataset.tool);
    else if (event.target.classList.contains('ed-shade')) closeDialog();
  });
  listen(q('.ed-search input'), 'input', (event) => {
    search = event.target.value;
    catalogue();
  });
  listen(q('.ed-categories'), 'change', (event) => {
    category = event.target.value;
    catalogue();
  });
  function sample(event) {
    return { x: event.clientX, y: event.clientY };
  }
  function geometry() {
    const [a, b] = pointers.values();
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }
  function pick(e) {
    return renderer.pick(e.clientX, e.clientY, h);
  }
  listen(canvas, 'contextmenu', (event) => event.preventDefault());
  listen(canvas, 'pointerdown', (event) => {
    if (modal || options.isPaused?.()) return;
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, sample(event));
    if (pointers.size === 1) {
      gesture = {
        start: sample(event),
        last: sample(event),
        drag: false,
        pan: event.button !== 0,
        blocked: false,
      };
      if (event.pointerType === 'touch' && mode !== 'camera') {
        hover = pick(event);
        preview(true);
      }
    } else {
      gesture.blocked = true;
      gesture.geo = geometry();
      hover = null;
      preview();
    }
  });
  listen(canvas, 'pointermove', (event) => {
    if (modal) return;
    const point = sample(event);
    if (!pointers.has(event.pointerId)) {
      if (event.pointerType !== 'touch') {
        hover = pick(event);
        preview();
      }
      return;
    }
    pointers.set(event.pointerId, point);
    if (!gesture) return;
    if (pointers.size >= 2) {
      const g = geometry(),
        old = gesture.geo || g;
      renderer.pan(g.x - old.x, g.y - old.y);
      renderer.zoom(old.d / g.d);
      gesture.geo = g;
      gesture.blocked = true;
      return;
    }
    if (gesture.blocked) return;
    const dx = point.x - gesture.last.x,
      dy = point.y - gesture.last.y;
    if (Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) > 7)
      gesture.drag = true;
    if (gesture.pan) renderer.pan(dx, dy);
    else if (mode === 'camera') {
      renderer.orbit(dx, dy);
      if (dy && top) {
        top = false;
        pressed('top', false);
      }
    } else {
      hover = pick(event);
      preview();
    }
    gesture.last = point;
  });
  function finishPointer(event, cancel = false) {
    if (!pointers.has(event.pointerId)) return;
    const tap =
      gesture &&
      !gesture.blocked &&
      !gesture.pan &&
      (!gesture.drag ||
        (event.pointerType === 'touch' &&
          ['build', 'move', 'copy'].includes(mode))) &&
      !cancel &&
      pointers.size === 1;
    pointers.delete(event.pointerId);
    if (!pointers.size) {
      gesture = null;
      if (mode === 'camera') draft();
    }
    if (!tap || modal || mode === 'camera') return;
    const cell = pick(event);
    if (!cell) return;
    if (mode === 'select') {
      if (!cell.id) selected = [];
      else if (multi || event.shiftKey)
        selected = selected.includes(cell.id)
          ? selected.filter((id) => id !== cell.id)
          : [...selected, cell.id];
      else selected = [cell.id];
      refreshTools();
      instructions();
    } else {
      hover = cell;
      preview(true);
      execute(plan(cell));
    }
  }
  listen(canvas, 'pointerup', (e) => finishPointer(e));
  listen(canvas, 'pointercancel', (e) => finishPointer(e, true));
  listen(canvas, 'lostpointercapture', (e) => finishPointer(e, true));
  listen(canvas, 'pointerleave', () => {
    if (!pointers.size) {
      hover = null;
      preview();
    }
  });
  listen(
    canvas,
    'wheel',
    (event) => {
      event.preventDefault();
      renderer.zoom(Math.exp(Math.max(-1, Math.min(1, event.deltaY * 0.0015))));
    },
    { passive: false },
  );
  function cancelGesture() {
    pointers.clear();
    gesture = null;
    draft();
  }
  listen(window, 'blur', cancelGesture);
  listen(window, 'resize', () => {
    if (pointers.size) cancelGesture();
  });
  listen(window, 'pagehide', draft);
  listen(
    window,
    'keydown',
    (event) => {
      if (options.isPaused?.() || event.target.closest?.('dialog[open]')) return;
      if (modal && event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeDialog();
        return;
      }
      if (
        modal ||
        event.repeat ||
        event.target.closest?.('input,select,textarea,[contenteditable=true]')
      )
        return;
      if (event.ctrlKey || event.metaKey) {
        if (event.code === 'KeyZ' || event.code === 'KeyY') {
          event.preventDefault();
          action(event.shiftKey || event.code === 'KeyY' ? 'redo' : 'undo');
        }
        return;
      }
      const name = {
        KeyQ: 'left',
        KeyE: 'right',
        KeyB: 'build',
        KeyV: 'select',
        KeyC: 'camera',
        Delete: 'delete',
        PageUp: 'raise',
        PageDown: 'lower',
      }[event.code];
      if (lesson && (!['left', 'right'].includes(name) || optTools(name).disabled)) return;
      if (name && (name !== 'delete' || selected.length)) {
        event.preventDefault();
        action(name);
      }
    },
    { capture: true },
  );
  renderer.setMode('editor');
  renderer.setProtected(false);
  if (view.camera && !lesson) renderer.restoreCameraState(view.camera);
  else renderer.setTop(top);
  catalogue();
  update(true);
  if (!lesson && !prefs.introduced) {
    prefs.introduced = true;
    saveEditorPreferences(prefs);
    help();
  }
  return {
    update,
    getView: () => ({
      ...getView(),
      history: { undo, redo },
    }),
    destroy() {
      closed = true;
      clearTimeout(notify.timer);
      controller.abort();
      pointers.clear();
      renderer.setPreview(null);
      renderer.setSelection([]);
      renderer.setProtected(false);
      root.classList.remove('br-editor', 'ed-collapsed', 'ed-lesson');
      root.replaceChildren();
    },
  };
}
