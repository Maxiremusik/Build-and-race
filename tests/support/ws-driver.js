import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { RULESET } from '../../shared/physics.js';

export async function until(fn, timeout = 14000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await fn();
    if (value) return value;
    await delay(12);
  }
  throw Error('Zeitlimit beim Warten auf ' + fn.toString());
}
export async function client(address, params = {}, options = {}) {
  const ws = new WebSocket(address, options);
  const c = { ws, state: null, frame: null, acks: new Map(), seq: 0, gas: 0 };
  ws.on('message', (bytes) => {
    const m = JSON.parse(bytes);
    if (m.type === 'joined')
      Object.assign(c, {
        id: m.id,
        code: m.code,
        roomId: m.roomId,
        token: m.token,
        guestKey: m.guestKey,
        state: m.game,
      });
    if (m.type === 'state') {
      if (m.reuseTrack) {
        m.game.track = c.state.track;
        m.game.version = c.state.version;
      }
      c.state = m.game;
    }
    if (m.type === 'frame') c.frame = m;
    if (m.type === 'error') c.error = m.error;
    if (m.type === 'ack') c.acks.set(m.request, m);
    if (m.type === 'archive') c.archive = m;
    if (m.type === 'track') c.track = m.track;
  });
  await once(ws, 'open');
  const send = (data) => ws.send(JSON.stringify(data));
  send({ type: 'join', publication: 1, ruleset: RULESET, retainCourse: true, name: 'Gast', ...params });
  await until(() => c.id || c.error);
  assert.ok(c.id, c.error);
  c.send = send;
  c.cmd = async (action, request = randomUUID()) => {
    c.acks.delete(request);
    send({
      type: 'command',
      round: c.state.round,
      phaseAt: c.state.phaseAt,
      request,
      action,
    });
    return until(() => c.acks.get(request));
  };
  c.accelerate = () =>
    send({
      type: 'input',
      seq: ++c.seq,
      input: { gas: 1, steer: 0, brake: 0, handbrake: false, respawn: false },
    });
  c.close = () => {
    ws.terminate();
  };
  return c;
}
