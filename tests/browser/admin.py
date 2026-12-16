"""Exercise the shipped, standalone portal with two simultaneous operators."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from ui_wait import wait_until


@contextmanager
def server():
    with TemporaryDirectory() as directory:
        keys = [secrets.token_hex(32) for _ in range(3)]
        env = dict(os.environ, MODERATION_TOKEN=keys[0], ADMIN_MODERATOR_KEY=keys[1],
                   ADMIN_ERASURE_KEY=keys[2])
        with subprocess.Popen(['node', 'tests/browser/admin-server.mjs', directory],
                              cwd=Path(__file__).resolve().parents[2], env=env,
                              stdout=subprocess.PIPE, text=True) as process:
            try:
                info = json.loads(process.stdout.readline())
                yield f"http://127.0.0.1:{info['port']}", info['ruleset'], keys[1:]
            finally:
                process.terminate()
                process.wait(timeout=10)


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def row(page, text):
    return page.locator('button.row').filter(has_text=text).first


def decide(page, action):
    button(page, action).first.click()
    expect(page.locator('#cancel')).to_be_focused()
    page.locator('#confirm').click()
    expect(page.locator('#notice')).to_contain_text('bestätigt')


def fits(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def run(browser, base, ruleset, keys):
    errors = []
    mod = browser.new_page(viewport={'width': 360, 'height': 760})
    elevated = browser.new_page()
    for page, key in zip([mod, elevated], keys):
        page.on('pageerror', lambda e: errors.append(e))
        page.set_default_timeout(6000)
        page.goto(base + '/admin')
        expect(page.locator('#key')).to_be_visible()
        fits(page)
        page.locator('#key').fill(key)
        page.keyboard.press('Enter')
        expect(page.locator('.stats')).to_be_visible()
        fits(page)
        assert not page.evaluate('localStorage.length || sessionStorage.length')
        assert not page.evaluate('document.cookie')
    expect(mod.locator('.stats button')).to_have_count(3)
    expect(elevated.locator('.stats button')).to_have_count(4)
    elevated.locator('.stats button').filter(has_text='Löschanträge').click()
    expect(elevated.locator('button.row')).to_have_count(50)
    button(elevated, 'Weitere').click()
    expect(elevated.locator('button.row')).to_have_count(2)
    elevated.locator('button.row').last.click()
    expect(elevated.locator('#page')).to_contain_text('Vorgangsnummer')
    erase = 'Gastprofil endgültig löschen'
    button(elevated, erase).click()
    expect(elevated.locator('#cancel')).to_be_focused()
    expect(elevated.locator('#confirm')).to_be_disabled()
    elevated.keyboard.press('Escape')
    expect(elevated.locator('#notice')).to_contain_text('Abgebrochen')
    expect(elevated.locator('dialog')).not_to_be_visible()
    decide(elevated, 'Zurückgezogenen Antrag schließen')
    assert elevated.request.get(base + '/api/community/tracks/1').ok

    for page in [mod, elevated]:
        button(page, 'Posteingang').click()
        page.get_by_label('Fallart').select_option('layout')
        button(page, 'Filtern').click()
        expect(page.locator('button.row')).to_have_count(1)
        fits(page)
        row(page, 'Streckenlayout').click()
        expect(page.locator('canvas')).to_be_visible()
        expect(page.locator('#page')).to_contain_text('2 Ersteller')
        fits(page)
    button(mod, 'Ausblenden').press('Enter')
    expect(mod.locator('#cancel')).to_be_focused()
    assert mod.locator('#cancel').evaluate("b => getComputedStyle(b).outlineStyle !== 'none'")
    decide(elevated, 'Ausblenden')
    mod.locator('#confirm').click()
    expect(mod.locator('#notice')).to_contain_text('geändert')
    expect(button(mod, 'Freigeben')).to_be_visible()
    assert mod.request.get(base + '/api/community/tracks/1').status == 404
    button(mod, 'Sperren').click()
    mod.locator('button.row').first.click()
    decide(mod, 'Freigeben')
    assert mod.request.get(base + '/api/community/tracks/1').ok

    button(mod, 'Posteingang').click()
    row(mod, 'Streckentitel').click()
    decide(mod, 'Titel neutralisieren')
    row(mod, 'Fahrer oder Autor').click()
    decide(mod, 'Meldung verwerfen')
    row(mod, 'AutoMod').click()
    expect(mod.locator('#page')).to_contain_text('Feld „Titel“')
    decide(mod, 'Mit neutralem Titel freigeben')
    expect(mod.locator('#page')).to_contain_text('Keine Einträge')
    button(mod, 'Fahrer').click()
    mod.get_by_label('Suchen').fill('Testpilot')
    button(mod, 'Filtern').click()
    expect(mod.locator('button.row')).to_have_count(2)
    mod.locator('button.row').first.click()
    button(mod, 'Fahrerfall öffnen oder anlegen').click()
    decide(mod, 'Meldung verwerfen')
    button(mod, 'Strecken').click()
    row(mod, '#1 · Community Track').click()
    button(mod, 'Bewertungen anzeigen').click()
    row(mod, 'Positiv').click()
    decide(mod, 'Bewertung entfernen')
    expect(mod.locator('#page')).to_contain_text('Keine Einträge')
    button(mod, 'Replays').click()
    row(mod, 'Testpilot').click()
    expect(mod.get_by_role('slider')).to_be_visible()
    mod.get_by_role('slider').press('End')
    fits(mod)
    decide(mod, 'Ausblenden')
    button(mod, 'Ranglisten').click()
    row(mod, 'Ausgeblendet').click()
    decide(mod, 'Freigeben')

    game = browser.new_page()
    game.goto(base + '/health')
    code = game.evaluate("""ruleset => new Promise(resolve => {
      const ws = window.game = new WebSocket('ws://' + location.host + '/ws');
      ws.onopen = () => ws.send(JSON.stringify({type:'join', name:'Testgast', ruleset, listed:true, publication:1}));
      ws.onmessage = e => { const msg = JSON.parse(e.data); if (msg.type === 'joined') resolve(msg.code); };
    })""", ruleset)
    button(mod, 'Räume').click()
    row(mod, code).click()
    expect(mod.locator('#page')).to_contain_text('Testgast')
    decide(mod, 'Raum schließen')
    wait_until(game, 'window.game.readyState === 3')

    # Lose a response after the server commits. The portal must only re-read.
    button(elevated, 'Posteingang').click()
    row(elevated, 'Löschantrag').click()
    sent = []

    def lose_response(route):
        if route.request.post_data_json['op'] == 'act':
            sent.append(True)
            route.fetch()
            route.abort()
        else:
            route.continue_()

    elevated.route('**/api/community/moderation', lose_response)
    button(elevated, erase).click()
    elevated.get_by_role('checkbox').check()
    elevated.locator('#confirm').dblclick()
    expect(elevated.locator('#notice')).to_contain_text('Keine Bestätigung')
    expect(elevated.locator('button.row').first).to_be_visible()
    assert len(sent) == 1
    button(mod, 'Abmelden').click()
    expect(mod.locator('#key')).to_be_visible()
    mod.reload()
    expect(mod.locator('#key')).to_be_visible()
    assert not errors
    print('PASS admin roles, paging, keyboard, mobile, conflicts, direct actions, live room and lost response')


if __name__ == '__main__':
    with server() as args, sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'))
        try:
            run(browser, *args)
        finally:
            browser.close()
