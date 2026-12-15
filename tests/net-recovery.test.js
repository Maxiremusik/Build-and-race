import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { RULESET } from '../shared/physics.js';
import { connectRoom } from '../client/net.js';

test('a stalled browser transport rejoins its slot while an explicit refusal ends recovery', { timeout: 10000 }, async t => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(server, 'listening');
  t.after(() => {
    for (const socket of server.clients) socket.terminate();
    return new Promise(resolve => server.close(resolve));
  });
  let ticketWrites = 0;
  const listeners = new EventTarget();
  for (const [key, value] of Object.entries({
    location: new URL('http://127.0.0.1:' + server.address().port),
    document: listeners,
    window: listeners,
    sessionStorage: { setItem() { ticketWrites++; throw Error('blocked'); } },
    localStorage: { getItem: key => key === 'buildrace.publication.v1' ? 'true' : null },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  const joins = [];
  let peer;
  server.on('connection', socket => {
    peer = socket;
    socket.on('message', bytes => {
      const message = JSON.parse(bytes);
      if (message.type !== 'join') return;
      joins.push(message);
      socket.send(JSON.stringify({ type:'joined', ruleset:RULESET, id:'driver', token:'ticket',
        code:'REJOIN', game:{}, time:Date.now()/1000, dt:1/60, snapshotHz:20 }));
    });
  });
  const events = new EventTarget(), errors = [];
  const net = await connectRoom({ name:'Fahrer', onStatus: state => events.dispatchEvent(new Event(state)),
    onError: message => errors.push(message) });
  t.after(() => net.close());
  for (const code of [1013, 1008]) {
    const ready = once(events, 'connected');
    peer.close(code, 'Verbindung zu langsam');
    await ready;
    assert.equal(joins.at(-1).token, 'ticket');
    assert.equal(net.id, 'driver');
  }
  const closed = once(events, 'closed');
  peer.close(1008, 'Nachrichtenlimit');
  await closed;
  assert.deepEqual(errors, ['Nachrichtenlimit']);
  assert.equal(net.closeReason, 'Nachrichtenlimit');
  assert.equal(joins.length, 3);
  assert.equal(ticketWrites, 1);
});
