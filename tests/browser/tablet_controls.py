"""Vite, Chromium and Python Playwright. BASE_URL defaults to http://127.0.0.1:5173."""
import os
import shutil

from playwright.sync_api import sync_playwright


def open_race(browser, touch):
    context = browser.new_context(
        viewport={'width': 1194, 'height': 695},
        is_mobile=touch,
        has_touch=touch,
        device_scale_factor=1,
    )
    if not touch:
        # A trackpad may be reported as the only CSS pointer on a touchscreen tablet.
        context.add_init_script("Object.defineProperty(navigator, 'maxTouchPoints', {get: () => 5})")
    page = context.new_page()
    page.on('pageerror', lambda error: print('Browser:', error, flush=True))
    page.route('**/__tablet_controls', lambda route: route.fulfill(content_type='text/html',
        body='<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
             '<style>.br-play .br-world{width:400px;height:240px}</style>'
             '<main class="play-root" id="race"></main>'))
    page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173') + '/__tablet_controls')
    page.evaluate("""async () => {
      await import('/client/hub.css');
      const {startPlay} = await import('/client/play.js');
      // Use the modules startPlay loaded, including Vite's revision after a live edit.
      // A second copy would have its own language and different class prototypes.
      const modules = new Map(performance.getEntriesByType('resource').map(
        entry => [new URL(entry.name).pathname, entry.name]
      ));
      const {DriveInput} = await import(modules.get('/client/input.js'));
      const {setLanguage} = await import(modules.get('/client/i18n.js'));
      setLanguage('de');
      const {dragTrack} = await import('/tests/support/drag-track.js');
      const {WorldView} = await import(modules.get('/client/render.js'));
      const draw = WorldView.prototype.draw;
      WorldView.prototype.draw = function(...args) {
        draw.apply(this, args);
        if (this.cars.has('ghost')) window.sawGhost = true;
      };
      window.addEventListener('gotpointercapture', e => {
        if (e.target.closest('.br-gas')) window.gasId = e.pointerId;
      }, {capture:true});
      const sample = DriveInput.prototype.sample;
      DriveInput.prototype.sample = function(...args) {
        return window.command = sample.apply(this, args);
      };
      window.race = startPlay({root: document.querySelector('#race'), mode:'time',
        track:dragTrack(), settings:{quality:'low', volume:0}, onExit:()=>{}});
    }""")
    return context, page


def touchpoint(page, selector, id_, fraction=.5):
    rect = page.locator(selector).bounding_box()
    assert rect and min(rect['width'], rect['height']) >= 48, (selector, rect)
    return {'id': id_, 'x': rect['x'] + fraction * rect['width'], 'y': rect['y'] + rect['height'] / 2}


def wait_input(page, condition):
    page.wait_for_function(f'window.command && ({condition})', timeout=20000)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
    hybrid, page = open_race(browser, False)
    assert page.evaluate("matchMedia('(pointer: fine)').matches && !matchMedia('(any-pointer: coarse)').matches")
    gas = touchpoint(page, '.br-gas', 1)
    touchpoint(page, '.br-stick', 2)
    page.evaluate("""() => {
      Element.prototype.setPointerCapture = () => { throw Error('capture unavailable') };
      window.dispatchEvent(new Event('blur'));
    }""")
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    page.get_by_role('button', name='Weiterspielen').click()
    page.mouse.move(gas['x'], gas['y'])
    page.mouse.down()
    wait_input(page, 'command.gas > .5')
    page.mouse.move(550, 320)
    wait_input(page, 'command.gas === 0')
    page.mouse.up()
    page.keyboard.down('ArrowRight')
    wait_input(page, 'command.steer === 1')
    page.keyboard.up('ArrowRight')
    wait_input(page, 'command.steer === 0')
    assert not page.locator('.br-gas').evaluate("(b) => b.classList.contains('pressed')")
    page.evaluate('race.dispose()')
    hybrid.close()

    tablet, page = open_race(browser, True)
    cdp = tablet.new_cdp_session(page)
    def fingers(kind, points):
        cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})

    for width, height in [(640, 360), (667, 330), (800, 450), (907, 510), (1024, 576), (1194, 695)]:
        page.set_viewport_size({'width': width, 'height': height})
        for index, selector in enumerate(['.br-stick', '.br-gas', '.br-brake', '.br-drift']):
            point = touchpoint(page, selector, index)
            assert page.evaluate('([sel, p]) => document.elementFromPoint(p.x,p.y).closest(sel) != null',
                                 [selector, point]), (width, height, selector)
    gas = touchpoint(page, '.br-gas', 11)
    right = touchpoint(page, '.br-stick', 12, .84)
    left = touchpoint(page, '.br-stick', 12, .16)
    brake = touchpoint(page, '.br-brake', 13)
    drift = touchpoint(page, '.br-drift', 14)
    fingers('touchStart', [gas, right])
    wait_input(page, 'command.gas > .5 && command.steer > .75')
    page.wait_for_function("Number(document.querySelector('.br-gauge strong').textContent) >= 5")
    fingers('touchMove', [gas, left])
    wait_input(page, 'command.gas > .5 && command.steer < -.75')
    # Same finger, including the neutral gap. Pointer capture remains on gas.
    outside = {'id': 11, 'x': 590, 'y': 220}
    fingers('touchMove', [outside, left])
    wait_input(page, 'command.gas === 0 && !command.brake && command.steer < -.75')
    assert not page.locator('.br-touch .pressed').count()
    fingers('touchMove', [dict(brake, id=11), left])
    wait_input(page, '!command.gas && command.brake && command.steer < -.75')
    assert page.locator('.br-touch .pressed').get_attribute('data-action') == 'brake'
    fingers('touchMove', [dict(drift, id=11), left])
    wait_input(page, '!command.gas && !command.brake && command.handbrake')
    assert page.locator('.br-touch .pressed').get_attribute('data-action') == 'handbrake'
    fingers('touchMove', [gas, left])
    wait_input(page, 'command.gas > 0 && !command.handbrake')
    fingers('touchStart', [gas, left, brake])
    wait_input(page, 'command.gas === 0 && command.brake === 1 && command.steer < -.75')
    fingers('touchCancel', [])
    wait_input(page, 'command.gas === 0 && command.brake === 0 && command.steer === 0')

    fingers('touchStart', [gas, right])
    wait_input(page, 'command.gas > 0 && command.steer > .75')
    # Capture only becomes active on the first pointer event after pointerdown.
    fingers('touchMove', [dict(gas, x=gas['x']-12), right])
    page.evaluate("document.querySelector('.br-gas').releasePointerCapture(gasId)")
    fingers('touchMove', [dict(gas, x=gas['x']+12), right])
    wait_input(page, '!command.gas && command.steer > .75')
    fingers('touchEnd', [])

    # Playwright's Chromium protocol terminates every finger together. Deliver a
    # single OS-level cancellation and verify that no other control stays held.
    page.evaluate("""() => window.addEventListener('pointerdown', e => {
      if (e.target.closest('.br-drift')) window.driftId = e.pointerId;
    }, {capture:true})""")
    fingers('touchStart', [gas, right, drift])
    wait_input(page, 'command.gas > .5 && command.handbrake && command.steer > .75')
    page.evaluate("""() => window.dispatchEvent(new PointerEvent('pointercancel', {pointerId:driftId}))""")
    wait_input(page, 'command.gas === 0 && !command.handbrake && command.steer === 0')
    fingers('touchEnd', [])
    wait_input(page, 'command.gas === 0 && !command.handbrake && command.steer === 0')

    fingers('touchStart', [gas, left])
    wait_input(page, 'command.gas > 0 && command.steer < 0')
    page.evaluate("screen.orientation.dispatchEvent(new Event('change'))")
    wait_input(page, 'command.gas === 0 && command.steer === 0')
    fingers('touchEnd', [])
    fingers('touchStart', [gas, left])
    wait_input(page, 'command.gas > 0 && command.steer < 0')
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    assert not page.locator('.br-touch .pressed').count()
    fingers('touchEnd', [])
    page.evaluate("window.dispatchEvent(new Event('pageshow'))")
    page.get_by_role('button', name='Weiterspielen').click()
    wait_input(page, 'command.gas === 0 && command.steer === 0')
    page.set_viewport_size({'width': 667, 'height': 330})
    menu = page.get_by_role('button', name='Menü', exact=True)
    menu.tap()
    page.locator('.br-auto-gas').tap()
    assert page.locator('.br-auto-gas').get_attribute('aria-pressed') == 'true'
    page.get_by_role('button', name='Weiterspielen').tap()
    right = touchpoint(page, '.br-stick', 12, .8)
    drift = touchpoint(page, '.br-drift', 14)
    brake = touchpoint(page, '.br-brake', 14)
    fingers('touchStart', [right, drift])
    wait_input(page, 'command.gas > 0 && command.steer > .6 && command.handbrake')
    fingers('touchMove', [right, brake])
    wait_input(page, '!command.gas && command.brake && !command.handbrake')
    fingers('touchCancel', [])
    wait_input(page, '!command.gas && !command.brake && !command.steer')
    menu.tap()
    page.locator('.br-auto-gas').tap()
    page.get_by_role('button', name='Weiterspielen').tap()
    wait_input(page, '!command.gas && !command.brake && !command.steer')

    # Restart at the grid, then finish, retry and see the recorded ghost.
    page.locator('.br-reset').tap()
    page.locator('.br-toast.show').filter(has_text='Die Zeit beginnt bei null.').wait_for()
    assert page.locator('.br-guide').is_hidden()
    gas = touchpoint(page, '.br-gas', 11)
    fingers('touchStart', [gas])
    page.locator('.br-result-dialog').wait_for(timeout=60000)
    fingers('touchEnd', [])
    assert 'DNF' not in page.locator('.br-finish-time').inner_text()
    page.locator('.br-result-actions .br-primary').tap()
    page.wait_for_function('window.sawGhost')
    wait_input(page, '!command.gas && !command.brake && !command.steer')
    page.evaluate('race.dispose()')
    tablet.close()
    print(f'Chromium {browser.version}: hybrid controls, capture fallback, focus recovery, '
          'three fingers, continuous steering, brake, pedal release, cancellation and page restore passed.')
    browser.close()
