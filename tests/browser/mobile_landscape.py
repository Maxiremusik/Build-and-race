"""Touch-only UI and frame resizing against the built game at BR_URL."""
import json
import os
import shutil
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from ui_wait import wait_until

from hub_layout import URL, LANDSCAPES, check_start, embedded, size_game
from leaderboard import COURSE
from profiles import returning_driver


def capture(page, name):
    if directory := os.getenv('BR_CAPTURE_DIR'):
        page.locator('iframe').screenshot(path=Path(directory) / f'{name}.png')


def viewport(page, game, width, height):
    size_game(page, game, width, height)
    wait_until(game, """([w,h]) => {
        const c = document.querySelector('.br-world canvas');
        return c && c.clientWidth === w && c.clientHeight === h &&
            Math.abs(c.width / c.height - w / h) < .02;
    }""", arg=[width, height])


def controls(game, selectors):
    problems = game.evaluate("""selectors => {
        const boxes = [], errors = [], v = visualViewport;
        for (const el of document.querySelectorAll(selectors)) {
            const rect = el.getBoundingClientRect();
            const {left, top, right, bottom, width, height} = rect;
            const label = el.className || el.textContent;
            if (!width || !height || left < v.offsetLeft || top < v.offsetTop ||
                right > v.offsetLeft + v.width || bottom > v.offsetTop + v.height)
                errors.push([label, rect.toJSON()]);
            if (el.matches('button,.br-stick,input') &&
                (Math.min(width,height) < (el.matches('.br-stick,.br-pedals button') ? 48 : 44) - .001 ||
                !el.contains(document.elementFromPoint(left + width/2, top + height/2))))
                errors.push(['unreachable', label, rect.toJSON(),
                    document.elementFromPoint(left + width/2, top + height/2)?.className]);
            for (const [other, r] of boxes)
                if (r.left < right && left < r.right && r.top < bottom && top < r.bottom)
                    errors.push(['overlap', label, other]);
            boxes.push([label, rect]);
        }
        return boxes.length ? errors : ['missing controls'];
    }""", selectors)
    assert not problems, (game.evaluate('[innerWidth,innerHeight]'), problems)


def keyboard(game, field, dialog):
    # Chromium headless has no soft keyboard. Simulate its smaller, panned
    # visual viewport without changing the layout viewport or losing focus.
    game.locator(field).tap()
    game.evaluate("""() => {
        Object.defineProperties(visualViewport, {
            height: {value:160, configurable:true}, offsetTop: {value:64, configurable:true}
        });
        visualViewport.dispatchEvent(new Event('resize'));
    }""")
    game.locator(field).fill('TEST')
    game.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
    controls(game, field + ', ' + dialog + ' button[aria-label=Schliessen]')
    game.evaluate("""() => {
        delete visualViewport.height;
        delete visualViewport.offsetTop;
        visualViewport.dispatchEvent(new Event('resize'));
    }""")
    expect(game.locator(field)).to_have_value('TEST')
    assert game.locator(dialog).evaluate('el => el.getBoundingClientRect().height > 160')


def hold_gas(page, game):
    cdp = page.context.new_cdp_session(page)
    gas = game.locator('.br-gas').bounding_box()
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [
        {'x': gas['x'] + gas['width']/2, 'y': gas['y'] + gas['height']/2}]})
    game.locator('.br-gas.pressed').wait_for()
    return cdp


def check_race(page, game):
    check_start(game)
    game.locator('[data-act=quick]').tap()
    game.locator('.br-gauge').wait_for()
    for w, h in LANDSCAPES:
        viewport(page, game, w, h)
        controls(game, '.br-dash, .br-gauge, .br-route, .br-race-tools button:not([hidden]), '
                       '.br-stick, .br-pedals button')
    viewport(page, game, 640, 360)
    page.evaluate("document.body.style.minHeight = '1600px'")
    before = page.evaluate('scrollY')
    cdp = page.context.new_cdp_session(page)

    def point(selector, finger, fraction=.5):
        box = game.locator(selector).bounding_box()
        return {'x': box['x'] + fraction*box['width'], 'y': box['y'] + box['height']/2, 'id': finger}

    stick = point('.br-stick', 1, .7)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [stick, point('.br-gas', 2)]})
    game.locator('.br-gas.pressed').wait_for()
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [stick, point('.br-brake', 2)]})
    game.locator('.br-brake.pressed').wait_for()
    expect(game.locator('.br-touch .pressed')).to_have_count(1)
    capture(page, 'pedalwechsel')
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    assert page.evaluate('scrollY') == before
    cdp.detach()
    viewport(page, game, 640, 320)
    cdp = hold_gas(page, game)
    expect(game.locator('.br-gauge strong')).not_to_have_text('000', timeout=90000)
    viewport(page, game, 320, 640)
    game.locator('.br-turn-hint').wait_for()
    assert game.evaluate("sdkEvents.slice(-2)") == ['start', 'stop']
    expect(game.locator('.br-gas.pressed')).to_have_count(0)
    clock = game.locator('.br-dash b').first.inner_text()
    assert clock != '0:00,00'
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchCancel', 'touchPoints': []})
    viewport(page, game, 667, 330)
    assert game.locator('.br-dash b').first.inner_text() == clock
    expect(game.locator('.br-dialog')).not_to_contain_text('Vollbild')
    expect(game.locator('.br-dialog')).not_to_contain_text('Bildschirm')
    game.locator('.br-dialog .br-primary').tap()
    assert game.evaluate("sdkEvents.at(-1)") == 'start'
    game.get_by_role('button', name='Menü', exact=True).tap()
    game.get_by_role('button', name='Zum Hauptmenü').tap()
    print('PASS: touch HUD, resize with gas held and paused solo clock', flush=True)


def check_editor_and_finish(page, game):
    game.locator('[data-act=quick-build]').tap()
    game.locator('[data-act=empty]').tap()
    game.get_by_role('button', name='Losbauen').tap()
    expect(game.locator('[data-tool=fullscreen]')).to_have_count(0)
    game.locator('[data-tool=filters]').tap()
    expect(game.locator('.ed-search input')).to_be_focused()
    game.locator('[data-tool=filters]').tap()
    game.locator('.ed-part').last.tap()
    game.locator('[data-tool=select]').tap()
    controls(game, '.ed-head, .ed-catalog, .ed-tools, .ed-selection, .ed-bottom')
    game.locator('[data-tool=file]').tap()
    game.locator('.ed-import').set_input_files({
        'name': 'test.json', 'mimeType': 'application/json', 'buffer': json.dumps(COURSE).encode(),
    })
    expect(game.locator('.ed-heading strong')).to_have_text(COURSE['name'])
    game.locator('[data-tool=file]').tap()
    keyboard(game, '.ed-name', '.ed-dialog')
    print('PASS: catalogue and editor keyboard', flush=True)
    viewport(page, game, 330, 667)
    expect(game.locator('.ed-name')).to_have_value('TEST')
    viewport(page, game, 568, 320)
    game.locator('[data-tool=save]').tap()
    expect(game.locator('.ed-heading strong')).to_have_text('TEST')
    controls(game, '[data-tool=proceed], [data-tool=exit]')
    game.locator('[data-tool=proceed]').tap()
    game.get_by_role('button', name='Zum Editor', exact=True).tap()
    expect(game.locator('.ed-heading strong')).to_have_text('TEST')
    game.locator('[data-tool=exit]').tap()
    game.get_by_role('button', name='Zum Hauptmenü').tap()
    print('PASS: editor catalogue, keyboard, draft, rotation, save and test drive', flush=True)

    game.locator('[data-act=tracks]').tap()
    game.locator('[data-track]').filter(has_text='TEST').tap()
    game.locator('[data-act=timetrial]').tap()
    game.locator('.br-gauge').wait_for()
    game.locator('.br-reset').tap()
    expect(game.locator('.br-toast')).to_have_text('Du startest neu. Die Zeit beginnt bei null.', timeout=30000)
    expect(game.locator('.br-guide')).to_be_hidden()
    controls(game, '.br-dash, .br-gauge, .br-route, .br-toast.show, .br-stick, .br-pedals button')
    game.get_by_role('button', name='Menü', exact=True).tap()
    capture(page, 'pause')
    game.get_by_role('button', name='Weiterspielen').tap()
    cdp = hold_gas(page, game)
    capture(page, 'fahrt')
    game.locator('.br-result-dialog').wait_for()
    expect(game.locator('.br-finish-time')).not_to_have_text('DNF')
    # On the left-handed layout the restart action now sits under the gas finger.
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    expect(game.locator('.br-result-actions .br-primary')).to_be_visible()
    # Avoid fractional sizes while the result dialog is still sliding into view.
    game.locator('.br-result-dialog').evaluate('el => Promise.all(el.getAnimations().map(a => a.finished))')
    for w, h in LANDSCAPES:
        viewport(page, game, w, h)
        controls(game, '.br-result-actions button')
    capture(page, 'ziel')
    game.locator('.br-result-actions .br-primary').tap()
    game.locator('.br-gauge').wait_for()
    viewport(page, game, 800, 450)
    expect(game.locator('.br-ghost-time')).to_contain_text('Persönlicher Ghost', timeout=30000)
    capture(page, 'ghost')
    print('PASS: reset, pause, checkpoint, finish, resized results, restart and ghost', flush=True)


def fullscreen(browser):
    page = browser.new_page(viewport={'width': 1024, 'height': 576}, has_touch=True, is_mobile=True, locale='en')
    page.set_default_timeout(60000)
    returning_driver(page)
    page.goto(URL)
    page.locator('[data-act=settings]').tap()
    page.locator('[data-pref=controlsLeftHanded]').check()
    for pref, value in [('controlSize', '.7'), ('sensitivity', '.5')]:
        page.locator(f'[data-pref={pref}]').evaluate('(e,v) => e.value=v', value)
    page.locator('[data-act=saveprefs]').tap()
    page.locator('[data-act=full]').tap()
    wait_until(page, '!!document.fullscreenElement')
    page.locator('[data-act=quick]').tap()
    page.locator('.br-gas').wait_for()
    controls(page, '.br-race-tools button:not([hidden]), .br-stick, .br-pedals button')
    page.get_by_role('button', name='Menu', exact=True).tap()
    page.get_by_role('button', name='Auto gas · off').tap()
    expect(page.locator('.br-auto-gas')).to_have_attribute('aria-pressed', 'true')
    page.locator('.br-fullscreen').tap()
    wait_until(page, '!document.fullscreenElement')
    page.locator('.br-dialog .br-primary').tap()
    # Chromium locks the page scale while a document is fullscreen.
    cdp = page.context.new_cdp_session(page)
    cdp.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1.5})
    wait_until(page, "Math.abs(visualViewport.scale-1.5)<.01 && document.querySelector('.br-play').clientWidth < 700")
    controls(page, '.br-race-tools button:not([hidden]), .br-stick, .br-pedals button')
    cdp.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1})
    page.reload()
    page.locator('[data-act=settings]').tap()
    for pref in ['controlsLeftHanded', 'gasAuto']:
        expect(page.locator(f'[data-pref={pref}]')).to_be_checked()
    for pref, value in [('controlSize', '0.7'), ('sensitivity', '0.5')]:
        expect(page.locator(f'[data-pref={pref}]')).to_have_value(value)
    page.close()
    print('PASS: English, fullscreen, zoom, saved handedness, auto gas, sensitivity and size', flush=True)


def lobby(page, game):
    game.locator('[data-act=mode-online]').tap()
    game.locator('[data-act=create]').tap()
    game.locator('.room-code').wait_for()
    for w, h in LANDSCAPES:
        size_game(page, game, w, h)
        for action in ['exitroom', 'startmatch']:
            selector = f'[data-act={action}]'
            game.locator(selector).evaluate("el => el.scrollIntoView({block:'center'})")
            controls(game, selector)
    game.locator('[data-act=exitroom]').tap()
    game.locator('[data-act=quick]').wait_for()
    print('PASS: lobby actions reachable in all landscape frames', flush=True)


def run(browser, allow):
    page = browser.new_page(viewport={'width': 1100, 'height': 700}, locale='de',
                            is_mobile=True, has_touch=True,
                            device_scale_factor=float(os.getenv('BR_MOBILE_DPR', '1')))
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    returning_driver(page)
    page.add_init_script("""
        localStorage.setItem('buildrace.settings', JSON.stringify({
            quality: 'low', volume: 0, controlSize: 1.5, controlsLeftHanded: true
        }));
        const xr = new EventTarget();
        xr.isSessionSupported = async () => true;
        xr.requestSession = async () => { throw new DOMException('Denied','NotAllowedError'); };
        Object.defineProperty(navigator, 'xr', {value:xr});
    """)
    game = embedded(page, allow)
    game.locator('[data-act=quick]').wait_for()
    expect(game.locator('[data-act=full]')).to_have_count(0)
    vr = game.locator('.hero [data-vr-entry]')
    assert game.evaluate('document.fullscreenEnabled') == allow
    if allow:
        vr.tap()
        expect(game.locator('#notice')).to_contain_text('abgelehnt')
        # Check while the refusal is still visible, even on slow renderers.
        check_start(game)
        assert game.locator('#notice').evaluate("""el => el.getBoundingClientRect().top >=
            document.querySelector('[data-act=quick-build]').getBoundingClientRect().bottom""")
    else:
        expect(vr).to_be_hidden()
    game.locator('[data-act=mode-online]').tap()
    keyboard(game, '#code', '#dialog')
    print('PASS: portal permissions and room code keyboard, allow =', allow, flush=True)
    game.locator('[data-act=close]').tap()
    game.locator('[data-act=hub]').tap()
    game.locator('[data-act=quick]').wait_for()
    if allow:
        lobby(page, game)
        check_race(page, game)
    else:
        check_editor_and_finish(page, game)
    assert not game.evaluate("document.body.classList.contains('focus-view')")
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
        try:
            fullscreen(browser)
            for allow in [False, True]:
                run(browser, allow)
        finally:
            browser.close()
