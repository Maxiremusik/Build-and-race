// Optional integration run: CHROME_BIN=chromium node scripts/browser-acceptance.js
// Serves a minimal test mount through Vite; loads the actual game modules and renderer.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer as createVite } from 'vite';
import { createRaceServer } from '../server/index.js';

const temp = await mkdtemp(join(tmpdir(), 'build-race-browser-'));
let chrome, cdp, dev, server;
const errors = [];
async function until(fn, description, timeout = 40000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (errors.length) throw Error(errors.join('\n'));
    if (await fn()) return;
    await sleep(100);
  }
  throw Error('Timeout: ' + description);
}
async function debuggerPort(child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error('Chromium DevTools did not start')),
      12000,
    );
    child.stderr.on('data', (b) => {
      const match = b.toString().match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.once('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(Error('Chromium exit ' + code));
    });
  });
}
function cdpClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.addEventListener('error', reject, { once: true });
    const pending = new Map();
    let sequence = 0;
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id) {
        const p = pending.get(msg.id);
        if (p) {
          pending.delete(msg.id);
          msg.error
            ? p.reject(Error(msg.error.message))
            : p.resolve(msg.result);
        }
      }
      if (msg.method === 'Runtime.exceptionThrown')
        errors.push(
          msg.params.exceptionDetails.exception?.description ||
            msg.params.exceptionDetails.text,
        );
    });
    ws.addEventListener('open', () =>
      resolve({
        send(method, params = {}, sessionId) {
          return new Promise((resolve, reject) => {
            const id = ++sequence;
            pending.set(id, { resolve, reject });
            ws.send(JSON.stringify({ id, method, params, sessionId }));
          });
        },
        close() {
          ws.close();
        },
      }),
    );
  });
}
async function newTab(url) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext');
  const { targetId } = await cdp.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
  });
  const { sessionId } = await cdp.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  });
  const send = (method, params) => cdp.send(method, params, sessionId);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url });
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (r.exceptionDetails)
      throw Error(
        r.exceptionDetails.exception?.description || r.exceptionDetails.text,
      );
    return r.result?.value;
  };
  await until(() => run("document.body?.dataset.test==='race'"), 'test mount');
  return { run, send, browserContextId };
}
const fixture =
  '<!DOCTYPE html><html lang="de"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>.br-play .br-world{width:320px;height:220px;transform:scale(3);transform-origin:0 0}</style></head><body data-test="race"><main id="mount"></main></body></html>';
try {
  server = createRaceServer({ dataDir: join(temp, 'db') });
  const addr = await server.listen(0, '127.0.0.1');
  dev = await createVite({
    configFile: false,
    logLevel: 'error',
    server: {
      hmr: false,
      watch: null,
      port: 0,
      host: '127.0.0.1',
      strictPort: false,
      proxy: {
        '/ws': { target: 'ws://127.0.0.1:' + addr.port, ws: true },
        '/api': { target: 'http://127.0.0.1:' + addr.port },
      },
    },
    plugins: [
      {
        name: 'test-mount',
        configureServer(s) {
          s.middlewares.use('/acceptance', (_, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(fixture);
          });
        },
      },
    ],
  });
  await dev.listen();
  const url =
    'http://127.0.0.1:' + dev.httpServer.address().port + '/acceptance';
  const flags = [
    '--headless=new',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--window-size=1024,768',
    '--user-data-dir=' + join(temp, 'chrome'),
  ];
  if (process.env.CHROME_NO_SANDBOX === '1') flags.push('--no-sandbox');
  chrome = spawn(process.env.CHROME_BIN || 'chromium', flags, {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  cdp = await cdpClient(await debuggerPort(chrome));
  const build = await cdp.send('Browser.getVersion');
  console.log(build.product, process.platform, process.arch);
  const a = await newTab(url),
    b = await newTab(url);
  const connect = (name, code) =>
    `(async()=>{const {connectRoom}=await import('/client/net.js');window.net=await connectRoom({name:${JSON.stringify(name)},code:${JSON.stringify(code)}});return net.code;})()`;
  const code = await a.run(connect('Browser A', ''));
  assert.equal(await b.run(connect('Browser B', code)), code);
  await until(
    () => a.run('net.state.players.length===2'),
    'both pilots joined',
  );
  assert(
    (
      await a.run(
        "(async()=>net.command({kind:'settings',settings:{format:'cup',mapId:'custom',raceTime:5},track:(await import('/shared/tiles.js')).makeTrack()}))()",
      )
    ).ok,
  );
  const pilot = await a.run('net.id');
  assert((await a.run("net.command({kind:'start'})")).ok);
  await until(
    () => b.run("net.state.phase==='countdown'&&net.state.round===1"),
    'shared grid',
  );
  const published = await b.run('net.state.version');
  assert.equal(await a.run('net.state.version'), published);
  assert.equal(await b.run('net.state.settings.mapId'), 'custom');
  assert.equal(
    (
      await a.run(
        "net.command({kind:'place',tile:{type:'bridge',x:2,z:3,h:1,rot:0}})",
      )
    ).ok,
    false,
  );
  await a.send('Page.reload');
  await until(
    () =>
      a.run("document.body?.dataset.test==='race'&&typeof net==='undefined'"),
    'reload ticket',
  );
  await a.run(connect('Browser A', code));
  assert.equal(await a.run('net.id'), pilot);
  assert.equal(await a.run('net.state.version'), published);
  await until(() => b.run("net.state.phase==='race'"), 'race after grid');
  await b.run('window.gas=setInterval(()=>net.input({gas:1}),50)');
  await until(
    () => a.run('Object.values(net.frame?.cars||{}).some(c=>c.speed>2)'),
    'remote driving',
  );
  await b.run('clearInterval(window.gas)');
  await until(() => b.run("net.state.phase==='results'"), 'round timeout');
  const nextHost = (await a.run('net.state.hostId===net.id')) ? a : b;
  assert((await nextHost.run("net.command({kind:'next'})")).ok);
  await until(
    () => b.run("net.state.round===2&&net.state.phase==='countdown'"),
    'next cup grid',
  );
  assert.notEqual(await b.run('net.state.version'), published);
  assert.equal(await b.run('net.state.track.name'), 'Skyport Rush');
  assert.equal(
    await b.run('net.state.track.name'),
    await a.run('net.state.track.name'),
  );
  console.log(
    'PASS: isolated browser players share a locked grid, streamed driving, restored slot, timed classification and second course.',
  );
  await a.run('net.leave()');
  await b.run('net.leave()');
  await cdp.send('Target.disposeBrowserContext', {
    browserContextId: b.browserContextId,
  });
  await a.send('Page.bringToFront');
  await a.run(`(async()=>{const {startPlay}=await import('/client/play.js');const {makeTrack}=await import('/shared/tiles.js');
    window.contexts=[];const originalContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){const ctx=originalContext.call(this,type,...args);if(type==='webgl2'&&ctx&&!window.contexts.includes(ctx))window.contexts.push(ctx);return ctx;};
    window.start=(mode,extra={})=>startPlay({root:document.querySelector('#mount'),mode,profile:{name:'Pilot',car:'sport',color:'#f87a32'},settings:{quality:'low',format:'single',mapId:'custom',volume:0,raceTime:45,gasAuto:true},...extra});
    window.track=makeTrack('coast');window.play=start('single',{track,settings:{quality:'low',format:'single',mapId:'custom',volume:0,raceTime:45,gasAuto:false}});})()`);
  assert.equal(await a.run("document.querySelector('.ed-catalog')"), null);
  assert.equal(
    await a.run("document.querySelector('.br-grid-intro strong').textContent"),
    await a.run('track.name'),
  );
  await a.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    code: 'ArrowUp',
    key: 'ArrowUp',
    windowsVirtualKeyCode: 38,
  });
  const textTitle = () =>
    a.run("document.querySelector('.br-stage span:last-child')?.textContent");
  await until(
    async () => (await textTitle()) === 'Rundenergebnis',
    'single grid and race finish with gas',
    180000,
  );
  assert(
    (await a.run("document.querySelector('.br-table').textContent")).includes(
      '10',
    ),
  );
  await a.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    code: 'ArrowUp',
    key: 'ArrowUp',
    windowsVirtualKeyCode: 38,
  });
  await a.run("document.querySelector('.br-dialog .br-overall-link').click()");
  assert.equal(
    await a.run("document.querySelector('.br-dialog h2').textContent"),
    'Gesamtwertung',
  );
  console.log(
    'PASS: local custom map, grid, point-to-point race, points and final; editor absent during race.',
  );
  await a.run("play.dispose();window.play=start('time',{track})");
  await until(
    () =>
      a.run(
        // The preceding solo race may already have set the identical best time.
        "document.querySelector('.br-dialog .br-finish-time')?.textContent.includes(':')",
      ),
    'time trial finish',
    120000,
  );
  const samples = await a.run(
    "(async()=> (await import('/client/progress.js')).getRecord(track).samples.length)()",
  );
  assert(samples > 10);
  await a.run("document.querySelector('.br-primary').click()");
  await until(
    () => a.run("document.querySelector('.br-dash b:last-child')!==null"),
    'ghost rematch',
  );
  for (const [id, name, first, second] of [
    ['skyport-rush', 'Skyport Rush', 'Terminal', 'Außenriff'],
    ['caldera-rift', 'Caldera Rift', 'Bohrfeld', 'Aschesprung'],
  ]) {
    await a.run(
      `play.dispose();window.play=start('single',{settings:{format:'single',mapId:'${id}',quality:'low',gasAuto:true,volume:0}})`,
    );
    assert.equal(await a.run("document.querySelector('.br-route header strong').textContent"), name);
    const sector = () => a.run("document.querySelector('.br-route footer span').textContent");
    await until(async () => (await sector()) === first, name + ' first sector on map');
    await until(
      () => a.run("document.querySelector('.br-dash div:nth-child(2) b').textContent==='2 / 4'"),
      name + ' first checkpoint',
      90000,
    );
    assert.equal(await sector(), second);
    console.log('PASS: ' + name + ' starting grid, HUD and first checkpoint with live sector change.');
  }
  await a.run("play.dispose();window.play=start('editor',{track})");
  await a.send('Emulation.setDeviceMetricsOverride', {
    width: 1194,
    height: 834,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await a.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 5,
  });
  await a.run(
    "document.querySelector('[data-tool=closeDialog]')?.click();document.querySelector('[data-tool=right]').click();document.querySelector('[data-tool=raise]').click()",
  );
  assert.equal(
    await a.run("document.querySelector('.ed-level').textContent"),
    'H 1',
  );
  await a.run("document.querySelector('[data-tool=proceed]').click()");
  await until(async () => (await textTitle()) === 'Testfahrt', 'editor test');
  assert(
    await a.run(
      "getComputedStyle(document.querySelector('.br-touch')).display!=='none'",
    ),
  );
  const point = (selector) =>
    a.run(
      `(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width*.55,y:r.y+r.height*.5}})()`,
    );
  const stick = await point('.br-stick'),
    gas = await point('.br-gas');
  await a.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { ...stick, id: 1 },
      { ...gas, id: 2 },
    ],
  });
  assert(
    await a.run(
      "document.querySelector('.br-gas').classList.contains('pressed')",
    ),
  );
  await a.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await a.run(
    "[...document.querySelectorAll('.br-race-tools button')].find(b=>b.textContent==='Zum Editor').click()",
  );
  assert.equal(
    await a.run("document.querySelector('.ed-level').textContent"),
    'H 1',
  );
  await a.run('play.dispose()');
  console.log(
    'PASS: personal best/ghost (' +
      samples +
      ' samples), free editor test/return, height and simultaneous touch pedal + steering at 1194×834.',
  );
  await until(
    () => a.run('contexts.length>=5&&contexts.every(c=>c.isContextLost())'),
    'all WebGL contexts released',
  );
  assert.equal(
    await a.run("document.querySelectorAll('.br-world canvas').length"),
    0,
  );
  console.log(
    'PASS: all created WebGL2 contexts lost after disposal; no game canvases retained in the DOM.',
  );
  assert.deepEqual(errors, []);
} finally {
  cdp?.close();
  if (chrome && !chrome.killed) {
    chrome.kill();
    await Promise.race([
      new Promise((r) => chrome.once('exit', r)),
      sleep(1500),
    ]);
  }
  await dev?.close();
  await server?.close();
  await rm(temp, {
    recursive: true,
    force: true,
    maxRetries: 3,
    retryDelay: 100,
  });
}
