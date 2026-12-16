"""Run against a server started with tests/support/impressum.json as IMPRESSUM_JSON."""
import json
import os
import shutil
from pathlib import Path

from profiles import start_private
from playwright.sync_api import expect, sync_playwright
from crazygames_fixture import mock_sdk

origin = os.getenv('BR_URL', 'http://127.0.0.1:3000').rstrip('/')
sample = json.loads((Path(__file__).parents[1] / 'support/impressum.json').read_text())
size = {'width': 640, 'height': 320}


def check_text(root):
    expect(root.get_by_text(sample['contact'], exact=True)).to_be_in_viewport(ratio=1)
    expect(root.get_by_text(sample['provider'], exact=True)).to_be_visible()
    assert root.evaluate('el => el.scrollWidth <= el.clientWidth')
    assert root.locator('p').evaluate_all(
        'ps => ps.every(p => parseFloat(getComputedStyle(p).fontSize) >= 16 && p.scrollWidth <= p.clientWidth)')


def check_direct(browser):
    page = browser.new_page(viewport=size, java_script_enabled=False)
    assert page.goto(origin + '/impressum').status == 200
    expect(page.get_by_role('heading', name='Impressum')).to_be_visible()
    check_text(page.locator('html'))
    page.keyboard.press('End')
    expect(page.get_by_text(sample['editorial'])).to_be_in_viewport()
    page.keyboard.press('Tab')
    expect(page.get_by_role('link', name='Zum Race Hub')).to_be_focused()
    page.keyboard.press('Enter')
    expect(page).to_have_url(origin + '/')
    expect(page.locator('.imprint-entry')).to_have_attribute('href', '/impressum')
    page.close()


def check_game(browser, embedded):
    page = browser.new_page(locale='de-DE', viewport=size)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    if embedded:
        mock_sdk(page)
        host = origin + '/test-portal'
        page.route(host, lambda route: route.fulfill(content_type='text/html',
            body=f'<body style="margin:0"><iframe style="border:0" width="640" height="320" src="{origin}/crazygames/"></iframe>'))
        page.goto(host)
        game = page.frame_locator('iframe')
    else:
        page.goto(origin)
        game = page
    start_private(game)
    game.locator('[data-skip]').press('Enter')
    name = game.locator('#welcome-name')
    if embedded:
        expect(name).to_have_value('Gastfahrer')
        game.locator('.skip-drive').press('Enter')
        game.locator('[data-act=quick]').focus()
        expect(name).to_have_count(0)
    else:
        expect(name).to_be_enabled()
        name.focus()
        page.keyboard.type('Testfahrt')
    entry = game.locator('.imprint-entry')

    def open_entry():
        for _ in range(50):
            if entry.evaluate('el => el === document.activeElement'):
                break
            page.keyboard.press('Tab')
        expect(entry).to_be_focused()
        if embedded:
            page.keyboard.press('Enter')
            dialog = game.get_by_role('dialog', name='Impressum und Kontakt')
            expect(dialog.locator('a, iframe')).to_have_count(0)
            check_text(dialog)
            page.keyboard.press('End')
            expect(dialog.get_by_text(sample['editorial'])).to_be_in_viewport()
            expect(dialog.locator('[data-act=close]')).to_be_in_viewport()
            page.keyboard.press('Escape')
            expect(dialog).to_be_hidden()
            expect(page).to_have_url(host)
            assert page.frames[1].url == origin + '/crazygames/'
        else:
            expect(entry).to_have_attribute('href', '/impressum')
            with page.expect_popup() as popup:
                page.keyboard.press('Enter')
            expect(popup.value).to_have_url(origin + '/impressum')
            check_text(popup.value.locator('html'))
            popup.value.close()
        expect(entry).to_be_focused()
        assert len(page.context.pages) == 1

    open_entry()
    if not embedded:
        expect(name).to_have_value('Testfahrt')
        game.locator('.skip-drive').press('Enter')
    game.locator('[data-act=next]').press('Enter')
    course = game.locator('.hero h2').inner_text()
    open_entry()
    expect(game.locator('.hero h2')).to_have_text(course)
    if embedded:
        page.route(origin + '/api/impressum', lambda route: route.abort(), times=1)
        page.keyboard.press('Enter')
        retry = game.get_by_role('button', name='Erneut versuchen')
        expect(retry).to_be_visible()
        page.keyboard.press('Tab')
        expect(retry).to_be_focused()
        page.keyboard.press('Enter')
        expect(game.get_by_text(sample['contact'])).to_be_visible()
        page.keyboard.press('Enter')
        expect(entry).to_be_focused()

        # A fresh hub after sign-in must still open the in-game dialog.
        game.locator('html').evaluate("() => hostUser({userId:'pilot', username:'Pilot'})")
        game.locator('[data-act=quick]').focus()
        expect(name).to_have_count(0)
        open_entry()
        expect(game.locator('.avatar')).to_contain_text('Gastfahrer')
    assert not errors, errors
    page.close()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
                                  args=['--disable-webgl'])
    try:
        check_direct(browser)
        check_game(browser, False)
        check_game(browser, True)
        print('PASS: direct imprint, keyboard navigation, web and iframe state at 640 × 320')
    finally:
        browser.close()
