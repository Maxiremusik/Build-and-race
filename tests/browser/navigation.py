"""Check the player-facing navigation on phones and tablets against a disposable BR_URL."""
import json
import os
import shutil

from playwright.sync_api import expect, sync_playwright

from leaderboard import COURSE
from mobile_landscape import controls
from profiles import returning_driver
from ui_wait import wait_until

URL = os.getenv('BR_URL', 'http://127.0.0.1:3000')


def act(page, name):
    page.locator(f'[data-act="{name}"]').click()


def fits(page):
    page.evaluate('document.fonts.ready')
    overflow = page.evaluate("""() => [
      document.documentElement, ...document.querySelectorAll('dialog[open], .dlg-body, .mast, .library-scopes')
    ].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [el.className, el.scrollWidth, el.clientWidth])""")
    assert not overflow, overflow


def hub(page):
    expect(page.locator('.turn-hint')).to_contain_text('Dreh dein Handy quer')
    act(page, 'dismiss-turn')
    next_button = page.locator('[data-act=next]')
    next_button.press('End')
    last = page.locator('.hero h2').inner_text()
    next_button.press('ArrowRight')
    assert page.locator('.hero h2').inner_text() != last
    next_button.press('ArrowLeft')
    expect(next_button).to_be_focused()
    expect(page.locator('.hero h2')).to_have_text(last)
    act(page, 'mode-single')
    assert page.locator('#dialog [data-course] option:checked').inner_text().upper().startswith(last)
    page.keyboard.press('Escape')
    act(page, 'start')
    assert last in page.locator('.room-preview').inner_text().upper()
    act(page, 'find-room')
    code = page.locator('#code')
    expect(code).to_be_focused()
    code.fill('abc')
    code.press('Enter')
    expect(code).to_have_attribute('aria-invalid', 'true')
    expect(page.locator('#netmsg')).to_contain_text('sechsstelligen')
    code.fill('ABC123')
    expect(code).not_to_have_attribute('aria-invalid', 'true')
    fits(page)
    page.keyboard.press('Escape')
    act(page, 'full')
    expect(page.locator('.navs')).to_be_visible()
    act(page, 'tracks')
    expect(page.locator('#notice')).to_be_empty()
    page.keyboard.press('Escape')
    expect(page.locator('.library-tools')).to_be_visible()
    assert not page.evaluate("document.body.classList.contains('focus-view')")
    page.keyboard.press('Escape')
    expect(page.locator('.hero')).to_be_visible()
    expect(page.locator('.turn-hint')).to_have_count(0)
    print('PASS course choice, room code feedback, fullscreen fallback, Escape and hidden hint')


def library(page):
    def tracks(route):
        more = route.request.url.endswith('offset=0')
        course = dict(id=1 if more else 2, name='Tunnel' if more else 'Sandberg', theme='canyon',
                      author='Toni' if more else 'Astrid', likes=8, dislikes=0)
        route.fulfill(json=dict(tracks=[course], nextOffset=1 if more else None))

    page.route('**/api/community/tracks?offset=*', tracks)
    act(page, 'mode-time')
    search = page.locator('.track-search input')
    page.locator('[data-scope=community]').click()
    search.fill('astrid')
    page.locator('[data-community-pages] button').click()
    expect(page.locator('[data-track]:visible')).to_contain_text('Sandberg')
    search.fill('no such track')
    expect(page.locator('.library-empty')).to_be_visible()
    expect(page.locator('[data-section=community]')).to_be_hidden()
    page.locator('[data-scope=series]').click()
    search.fill('KUSTE sky')
    expect(page.locator('[data-track]:visible')).to_have_count(1)
    expect(page.locator('[data-track]:visible')).to_contain_text('Skyport Rush')
    search.fill('no such track')
    act(page, 'reset-filter')
    expect(search).to_be_focused()
    expect(page.locator('[data-scope=all]')).to_have_attribute('aria-pressed', 'true')
    draft = dict(COURSE, name='Öl & Sand', tiles=[])
    page.locator('#file').set_input_files(dict(
        name='draft.json', mimeType='application/json', buffer=json.dumps(draft).encode()))
    expect(page.locator('[data-scope=own]')).to_have_attribute('aria-pressed', 'true')
    search.fill('ol Sand')
    card = page.locator('[data-track]:visible')
    expect(card).to_contain_text('Im Bau')
    card.click()
    expect(page.locator('[data-act=drive], [data-act=timetrial], [data-act=publish]')).to_have_count(0)
    expect(page.locator('[data-act=edit]')).to_be_visible()
    fits(page)
    page.keyboard.press('Escape')
    expect(card).to_be_focused()
    act(page, 'settings')
    page.locator('[data-pref=language]').select_option('en')
    act(page, 'saveprefs')
    expect(page.locator('html')).to_have_attribute('lang', 'en')
    expect(search).to_have_value('ol Sand')
    expect(page.locator('[data-scope=own]')).to_have_attribute('aria-pressed', 'true')
    expect(card).to_contain_text('Öl & Sand')
    fits(page)
    print('PASS paginated search, filters, import, incomplete course, dialog focus and language switch')


def settings(page):
    page.set_viewport_size({'width': 568, 'height': 320})
    act(page, 'settings')
    page.locator('[aria-controls=pref-drive]').click()
    page.locator('[data-pref=driveHints]').uncheck()
    page.locator('.driving-help summary').click()
    help_keys = page.locator('[data-drive-keys]')
    expect(help_keys).to_contain_text('Hold W to accelerate.')
    expect(page.locator('[data-drive-reset]')).to_contain_text('Use R or ↺')
    fits(page)
    page.locator('[aria-controls=pref-keys]').click()
    gas = page.locator('[data-bind=gas]')
    brake = page.locator('[data-bind=brake]')
    gas.press('s')
    expect(gas).to_have_value('S / ↑')
    expect(brake).to_have_value('W / ↓')
    expect(help_keys).to_contain_text('Hold S to accelerate.')
    expect(help_keys).to_contain_text('Press W to brake.')
    expect(page.locator('#notice')).to_be_empty()
    expect(page.locator('.dlg-feedback')).not_to_be_empty()
    gas.press('Tab')
    expect(brake).to_be_focused()
    brake.press('Shift+Tab')
    expect(gas).to_be_focused()
    expect(brake).to_have_value('W / ↓')
    fits(page)
    act(page, 'saveprefs')
    act(page, 'settings')
    expect(page.locator('[data-pref=driveHints]')).not_to_be_checked()
    expect(gas).to_have_value('S / ↑')
    page.locator('[data-pref=driveHints]').check()
    page.locator('[data-pref=controlSize]').press('End')
    expect(page.locator('[data-pref=controlSize]')).to_have_value('1.5')
    act(page, 'reset-keys')
    expect(gas).to_have_value('W / ↑')
    expect(brake).to_have_value('S / ↓')
    act(page, 'saveprefs')
    expect(page.locator('#notice')).to_be_empty()
    print('PASS settings shortcuts, hint preference, binding swap, Tab and defaults')


def editor(page):
    act(page, 'hub')
    act(page, 'quick-build')
    act(page, 'empty')
    page.locator('.ed-dialog').wait_for()
    # Behind the loading screen Escape opens the menu instead of closing the dialog.
    page.locator('.boot').wait_for(state='detached')
    page.keyboard.press('Escape')
    page.locator('[data-tool=proceed]').click()
    expect(page.locator('.ed-message')).to_have_text('Place a start, at least one checkpoint and a finish.')
    expect(page.locator('.br-toast')).to_be_empty()
    files = page.locator('[data-tool=file]')
    files.click()
    expect(page.locator('.ed-message')).to_be_empty()
    expect(page.locator('.ed-dialog')).to_be_visible()
    assert files.evaluate("el => !!el.closest('[inert]')")
    page.keyboard.press('Escape')
    expect(files).to_be_focused()
    expect(page.locator('.br-overlay')).to_have_count(0)
    page.locator('[data-tool=exit]').click()
    page.locator('.br-leave').click()
    print('PASS single editor message, isolated dialog and focus restoration')


def garage_and_race(page):
    page.set_viewport_size({'width': 320, 'height': 568})
    track = page.locator('.hero h2').inner_text()
    act(page, 'garage')
    act(page, 'paint-2')
    expect(page.locator('#garage-paint span')).to_have_text('Mint')
    assert track in page.locator('[data-act=garage-drive]').inner_text().upper()
    fits(page)
    act(page, 'garage-drive')
    expect(page.locator('.br-grid-intro strong')).to_have_text(track, ignore_case=True, timeout=30000)
    guide = page.locator('.br-guide')
    expect(guide).to_have_text('Hold GAS to accelerate. Drag the pad on the left to steer.', timeout=30000)
    assert guide.evaluate('el => parseFloat(getComputedStyle(el).fontSize) >= 16')
    controls(page, '.br-guide, .br-countdown:not([hidden]), .br-grid-intro, .br-race-tools button:not([hidden]), '
                   '.br-stick, .br-pedals button')
    page.locator('.br-gauge').wait_for()
    expect(guide).to_be_hidden(timeout=12000)
    for w, h in [(320, 568), (390, 844), (480, 320), (568, 320), (571, 780),
                 (741, 580), (834, 1100), (900, 640), (901, 640)]:
        page.set_viewport_size({'width': w, 'height': h})
        wait_until(page, 'innerWidth === document.querySelector(".br-play").clientWidth')
        controls(page, '.br-dash, .br-gauge, .br-route, .br-race-tools button:not([hidden]), '
                       '.br-stick, .br-pedals button')
        reset = page.locator('.br-reset').bounding_box()
        assert reset and min(reset['width'], reset['height']) >= 48, (w, h, reset)
    page.keyboard.press('Escape')
    expect(page.locator('.br-pause .br-primary')).to_be_focused()
    expect(page.locator('.br-guide')).to_be_hidden()
    expect(page.locator('.br-toast')).to_be_empty()
    page.locator('.br-pause .br-primary').click()
    expect(guide).to_be_hidden()
    page.keyboard.press('Escape')
    expect(page.locator('.br-pause .br-primary')).to_be_focused()
    print('PASS garage quick start, portrait and landscape HUD, pause focus')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
                                     args=['--enable-unsafe-swiftshader'])
        page = browser.new_page(locale='de-DE', viewport={'width': 320, 'height': 568},
                                has_touch=True, is_mobile=True, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda msg: errors.append(msg.text) if 'Missing translation' in msg.text else None)
        returning_driver(page)
        page.add_init_script("Object.defineProperty(document, 'fullscreenEnabled', { value: false })")
        page.goto(URL)
        hub(page)
        library(page)
        settings(page)
        editor(page)
        garage_and_race(page)
        assert not errors, errors
        browser.close()
