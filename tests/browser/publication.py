"""Play a private web race and exercise consent across restores and SDK profiles.

BR_URL must point to a disposable local production server. All SDK events are simulated.
"""
import os
import shutil

from profiles import start_private
from playwright.sync_api import expect, sync_playwright
from community import act
from crazygames_fixture import mock_sdk
from leaderboard import import_course, welcome

URL = os.getenv('BR_URL', 'http://127.0.0.1:3000').rstrip('/')
RESUME = 'buildrace.single.race.v2'
BOARD = URL + '/api/leaderboard'
RESERVE = URL + '/api/community/guest'


def decide(page, value):
    page.locator(f'[data-decision={value}]').click()
    expect(page.locator('.decision')).to_have_count(0)


def resume(page):
    act(page, 'mode-single')
    act(page, 'resume')
    page.locator('.br-placement').wait_for(timeout=60000)


def automatic_run(browser):
    page = browser.new_page(locale='de-DE', viewport={'width': 640, 'height': 360})
    page.set_default_timeout(60000)
    writes = []
    page.on('request', lambda req: writes.append(req.url) if req.method == 'POST' else None)
    page.goto(URL)
    popup = page.locator('.storage-popup')
    popup.get_by_role('button', name='Alle akzeptieren', exact=True).click()
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.autoShare')") is None
    popup.get_by_role('button', name='Automatisch teilen', exact=True).click()
    expect(page.locator('#welcome-description')).to_contain_text('automatisch geteilt')
    welcome(page, 'Auto Pilot')
    import_course(page)
    act(page, 'drive')
    page.locator('.br-gauge').wait_for()
    page.keyboard.down('w')
    expect(page.locator('.br-placement')).to_contain_text('Dein Streckenrang', timeout=90000)
    page.keyboard.up('w')
    assert writes == [RESERVE, BOARD]
    assert page.evaluate("localStorage.getItem('buildrace.publication.v1')") is None
    page.reload()
    resume(page)
    expect(page.locator('.br-placement')).to_contain_text('Dein Streckenrang')
    assert writes == [RESERVE, BOARD]
    page.close()
    print('PASS automatic solo sharing with no duplicate upload on resume')


def run(browser):
    page = browser.new_page(locale='de-DE', viewport={'width': 640, 'height': 360})
    page.set_default_timeout(60000)
    mock_sdk(page)
    errors, writes, sockets = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('websocket', lambda socket: sockets.append(socket.url))
    page.on('request', lambda req: writes.append(req.url) if req.method == 'POST' else None)
    page.add_init_script("""localStorage.setItem('buildrace.settings',
        JSON.stringify({volume:0,quality:'low',reducedMotion:true}))""")
    page.goto(URL)
    welcome(page, 'Pilot A')
    import_course(page)
    act(page, 'drive')
    page.locator('.br-gauge').wait_for()
    page.keyboard.down('w')
    share = page.locator('.br-share-run')
    share.wait_for(timeout=90000)
    page.keyboard.up('w')
    assert not writes and not sockets
    share.click()
    expect(page.locator('.decision')).to_contain_text('Sektoren')
    decide(page, 'deny')
    expect(share).to_be_visible()
    assert not writes and not page.evaluate("localStorage.getItem('br.guest')")

    # Cross entry points. A declined restore and a cancelled retry both stay local.
    page.goto(URL + '/crazygames')
    start_private(page)
    resume(page)
    share.click()
    decide(page, 'cancel')
    assert not writes
    page.route(BOARD, lambda route: route.abort())
    share.click()
    decide(page, 'allow')
    expect(page.locator('.br-placement')).to_contain_text('Streckenrang offen')
    page.unroute(BOARD)
    assert writes == [RESERVE, BOARD]
    page.reload()
    act(page, 'profile')
    expect(page.locator('[data-choice]')).to_contain_text('Freigegeben')
    act(page, 'publication')
    decide(page, 'deny')
    act(page, 'close')
    act(page, 'mode-online')
    act(page, 'create')
    expect(page.locator('#netmsg')).to_contain_text('Freigabe ändern')
    expect(page.locator('.decision')).to_have_count(0)
    assert not sockets
    act(page, 'close')
    resume(page)
    assert writes == [RESERVE, BOARD]
    share.click()

    # Switching with a prompt open must close it. Even a copied resume cannot
    # inherit another account's guest credentials or its permission to share.
    page.evaluate("""key => {
        localStorage.setItem('br.cg.b:' + key, localStorage.getItem(key));
        hostUser({userId:'b', username:'Pilot B'});
    }""", RESUME)
    expect(page.locator('.decision')).to_have_count(0)
    act(page, 'profile')
    expect(page.locator('[data-choice]')).to_contain_text('Noch keine Freigabe')
    act(page, 'publication')
    decide(page, 'allow')
    act(page, 'close')
    resume(page)
    expect(share).to_have_count(0)
    expect(page.locator('.br-placement')).to_contain_text('früheren Sitzung')
    page.evaluate('hostUser(null)')
    act(page, 'profile')
    expect(page.locator('[data-choice]')).to_have_text('Privat')
    act(page, 'close')
    resume(page)
    assert writes == [RESERVE, BOARD]
    share.click()
    with page.expect_response(lambda r: r.url == BOARD) as result:
        decide(page, 'allow')
    assert result.value.ok and result.value.json()['personal']['name'] == 'Pilot A'
    assert writes == [RESERVE, BOARD, BOARD]
    expect(page.locator('.br-placement')).to_contain_text('Dein Streckenrang')
    page.reload()
    act(page, 'profile')
    act(page, 'publication')
    decide(page, 'deny')
    act(page, 'erasure')
    decide(page, 'erase')
    expect(page.locator('[data-act=erasure]')).to_have_text('Löschung beantragt')
    assert writes[-1] == URL + '/api/community/erasure'
    assert not errors, errors
    page.close()
    print('PASS web solo, decline, restore, interrupted upload, revoke, profile switch, share, erasure request')


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        try:
            automatic_run(browser)
            run(browser)
        finally:
            browser.close()
