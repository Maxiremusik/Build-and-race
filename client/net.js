import { PUBLICATION_VERSION } from '../shared/publication.js';
import { canPublish, requirePublication } from './publication.js';
import { driver } from './driver.js';
import { unpackCar } from '../shared/wire.js';
import { RULESET } from '../shared/physics.js';
import { requireBackend, roomUrl } from './backend.js';
import { guestKey, rememberGuest, forgetDeletedGuest } from './guest-api.js';
import { writeChecked } from './web-storage.js';

const epoch = () => performance.timeOrigin + performance.now();
// A guest's room ticket is tab-scoped. A portal login keeps its own
// temporary credentials and tickets until the driver changes.
export function roomTicket(code) {
  try {
    return driver.tickets.getItem('br.room.' + code.toUpperCase());
  } catch {
    return null;
  }
}
function saveRoomTicket(owner, code, token) {
  try {
    const key = 'br.room.' + code.toUpperCase();
    writeChecked(owner.tickets, key, token);
  } catch {
    owner.warn('Raumticket nicht gespeichert. Nach dem Neuladen bitte erneut beitreten.');
  }
}
const nonce = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');

export async function connectRoom(options = {}) {
  requireBackend();
  options.signal?.throwIfAborted();
  const friends = options.friends === true && !options.code;
  const owner = await requirePublication(options.name, { lobby: true, friends });
  options.signal?.throwIfAborted();
  if (!canPublish(owner)) throw Error('Keine Veröffentlichung.');
  const listeners = new Set([options]),
    pending = new Map();
  let ws,
    retry,
    ping,
    deadline,
    recoveryDeadline,
    first = true,
    stopped = false,
    sequence = 0,
    offset = 0,
    attempt = 0;
  const wall = () => epoch() / 1000;
  const notify = (name, value) => {
    for (const o of [...listeners]) {
      try {
        o[name]?.(value);
      } catch (e) {
        console.error('Room listener', name, e);
      }
    }
  };
  const send = (msg) => {
    if (ws?.readyState === WebSocket.OPEN && (msg.type === 'leave' || owner === driver)) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  };
  const status = (value) => {
    net.status = value;
    notify('onStatus', value);
  };
  const initial = {};
  const joined = new Promise((resolve, reject) =>
    Object.assign(initial, { resolve, reject }),
  );
  const net = {
    id: null,
    code: options.code?.trim().toUpperCase() || '',
    listed: false,
    friends,
    roomId: null,
    state: null,
    frame: null,
    status: 'connecting',
    rtt: 0,
    dt: 1 / 60,
    snapshotHz: 20,
    token: null,
    now: () => wall() + offset,
    subscribe(callbacks) {
      listeners.add(callbacks);
      return () => listeners.delete(callbacks);
    },
    command(action) {
      if (stopped || !net.state)
        return Promise.resolve({ ok: false, error: 'Raum geschlossen' });
      const request = nonce();
      const message = {
        type: 'command',
        request,
        round: net.state.round,
        phaseAt: net.state.phaseAt,
        action,
      };
      return new Promise((resolve) => {
        const expiry = setTimeout(() => {
          pending.delete(request);
          resolve({
            ok: false,
            error: 'Bestätigung ausgeblieben. Verbindungsstatus prüfen.',
          });
        }, 20000);
        pending.set(request, { message, resolve, expiry });
        if (net.status === 'connected') send(message);
      });
    },
    input(raw = {}, seq) {
      const nextSeq = Number.isSafeInteger(seq) ? seq : sequence + 1;
      sequence = Math.max(sequence, nextSeq);
      const input = {
        gas: raw.gas ?? 0,
        brake: raw.brake ?? 0,
        steer: raw.steer ?? 0,
        handbrake: !!raw.handbrake,
        respawn: !!raw.respawn,
      };
      if (input.respawn && raw.restart === true) input.restart = true;
      if (net.status === 'connected')
        send({ type: 'input', input, seq: nextSeq });
      return nextSeq;
    },
    reaction(text) {
      return send({ type: 'reaction', text });
    },
    archive() {
      return send({ type: 'archive' });
    },
    loadTrack(version) {
      return send({ type: 'track', version });
    },
    leave() {
      if (stopped) return;
      send({ type: 'leave' });
      if (net.code && net.token && roomTicket(net.code) === net.token) saveRoomTicket(owner, net.code, null);
      net.close();
    },
    close(reason = '') {
      if (stopped) return;
      stopped = true;
      net.closeReason = reason;
      clearInterval(ping);
      clearTimeout(retry);
      clearTimeout(deadline);
      clearTimeout(recoveryDeadline);
      options.signal?.removeEventListener('abort', cancelJoin);
      for (const req of pending.values()) {
        clearTimeout(req.expiry);
        req.resolve({ ok: false, error: 'Verbindung geschlossen' });
      }
      pending.clear();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('storage', checkPermission);
      owner.lifetime.signal.removeEventListener('abort', checkPermission);
      ws?.close(1000);
      status('closed');
      listeners.clear();
    },
  };
  // The modal only owns the pending join. Once accepted, the room survives
  // the transition to the lobby and race.
  function cancelJoin() {
    if (!first) return;
    initial.reject(options.signal.reason);
    // A fresh join may already have reserved a slot on the server.
    // A cancelled reconnect must keep its existing ticket.
    if (!net.token) send({ type: 'leave' });
    net.close();
  }
  options.signal?.addEventListener('abort', cancelJoin, { once: true });
  let joiningKey;
  function checkPermission() {
    if (owner.lifetime.signal.aborted || !canPublish(owner) || (joiningKey && joiningKey !== guestKey(owner))) {
      if (first) initial.reject(Error('Keine Veröffentlichung.'));
      net.leave();
      return false;
    }
    return true;
  }
  window.addEventListener('storage', checkPermission);
  owner.lifetime.signal.addEventListener('abort', checkPermission);
  if (net.code) net.token = roomTicket(net.code);
  // The race sends neutral controls on interruption. Only the race knows
  // whether a hidden mirror still has an active headset.
  function heartbeat() {
    // Revoking a portal cookie in another tab fires no storage event.
    if (net.status === 'connected' && checkPermission()) send({ type: 'ping', client: wall() });
  }
  function visibility() {
    if (!document.hidden) heartbeat();
  }
  document.addEventListener('visibilitychange', visibility);
  function open() {
    if (stopped || !checkPermission()) return;
    try {
      ws = new WebSocket(roomUrl());
    } catch {
      const error = 'Verbindung zum Raum fehlgeschlagen';
      if (first) initial.reject(Error(error));
      else notify('onError', error);
      net.close(error);
      return;
    }
    let refusal = '';
    deadline = setTimeout(() => ws.close(4000, 'Timeout'), 10000);
    ws.addEventListener('open', () => {
      if (stopped || !checkPermission()) return;
      joiningKey = guestKey(owner);
      send({
        type: 'join',
        publication: PUBLICATION_VERSION,
        ruleset: RULESET,
        retainCourse: true,
        code: net.code || undefined,
        fromList: first && options.fromList === true,
        token: net.token || undefined,
        guestKey: joiningKey,
        name: (options.name || 'Gast').trim().slice(0, 24) || 'Gast',
        car: options.car,
        color: options.color,
        settings: net.code ? undefined : options.settings,
        listed: net.code ? undefined : options.listed,
        track: net.code ? undefined : options.track,
        communityId: net.code ? undefined : options.communityId,
      });
    });
    ws.addEventListener('message', (event) => {
      if (stopped || owner !== driver) return;
      let m;
      try {
        m = JSON.parse(event.data);
      } catch {
        return;
      }
      if (m.type === 'joined') {
        if (!canPublish(owner) || joiningKey !== guestKey(owner)) {
          refusal = 'Fahrerprofil gewechselt.';
          ws.close(4000);
          return;
        }
        if (m.ruleset !== RULESET) {
          refusal = 'Die Fahrphysik passt nicht zum Server. Bitte aktualisiere Server und Spiel.';
          notify('onError', refusal);
          ws.close(4000, 'Regelversion');
          return;
        }
        clearTimeout(deadline);
        clearTimeout(recoveryDeadline);
        recoveryDeadline = undefined;
        options.signal?.removeEventListener('abort', cancelJoin);
        attempt = 0;
        net.id = m.id;
        net.code = m.code;
        net.listed = m.listed === true;
        net.roomId = m.roomId;
        // An unchanged reconnect ticket has already been handled, including
        // the storage warning in a third-party iframe with no sessionStorage.
        if (m.token !== net.token) saveRoomTicket(owner, m.code, m.token);
        net.token = m.token;
        net.state = m.game;
        net.dt = m.dt;
        net.snapshotHz = m.snapshotHz ?? 20;
        rememberGuest(m.guestKey, owner);
        joiningKey = guestKey(owner);
        offset = m.time - wall();
        net.frame = null;
        status('connected');
        notify('onState', m.game);
        send({ type: 'ping', client: wall() });
        clearInterval(ping);
        ping = setInterval(heartbeat, 2000);
        for (const req of pending.values()) send(req.message);
        if (first) {
          first = false;
          initial.resolve(net);
        }
      } else if (m.type === 'state') {
        if (m.reuseTrack) {
          m.game.track = net.state.track;
          m.game.version = net.state.version;
        }
        net.state = m.game;
        notify('onState', m.game);
      } else if (m.type === 'frame') {
        for (const id of Object.keys(m.cars))
          m.cars[id] = unpackCar(m.cars[id]);
        net.frame = m;
        notify('onFrame', m);
      } else if (m.type === 'pong') {
        const arrived = wall();
        net.rtt = Math.max(0, Math.round((arrived - m.client) * 1000));
        offset = m.time - (arrived + m.client) / 2;
        if (net.state && m.pings) {
          for (const p of net.state.players) p.ping = m.pings[p.id];
          notify('onPing', m.pings);
        }
      } else if (m.type === 'ack') {
        const req = pending.get(m.request);
        if (req) {
          clearTimeout(req.expiry);
          pending.delete(m.request);
          req.resolve(m);
        }
      } else if (m.type === 'error') {
        if (first || net.status !== 'connected') {
          refusal = m.error;
          if (refusal === 'Fahrerprofil gewechselt.') forgetDeletedGuest(owner, joiningKey);
        }
        notify('onError', m.error);
      } else if (m.type === 'reaction') notify('onReaction', m);
      else if (m.type === 'archive') notify('onArchive', m);
      else if (m.type === 'track') notify('onTrack', m.track);
    });
    ws.addEventListener('close', (e) => {
      clearInterval(ping);
      clearTimeout(deadline);
      if (stopped) return;
      // Earlier servers used 1008 for a stalled connection as well as refusals.
      const policyRefusal = e.code === 1008 && e.reason !== 'Verbindung zu langsam';
      if (first || e.code === 4001 || policyRefusal || refusal) {
        const error =
          refusal ||
          (e.code === 4001
            ? 'Platz in einem anderen Fenster geöffnet'
            : e.reason || 'Verbindung zum Raum fehlgeschlagen');
        if (refusal === 'Wiederbeitritt ungültig' || refusal === 'Raum nicht gefunden')
          saveRoomTicket(owner, net.code, null);
        if (first) initial.reject(new Error(error));
        else if (!refusal) notify('onError', error);
        net.close(error);
        return;
      }
      recoveryDeadline ??= setTimeout(() => {
        const error = 'Verbindung verloren. Erneut beitreten oder solo fahren.';
        notify('onError', error);
        net.close(error);
      }, 20000);
      status('reconnecting');
      retry = setTimeout(
        open,
        Math.min(5000, 350 * 2 ** Math.min(attempt++, 5)),
      );
    });
    ws.addEventListener('error', () => {
      /* Close handles browser network errors and reconnect. */
    });
  }
  open();
  return joined;
}
