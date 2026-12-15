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
      await import('/client/hub.css');
      const {setLanguage} = await import('/client/i18n.js');
      setLanguage('de');
      const {WorldView} = await import('/client/render.js');
      const {startPlay} = await import('/client/play.js');
      const {dragTrack} = await import('/tests/support/drag-track.js');
      // draw() updates the camera after setCars(). Sample both poses from
      // the same frame, even on slow software renderers.
      const draw = WorldView.prototype.draw;
      WorldView.prototype.draw = function(...args) {
        const result = draw.apply(this, args);
        const cars = [...this.cars.values()].map(entry => entry.spec);
        window.ghostVisible = cars.some(c => c.ghost);
        const own = cars.find(c => !c.ghost && c.finished);
        const flag = document.querySelector('.br-finish-banner:not([hidden])');
        if (own && flag && !document.querySelector('.br-dialog')) {
          const angle = Math.atan2(own.x - this.camera.position.x, own.z - this.camera.position.z) - own.yaw;
          window.rollout.push({z: own.z, time: own.finishTick, wheelTravel: own.wheelTravel,
            angle, animation: getComputedStyle(flag).animationName, title: flag.querySelector('strong').textContent,
            clock: flag.querySelector('b').textContent});
        }
        return result;
      };
      const track = dragTrack();
      window.ghostSetting = true;
      window.play = (mode, rules = {}) => {
        window.race?.dispose();
        window.ghostVisible = false;
        window.rollout = [];
        window.race = startPlay({root: document.querySelector('main'),mode,track,
          settings: {quality:'low',format:'single',mapId:'custom', ...rules},
          profile:{name:'Ghosttest'}, onSettings:async () => ({showGhost: window.ghostSetting}),
          onEditTrack: () => {}, onNextTrack: () => {},
          onRankings:(track, mode) => { window.openedRankings = [track.name, mode]; }});
      };
      window.play('time');
    }""")

    def check_rollout(title, motion):
        poses = page.evaluate('window.rollout')
        assert len(poses) >= 2, 'No visible rollout between the finish message and the result'
        assert poses[-1]['z'] > poses[0]['z'] + 5
        assert poses[-1]['wheelTravel'] > poses[0]['wheelTravel'] + 5
        assert all(p['time'] == poses[0]['time'] for p in poses)
        assert all(p['title'] == title and p['clock'] == poses[0]['clock'] for p in poses)
        assert all((p['animation'] != 'none') == motion for p in poses)
        turn = max(p['angle'] for p in poses) - min(p['angle'] for p in poses)
        assert (turn > .8 if motion else turn < .1), turn
        assert page.locator('.br-finish-banner').is_hidden()
        return poses[0]['clock']

    page.route('**/api/leaderboard', lambda r: r.abort())
    page.keyboard.down('ArrowUp')
    page.locator('.br-finish-time').wait_for(timeout=80000)
    page.keyboard.up('ArrowUp')
    assert check_rollout('Neue Bestzeit!', True) == page.locator('.br-finish-time').inner_text()
    assert page.locator('.br-dialog h2').text_content() == 'Neue Bestzeit'
    assert not page.get_by_role('button', name='Diese Strecke bearbeiten').count()
    retry = page.locator('.br-share-run')
    retry.click()
    page.locator('[data-decision=allow]').click()
    page.locator('.br-placement').filter(has_text='Streckenrang offen').wait_for()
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
    page.set_viewport_size({'width': 360, 'height': 375})
    page.locator('.br-sector-results summary').click()
    assert page.evaluate("""() => [...document.querySelectorAll('.br-result-actions button')].every(button => {
      const r = button.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    })""")
    page.get_by_role('button', name='Schlag deinen Ghost').click()
    assert not page.locator('.br-dialog').count()
    assert page.locator('.br-finish-banner').is_hidden()
    page.set_viewport_size({'width': 720, 'height': 480})
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("window.play('single')")
    page.wait_for_function("window.ghostVisible === true", timeout=30000)
    for visible in [False, True, False]:
        page.get_by_role('button',name='Menü',exact=True).click()
        page.evaluate('visible => window.ghostSetting = visible',visible)
        page.get_by_role('button',name='Einstellungen').click()
        page.get_by_role('button',name='Weiterspielen').click()
        page.wait_for_function("v => window.ghostVisible === v",arg=visible,timeout=15000)
    page.keyboard.down('ArrowUp')
    page.locator('.br-table').wait_for(timeout=80000)
    page.keyboard.up('ArrowUp')
    page.locator('.br-share-run').click()
    assert check_rollout('Sieg!', False) == page.locator('.br-table tbody td').nth(1).inner_text()
    page.wait_for_function("document.querySelector('.br-placement')?.textContent.includes('Dein Streckenrang:')",
                           timeout=30000)
    assert 'DNF' not in page.locator('.br-table tbody').inner_text()
    assert page.locator('.br-result-actions .br-primary').text_content() == 'Erneut fahren'
    assert page.locator('.br-key-sector').is_visible()
    watch.click()
    page.locator('.br-highlights').wait_for()
    watch.wait_for()
    assert page.locator('.br-table').is_visible()
    page.get_by_role('button', name='Streckenrangliste').click()
    assert page.evaluate('window.openedRankings') == ['Abnahmestrecke', 'standard']
    page.evaluate("window.play('single', {mapId:'palm-sprint', shuffle:true, raceTime:5})")
    course = page.locator('.br-grid-intro strong').text_content()
    page.locator('.br-table').wait_for(timeout=30000)
    assert page.locator('.br-finish-time').inner_text() == 'DNF'
    assert not page.evaluate('window.rollout')
    assert page.locator('.br-result-hero h2').text_content() == 'Zeitlimit erreicht'
    assert 'Bremse' in page.locator('.br-retry-tip').inner_text()
    page.get_by_role('button', name='Erneut versuchen', exact=True).click()
    page.locator('.br-grid-intro').wait_for()
    assert page.locator('.br-grid-intro strong').text_content() == course
    assert not page.evaluate("localStorage.getItem('buildrace.finished.v1')")
    assert not page.locator('.br-dialog').count()
    page.evaluate("window.play('single', {format:'cup', raceTime:5})")
    page.locator('.br-next-track').wait_for(timeout=30000)
    next_course = page.locator('.br-next-track b').text_content()
    assert page.locator('.br-result-actions .br-primary').text_content() == 'Nächstes Rennen'
    assert not page.get_by_role('button', name='Diese Strecke bearbeiten').count()
    page.locator('.br-result-actions .br-primary').click()
    assert page.locator('.br-grid-intro strong').text_content() == next_course
    assert not errors, errors
    print('PASS Chromium: custom time trial, offline ghost save, submission retry and verified guest rank, '
          'animated and reduced-motion finish, rematch on the drawn track after DNF and the next cup race.')
    browser.close()
