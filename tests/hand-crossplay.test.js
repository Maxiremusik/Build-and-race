import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { XRControls } from '../client/xr-controls.js';
import { createRaceServer } from '../server/index.js';
import { unpackCar } from '../shared/wire.js';
import { handDriver } from './support/hand-driver.js';
import { dragTrack } from './support/drag-track.js';
import { client, until } from './support/ws-driver.js';

function controllerDriver() {
  const controls = new XRControls();
  const pads = ['left', 'right'].map(handedness => ({
    handedness, targetRayMode: 'tracked-pointer', profiles: ['meta-quest-touch-plus'], gripSpace: {},
    gamepad: { mapping: 'xr-standard', connected: true, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 7 }, () => ({ value: 0 })) },
  }));
  const frame = { getPose: () => ({ transform: { position: { x: 0, y: 1.2, z: -.35 } } }) };
  const space = {};
  return { controls, pose(time, gas) {
    pads[1].gamepad.buttons[0].value = gas;
    controls.update(pads, { tracked: true, frame, space, time });
  } };
}

test('hand and Touch Plus drivers share authoritative checkpoints and finish classification over two WebSockets', { timeout: 35000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'br-hand-crossplay-'));
  const app = createRaceServer({ dataDir: dir });
  const peers = [];
  const hands = handDriver(), pads = controllerDriver();
  let sendTimer;
  try {
    const { port } = await app.listen(0, '127.0.0.1');
    const url = 'ws://127.0.0.1:' + port + '/ws';
    const a = await client(url, { name: 'Hände', track: dragTrack(),
      settings: { mapId: 'custom', format: 'single', raceTime: 20, graceTime: 8 } });
    peers.push(a);
    const b = await client(url, { name: 'Controller', code: a.code });
    peers.push(b);
    assert.equal((await a.cmd({ kind: 'start' })).ok, true);

    const started = performance.now();
    let previous = started, raceStart = null;
    let coasting = false, acceleratedAgain = false;
    const seen = new Map();
    sendTimer = setInterval(() => {
      const now = performance.now();
      const elapsed = (now - previous) / 1000;
      previous = now;
      if (a.state.phase === 'race') raceStart ??= now;
      const age = raceStart === null ? -1 : now - raceStart;
      const missing = age > 1150 && age < 1630 ? side => side === 'left' : undefined;
      const gas = age >= 0 && (age < 1760 || age > 2180) ? 1 : 0;
      hands.pose(now, { gas }, missing);
      pads.pose(now, +(age >= 0));
      for (const [driver, peer, other] of [[hands, a, b], [pads, b, a]]) {
        if (peer.state.phase !== 'race') continue;
        const input = driver.controls.sample(true, elapsed);
        peer.send({ type: 'input', seq: ++peer.seq, input });
        const car = peer.frame?.cars[other.id];
        if (car) {
          const remote = unpackCar(car);
          const stats = seen.get(other.id) || { speed: 0, checkpoint: 0 };
          stats.speed = Math.max(stats.speed, remote.speed);
          stats.checkpoint = Math.max(stats.checkpoint, remote.checkpoint);
          seen.set(other.id, stats);
        }
        if (driver === hands) {
          if (age > 1450 && age < 1760 && input.gas === 0) coasting = true;
          if (coasting && age > 2180 && input.gas > .7) acceleratedAgain = true;
        }
      }
    }, 40);
    await until(() => peers.every(peer => peer.state.phase === 'results'), 28000);
    assert.equal(hands.controls.mode, 'hands');
    assert.equal(pads.controls.mode, 'controllers');
    assert.ok(coasting && acceleratedAgain);
    assert.deepEqual(a.state.results, b.state.results);
    assert.equal(a.state.results.length, 2);
    for (const peer of peers) {
      const result = a.state.results.find(row => row.id === peer.id);
      assert.ok(result?.time > 0 && result.points > 0);
      assert.equal(seen.get(peer.id)?.checkpoint, 1);
      assert.ok(seen.get(peer.id)?.speed > 8);
    }
    t.diagnostic(JSON.stringify(a.state.results.map(({ name, time, points }) => ({ name, time, points }))));
  } finally {
    clearInterval(sendTimer);
    hands.controls.dispose();
    pads.controls.dispose();
    for (const peer of peers) peer.close();
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
