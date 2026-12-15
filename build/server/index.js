import { createServer } from 'node:http';
import { randomInt, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from '../vendor/ws/wrapper.mjs';
import {
  createGame,
  addPlayer,
  setConnected,
  command,
  tickGame,
  finish,
  activeTrack,
  publicGame,
} from '../shared/rules.js';
import {
  createWorld,
  spawnCar,
  stepCar,
  attemptSeconds,
  collideCars,
  RULESET,
  STEP,
} from '../shared/physics.js';
import { packCar } from '../shared/wire.js';
import { advanceTrace, startTrace } from './replay-trace.js';
import { layoutId } from './ranked-layout.js';
import { portalPolicy, publicSite, serve } from './http.js';
import { openStore, secret } from './store.js';
import { startGuestCleanup } from './guest-retention.js';
import { createLeaderboard } from './leaderboard.js';
import { moderationApi } from './moderation.js';
import { createAdmin } from './admin.js';
import { PUBLICATION_VERSION } from '../shared/publication.js';
import { createCommunity, roomTrack, suggestCourse } from './community.js';

const millis = () => performance.timeOrigin + performance.now();
const norm = () => ({
  gas: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  respawn: false,
});
const number = (n, min, max) =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const short = (s, max) =>
  typeof s === 'string' && s.length > 0 && s.length <= max;
const tokenOK = (s) => typeof s === 'string' && /^[a-f0-9]{48}$/.test(s);
const commands = new Set([
  'start',
  'ready',
  'settings',
  'suggest',
  'next',
  'new',
  'profile',
]);
const models = new Set(['sport', 'rally', 'buggy', 'muscle', 'kart']);
const reactions = new Set(['GG', 'Bereit', 'Viel Glück!']);
const boundedEnv = (value, min, max, fallback) =>
  number(Number(value), min, max) && Number.isInteger(Number(value))
    ? Number(value)
    : fallback;
const configSettings = [
  'format',
  'mapId',
  'shuffle',
  'raceTime',
  'graceTime',
  'collisions',
];
function cleanSettings(value) {
  if (!obj(value)) return {};
  return Object.fromEntries(
    configSettings
      .filter((k) => Object.hasOwn(value, k))
      .map((k) => [k, value[k]]),
  );
}

export function createRaceServer(options = {}) {
  const env = process.env;
  const portalCsp = portalPolicy(options.frameAncestors ?? env.CRAZYGAMES_FRAME_ANCESTORS);
  const roomLimit = boundedEnv(options.maxRooms ?? env.MAX_ROOMS, 1, 500, 32);
  const roomTTL = boundedEnv(options.ttl ?? env.ROOM_TTL, 1, 3600, 300);
  const maxTiles = boundedEnv(options.maxTiles ?? env.MAX_TILES, 8, 2000, 500);
  const maxMoving = boundedEnv(options.maxMoving ?? env.MAX_MOVING, 0, 200, 20);
  const snapshots = boundedEnv(
    options.snapshotHz ?? env.SNAPSHOT_HZ,
    1,
    60,
    20,
  );
  const hz = Math.round(1 / STEP);
  const schedulerHz = boundedEnv(options.simHz ?? env.SIM_HZ, 30, 120, hz);
  const simHz = hz,
    dt = STEP;
  const site = publicSite(options.domain ?? env.DOMAIN);
  const store = openStore(options.dataDir ?? env.DATA_DIR ?? './data');
  const rooms = new Map();
  let inbound = 0,
    outbound = 0,
    steps = 0,
    overload = 0,
    totalStepMs = 0,
    maxStepMs = 0,
    persistenceErrors = 0;
  const cpuStart = process.cpuUsage(),
    start = performance.now();
  const metrics = () => {
    const cpu = process.cpuUsage(cpuStart);
    return {
      rooms: rooms.size,
      clients: wss.clients.size,
      simHz,
      schedulerHz,
      snapshotHz: snapshots,
      steps,
      droppedTicks: overload,
      meanStepMs: steps ? totalStepMs / steps : 0,
      maxStepMs,
      persistenceErrors,
      rxBytes: inbound,
      txBytes: outbound,
      uptimeSeconds: (performance.now() - start) / 1000,
      cpuSeconds: (cpu.user + cpu.system) / 1e6,
      rssBytes: process.memoryUsage().rss,
    };
  };
  function listPublicRooms() {
    const visible = [];
    for (const r of rooms.values()) {
      if (!r.listed || r.game.phase !== 'lobby' || r.slots.size >= 8) continue;
      const drivers = r.game.players.filter(p => p.connected);
      if (drivers.length) visible.push({
        code: r.code, host: drivers.find(p => p.id === r.game.hostId)?.name,
        track: r.game.track.name, theme: r.game.track.theme, drivers: drivers.length,
        occupied: r.slots.size,
      });
    }
    return visible;
  }
  function closeRoom(room) {
    rooms.delete(room.code);
    for (const slot of room.slots.values()) {
      slot.ws?.close(1008, 'Raum geschlossen');
      slot.ws = null;
    }
  }
  function intervene({ code, verb, player }) {
    const room = rooms.get(code);
    const g = room.game;
    if (verb === 'close') return closeRoom(room);
    if (verb === 'withdraw') {
      delete g.players.find(p => p.id === player).suggestion;
    } else if (verb === 'kick') {
      const slot = room.slots.get(player);
      room.excluded.add(slot.owner);
      slot.ws?.close(1008, 'Aus dem Raum entfernt');
      slot.ws = null;
      setConnected(g, player, false);
      room.slots.delete(player);
      g.players = g.players.filter(p => p.id !== player);
      g.results = g.results.filter(p => p.id !== player);
      delete room.cars[player];
      delete room.traces[player];
      if (!room.slots.size) return closeRoom(room);
      if (!g.players.some(p => p.connected)) room.emptySince = millis() / 1000;
    }
    g.revision++;
    broadcastState(room);
  }
  function refreshRooms({ scope, target, id: publicationId, name: title, hidden, owner, layout, action }) {
    if (action === 'restore') return;
    for (const room of rooms.values()) {
      if (action === 'erase') room.excluded.delete(target);
      const g = room.game;
      const rawHeld = hidden && room.uploader === owner && g._customTrack && layoutId(g._customTrack) === layout;
      if (publicationId) {
        const selected = g.communityId === publicationId;
        const wished = g.players.some(p => p.suggestion?.key === 'community-' + publicationId);
        if (!selected && !wished && !rawHeld) continue;
        // Republishing the same geometry can update its title during a lobby.
        if (selected && title && !hidden && g._customTrack) {
          const previous = g._customTrack;
          g._customTrack = Object.freeze({ ...previous, name: title });
          if (g.track === previous) g.track = g._customTrack;
        }
      }
      // Also invalidate retained custom tracks between heats and when a host
      // has temporarily switched to an official course.
      if (rawHeld || (scope === 'driver' && (room.uploader === target || [...room.slots.values()].some(s => s.owner === target))) ||
          (scope === 'layout' && g._customTrack && layoutId(g._customTrack) === target) ||
          (g.communityId && !store.communityName(g.communityId))) {
        closeRoom(room);
        continue;
      }
      let changed = !!publicationId;
      for (const player of g.players) {
        const id = player.suggestion?.key.match(/^community-(\d+)$/)?.[1];
        if (!id) continue;
        const name = store.communityName(Number(id));
        if (name === player.suggestion.name) continue;
        changed = true;
        if (name) player.suggestion.name = name;
        else delete player.suggestion;
      }
      // Invalidate staged course selections on the client as well.
      if (!changed) continue;
      g.revision++;
      broadcastState(room);
    }
  }
  const token = options.moderationToken ?? env.MODERATION_TOKEN;
  const moderate = moderationApi(store, rooms, token, refreshRooms);
  const admin = createAdmin(store, rooms, refreshRooms, intervene, {
    token, moderator: options.adminKey ?? env.ADMIN_MODERATOR_KEY,
    erasure: options.erasureKey ?? env.ADMIN_ERASURE_KEY, ttl: options.sessionTTL,
  });
  const limits = { maxTiles, maxMoving };
  const http = createServer(
    { requestTimeout: 60000, headersTimeout: 15000 },
    serve(options.staticDir ?? env.STATIC_DIR ?? './dist', metrics,
      createLeaderboard(store, limits), createCommunity(store, limits, listPublicRooms, moderate, refreshRooms),
      site, portalCsp, env.IMPRESSUM_JSON, env.DATENSCHUTZ_JSON, admin.handle, options.backend ?? env.GAME_BACKEND),
  );
  const wss = new WebSocketServer({
    noServer: true,
    // A host may upload one complete, validated editor track in the lobby.
    maxPayload: 512 * 1024,
    perMessageDeflate: false,
  });
  http.on('upgrade', (request, socket, head) => {
    // Caddy preserves Host and sets the original scheme. A browser sends the
    // game document's origin, never the portal parent's. Native clients may omit it.
    const { origin, host } = request.headers;
    const scheme = request.headers['x-forwarded-proto'] ?? 'http';
    const sameOrigin = origin === undefined ||
      ((scheme === 'https' || scheme === 'http') && origin === scheme + '://' + host);
    if (
      request.url !== '/ws' ||
      !sameOrigin ||
      wss.clients.size >= roomLimit * 8 + 16
    ) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) =>
      wss.emit('connection', ws),
    );
  });
  function send(ws, msg) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 512 * 1024) {
      ws.close(1013, 'Verbindung zu langsam');
      return;
    }
    const data = typeof msg === 'string' ? msg : JSON.stringify(msg);
    outbound += Buffer.byteLength(data);
    ws.send(data);
  }
  function broadcast(r, msg) {
    const data = JSON.stringify(msg);
    for (const slot of r.slots.values()) send(slot.ws, data);
  }
  function broadcastState(r) {
    const game = publicGame(r.game);
    const { track, version, ...withoutTrack } = game;
    const time = millis() / 1000;
    let full, compact;
    for (const slot of r.slots.values()) {
      if (!slot.ws) continue;
      // Socket frames are reliable and ordered. A new socket always gets its
      // complete circuit in "joined" before any incremental state arrives.
      const retained =
        slot.retainCourse &&
        slot.sentVersion === version &&
        slot.sentName === track.name;
      if (retained) {
        compact ??= JSON.stringify({
          type: 'state',
          reuseTrack: true,
          game: withoutTrack,
          time,
        });
        send(slot.ws, compact);
      } else {
        full ??= JSON.stringify({ type: 'state', game, time });
        send(slot.ws, full);
        slot.sentVersion = version;
        slot.sentName = track.name;
      }
    }
  }
  function uniqueCode() {
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let out;
    do {
      out = Array.from(
        { length: 6 },
        () => alphabet[randomInt(alphabet.length)],
      ).join('');
    } while (rooms.has(out));
    return out;
  }
  function syncPhase(r) {
    const g = r.game;
    if (r.phase === g.phase && r.phaseAt === g.phaseAt) return false;
    r.phase = g.phase;
    r.phaseAt = g.phaseAt;
    r.tick = 0;
    r.cars = Object.create(null);
    r.traces = Object.create(null);
    r.world = null;
    for (const slot of r.slots.values()) {
      slot.control = norm();
      slot.pendingResets = 0;
      slot.startRequested = false;
      slot.ack = slot.seq;
    }
    if (['race', 'countdown'].includes(g.phase)) {
      r.world = createWorld(activeTrack(g));
      r.layout = layoutId(activeTrack(g));
      for (const [i, p] of g.players.filter((p) => !p.spectator).entries()) {
        r.cars[p.id] = spawnCar(r.world, i);
        if (g.phase === 'race') r.traces[p.id] = startTrace(r.cars[p.id]);
      }
    }
    if (g.phase === 'countdown' && g.round === 1) r.match = randomUUID();
    if (g.phase === 'results') {
      const version = r.layout;
      const entries = g.players
        .filter((p) => !p.spectator && r.slots.has(p.id))
        .map((p) => ({
          owner: r.slots.get(p.id).owner,
          player: p.id,
          summary: {
            version,
            ruleset: RULESET,
            course: activeTrack(g).name,
            format: g.settings.format,
            points: p.points,
            wins: p.wins,
            result: g.results.find((entry) => entry.id === p.id) ?? null,
          },
        }));
      try {
        store.saveRound(r.match, g.round, version, activeTrack(g), entries);
      } catch {
        persistenceErrors++;
        console.error('Rundenarchivierung fehlgeschlagen');
        broadcast(r, {
          type: 'error',
          error: 'Das Rundenarchiv konnte nicht gespeichert werden.',
        });
      }
    }
    return true;
  }
  function frame(r, now) {
    // Round wire coordinates only. The authoritative simulation retains full precision.
    const cars = {};
    for (const [id, car] of Object.entries(r.cars)) {
      cars[id] = packCar(car);
    }
    return {
      type: 'frame',
      time: now,
      tick: r.tick,
      phase: r.phase,
      phaseAt: r.phaseAt,
      dt,
      cars,
      acks: Object.fromEntries(Array.from(r.slots, ([id, s]) => [id, s.ack])),
      obstacles: r.world?.obstacleTicks ?? {},
    };
  }
  function advance(r, now) {
    if (r.emptySince && now - r.emptySince > roomTTL) {
      rooms.delete(r.code);
      return;
    }
    if (r.phase === 'race' && r.world) {
      r.tick++;
      const valid = [];
      for (const [id, car] of Object.entries(r.cars)) {
        if (car.finished) continue;
        const slot = r.slots.get(id);
        if (!slot || !slot.ws || now - slot.lastInput > 0.5) {
          if (slot) {
            slot.control = norm();
            slot.pendingResets = 0;
            slot.startRequested = false;
          }
        }
        let control = slot?.control ?? norm();
        if (slot?.startRequested) {
          slot.startRequested = false;
          slot.pendingResets = 0;
          control = { ...control, respawn: true, restart: true };
        } else if (slot?.pendingResets && !car.respawnHeld) {
          slot.pendingResets--;
          control = { ...control, respawn: true };
        }
        stepCar(r.world, car, control, r.tick, dt);
        if (slot) slot.ack = slot.seq;
        if (car.finished) valid.push(id);
      }
      if (r.game.settings.collisions)
        collideCars(Object.values(r.cars), r.tick, r.world);
      for (const [id, trace] of Object.entries(r.traces))
        r.traces[id] = advanceTrace(trace, r.cars[id], r.tick);
      // Preserve real crossing order for simultaneous ticks with stable slot order for exact ties.
      const previous = r.phase;
      valid.sort((a, b) => r.cars[a].finishTick - r.cars[b].finishTick);
      for (const id of valid) {
        if (r.game.phase !== previous) break;
        const fraction = Math.max(
          0,
          Math.min(1, r.cars[id].finishTick - (r.tick - 1)),
        );
        const personalTime = attemptSeconds(r.cars[id], r.tick);
        const recorded = finish(
          r.game,
          id,
          Math.min(now, Math.max(r.phaseAt, now - (1 - fraction) * dt)),
          personalTime,
        );
        if (recorded.ok && r.slots.get(id).publish) {
          const player = r.game.players.find((p) => p.id === id);
          try {
            store.recordBest(r.layout, RULESET,
              r.game.settings.collisions ? 'contact' : 'standard',
              r.slots.get(id).owner, player.name, personalTime,
              { ...r.traces[id], car: player.car, color: player.color, track: activeTrack(r.game) });
          } catch {
            persistenceErrors++;
            console.error('Bestzeit konnte nicht gespeichert werden');
            send(r.slots.get(id).ws, { type: 'error', error: 'Deine öffentliche Bestzeit konnte nicht gespeichert werden.' });
          }
        }
        delete r.traces[id];
      }
      if (valid.length) {
        // Capture the actual crossing for ghosts before the last finish clears the cars.
        broadcast(r, frame(r, now));
        syncPhase(r);
        broadcastState(r);
      }
    }
    tickGame(r.game, now);
    if (syncPhase(r)) broadcastState(r);
    r.snapshotAccumulator += snapshots;
    if (r.snapshotAccumulator >= simHz) {
      r.snapshotAccumulator %= simHz;
      if (r.world) broadcast(r, frame(r, now));
    }
  }
  let next = millis();
  const timer = setInterval(
    () => {
      const now = millis();
      let n = 0;
      while (next <= now && n++ < 8) {
        const t = performance.now();
        for (const r of rooms.values()) advance(r, next / 1000);
        const took = performance.now() - t;
        steps++;
        totalStepMs += took;
        maxStepMs = Math.max(maxStepMs, took);
        next += dt * 1000;
      }
      if (next <= now) {
        overload += Math.floor((now - next) / (dt * 1000)) + 1;
        next = now + dt * 1000;
      }
    },
    Math.max(2, Math.floor(1000 / schedulerHz)),
  );
  function detach(r, slot, explicit = false) {
    slot.ws = null;
    if (explicit) slot.publish = false;
    slot.control = norm();
    slot.pendingResets = 0;
    slot.startRequested = false;
    setConnected(r.game, slot.id, false);
    if (explicit && r.game.phase === 'lobby') {
      r.game.players = r.game.players.filter((p) => p.id !== slot.id);
      r.slots.delete(slot.id);
    }
    if (!Array.from(r.slots.values()).some((s) => s.ws))
      r.emptySince = millis() / 1000;
    if (explicit && !r.slots.size) rooms.delete(r.code);
    broadcastState(r);
  }
  wss.on('connection', (ws) => {
    let r, slot;
    let tokens = 150,
      lastRefill = performance.now(),
      lastReaction = -Infinity,
      violations = 0;
    let commandTokens = 24,
      commandAt = performance.now();
    ws.live = true;
    ws.on('pong', () => {
      ws.live = true;
      if (r && slot?.ws === ws && Number.isFinite(ws.pingAt)) {
        const player = r.game.players.find((p) => p.id === slot.id);
        if (player)
          player.ping = Math.max(0, Math.round(performance.now() - ws.pingAt));
      }
    });
    const timeout = setTimeout(() => {
      if (!slot) ws.close(1008, 'Anmeldung abgelaufen');
    }, 8000);
    const reject = (ws, error) => send(ws, { type: 'error', error });
    ws.on('message', (bytes, binary) => {
      try {
        const t = performance.now(),
          now = millis() / 1000;
        inbound += bytes.length;
        tokens = Math.min(150, tokens + (t - lastRefill) * 0.1);
        lastRefill = t;
        const charge = 1 + Math.floor(bytes.length / 4096);
        if ((tokens -= charge) < 0 || binary) {
          ws.close(1008, 'Nachrichtenlimit');
          return;
        }
        let m;
        try {
          m = JSON.parse(bytes.toString());
        } catch {
          ws.close(1007, 'JSON ungültig');
          return;
        }
        if (!obj(m) || !short(m.type, 16)) {
          ws.close(1007, 'Nachricht ungültig');
          return;
        }
        if (!slot) {
          if (
            m.type !== 'join' ||
            !short(m.name, 24) ||
            !m.name.trim() ||
            (m.code && !/^[A-Z0-9]{6}$/.test(m.code)) ||
            (m.car !== undefined && !models.has(m.car)) ||
            (m.color !== undefined && !/^#[A-Fa-f0-9]{6}$/.test(m.color))
          ) {
            reject(ws, 'Anmeldedaten ungültig');
            ws.close(1008);
            return;
          }
          if (m.ruleset !== RULESET) {
            reject(ws, 'Die Fahrphysik wurde aktualisiert. Bitte lade das Spiel neu.');
            ws.close(1008);
            return;
          }
          if (m.publication !== PUBLICATION_VERSION) {
            reject(ws, 'Freigabe erforderlich.');
            ws.close(1008);
            return;
          }
          const owner = store.ownerOf(m.guestKey);
          if (m.guestKey && !owner) {
            reject(ws, 'Fahrerprofil gewechselt.');
            ws.close(1008);
            return;
          }
          if (owner && store.restricted('driver', owner)) {
            reject(ws, 'Profil gesperrt.');
            ws.close(1008);
            return;
          }
          if (m.code) {
            r = rooms.get(m.code);
            if (r?.excluded.has(owner)) {
              reject(ws, 'Raum nicht gefunden');
              ws.close(1008);
              return;
            }
            if (!r) {
              reject(ws, 'Raum nicht gefunden');
              ws.close(1008);
              return;
            }
          } else {
            if (m.token) {
              reject(ws, 'Raumcode für Wiederbeitritt fehlt');
              ws.close(1008);
              return;
            }
            if (rooms.size >= roomLimit) {
              reject(ws, 'Server ausgelastet');
              ws.close(1013);
              return;
            }
            const code = uniqueCode();
            let game;
            try {
              game = createGame(
                {
                  ...cleanSettings(m.settings),
                  online: true,
                  maxTiles,
                  maxMoving,
                },
                roomTrack(store, m, limits, owner),
              );
              game.communityId = m.communityId;
            } catch (error) {
              reject(ws, error.message);
              ws.close(1008, 'Renneinstellungen ungültig');
              return;
            }
            r = {
              code,
              listed: m.listed === true,
              game,
              slots: new Map(),
              excluded: new Set(),
              emptySince: 0,
              snapshotAccumulator: 0,
              // The SDK groups friends by room, including after a reconnect
              // during a later race. Only the match ID rotates at countdown.
              roomId: randomUUID(),
              match: randomUUID(),
            };
            syncPhase(r);
            rooms.set(code, r);
          }
          const old = owner && [...r.slots.values()].find(s => s.owner === owner && s.publish);
          if (m.token && (!tokenOK(m.token) || old?.token !== m.token)) {
            reject(ws, 'Wiederbeitritt ungültig');
            ws.close(1008);
            return;
          }
          if (!m.token && m.fromList && (!r.listed || r.game.phase !== 'lobby' || !r.game.players.some(p => p.connected))) {
            reject(ws, 'Lobby nicht mehr offen. Wähle einen anderen Raum.');
            ws.close(1008);
            return;
          }
          if (old && !m.token) {
            // A new tab retains the guest key but loses sessionStorage. Only
            // reclaim a disconnected seat. Retire the previous tab's ticket.
            if (old.ws) {
              reject(ws, 'Du bist bereits in diesem Raum.');
              ws.close(1008);
              return;
            }
            old.token = secret();
          }
          let guest;
          if (old) {
            store.renewGuest(old.owner);
            slot = old;
            slot.ws?.close(4001, 'Neuer Verbindungsaufbau');
            slot.ws = ws;
            slot.seq = -1;
            slot.ack = -1;
            slot.control = norm();
            slot.pendingResets = 0;
            slot.startRequested = false;
            setConnected(r.game, slot.id, true);
          } else {
            if (r.slots.size >= 8) {
              reject(ws, 'Raum voll');
              ws.close(1008);
              return;
            }
            guest = store.identify(m.guestKey);
            const id = randomUUID().slice(0, 13);
            const result = addPlayer(r.game, {
              id,
              name: store.publicName(guest.owner, m.name),
              car: m.car ?? 'sport',
              color: m.color ?? '#b9f34d',
            });
            if (!result.ok) {
              reject(ws, result.error);
              ws.close(1008);
              return;
            }
            slot = {
              id,
              owner: guest.owner,
              publish: true,
              ws,
              token: secret(),
              lastInput: 0,
              seq: -1,
              ack: -1,
              control: norm(),
              pendingResets: 0,
              startRequested: false,
              requests: new Map(),
            };
            r.slots.set(id, slot);
            if (!m.code && !m.communityId && r.game._customTrack) r.uploader = guest.owner;
          }
          clearTimeout(timeout);
          r.emptySince = 0;
          send(ws, {
            type: 'joined',
            ruleset: RULESET,
            id: slot.id,
            code: r.code,
            listed: r.listed,
            roomId: r.roomId,
            token: slot.token,
            guestKey: guest?.key,
            game: publicGame(r.game),
            time: now,
            dt,
            snapshotHz: snapshots,
          });
          slot.retainCourse = m.retainCourse === true;
          slot.sentVersion = r.game.version;
          slot.sentName = r.game.track.name;
          broadcastState(r);
          ws.pingAt = performance.now();
          ws.ping();
          if (r.world) send(ws, frame(r, now));
          return;
        }
        if (slot.ws !== ws) return;
        if (m.type === 'input') {
          const v = m.input;
          if (
            !obj(v) ||
            !Number.isSafeInteger(m.seq) ||
            m.seq < 0 ||
            !number(v.gas, 0, 1) ||
            !number(v.brake, 0, 1) ||
            !number(v.steer, -1, 1) ||
            typeof v.handbrake !== 'boolean' ||
            typeof v.respawn !== 'boolean' ||
            (v.restart !== undefined && (typeof v.restart !== 'boolean' || (v.restart && !v.respawn)))
          ) {
            if (++violations > 4)
              ws.close(1008, 'Eingabewerte außerhalb der Grenzen');
            return;
          }
          if (m.seq <= slot.seq) return;
          slot.seq = m.seq;
          slot.lastInput = now;
          if (v.restart) slot.startRequested = true;
          else if (v.respawn) slot.pendingResets = Math.min(2, slot.pendingResets + 1);
          slot.control = {
            gas: v.gas,
            brake: v.brake,
            steer: v.steer,
            handbrake: v.handbrake,
            respawn: false,
          };
        } else if (m.type === 'ping') {
          if (Number.isFinite(m.client))
            send(ws, {
              type: 'pong',
              client: m.client,
              time: now,
              pings: Object.fromEntries(
                r.game.players.map((p) => [p.id, p.ping ?? null]),
              ),
            });
        } else if (m.type === 'reaction') {
          if (reactions.has(m.text) && t - lastReaction > 800) {
            lastReaction = t;
            broadcast(r, {
              type: 'reaction',
              id: slot.id,
              name: r.game.players.find((p) => p.id === slot.id)?.name,
              text: m.text,
            });
          }
        } else if (m.type === 'leave') {
          detach(r, slot, true);
          ws.close(1000);
        } else if (m.type === 'command') {
          const a = m.action;
          const reply = (result) =>
            send(ws, { type: 'ack', request: m.request, ...result });
          if (
            !short(m.request, 80) ||
            !/^[\w.-]+$/.test(m.request) ||
            !obj(a) ||
            !commands.has(a.kind)
          ) {
            reply({ ok: false, error: 'Unbekannte Aktion' });
            return;
          }
          // Bind retries to the original guest slot, even when a socket is replaced.
          if (slot.requests.has(m.request)) {
            reply(slot.requests.get(m.request));
            return;
          }
          commandTokens = Math.min(24, commandTokens + (t - commandAt) * 0.012);
          commandAt = t;
          if (commandTokens < 1) {
            reply({
              ok: false,
              error: 'Zu viele Menüaktionen. Kurz warten.',
            });
            return;
          }
          commandTokens--;
          // Reject replayed phase operations even after bounded acknowledgement history expires.
          if (m.phaseAt !== r.game.phaseAt || m.round !== r.game.round) {
            reply({ ok: false, error: 'Phase bereits gewechselt' });
            return;
          }
          let result;
          if (a.kind === 'profile' && typeof a.name === 'string' && a.name.trim() && a.name.length <= 24)
            a.name = store.publicName(slot.owner, a.name);
          if (a.kind === 'suggest') {
            result = suggestCourse(store, r, slot.id, a.course);
          } else if (a.kind === 'settings' && slot.id === r.game.hostId && r.game.phase === 'lobby') {
            try {
              const track = roomTrack(store, a, limits, slot.owner);
              result = command(r.game, slot.id, { kind: 'settings', settings: cleanSettings(a.settings), track }, now);
              if (result.ok && (track || r.game.settings.mapId !== 'custom')) {
                r.game.communityId = a.communityId;
                r.uploader = track && !a.communityId ? slot.owner : undefined;
                if (!track) r.game._customTrack = null;
              }
            } catch (error) {
              result = { ok: false, error: error.message };
            }
          } else {
            result = command(r.game, slot.id, a, now);
          }
          if (result.ok && a.kind === 'new') {
            const retained = new Set(r.game.players.map((p) => p.id));
            for (const id of r.slots.keys())
              if (!retained.has(id)) r.slots.delete(id);
          }
          slot.requests.set(m.request, result);
          if (slot.requests.size > 512)
            slot.requests.delete(slot.requests.keys().next().value);
          const changed = syncPhase(r);
          if (changed || result.ok) broadcastState(r);
          reply(result);
        } else if (m.type === 'archive') {
          if (t - lastReaction < 500) return;
          lastReaction = t;
          send(ws, { type: 'archive', ...store.archive(slot.owner) });
        } else if (m.type === 'track' && short(m.version, 128)) {
          if (t - lastReaction < 500) return;
          lastReaction = t;
          send(ws, {
            type: 'track',
            track: store.readTrack(slot.owner, m.version),
          });
        } else {
          if (++violations > 4) ws.close(1008, 'Unbekannte Nachricht');
        }
      } catch {
        console.error('Raumnachricht fehlgeschlagen');
        ws.close(1011, 'Aktion fehlgeschlagen');
      }
    });
    ws.on('error', () => {});
    ws.on('close', () => {
      clearTimeout(timeout);
      if (slot?.ws === ws) detach(r, slot);
    });
  });
  const stopGuestCleanup = startGuestCleanup(store, rooms, refreshRooms);
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.live) ws.terminate();
      else {
        ws.live = false;
        ws.pingAt = performance.now();
        ws.ping();
      }
    }
  }, 15000);
  return {
    http,
    metrics,
    listen(
      port = boundedEnv(env.PORT, 1, 65535, 3000),
      host = env.HOST ?? '0.0.0.0',
    ) {
      return new Promise((resolve, reject) => {
        http.once('error', reject);
        http.listen(port, host, () => resolve(http.address()));
      });
    },
    async close() {
      stopGuestCleanup();
      admin.close();
      clearInterval(timer);
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
      await new Promise((resolve) => http.close(resolve));
      store.close();
    },
  };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const app = createRaceServer();
  const address = await app.listen();
  console.log('Build & Race hört auf Port', address.port);
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, async () => {
      await app.close();
      process.exit(0);
    });
}
