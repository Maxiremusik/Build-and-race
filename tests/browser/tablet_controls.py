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
      // Observe the module used by startPlay, including Vite's revision after a live edit.
      const module = performance.getEntriesByType('resource').find(
        entry => new URL(entry.name).pathname === '/client/input.js'
      );
      const {DriveInput} = await import(module.name);
      const {makeTrack} = await import('/shared/tiles.js');
      const sample = DriveInput.prototype.sample;
      DriveInput.prototype.sample = function(...args) {
        return window.command = sample.apply(this, args);
      };
      window.race = startPlay({root: document.querySelector('#race'), mode:'time',
        track:makeTrack('coast'), settings:{quality:'low', volume:0}, onExit:()=>{}});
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
    page.mouse.up()
    wait_input(page, 'command.gas === 0')
    assert not page.locator('.br-gas').evaluate("(b) => b.classList.contains('pressed')")
    page.evaluate('race.dispose()')
    hybrid.close()

    tablet, page = open_race(browser, True)
    cdp = tablet.new_cdp_session(page)
    def fingers(kind, points):
        cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})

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
    fingers('touchStart', [gas, left, brake])
    wait_input(page, 'command.gas === 0 && command.brake === 1 && command.steer < -.75')
    fingers('touchCancel', [])
    wait_input(page, 'command.gas === 0 && command.brake === 0 && command.steer === 0')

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
    fingers('touchStart', [gas, left])
    wait_input(page, 'command.gas > 0 && command.steer < 0')
    fingers('touchEnd', [])
    page.evaluate('race.dispose()')
    tablet.close()
    print(f'Chromium {browser.version}: hybrid controls, capture fallback, focus recovery, '
          'three fingers, continuous steering, brake, pedal release, cancellation and page restore passed.')
    browser.close()
