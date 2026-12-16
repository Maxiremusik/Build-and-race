"""Two independent Chromium guests, authoritative ghost finish and interrupted recording.
Requires Vite proxying /ws and /api to the running server, Chromium and Playwright.
"""
import os
import shutil
from playwright.sync_api import sync_playwright

url = os.getenv('BASE_URL', 'http://127.0.0.1:5173')
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader',
              '--ignore-gpu-blocklist','--disable-dev-shm-usage'])
    pilot = browser.new_context(locale='de-DE',viewport={'width':720,'height':480})
    friend = browser.new_context()
    pilot.add_init_script("""window.WebSocket = class extends WebSocket {
      constructor(...args) { super(...args); if(new URL(args[0]).pathname === '/ws') window.roomSocket = this; }
    };""")
    host, peer = pilot.new_page(), friend.new_page()
    errors = []
    for tab in [host, peer]:
        tab.on('pageerror', lambda err: errors.append(str(err)))
        tab.goto(url)
        tab.evaluate("localStorage.setItem('buildrace.publication.v1', 'true')")
        tab.evaluate("document.body.replaceChildren(document.createElement('main'))")
    code = host.evaluate("""async () => {
      const {connectRoom} = await import('/client/net.js');
      const {dragTrack} = await import('/tests/support/drag-track.js');
      window.layout = dragTrack();
      window.net = await connectRoom({name:'Host',track:layout,settings:{mapId:'custom',graceTime:3,raceTime:60}});
      return net.code;
    }""")
    peer.evaluate("""async code => {const {connectRoom} = await import('/client/net.js');
      window.net = await connectRoom({name:'Zweiter Gast',code}); }""",code)
    host.bring_to_front()
    host.evaluate("""async () => {
      const {startPlay} = await import('/client/play.js');
      const {WorldView} = await import('/client/render.js');
      const orig = WorldView.prototype.setCars;
      WorldView.prototype.setCars = function(cars) {
        window.ghostVisible = cars.some(c => c.ghost);
        if (cars.some(c => c.id === net.id && c.finished) && window.ghostVisible)
          window.ghostPastOwnFinish = true;
        if (document.querySelector('.br-finish-banner:not([hidden]) strong')?.textContent === 'Sieg!')
          window.sawWinningFinish = true;
        return orig.call(this,cars);
      };
      if (!(await net.command({kind:'start'})).ok) throw Error('Raumstart');
      window.race = startPlay({root: document.querySelector('main'), mode:'online', net, settings:{quality:'low'}});
    }""")
    record_query = """() => Object.values(JSON.parse(localStorage.getItem('buildrace.records.v1') || '{}'))[0]"""
    def phase(name):
        host.wait_for_function('phase => net.state.phase === phase',arg=name,timeout=60000)
    def cross():
        host.keyboard.down('ArrowUp')
        host.wait_for_function("net.state.players.some(p=>p.id===net.id && p.finishTime!=null)",timeout=70000)
        host.keyboard.up('ArrowUp')
    phase('race')
    # This deliberate wait makes the second, interrupted run faster than the first.
    host.wait_for_function('net.frame?.tick > 1200',timeout=60000)
    cross()
    first = host.evaluate(record_query)
    assert first and first['samples'][0][0] == 0
    assert abs(first['samples'][-1][0] / 60 - first['time']) < 0.001
    print('First online ghost captured through finish', flush=True)
    phase('results')
    host.wait_for_function("document.querySelector('.br-placement')?.textContent.includes('Dein Streckenrang:')")
    assert host.evaluate('window.sawWinningFinish')
    assert host.locator('.br-finish-banner').is_hidden()
    host.get_by_role('button', name='Highlights ansehen').click()
    host.locator('.br-highlights').wait_for()
    host.evaluate("""async () => { for (const kind of ['next','new','start']) {
      const result = await net.command({kind}); if (!result.ok) throw Error(result.error); }}""")
    phase('countdown')
    assert not host.locator('.br-highlights').count()
    assert not host.evaluate('window.ghostVisible')
    phase('race')
    host.wait_for_function('window.ghostVisible === true')
    # Force loss of the established transport as well as subsequent network requests.
    # Capture the transition even if a software-rendered frame spans the retry interval.
    host.evaluate("""() => {
      const unsubscribe = net.subscribe({onStatus(status) {
        if (status === 'reconnecting') {
          window.sawReconnect = true;
          unsubscribe();
        }
      }});
    }""")
    pilot.set_offline(True)
    host.evaluate("window.roomSocket.close(4000,'Testverbindung getrennt')")
    host.wait_for_function("window.sawReconnect === true")
    host.wait_for_timeout(1650)
    pilot.set_offline(False)
    host.wait_for_function("net.status === 'connected' && net.frame?.phase === 'race'",timeout=20000)
    host.evaluate("window.dispatchEvent(new Event('focus'))")
    cross()
    phase('results')
    second = host.evaluate("net.state.results.find(p=>p.id===net.id)")
    assert second['time'] < first['time'], (first['time'], second)
    assert host.evaluate(record_query) == first, 'The missing road segment replaced a complete ghost'
    assert not host.evaluate('!!window.ghostPastOwnFinish')
    assert not errors, errors
    print('PASS two Chromium guests: final authoritative ghost sample at finish, rapid rematch, '
          'default online ghost, interrupted faster run ranked separately without replacing complete recording.')
    browser.close()
