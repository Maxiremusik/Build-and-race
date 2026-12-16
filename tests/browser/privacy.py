"""Exercise public notices and a complete guest request on a disposable packaged server."""
import json
import os
import secrets
import shutil
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

from crazygames_fixture import mock_sdk
from leaderboard import import_course, welcome
from storage_access import ROOT, action, rows, server

SAMPLE = (ROOT / 'tests/support/impressum.json').read_text()
NOTICE = (ROOT / 'build/server/datenschutz.public.json').read_text()
CONTACT = json.loads(SAMPLE)['contact']


def check_direct(browser, origin):
    page = browser.new_page(viewport={'width': 320, 'height': 568}, java_script_enabled=False)
    assert page.goto(origin + '/datenschutz').status == 200
    expect(page.get_by_role('heading', name='Datenschutz')).to_be_visible()
    expect(page.locator('.draft')).to_have_count(0)
    expect(page.get_by_text('Offene Angaben', exact=True)).to_have_count(0)
    expect(page.locator('script, canvas, iframe')).to_have_count(0)
    expect(page.get_by_text(CONTACT, exact=False)).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.keyboard.press('Tab')
    expect(page.get_by_role('link', name='English')).to_be_focused()
    page.keyboard.press('Enter')
    expect(page.get_by_role('heading', name='Privacy')).to_be_visible()
    expect(page.locator('.draft')).to_have_count(0)
    expect(page.get_by_text('Pending information', exact=True)).to_have_count(0)
    page.get_by_role('link', name='Go to Race Hub').focus()
    page.keyboard.press('Tab')
    summary = page.locator('summary').first
    expect(summary).to_be_focused()
    page.keyboard.press('Space')
    expect(page.get_by_text(CONTACT, exact=False)).to_be_hidden()
    page.keyboard.press('Tab')
    expect(page.locator('summary', has_text='Children and teens')).to_be_focused()
    page.keyboard.press('Enter')
    expect(page.get_by_text('COPPA', exact=False)).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.keyboard.press('Shift+Tab')
    page.keyboard.press('Shift+Tab')
    page.keyboard.press('Enter')
    expect(page).to_have_url(origin + '/')
    page.close()


def check_web(browser, origin):
    page = browser.new_page(locale='en-US', viewport={'width': 568, 'height': 320})
    page.goto(origin)
    welcome(page, 'Pilot A')
    expect(page.locator('.footer-line .privacy-entry')).to_have_attribute('href', '/datenschutz?lang=en')
    action(page, 'settings')
    entry = page.locator('#dialog .privacy-entry')
    page.locator('[data-pref=quality]').select_option('low')
    with page.expect_popup() as popup:
        entry.press('Enter')
    expect(popup.value).to_have_url(origin + '/datenschutz?lang=en')
    expect(popup.value.get_by_text(CONTACT, exact=False)).to_be_visible()
    popup.value.close()
    expect(entry).to_be_focused()
    expect(page.locator('[data-pref=quality]')).to_have_value('low')
    page.close()


def read_in_game(game, source, retry=False):
    entry = game.locator(source + ' .privacy-entry')
    entry.press('Enter')
    dialog = game.get_by_role('dialog', name='Datenschutz')
    expect(dialog.locator('a, iframe')).to_have_count(0)
    if retry:
        dialog.get_by_role('button', name='Erneut versuchen').press('Enter')
    expect(dialog.get_by_text(CONTACT, exact=False)).to_be_visible()
    expect(dialog.locator('.draft')).to_have_count(0)
    assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth')
    close = dialog.get_by_role('button', name='Schliessen')
    expect(close).to_be_focused()
    close.press('Tab')
    expect(dialog.locator('summary').first).to_be_focused()
    if retry:
        game.page.keyboard.press('Tab')
        expect(dialog.locator('summary', has_text='Kinder und Jugendliche')).to_be_focused()
        game.page.keyboard.press('Space')
        expect(dialog.get_by_text('COPPA', exact=False)).to_be_visible()
        assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth')
    dialog.locator('summary').last.press('End')
    expect(close).to_be_in_viewport()
    if retry:
        close.press('Enter')
    else:
        game.page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    expect(entry).to_be_focused()


def erase(origin, token, receipt):
    # Only this local test operator holds the credential. Never return it to the game.
    def review(suffix='', body=None):
        request = Request(origin + '/api/community/moderation' + suffix,
                          data=json.dumps(body).encode() if body else None,
                          headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
        with urlopen(request, timeout=5) as response:
            return json.load(response)

    case, = review()['reports']
    assert case['kind'] == 'erasure'
    assert review('?id=' + str(case['id']))['receipt'] == receipt
    assert review(body={'id': case['id'], 'action': 'erase'})['ok']


def check_portal(browser, origin, db, token):
    page = browser.new_page(locale='de-DE', viewport={'width': 640, 'height': 320})
    page.set_default_timeout(60000)
    errors, writes = [], []
    page.on('pageerror', lambda _: errors.append('page error'))
    page.on('request', lambda req: writes.append(req.url) if req.method == 'POST' else None)
    mock_sdk(page)
    page.route(origin + '/frame', lambda route: route.fulfill(content_type='text/html', body="""
        <body style="margin:0"><iframe name="race" width="640" height="320" style="border:0"
        sandbox="allow-scripts allow-same-origin" src="/crazygames"></iframe></body>"""))
    page.goto(origin + '/frame')
    game = page.frame(name='race')
    game.locator('.storage-popup [data-reject]').click()
    game.locator('[data-skip]').click()
    game.locator('.skip-drive').click()
    action(game, 'next')
    course = game.locator('.hero h2').inner_text()
    page.route(origin + '/api/datenschutz', lambda route: route.abort(), times=1)
    read_in_game(game, '.footer-line', retry=True)
    expect(game.locator('.hero h2')).to_have_text(course)
    action(game, 'settings')
    game.locator('.storage-options summary').click()
    hints = game.locator('input[name=hints][value=true]')
    hints.check()
    read_in_game(game, '#dialog')
    expect(hints).to_be_checked()
    action(game, 'close')
    action(game, 'mode-online')
    read_in_game(game, '#dialog')
    action(game, 'close')
    import_course(game)
    read_in_game(game, '.track-detail')
    action(game, 'drive')
    game.locator('.br-countdown').wait_for()
    page.keyboard.press('Escape')
    game.get_by_role('button', name='Einstellungen').click()
    read_in_game(game, '#dialog')
    action(game, 'close')
    game.get_by_role('button', name='Weiterspielen').click()
    page.keyboard.down('ArrowUp')
    game.locator('.br-share-run').wait_for(timeout=90000)
    page.keyboard.up('ArrowUp')
    read_in_game(game, '.br-placement')
    game.locator('.br-share-run').click()
    read_in_game(game, '.decision')
    expect(game.locator('[data-decision=allow]')).to_be_enabled()
    assert not writes and not any(rows(db))
    assert len(page.context.pages) == 1 and game.url == origin + '/crazygames'
    with page.expect_response(origin + '/api/leaderboard') as result:
        game.locator('[data-decision=allow]').click()
    assert result.value.ok
    replay = origin + '/api/leaderboard/replay/' + result.value.json()['personal']['replayId']
    game.get_by_role('button', name='Hauptmenü').click()
    action(game, 'profile')
    with page.expect_request(origin + '/api/datenschutz') as request:
        read_in_game(game, '#dialog')
    assert not {'cookie', 'authorization', 'referer'} & request.value.all_headers().keys()
    action(game, 'erasure')
    read_in_game(game, '.decision')
    with page.expect_response(origin + '/api/community/erasure') as result:
        game.locator('[data-decision=erase]').click()
    assert result.value.ok
    expect(game.locator('[data-act=erasure]')).to_have_text('Löschung beantragt')
    receipt = result.value.json()['receipt']
    assert receipt and receipt in game.locator('.publication-controls').inner_text()
    assert writes == [origin + '/api/community/guest', origin + '/api/leaderboard', origin + '/api/community/erasure']
    assert page.request.get(replay).status == 200
    erase(origin, token, receipt)
    assert page.request.get(replay).status == 404 and not any(rows(db))
    assert db.execute("SELECT count(*) FROM decisions WHERE scope='erasure' AND action='erase'").fetchone()[0] == 1
    assert game.evaluate("!!localStorage.getItem('buildrace.records.v1')")
    action(game, 'close')
    action(game, 'quick-build')
    action(game, 'empty')
    game.get_by_role('button', name='Losbauen').click()
    game.locator('[data-tool=file]').click()
    game.locator('.ed-name').fill('Testkurs')
    read_in_game(game, '.ed-dialog')
    expect(game.locator('.ed-name')).to_have_value('Testkurs')
    assert not errors
    page.close()


def check_solo_notice(browser):
    with server('web-only', IMPRESSUM_JSON=SAMPLE, DATENSCHUTZ_JSON=NOTICE) as (origin, db):
        page = browser.new_page(locale='de-DE', viewport={'width': 640, 'height': 320})
        mock_sdk(page)
        game_requests = []
        page.on('request', lambda req: game_requests.append(req.method) if '/api/' in req.url else None)
        page.goto(origin + '/crazygames')
        page.locator('.storage-popup [data-reject]').click()
        page.locator('[data-skip]').click()
        page.locator('.skip-drive').click()
        expect(page.locator('html')).to_have_attribute('data-backend', 'solo')
        with page.expect_request(origin + '/datenschutz.json') as request:
            page.locator('.footer-line .privacy-entry').press('Enter')
        dialog = page.get_by_role('dialog', name='Datenschutz')
        expect(dialog.get_by_text('Im reinen Solo-Modus', exact=False)).to_be_visible()
        expect(dialog.get_by_text(CONTACT, exact=False)).to_be_visible()
        expect(dialog.locator('.draft')).to_have_count(0)
        assert not {'cookie', 'authorization', 'referer'} & request.value.all_headers().keys()
        page.keyboard.press('Escape')
        expect(dialog).to_have_count(0)
        assert not game_requests and not any(rows(db))
        page.close()


if __name__ == '__main__':
    token = secrets.token_hex(32)
    with server(IMPRESSUM_JSON=SAMPLE, DATENSCHUTZ_JSON=NOTICE, MODERATION_TOKEN=token) as (origin, db), \
            sync_playwright() as api:
        chrome = os.getenv('CHROME_BIN') or shutil.which('chromium')
        with api.chromium.launch(executable_path=chrome, args=['--disable-webgl']) as browser:
            check_direct(browser, origin)
            check_web(browser, origin)
            print('PASS direct and web privacy, keyboard, DE/EN, no WebGL')
        with api.chromium.launch(executable_path=chrome, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'
        ]) as browser:
            check_solo_notice(browser)
            print('PASS solo privacy and contact without game API')
            check_portal(browser, origin, db, token)
            print('PASS iframe, resume, publish, request, operator erasure and local record retained')
