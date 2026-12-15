const $ = selector => document.querySelector(selector);
const login = $('#login'), page = $('#page'), nav = $('nav'), dialog = $('dialog');
const notice = $('#notice');
const sessionPath = '/admin/session';
const views = { overview: 'Übersicht', cases: 'Posteingang', drivers: 'Fahrer', tracks: 'Strecken',
  votes: 'Bewertungen', runs: 'Ranglisten', replays: 'Replays', rooms: 'Räume', blocks: 'Sperren' };
const kinds = { driver: 'Fahrer oder Autor', title: 'Streckentitel', layout: 'Streckenlayout',
  automod: 'AutoMod', erasure: 'Löschantrag' };
const types = { case: 'Fall', track: 'Veröffentlichung', vote: 'Bewertung', run: 'Wertung',
  room: 'Raum', driver: 'Gastprofil', upload: 'Veröffentlichung', layout: 'Layout' };
const states = { visible: 'Sichtbar', open: 'Offen', hidden: 'Ausgeblendet', held: 'Zurückgehalten',
  anonymous: 'Dauerhaft anonymisiert', removed: 'Entfernt' };
const phases = { lobby: 'Lobby', countdown: 'Countdown', race: 'Rennen', results: 'Ergebnis', final: 'Endstand' };
const date = value => new Date(value).toLocaleString('de-DE');
const votes = item => item.likes + ' positiv · ' + item.dislikes + ' negativ';
const rating = item => item.vote === 1 ? 'Positiv' : 'Negativ';
const mode = item => item.mode === 'contact' ? 'Kontakt' : 'Standard';
const refOf = ({ type, id }) => ({ type, id });
let session, expiry, loading, saving = false;
let view, filters, offset, trail;

// All game data is treated as text, including names, labels and server errors.
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, click, style) {
  const node = el('button', text, style);
  node.type = 'button';
  node.onclick = click;
  return node;
}
function message(text = '', error = false) {
  notice.className = error ? 'error' : '';
  notice.textContent = text;
}
function signedOut(text = '') {
  clearTimeout(expiry);
  loading?.abort();
  session = null;
  trail = [];
  filters = {};
  if (dialog.open) dialog.close();
  $('#consequences').replaceChildren();
  $('#confirmation').textContent = '';
  $('#confirm').onclick = null;
  nav.replaceChildren();
  page.replaceChildren();
  $('.session').hidden = true;
  login.hidden = false;
  $('#key').value = '';
  message(text, !!text);
  $('#key').focus();
}
async function request(body, path = '/api/community/moderation', signal) {
  const timeout = AbortSignal.timeout(12000);
  const response = await fetch(path, {
    method: 'POST', cache: 'no-store', credentials: 'same-origin', redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'Content-Type': 'application/json', 'X-Admin-Request': '1',
      ...(session && { 'X-Admin-CSRF': session.csrf }) },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}
function failure(error) {
  return error.status ? error.message : 'Keine Serverantwort. Bitte Verbindung prüfen und den Stand aktualisieren.';
}
async function signIn(key) {
  const submit = $('button.primary');
  submit.disabled = true;
  try {
    session = await request(key ? { op: 'login', key } : { op: 'session' }, sessionPath);
    login.hidden = true;
    $('.session').hidden = false;
    $('#role').textContent = (session.erasure ? 'Moderation und Löschung' : 'Moderation') +
      ' bis ' + new Date(session.expires).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    expiry = setTimeout(() => signedOut('Sitzung abgelaufen. Bitte erneut anmelden.'), session.expires - Date.now());
    for (const [name, label] of Object.entries(views)) {
      const tab = button(label, () => openList(name));
      tab.dataset.view = name;
      nav.append(tab);
    }
    openList('overview');
  } catch (error) {
    signedOut(!key && error.status === 401 ? '' : failure(error));
  } finally {
    submit.disabled = false;
  }
}
login.onsubmit = event => {
  event.preventDefault();
  const key = $('#key').value;
  $('#key').value = '';
  signIn(key);
};
$('#logout').onclick = async () => {
  if (saving) return;
  try {
    await request({ op: 'logout' }, sessionPath);
    signedOut();
  } catch (error) {
    signedOut(error.status === 401 ? '' : 'Abmeldung nicht bestätigt. Bitte Verbindung prüfen und erneut abmelden.');
  }
};
window.addEventListener('pagehide', () => signedOut());
window.addEventListener('pageshow', event => { if (event.persisted) signIn(); });

function openList(next, options = {}) {
  if (saving) return;
  view = next;
  filters = options;
  offset = 0;
  trail = [];
  refresh();
}
function openDetail(item) {
  if (saving) return;
  trail.push(refOf(item));
  refresh();
}
function back() {
  if (saving) return;
  trail.pop();
  refresh();
}
function heading(title) {
  const row = el('div', null, 'heading');
  const h1 = el('h1', title);
  h1.tabIndex = -1;
  row.append(h1, button('Aktualisieren', () => refresh()));
  page.append(row);
}
async function refresh(text = '', error = false) {
  if (!session || saving) return;
  loading?.abort();
  loading = new AbortController();
  const { signal } = loading;
  const load = body => request(body, undefined, signal);
  const ref = trail.at(-1);
  for (const tab of nav.children) {
    if (tab.dataset.view === view) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  page.replaceChildren();
  message(text, error);
  page.setAttribute('aria-busy', 'true');
  try {
    if (ref) {
      const detail = await load({ op: 'inspect', ref });
      if (!signal.aborted) showDetail(detail);
    } else if (view === 'overview') {
      const [summary, inbox] = await Promise.all([load({ op: 'overview' }),
        load({ op: 'list', view: 'cases', status: 'open' })]);
      if (!signal.aborted) overview(summary, inbox);
    } else {
      const list = await load({ op: 'list', view, ...filters, offset });
      if (!signal.aborted) showList(list);
    }
  } catch (err) {
    if (signal.aborted) return;
    if (err.status === 401) return signedOut(failure(err));
    if (err.status === 404 && ref) {
      trail.pop();
      return refresh(text || failure(err), true);
    }
    heading('Ansicht nicht verfügbar');
    message([text, failure(err)].filter(Boolean).join(' '), true);
    if (ref) page.append(button('Zurück', back));
  } finally {
    if (!signal.aborted) {
      page.removeAttribute('aria-busy');
      $('h1[tabindex]')?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
}
function overview(summary, inbox) {
  heading('Übersicht');
  const stats = el('div', null, 'stats');
  for (const [name, label, target, options] of [
    ['open', 'Offene Meldungen', 'cases', { kind: 'manual', status: 'open' }],
    ['held', 'Zurückgehaltene Uploads', 'cases', { kind: 'automod' }],
    ['blocks', 'Aktive Sperren', 'blocks'],
    ['requests', 'Löschanträge', 'cases', { kind: 'erasure' }],
  ]) {
    if (summary[name] == null) continue;
    const card = button('', () => openList(target, options));
    card.append(el('strong', summary[name]), el('span', label));
    stats.append(card);
  }
  page.append(stats, el('h2', 'Älteste offene Fälle'), listRows(inbox.items.slice(0, 5)));
}
function filterForm() {
  const form = el('form', null, 'filters');
  form.autocomplete = 'off';
  const fields = {};
  function field(name, label, options) {
    const wrap = el('label', label);
    const select = typeof options === 'object';
    const input = el(select ? 'select' : 'input');
    if (select) {
      for (const [key, value] of Object.entries(options)) input.add(new Option(value, key));
    } else {
      input.type = options;
      if (options === 'number') input.min = '1';
      if (options === 'search') input.maxLength = 120;
    }
    const value = filters[name];
    if (value != null) input.value = options === 'date' ?
      new Date(value - Number(name === 'until')).toISOString().slice(0, 10) : value;
    wrap.append(input);
    form.append(wrap);
    fields[name] = input;
  }
  if (view === 'cases') {
    const choices = { '': 'Alle Typen', manual: 'Meldungen', ...kinds };
    if (!session.erasure) delete choices.erasure;
    field('kind', 'Fallart', choices);
    field('status', 'Status', { '': 'Alle', open: states.open, hidden: states.hidden, held: states.held });
    field('from', 'Von (UTC)', 'date');
    field('until', 'Bis (UTC)', 'date');
    field('number', 'Fallnummer', 'number');
  } else field('q', 'Suchen', 'search');
  form.append(el('button', 'Filtern', 'primary'), button('Zurücksetzen', () => openList(view)));
  form.onsubmit = event => {
    event.preventDefault();
    const values = {};
    if (filters.trackId) values.trackId = filters.trackId;
    for (const [name, input] of Object.entries(fields)) if (input.value)
      values[name] = input.type === 'date' ? input.valueAsNumber + (name === 'until' ? 86400000 : 0)
        : input.type === 'number' ? input.valueAsNumber : input.value;
    if (values.from >= values.until) return message('Bitte den Zeitraum prüfen.', true);
    openList(view, values);
  };
  return form;
}
function tag(state) { return el('span', states[state] || state, 'tag ' + state); }
function listRows(items) {
  if (!items.length) return el('p', 'Keine Einträge gefunden.', 'panel');
  const list = el('ul', null, 'rows');
  for (const item of items) {
    const row = item.type ? button('', () => openDetail(item), 'row') : el('div', null, 'row');
    let title = item.label, meta, state = item.state;
    if (item.scope) {
      title = types[item.scope] + ' ' + item.label;
      if (item.permanent && item.state !== 'anonymous') meta = states.anonymous;
    } else if (item.type === 'case' && item.kind) {
      title = '#' + item.id + ' · ' + kinds[item.kind] + (item.label ? ' · ' + item.label : '');
      meta = date(item.created);
      state = item.kind === 'automod' ? 'held' : item.state === 'hidden' ? 'hidden' : 'open';
    } else if (item.type === 'room' && item.phase) {
      title = item.id + ' · ' + item.label;
      meta = phases[item.phase] + ' · ' + item.size + ' Teilnehmer';
    } else if (item.type === 'track' && item.author) {
      title = '#' + item.id + ' · ' + item.label + ' · ' + item.author;
      meta = votes(item);
    } else if (item.type === 'vote' && item.vote) {
      title = '#' + item.trackId + ' · ' + item.label;
      meta = rating(item) + ' · Profil ' + item.profile.slice(0, 10);
    } else if (item.type === 'run' && item.mode) {
      meta = mode(item) + ' · ' + (item.replay ? 'Mit Replay' : 'Ohne Replay') + ' · ' + item.id.slice(0, 10);
    } else if (item.type !== 'driver') title = types[item.type] + ' · ' + title;
    row.append(el('strong', title));
    if (meta) row.append(el('span', meta, 'meta'));
    if (state) row.append(tag(state));
    const li = el('li');
    li.append(row);
    list.append(li);
  }
  return list;
}
function showList({ items, more }) {
  heading(views[view]);
  if (filters.trackId) page.append(el('p', 'Veröffentlichung #' + filters.trackId));
  if (view === 'cases') page.append(el('p', 'Älteste zuerst. Die Zeitangaben in der Liste sind Ortszeit.'));
  page.append(filterForm(), listRows(items));
  const pager = el('div', null, 'pager');
  const prev = button('Vorherige', () => { offset -= 50; refresh(); });
  const next = button('Weitere', () => { offset += 50; refresh(); });
  prev.disabled = !offset;
  next.disabled = !more;
  pager.append(prev, el('span', 'Seite ' + (offset / 50 + 1)), next);
  page.append(pager);
}

const labels = { driver: 'Fahrerfall öffnen oder anlegen', layout: 'Layoutfall öffnen oder anlegen',
  title: 'Titelfall öffnen oder anlegen', hide: 'Ausblenden', restore: 'Freigeben',
  dismiss: 'Meldung verwerfen', remove: 'Entfernen', erase: 'Gastprofil endgültig löschen',
  close: 'Raum schließen', kick: 'Teilnehmer entfernen', withdraw: 'Wunsch zurückziehen' };
const finalActions = new Set(['erase', 'remove', 'anonymize', 'close', 'kick', 'withdraw']);
function actionLabel(item, verb) {
  if (verb === 'anonymize') {
    if (item.kind === 'automod') return item.reason === 'title' ? 'Mit neutralem Titel freigeben' : 'Als Gastfahrer freigeben';
    return item.kind === 'driver' ? 'Namen anonymisieren' : 'Titel neutralisieren';
  }
  if (item.kind === 'erasure' && verb === 'dismiss') return 'Zurückgezogenen Antrag schließen';
  if (item.type === 'vote') return 'Bewertung entfernen';
  return labels[verb];
}
function reach(item) {
  const i = item.impact;
  if (!i) return '';
  const parts = [item.scope === 'layout' ? 'Alle identischen Layouts dieser Umgebung' :
    item.scope === 'upload' ? 'Nur Upload #' + item.uploadId : 'Zugeordnetes Gastprofil',
  i.uploads + ' Veröffentlichungen', i.authors + ' Ersteller', i.votes + ' Stimmen dazu',
  i.runs + ' Wertungen samt Replay'];
  if (i.given != null) parts.push(i.given + ' abgegebene Stimmen');
  if (i.archives != null) parts.push(i.archives + ' Rennergebnisse', i.saved + ' archivierte Strecken');
  if (i.official) parts.push('Serienwertung bleibt erhalten');
  if (i.rooms.length) parts.push('Räume ' + i.rooms.join(', '));
  if (i.wishes.length) parts.push('Streckenwünsche in ' + i.wishes.join(', '));
  return parts.join(' · ');
}
function consequence(item, verb, player) {
  if (verb === 'dismiss') return 'Der Fall wird geschlossen. Die Spielerdaten bleiben erhalten.';
  if (verb === 'erase') return 'Gastzuordnung, eigene Kurse, Stimmen, Zeiten, Replays und eigenes Rennarchiv werden endgültig gelöscht. Betroffene Räume schließen. Lokale Daten, Plattform-Spielstände, fremde Kopien und Sicherungen bleiben separat.';
  if (item.type === 'vote') return rating(item) + ' · ' + item.links[1].label +
    '. Nur diese Stimme wird gelöscht. Die Summe wird sofort korrigiert.';
  if (item.type === 'run') return 'Nur diese Wertung samt Replay wird ' +
    ({ remove: 'gelöscht', hide: 'ausgeblendet', restore: 'freigegeben' })[verb] + '. Weitere Zeiten bleiben erhalten. Andere Sperren gelten weiter.';
  if (item.type === 'room') {
    const who = player && player.name + ' · ' + player.id;
    const text = { close: 'Alle Teilnehmer (' + item.players.length + ') verlieren den Zugang. Einladungen und Tickets verfallen.',
      kick: who + ' verliert den Zugang zu diesem Raum.' + (item.players.length === 1 ? ' Der leere Raum schließt.' : ''),
      withdraw: who + ' · Der Wunsch „' + player?.suggestion?.name + '“ entfällt.' };
    return text[verb] + ' Es entsteht keine Veröffentlichungssperre.';
  }
  if (item.kind === 'automod') {
    if (verb === 'remove') return 'Dieser Upload, seine Stimmen und die zugehörigen eigenen Wertungen auf selbst gebauten Strecken werden gelöscht. Andere Ersteller bleiben unberührt.';
    return 'Freigabe nur für diese Fassung' + (verb === 'anonymize' ? ' mit neutralem Namen' : '') + '. Manuelle Sperren bleiben aktiv.';
  }
  if (verb === 'restore') return 'Die vorläufige Sperre wird aufgehoben. Andere Sperren und dauerhafte Anonymisierungen bleiben bestehen. Geschlossene Räume bleiben geschlossen.';
  if (verb === 'anonymize') return (item.scope === 'driver' ? 'Der Name wird dauerhaft durch „Gastfahrer“ ersetzt.' :
    'Der Titel wird dauerhaft durch „Community Track“ ersetzt.') +
    (item.scope === 'upload' ? ' Die Auswahl im Raum wird aktualisiert.' : ' Betroffene Räume schließen.') +
    ' Eine vorläufige Sperre dieses Ziels endet. Die Wertungen bleiben erhalten.';
  const result = verb === 'hide' ? 'Öffentliche Einträge werden vorläufig ausgeblendet.' :
    item.scope === 'upload' ? 'Dieser Upload und seine Stimmen werden gelöscht.' :
    'Veröffentlichungen, zugehörige Stimmen und Wertungen werden gelöscht. Die Sperre bleibt bestehen.' +
      (item.scope === 'layout' && !item.impact.official ? ' Archivkopien dieses Layouts entfallen.' : '');
  return result + ' Betroffene Räume schließen. Ungültige Wünsche und Einladungen entfallen.';
}

function actionButton(item, action) {
  const [verb] = action.split('/');
  const label = actionLabel(item, verb);
  const create = ['driver', 'layout', 'title'].includes(verb);
  return button(label, () => create ? apply(item, action) : confirmAction(item, action),
    finalActions.has(verb) ? 'danger' : verb === 'restore' || create ? 'primary' : '');
}
function showDetail(item) {
  const identity = types[item.type] + ' #' + item.id;
  page.append(button('← Zurück', back), el('p', identity, 'meta'));
  heading(kinds[item.kind] || types[item.type]);
  const columns = el('div', null, 'columns');
  const left = el('div'), right = el('div');
  const details = el('section', null, 'panel');
  details.append(el('h2', item.label));
  if (item.state) details.append(tag(item.state));
  if (item.created) details.append(el('p', date(item.created)));
  if (item.kind && item.kind !== 'erasure') details.append(el('p', item.kind === 'automod'
    ? 'AutoMod-Treffer im Feld „' + (item.reason === 'title' ? 'Titel' : 'Autor') + '“'
    : (item.direct ? 'Direkte Prüfung' : 'Meldung aus dem Spiel') + ' · ' + kinds[item.kind]));
  if (item.receipt) details.append(el('p', 'Vorgangsnummer'), el('strong', item.receipt));
  if (item.author) details.append(el('p', 'Autor · ' + item.author));
  if (item.vote) details.append(el('p', 'Stimme · ' + rating(item)));
  if (item.likes != null) details.append(el('p', votes(item)));
  if (item.type === 'track') details.append(button('Bewertungen anzeigen', () => openList('votes', { trackId: item.id })));
  if (item.phase) details.append(el('p', phases[item.phase] + ' · ' + (item.listed ? 'Öffentlich' : 'Privat')));
  if (item.run) {
    const run = item.run;
    details.append(el('p', mode(run) + ' · ' + run.ruleset), el('p', 'Layout · ' + run.layout, 'meta'));
    if (run.replay) details.append(el('p', 'Replay · ' + run.replay, 'meta'),
      el('p', 'Sektoren (s) · ' + run.splits.map(t => t ?? '–').join(' / ')));
    else details.append(el('p', 'Keine Fahrspur zu dieser früheren Wertung vorhanden.'));
  }
  if (item.track || item.run?.samples) details.append(mapView(item.track, item.run));
  else if (item.kind === 'layout') details.append(el('p', 'Keine gespeicherte Geometrie mehr vorhanden.'));
  left.append(details);
  if (item.players) {
    const participants = el('section', null, 'panel');
    participants.append(el('h2', 'Teilnehmer und Streckenwünsche'));
    for (const p of item.players) {
      participants.append(el('p', (p.host ? 'Spielleitung · ' : '') + (p.connected ? 'Verbunden' : 'Getrennt') +
        ' · ' + p.id), button(p.driver.label, () => openDetail(p.driver)));
      if (p.suggestion) participants.append(el('p', 'Streckenwunsch · ' + p.suggestion.name));
      const actions = el('div', null, 'actions');
      for (const action of item.actions.filter(a => a.endsWith('/' + p.id))) actions.append(actionButton(item, action));
      participants.append(actions);
    }
    left.append(participants);
  }
  const review = el('section', null, 'panel');
  review.append(el('h2', item.impact ? 'Reichweite' : 'Aktionen'));
  if (item.impact) review.append(el('p', reach(item)));
  if (item.manual) review.append(el('strong', 'Zusätzliche manuelle Entscheidung vorhanden.'));
  if (item.type === 'room') review.append(el('p', 'Eingriffe gelten nur für diesen Raum.'));
  if (item.type === 'track') review.append(el('p', 'Der Titelfall betrifft diesen Upload. Ein Layoutfall umfasst identische Kopien derselben Umgebung.'));
  if (item.kind === 'title') review.append(el('p', 'Bei einem reinen Namensproblem genügt es, den Titel zu neutralisieren.'));
  const actions = el('div', null, 'actions');
  for (const action of item.actions.filter(a => !a.includes('/'))) actions.append(actionButton(item, action));
  if (!actions.children.length) review.append(el('p', 'Keine weitere Aktion möglich.'));
  review.append(actions);
  right.append(review);
  if (item.links?.length) right.append(el('h2', 'Verknüpfte Einträge'), listRows(item.links));
  columns.append(left, right);
  page.append(columns);
}
function confirmAction(item, action) {
  if (saving || dialog.open) return;
  const [verb, playerId] = action.split('/');
  const label = actionLabel(item, verb);
  const player = item.players?.find(p => p.id === playerId);
  $('#confirmation').textContent = label;
  const confirm = $('#confirm'), content = $('#consequences');
  content.replaceChildren(el('strong', types[item.type] + ' #' + item.id + ' · ' + item.label));
  if (item.impact && verb !== 'dismiss') content.append(el('p', reach(item)));
  content.append(el('p', consequence(item, verb, player)));
  if (finalActions.has(verb)) content.append(el('p', 'Diese Aktion lässt sich nicht rückgängig machen.'));
  confirm.textContent = label;
  confirm.className = finalActions.has(verb) ? 'danger' : 'primary';
  confirm.disabled = verb === 'erase';
  if (verb === 'erase') {
    const ack = el('label'), checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.onchange = () => { confirm.disabled = !checkbox.checked; };
    ack.append(checkbox, 'Ich habe die Vorgangsnummer ' + item.receipt + ' abgeglichen und bestätige die endgültige Löschung.');
    content.append(ack);
  }
  confirm.onclick = () => {
    if (confirm.disabled || saving) return;
    confirm.disabled = true;
    dialog.close();
    apply(item, action);
  };
  dialog.showModal();
  $('#cancel').focus();
}
function cancel() {
  dialog.close();
  refresh('Abgebrochen. Der aktuelle Stand wird angezeigt.');
}
$('#cancel').onclick = cancel;
dialog.oncancel = event => { event.preventDefault(); cancel(); };
dialog.onclose = () => {
  $('#confirm').onclick = null;
  $('#consequences').replaceChildren();
};
async function apply(item, action) {
  if (saving || !session) return;
  saving = true;
  const current = session;
  page.inert = nav.inert = $('#logout').disabled = true;
  message('Serverbestätigung ausstehend …');
  let result, error;
  try {
    // A write is sent exactly once. An uncertain result only causes a read.
    result = await request({ op: 'act', ref: refOf(item), action, version: item.version, confirm: action === 'erase' });
  } catch (err) {
    error = err;
  } finally {
    saving = false;
    page.inert = nav.inert = $('#logout').disabled = false;
  }
  if (session !== current) return;
  if (error?.status === 401) return signedOut(failure(error));
  if (error) return refresh('Keine Bestätigung. ' + failure(error), true);
  if (result.report) trail.push({ type: 'case', id: result.report });
  else if (item.type === 'case' || action === 'remove' || action === 'close') trail.pop();
  refresh(result.report ? 'Fall geöffnet.' : 'Der Server hat die Entscheidung bestätigt.');
}

function mapView(track, run) {
  const box = el('div'), canvas = el('canvas');
  canvas.width = 1000;
  canvas.height = 620;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', track ? 'Streckenvorschau von ' + track.name : 'Fahrspur');
  const ctx = canvas.getContext('2d');
  const samples = run?.samples || [], tiles = track?.tiles || [];
  const trace = samples.map(([, x, , z]) => [x, z]);
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  function include([x, z]) {
    bounds[0] = Math.min(bounds[0], x);
    bounds[1] = Math.min(bounds[1], z);
    bounds[2] = Math.max(bounds[2], x);
    bounds[3] = Math.max(bounds[3], z);
  }
  for (const tile of tiles) for (const path of tile.paths) path.forEach(include);
  trace.forEach(include);
  const [x1, z1, x2, z2] = bounds;
  const scale = Math.min(940 / Math.max(x2 - x1, 1), 560 / Math.max(z2 - z1, 1));
  const point = ([x, z]) => [500 + (x - (x1 + x2) / 2) * scale, 310 - (z - (z1 + z2) / 2) * scale];
  function path(points) {
    ctx.beginPath();
    for (const pt of points) ctx.lineTo(...point(pt));
  }
  const colors = { start: '#cbf961', finish: '#ff845f', checkpoint: '#66d5fc' };
  for (const tile of tiles.sort((a, b) => a.height - b.height)) {
    ctx.fillStyle = colors[tile.type] || '#bdccda';
    for (const polygon of tile.paths) {
      path(polygon);
      ctx.fill();
    }
  }
  if (track) box.append(el('p', track.name + ' · ' + track.theme + ' · ' + tiles.length + ' Bauteile'),
    el('p', 'Start grün · Checkpoints blau · Ziel orange', 'meta'));
  else box.append(el('p', 'Nur Fahrspur. Zu dieser Streckenversion ist kein Layout gespeichert.'));
  box.append(canvas);
  if (trace.length) {
    path(trace);
    ctx.strokeStyle = '#fd4b82';
    ctx.lineWidth = 5;
    ctx.stroke();
    const base = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const label = el('label'), time = el('span'), slider = el('input');
    slider.type = 'range';
    slider.min = 0;
    slider.max = trace.length - 1;
    slider.value = 0;
    slider.oninput = () => {
      const index = slider.valueAsNumber;
      ctx.putImageData(base, 0, 0);
      ctx.beginPath();
      ctx.arc(...point(trace[index]), 10, 0, 2 * Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ff3068';
      ctx.fill();
      ctx.stroke();
      time.textContent = 'Fahrspur · ' + (samples[index][0] / 60).toFixed(2) + ' s';
    };
    slider.oninput();
    label.append(time, slider);
    box.append(label);
  }
  return box;
}

signIn();
