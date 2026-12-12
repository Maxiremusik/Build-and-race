"""Personal ghost and verified guest rank in a normal race and a time trial.
Run against Vite proxying the real local game server, with Chromium/Playwright.
"""
import os
import shutil
from playwright.sync_api import sync_playwright

url = os.getenv('BASE_URL', 'http://127.0.0.1:5173')
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
              '--ignore-gpu-blocklist', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 720, 'height': 480})
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.route('**/__ghost_test.html', lambda route: route.fulfill(content_type='text/html',
        body='<meta charset="utf-8"><body style="margin:0"><main></main></body>'))
    page.goto(url + '/__ghost_test.html')
    page.evaluate("""async () => {
      const {WorldView} = await import('/client/render.js');
      const {startPlay} = await import('/client/play.js');
      const {dragTrack} = await import('/tests/support/drag-track.js');
      const seeCars = WorldView.prototype.setCars;
      WorldView.prototype.setCars = function(cars) {
        window.ghostVisible = cars.some(c => c.ghost);
        const own = cars.find(c => !c.ghost && c.finished);
        if (own && document.querySelector('.br-toast.show')?.textContent.startsWith('Ziel erreicht') &&
            !document.querySelector('.br-dialog')) {
          window.rollout.push({z: own.z, time: own.finishTick, wheelTravel: own.wheelTravel});
        }
        return seeCars.call(this,cars);
      };
      const track = dragTrack();
      window.ghostSetting = true;
      window.play = mode => {
        window.race?.dispose();
        window.ghostVisible = false;
        window.rollout = [];
        window.race = startPlay({root: document.querySelector('main'),mode,track,
          settings: {quality:'low',format:'single',mapId:'custom'},
          profile:{name:'Ghosttest'}, onSettings:async () => ({showGhost: window.ghostSetting})});
      };
      window.play('time');
    }""")

    def check_rollout():
        poses = page.evaluate('window.rollout')
        assert len(poses) >= 2, 'No visible rollout between the finish message and the result'
        assert poses[-1]['z'] > poses[0]['z'] + 5
        assert poses[-1]['wheelTravel'] > poses[0]['wheelTravel'] + 5
        assert all(p['time'] == poses[0]['time'] for p in poses)

    page.route('**/api/leaderboard', lambda r: r.abort())
    page.keyboard.down('ArrowUp')
    page.locator('.br-finish-time').wait_for(timeout=80000)
    page.keyboard.up('ArrowUp')
    check_rollout()
    assert page.locator('.br-dialog h2').inner_text() == 'Neue Bestzeit'
    retry = page.get_by_role('button',name='Rangliste erneut abrufen')
    retry.wait_for()
    assert page.evaluate("!!localStorage.getItem('buildrace.records.v1')")
    page.unroute('**/api/leaderboard')
    retry.click()
    page.wait_for_function("document.querySelector('.br-placement')?.textContent.includes('Dein Streckenrang:')",
                           timeout=30000)
    assert page.evaluate("localStorage.getItem('br.guest').length === 48")
    result = page.locator('.br-finish-time').inner_text()
    record = page.evaluate("localStorage.getItem('buildrace.records.v1')")
    watch = page.get_by_role('button', name='Highlights ansehen')
    watch.click()
    page.locator('.br-highlights strong').filter(has_text='Höchsttempo').wait_for()
    assert not page.locator('.br-dialog').is_visible()
    page.keyboard.press('Escape')
    watch.wait_for()
    assert page.locator('.br-finish-time').inner_text() == result
    assert page.evaluate("localStorage.getItem('buildrace.records.v1')") == record
    page.evaluate("window.play('single')")
    page.wait_for_function("window.ghostVisible === true", timeout=30000)
    for visible in [False, True]:
        page.get_by_role('button',name='Menü',exact=True).click()
        page.evaluate('visible => window.ghostSetting = visible',visible)
        page.get_by_role('button',name='Einstellungen').click()
        page.get_by_role('button',name='Weiterspielen').click()
        page.wait_for_function("v => window.ghostVisible === v",arg=visible,timeout=15000)
    page.keyboard.down('ArrowUp')
    page.locator('.br-table').wait_for(timeout=80000)
    page.keyboard.up('ArrowUp')
    check_rollout()
    page.wait_for_function("document.querySelector('.br-placement')?.textContent.includes('Dein Streckenrang:')",
                           timeout=30000)
    assert 'DNF' not in page.locator('.br-table tbody').inner_text()
    watch.click()
    page.locator('.br-highlights').wait_for()
    watch.wait_for()
    assert page.locator('.br-table').is_visible()
    assert not errors, errors
    print('PASS Chromium: custom time trial, offline ghost save, submission retry and verified guest rank, '
          'default ghost in ordinary race, settings toggle both ways, classified guest finish.')
    browser.close()
