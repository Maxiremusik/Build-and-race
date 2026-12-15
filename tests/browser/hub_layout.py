"""Check the first visit, keyboard controls and responsive menus against BR_URL."""
import os
import shutil
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('BR_URL', 'http://127.0.0.1:3000')
SIZES = [(320, 568), (390, 844), (667, 330), (768, 1024), (1024, 768), (1440, 900)]

LANDSCAPES = [(568, 320), (640, 320), (640, 360), (667, 330), (740, 360),
              (800, 450), (844, 390), (907, 510), (915, 412), (1024, 576)]


def embedded(page, allow=False):
    # A different origin and a larger parent ensure that screen and frame
    # geometry as well as the embedding page's permissions are independent.
    policy = '*' if allow else "'none'"

    class Portal(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            self.send_response(200)
            self.send_header('Content-Type', 'text/html')
            self.end_headers()
            self.wfile.write(f"""<meta name="viewport" content="width=device-width,initial-scale=1">
                <link rel="icon" href="data:,">
                <iframe style="border:0" width="568" height="320" src="{URL.rstrip('/')}/crazygames"
                        allow="fullscreen {policy}; xr-spatial-tracking {policy}"></iframe>""".encode())

    with ThreadingHTTPServer(('127.0.0.1', 0), Portal) as host:
        Thread(target=host.serve_forever, daemon=True).start()
        try:
            page.goto(f'http://127.0.0.1:{host.server_port}/')
        finally:
            host.shutdown()
    return page.frames[1]


def size_game(page, game, width, height):
    if game == page.main_frame:
        page.set_viewport_size({'width': width, 'height': height})
    else:
        page.locator('iframe').evaluate("""(el, [w, h]) => {
            el.width = w;
            el.height = h;
        }""", [width, height])
    game.wait_for_function("""([w,h]) => innerWidth === w && innerHeight === h &&
        visualViewport.width === w && visualViewport.height === h""", arg=[width, height])


def check_start(game):
    # A locator.click/tap automatically scrolls its target into view. Check the
    # initial position and the actual hit targets in frame coordinates first.
    issues = game.evaluate("""() => {
        const v = visualViewport, issues = [];
        if (scrollX || scrollY || document.documentElement.scrollWidth > innerWidth)
            issues.push(['scroll', scrollX, scrollY, document.documentElement.scrollWidth]);
        for (const act of ['quick', 'quick-build']) {
            const b = document.querySelector('[data-act=' + act + ']');
            const r = b.getBoundingClientRect();
            if (r.left < v.offsetLeft || r.top < v.offsetTop ||
                r.right > v.offsetLeft + v.width || r.bottom > v.offsetTop + v.height ||
                Math.min(r.width, r.height) < 44 || b.disabled || b.scrollWidth > b.clientWidth)
                issues.push([act, r.toJSON()]);
            for (const x of [r.left + 9, r.left + r.width / 2, r.right - 9])
                for (const y of [r.top + 9, r.top + r.height / 2, r.bottom - 9])
                    if (!b.contains(document.elementFromPoint(x,y))) issues.push([act, x, y]);
        }
        return issues;
    }""")
    assert not issues, (game.url, game.evaluate('[innerWidth, innerHeight]'), issues)


def check_landscape(browser, locale, frame):
    page = browser.new_page(viewport={'width': 1100, 'height': 700} if frame else
                            {'width': 568, 'height': 320}, locale=locale, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    if frame:
        game = embedded(page)
    else:
        page.goto(URL)
        game = page.main_frame
    expect(game.locator('[data-act=full]')).to_have_count(0 if frame else 1)
    game.evaluate('document.fonts.ready')
    assert game.locator('#welcome-profile button').evaluate(
        'b => b.getBoundingClientRect().bottom <= visualViewport.height')
    game.locator('#welcome-name').fill('W' * 24)
    game.locator('#welcome-profile button').tap()
    expect(game.locator('[data-act=quick]')).to_have_text('Play' if locale == 'en' else 'Rennen fahren')
    check_start(game)
    game.evaluate('document.fonts.ready')
    # Repeat after late text, driver choice and larger menu type.
    for _ in range(5):
        game.locator('[data-act=next]').tap()
    expect(game.locator('.hero h2')).to_have_text('MIDNIGHT EXPRESS')
    game.add_style_tag(content='html { font-size: 125% } .hero h2 { font-size: 8vw }')
    for width, height in LANDSCAPES:
        size_game(page, game, width, height)
        check_start(game)
    size_game(page, game, 320, 568)
    game.locator('[data-act=dismiss-turn]').tap()
    expect(game.locator('.turn-hint')).to_have_count(0)
    assert not errors, errors
    page.close()
    print('PASS: landscape actions,', locale, 'portal' if frame else 'standalone', flush=True)


def check_widths(page, view):
    page.evaluate('document.fonts.ready')
    for width, height in SIZES:
        page.set_viewport_size({'width': width, 'height': height})
        problems = page.evaluate("""() => {
            const root = document.querySelector('#dialog[open]') || document.documentElement;
            const errors = [];
            if (root.scrollWidth > root.clientWidth + 1) errors.push('horizontal scroll');
            const submit = root.querySelector('#welcome-profile button');
            if (submit && submit.getBoundingClientRect().bottom > innerHeight)
                errors.push('start button below viewport');
            const controls = [...root.querySelectorAll('button, h1, h2, .mode-title, .hero-stats')]
                .filter(el => el.getClientRects().length);
            for (const el of controls) {
                const box = el.getBoundingClientRect();
                if (box.left < -1 || box.right > innerWidth + 1)
                    errors.push('clipped ' + (el.dataset.act || el.textContent));
            }
            const buttons = controls.filter(el => el.closest('.mast, .hero'));
            buttons.forEach((el, i) => {
                const a = el.getBoundingClientRect();
                for (const other of buttons.slice(i + 1)) {
                    const b = other.getBoundingClientRect();
                    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
                        errors.push('overlap ' + el.textContent + ' / ' + other.textContent);
                }
            });
            const rows = new Map();
            for (const card of root.querySelectorAll('.mode-card')) {
                const top = card.getBoundingClientRect().top;
                const title = card.querySelector('.mode-title').getBoundingClientRect().top;
                if (rows.has(top) && rows.get(top) !== title) errors.push('misaligned mode titles');
                rows.set(top, title);
            }
            return errors;
        }""")
        assert not problems, (view, width, height, problems)


def run(browser):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    name = page.locator('#welcome-name')
    expect(name).to_be_visible()
    check_widths(page, 'welcome')
    name.fill('   ')
    name.press('Enter')
    expect(name).to_be_visible()
    name.fill('W' * 24)
    name.press('Enter')
    expect(page.locator('.avatar')).to_contain_text('W' * 24)
    check_widths(page, 'hub')
    next_course = page.locator('[data-act=next]')
    next_course.focus()
    for _ in range(5):
        page.keyboard.press('Enter')
        expect(next_course).to_be_focused()
    expect(page.locator('.hero h2')).to_have_text('MIDNIGHT EXPRESS')
    check_widths(page, 'long course name')

    for action in ['mode-single', 'mode-online', 'mode-editor', 'settings', 'profile']:
        page.locator(f'[data-act={action}]').tap()
        expect(page.locator('#dialog')).to_be_visible()
        if action == 'settings':
            volume = page.locator('[data-pref=volume]')
            volume.press('End')
            expect(volume.locator('..').locator('[data-percent]')).to_have_text('100 %')
        if action == 'mode-online':
            page.locator('[data-act=join]').tap()
            expect(page.locator('#code')).to_be_focused()
            expect(page.locator('#netmsg')).to_contain_text('Raumcode')
        check_widths(page, action)
        page.keyboard.press('Escape')

    page.locator('[data-act=library]').tap()
    expect(page.locator('[data-act=tracks]')).to_have_attribute('aria-current', 'page')
    check_widths(page, 'library')
    page.locator('[data-series-grid] [data-track]').first.tap()
    expect(page.locator('#dialog')).to_have_accessible_name('Skyport Rush')
    check_widths(page, 'briefing')
    page.locator('[data-act=course-ranking]').tap()
    expect(page.locator('#board-results')).to_have_attribute('aria-busy', 'false')
    check_widths(page, 'leaderboard')
    assert not errors, errors
    print('PASS: first visit, keyboard course selection and responsive Race Hub menus')


if __name__ == '__main__':
    with sync_playwright() as api:
        chromium = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'))
        try:
            for locale in ['de', 'en']:
                for frame in [False, True]:
                    check_landscape(chromium, locale, frame)
            run(chromium)
        finally:
            chromium.close()
