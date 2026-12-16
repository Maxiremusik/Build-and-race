"""First lap on Vite and its /api proxy. Use an isolated DATA_DIR for the opt-in test."""
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect

URL = os.environ.get('BASE_URL', 'http://127.0.0.1:5173')
CAPTURE = os.environ.get('BR_CAPTURE_DIR')
SDK = """
window.events = [];
window.CrazyGames = { SDK: {
  init: async () => {},
  user: {systemInfo: {locale:'de-CH', device: {type: 'mobile'}}, getUser: async () => null},
  game: {
    settings: {muteAudio: true},
    addSettingsChangeListener(fn) { window.changeSettings = fn; },
    gameplayStart() {events.push('start')},
    gameplayStop() {events.push('stop')},
  }
}};
"""

# Browser input releases each pause. Once the player steers, the course driver
# follows the actual car to the finish using normal, server-verifiable inputs.
# Advance time in larger steps after the last exercise to keep CI short.
DRIVE = """async capture => {
  // Reuse the game's modules even if Vite appended a hot-reload timestamp.
  const loaded = path => import(performance.getEntriesByType('resource')
    .find(resource => new URL(resource.name).pathname === path)?.name || path);
  const {WorldView} = await loaded('/client/render.js');
  const {DriveInput} = await loaded('/client/input.js');
  const {RaceMap} = await loaded('/client/minimap.js');
  const {getCourseLine} = await import('/shared/courses.js');
  const {makeCourseDriver} = await import('/tests/support/course-driver.js');
  const drive = makeCourseDriver(getCourseLine('palm-sprint'));
  const progress = RaceMap.prototype.progress;
  const sample = DriveInput.prototype.sample;
  const draw = WorldView.prototype.draw;
  const mode = WorldView.prototype.setMode;
  let car, extra = 0;
  RaceMap.prototype.progress = function(pose) {
    car = pose;
    return progress.call(this, pose);
  };
  DriveInput.prototype.sample = function(...args) {
    const actual = sample.apply(this, args);
    if (!window.followCourse) return actual;
    return drive(car);
  };
  WorldView.prototype.setMode = function(...args) {
    if (!this.testClock) {
      const schedule = this.renderer.setAnimationLoop.bind(this.renderer);
      this.renderer.setAnimationLoop = fn => schedule(fn && ((now, xr) => {
        if (window.fastForward) extra += 900;
        fn(now + extra, xr);
      }));
      this.testClock = true;
    }
    return mode.apply(this, args);
  };
  WorldView.prototype.draw = function(...args) {
    const key = document.querySelector('.br-play').dataset.lesson || 'driving';
    if (this.shot === key || (key !== 'gas' && (!capture || key === 'driving'))) return;
    this.shot = key;
    draw.apply(this, args);
  };
}"""


def run(browser, portal, solo=False, automatic=False):
    width, height = (740, 360) if portal else (1152, 648)
    context = browser.new_context(locale='de-DE', viewport=dict(width=width, height=height), has_touch=portal)
    page = context.new_page()
    page.set_default_timeout(60000)
    errors, posts, sdk = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda req: posts.append(req) if req.url.endswith('/api/leaderboard') else None)

    def script(route):
        sdk.append(route.request.url)
        mode = 'window.CrazyGames.SDK.game.isOfflineMode = true;' if solo else ''
        route.fulfill(body=SDK + mode, content_type='text/javascript')

    def capture(name):
        if CAPTURE:
            root = Path(CAPTURE)
            root.mkdir(parents=True, exist_ok=True)
            prefix = 'solo-' if solo else 'touch-' if portal else 'desktop-'
            page.screenshot(path=root / (prefix + name + '.png'))

    page.route('https://sdk.crazygames.com/**', script)
    page.add_init_script("""if (!localStorage.getItem('buildrace.settings'))
      localStorage.setItem('buildrace.settings',JSON.stringify({
        quality:'low',bindings:{gas:'KeyI'},controlsLeftHanded:true
      }));""")
    if portal:
        page.goto(os.environ.get('BR_FRAME_HOST', 'http://127.0.0.1:3001/health'))
        page.set_content('<!doctype html><iframe style="position:fixed;inset:0;border:0;width:100vw;height:100vh" '
                         'src="' + URL + '/crazygames" allow="autoplay"></iframe></body>')
        view = page.frames[1]
        assert view.evaluate('[innerWidth,innerHeight]') == [width,height]
    else:
        page.goto(URL)
        view = page
    view.locator('.intro').wait_for()
    view.locator('.storage-popup [data-accept]').click()
    if solo:
        expect(view.locator('.storage-popup')).to_have_count(0)
    else:
        view.locator('[data-share=true]' if automatic else '[data-share=false]').click()
    if portal:
        expect(view.locator('[data-sound]')).to_be_hidden()
        view.evaluate('changeSettings({muteAudio:false})')
    if not portal or CAPTURE:
        view.wait_for_function("document.querySelector('video')?.currentTime > 0.2", timeout=5000)
        if CAPTURE:
            for index in range(4):
                view.wait_for_function("t => document.querySelector('video')?.currentTime >= t", arg=index*2+1)
                capture('scene' + str(index))
        expect(view.locator('.intro')).to_have_count(0, timeout=13000)
    else:
        view.locator('[data-skip]').tap()
    name = view.locator('#welcome-name')
    expect(name).to_be_visible()
    expect(view.locator('.welcome-title')).to_have_text('Wie heißt du?')
    view.evaluate(DRIVE, bool(CAPTURE))
    assert len(sdk) == int(portal)
    if portal:
        expect(name).to_have_value('Gastfahrer')
        assert view.evaluate('events') == []
    else:
        name.fill('Kurvengast')
    if CAPTURE:
        page.wait_for_timeout(500)
        capture('name')
    view.locator('#welcome-profile .primary').click()
    view.locator('.welcome').wait_for(state='detached')
    field = view.locator('.br-play')
    clock = view.locator('.br-dash b').first
    expect(view.locator('.br-lap')).to_have_text('Palm Sprint')

    def check_pause(action, wrong):
        expect(field).to_have_attribute('data-lesson', action, timeout=30000)
        message = view.locator('.br-lesson strong:visible, .br-lesson b:visible')
        expect(message).to_have_count(1)
        assert message.evaluate("el => parseFloat(getComputedStyle(el).fontSize) >= 19 && el.scrollWidth <= el.clientWidth")
        before = clock.inner_text()
        if portal:
            view.locator(wrong).tap()
        else:
            page.keyboard.press(wrong)
        page.wait_for_timeout(350)
        assert clock.inner_text() == before, (action, before, clock.inner_text())
        expect(field).to_have_attribute('data-lesson', action)
        capture(action)

    check_pause('gas', '.br-brake' if portal else 'w')
    assert clock.inner_text().replace(',', '.') == '0:00.00'
    if portal:
        view.evaluate("dispatchEvent(new Event('blur'))")
        resume = view.get_by_role('button', name='Weiterspielen')
        expect(resume).to_be_visible()
        view.evaluate("dispatchEvent(new Event('focus'))")
        expect(field).to_have_attribute('data-lesson', 'gas')
        resume.tap()
        assert clock.inner_text().replace(',', '.') == '0:00.00'
        assert view.evaluate('events') == ['start', 'stop', 'start']
        cdp = page.context.new_cdp_session(page)
        box = view.locator('.br-gas').bounding_box()
        cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[
            {'x':box['x']+box['width']/2,'y':box['y']+20}]})
    else:
        expect(view.locator('.br-lesson kbd')).to_have_text(['I','↑'])
        page.keyboard.down('i')
    expect(field).to_have_attribute('data-lesson', 'left', timeout=30000)
    if portal:
        cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
    else:
        page.keyboard.up('i')
    check_pause('left', '.br-brake' if portal else 'ArrowRight')
    assert float(clock.inner_text().replace(',', '.').split(':')[1]) > 1
    view.evaluate('window.followCourse = true')
    if portal:
        stick = view.locator('.br-stick')
        stick.tap(position={'x':12,'y':35})
    else:
        page.keyboard.down('ArrowLeft')
    expect(field).to_have_attribute('data-lesson', 'brake', timeout=30000)
    if not portal:
        page.keyboard.up('ArrowLeft')
    check_pause('brake', '.br-gas' if portal else 'ArrowUp')
    view.evaluate('window.fastForward = true')
    if portal:
        page.route('**/api/leaderboard?*', lambda route: route.abort())
        view.locator('.br-brake').tap()
    else:
        page.keyboard.press('s')
    panel = view.locator('#board-results')
    expect(view.locator('.first-result')).to_be_visible(timeout=30000)
    if not solo:
        expect(panel).to_have_attribute('aria-busy', 'false', timeout=30000)
    if not automatic:
        assert not posts, 'First run was sent without confirmation'
    assert view.evaluate("JSON.parse(localStorage.getItem('buildrace.finished.v1')).includes('palm-sprint')")
    assert 'Palm Sprint' in view.locator('.board-course h1').text_content()
    assert ':' in view.locator('.board-facts strong').text_content()
    capture('board')
    if portal:
        assert view.evaluate('events') == ['start','stop'] * 2
        if solo:
            expect(view.locator('#board-results, [data-act=publish-time], [data-act=rankings]')).to_have_count(0)
            expect(view.locator('.first-status')).to_have_text('Lokale Zielzeit')
        else:
            expect(panel).to_contain_text('nicht erreichbar')
        view.locator('[data-act=back]').tap()
    else:
        def switch_language(lang):
            view.locator('[data-act=settings]').click()
            view.locator('[data-pref=language]').select_option(lang)
            view.locator('[data-act=saveprefs]').click()
            expect(view.locator('html')).to_have_attribute('lang', lang)
            expect(panel).to_have_attribute('aria-busy', 'false')

        if not automatic:
            # Another tab enables sharing after this private finish. Redrawing
            # the result in a different language must not publish the old lap.
            peer = context.new_page()
            peer.goto(URL)
            peer.locator('[data-act=profile]').click()
            peer.locator('[data-act=sharing]').click()
            peer.locator('[data-share=true]').click()
            peer.locator('[data-act=save]').click()
            peer.close()
            assert page.evaluate("localStorage.getItem('buildrace.allow.v1.autoShare')") == '1'
            publish = view.locator('[data-act=publish-time]')
            for lang in ['en', 'de']:
                switch_language(lang)
                assert not posts, 'Language change published a previously private lap'
                expect(publish).to_be_enabled()
            publish.click()
            assert not posts
            view.locator('[data-decision=allow]').click()
        expect(view.locator('.rank-mine')).to_contain_text('Kurvengast', timeout=20000)
        assert len(posts) == 1
        capture('ranked')
        for lang in ['en', 'de']:
            switch_language(lang)
            expect(view.locator('.first-result .board-course h1')).to_have_text('Palm Sprint')
            expect(view.locator('[data-act=publish-time]')).to_have_count(0)
            expect(view.locator('.rank-mine')).to_contain_text('Kurvengast')
            assert len(posts) == 1
        view.locator('[data-act=another]').click()
        expect(view.locator('.page-title')).to_have_text('Streckenbibliothek')
        capture('library')
        page.reload()
    expect(view.locator('[data-act=quick]')).to_be_visible()
    expect(view.locator('.intro, #welcome-profile, .br-lesson')).to_have_count(0)
    assert not errors, errors
    print('PASS', 'iframe · solo' if solo else 'iframe · touch · offline' if portal else
          'web · automatic sharing at finish' if automatic else 'web · late opt-in and manual sharing')
    context.close()


def fallback(browser, reduced):
    page = browser.new_page(locale='de-DE', viewport={'width':390, 'height':844}, has_touch=True,
                            reduced_motion='reduce' if reduced else 'no-preference')
    errors, movies = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda req: movies.append(req.url) if req.url.endswith('.mp4') else None)
    page.route('**/*.mp4', lambda route: route.abort())
    if reduced:
        page.route('https://sdk.crazygames.com/**', lambda route: route.abort())
    else:
        page.route('https://sdk.crazygames.com/**', lambda route: route.fulfill(
            content_type='text/javascript', body='window.CrazyGames={SDK:{init:()=>new Promise(()=>{})}}'))
    page.goto(URL + '/crazygames')
    if not reduced:
        expect(page.locator('.portal-loading')).to_be_visible()
    # Allow a stalled init to reach its deadline before timing the stills.
    expect(page.locator('[data-first-drive]')).to_be_visible(timeout=11000)
    page.locator('.storage-popup [data-dismiss]').click()
    expect(page.locator('.intro-caption')).to_contain_text('Streckeneditor', timeout=5000)
    expect(page.locator('.intro')).to_have_count(0, timeout=10000)
    expect(page.locator('#welcome-name')).to_be_enabled()
    expect(page.locator('#welcome-name')).to_have_value('Gastfahrer')
    assert bool(movies) != reduced
    assert not errors, errors
    print('PASS', 'reduced motion · missing SDK' if reduced else 'video unavailable · stalled SDK')
    page.close()


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
        for embedded in [False, True]:
            run(browser, embedded)
        run(browser, False, automatic=True)
        run(browser, True, solo=True)
        for reduced in [True, False]:
            fallback(browser, reduced)
        browser.close()
