"""First-drive acceptance against the shipped server. Run only against a test database."""
import json
import os
import re
import shutil
from profiles import start_private
from playwright.sync_api import expect, sync_playwright
from crazygames_fixture import mock_sdk, SDK_URL
from leaderboard import COURSE
from mobile_landscape import controls
from ui_wait import wait_until

URL = os.getenv('BR_URL', 'http://127.0.0.1:3000').rstrip('/')
PORTAL = URL + '/crazygames'
SAVED = "JSON.parse(localStorage.getItem('buildrace.single.race.v2'))"
TRACK = {**COURSE, 'name': 'Ziel'}
errors = []


def visit(browser, locale, sdk=None, touch=False, path=PORTAL, saved=None):
    page = browser.new_page(locale=locale, viewport={'width': 640, 'height': 320},
                            has_touch=touch, reduced_motion='reduce')
    page.set_default_timeout(60000)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda m: errors.append(m.text) if 'Missing translation' in m.text else None)
    if sdk:
        mock_sdk(page)
        page.add_init_script(f"window.testLocale = '{sdk}'")
    else:
        page.route(SDK_URL, lambda route: route.abort())
    if saved:
        page.add_init_script(f"""if (!sessionStorage.seeded) {{
          sessionStorage.seeded = 'true';
          for (const [key, value] of Object.entries({json.dumps(saved)}))
            localStorage.setItem(key, JSON.stringify(value));
        }}""")
    page.goto(path)
    if 'room=' not in path:
        start_private(page)
    if not saved and path == PORTAL:
        page.locator('[data-skip]').click()
        page.locator('.skip-drive').click()
    return page


def action(page, name):
    page.locator(f'[data-act="{name}"]').click()


def check_recovery(page, de, touch, custom):
    # Start with a real saved race. Only stage the hard-to-drive poses, then
    # use the normal game loop, gate validation, recovery, input and timeout.
    page.reload()
    expect(page.locator('.avatar')).to_be_visible()
    saved = page.evaluate(SAVED)
    assert saved['game']['phase'] == 'race'
    gate = next(t for t in saved['game']['track']['tiles'] if t.get('order') == 1)
    assert gate['rot'] == 0 and gate['h'] == 0

    def resume_at(**pose):
        saved['car'].update(pose)
        page.evaluate("save => localStorage.setItem('buildrace.single.race.v2', JSON.stringify(save))", saved)
        action(page, 'mode-single')
        action(page, 'resume')

    # Beyond the crossing plane without the required forward crossing.
    resume_at(x=gate['x'] * 12, z=gate['z'] * 12 + 5, y=0, yaw=0)
    guide = page.locator('.br-guide')
    expect(guide).to_have_text('Fahr zurück und durchquere Checkpoint 1.' if de else
                               'Go back and drive through checkpoint 1.', timeout=60000)
    checkpoint = page.locator('.br-dash b').nth(1)
    expect(checkpoint).to_have_attribute('data-direction', '↓')
    expect(guide).to_be_hidden(timeout=12000)
    expect(checkpoint).to_have_attribute('data-direction', '↓')
    if touch:
        page.locator('.br-reset').tap()
    else:
        expect(page.locator('.br-reset')).to_have_attribute('title', 'Use P to return to the start.')
        page.keyboard.press('p')
    expect(checkpoint).not_to_have_attribute('data-direction', '↓')
    expect(guide).to_be_hidden()
    page.reload()
    expect(page.locator('.avatar')).to_be_visible()
    saved['game']['deadline'] = saved['clock'] + 5
    resume_at(y=50, grounded=False, airTime=4.99, checkpoint=1)
    expect(page.locator('.br-toast')).to_contain_text('Dein Auto ist wieder auf der Strecke.' if de else
                                                       'Your car is back on track.', timeout=60000)
    expect(guide).to_be_hidden()
    expect(page.locator('.br-dash b').nth(1)).to_have_text(('Ziel' if de else 'Finish') if custom else '2 / 4')
    expect(page.locator('.br-finish-time')).to_have_text('DNF', timeout=45000)
    print('PASS missed gate, automatic recovery, checkpoint kept and DNF', saved['game']['track']['name'])


def check_trial(page, de):
    page.reload()
    action(page, 'tracks')
    page.locator('[data-track]').filter(has_text=TRACK['name']).click()
    action(page, 'timetrial')
    expect(page.locator('.br-dash b').nth(1)).to_have_text('1 / 1', timeout=60000)
    page.keyboard.down('i')
    page.locator('.br-result-dialog').wait_for()
    page.keyboard.up('i')
    expect(page.locator('.br-placement')).to_contain_text('Nicht veröffentlicht' if de else 'Not published')
    expect(page.locator('.br-finish-time')).to_have_text(re.compile(r'0:\d{2}' + (',' if de else r'\.') + r'\d{3}'))
    print('PASS private time trial', 'de' if de else 'en')


def check_first_visit(browser):
    page = visit(browser, 'de-DE', 'en-US', touch=True)
    expect(page.locator('html')).to_have_attribute('lang', 'en')
    expect(page.locator('.avatar')).to_have_text('Guest')
    expect(page.locator('#welcome-name')).to_have_count(0)
    expect(page.locator('.hero h2')).to_have_text('PALM SPRINT')
    expect(page.locator('.hero .race-goal')).to_have_text('Race the clock · 4 Checkpoints')
    expect(page.locator('[data-series-grid] .track-card')).to_have_count(8)
    expect(page.locator('[data-series-grid] .track-card').first).to_contain_text('Skyport Rush')
    action(page, 'mode-single')
    expect(page.locator('[data-course]')).to_have_value('palm-sprint')
    page.locator('[data-rule=format]').select_option('cup')
    expect(page.locator('[data-course]')).to_have_value('skyport-rush')
    action(page, 'close')
    action(page, 'quick')
    expect(page.locator('.br-grid-intro strong')).to_have_text('Palm Sprint', timeout=60000)
    expect(page.locator('.br-grid-intro small')).to_contain_text('4 Checkpoints')
    expect(page.locator('.br-play')).to_have_attribute('data-hint', 'start', timeout=30000)
    expect(page.locator('.br-stick')).to_have_accessible_name('Steering pad')
    assert page.locator('.br-gas').evaluate("el => getComputedStyle(el).outlineStyle === 'solid'")
    page.locator('.br-stick').tap()
    expect(page.locator('.br-guide')).to_be_hidden()
    expect(page.locator('.br-dash b').nth(1)).to_have_text('1 / 4', timeout=60000)
    assert page.evaluate(SAVED)['game']['track']['name'] == 'Palm Sprint'
    expect(page.locator('.br-dash')).not_to_contain_text('POSITION')
    # Staying completely still used to put the same help back on screen after four seconds.
    wait_until(page, """() => parseFloat(document.querySelector('.br-dash b').textContent
        .split(':')[1].replace(',', '.')) >= 5""", timeout=45000)
    expect(page.locator('.br-play')).to_have_attribute('data-hint', '')
    expect(page.locator('.br-guide')).to_be_hidden()
    assert page.evaluate("localStorage.getItem('buildrace.tips.v1')") is None
    page.reload()
    action(page, 'next')
    expect(page.locator('.hero h2')).to_have_text('TIDAL VIADUCT')
    action(page, 'settings')
    page.locator('[data-pref=language]').select_option('de')
    action(page, 'saveprefs')
    expect(page.locator('.avatar')).to_have_text('Gastfahrer')
    page.reload()
    expect(page.locator('html')).to_have_attribute('lang', 'de')
    expect(page.locator('.hero h2')).to_have_text('TIDAL VIADUCT')
    expect(page.locator('[data-act=quick]')).to_have_text('Rennen fahren')
    check_recovery(page, de=True, touch=True, custom=False)
    page.close()
    print('PASS first visit, SDK, touch, idle, cup order, saved choice and language')


def check_solo(browser, locale, touch):
    de = locale == 'de-DE'
    page = visit(browser, locale, touch=touch, saved={
        'buildrace.settings': {'language': 'de' if de else 'en', 'volume': 0, 'quality': 'low', 'controlsLeftHanded': True,
                               'reducedMotion': True, 'bindings': {'gas': 'KeyI', 'brake': 'KeyK',
                               'left': 'KeyJ', 'right': 'KeyL', 'respawn': 'KeyP'}},
        'buildrace.profile': {'name': 'Einstellungen', 'nameConfirmed': True},
        'buildrace.race-series-2': {'mapId': 'custom'},
        'buildrace.selected-course-2': 'test',
        'build-race:track:test': {'id': 'test', 'name': TRACK['name'], 'track': TRACK, 'updated': 1}
    })
    uploads = []
    page.on('request', lambda r: uploads.append(r) if r.url == URL + '/api/leaderboard' else None)
    expect(page.locator('.avatar')).to_have_text('Einstellungen')
    expect(page.locator('.hero h2')).to_have_text('Ziel')
    expect(page.locator('.hero .race-goal')).to_contain_text('1 Checkpoint')
    action(page, 'quick')
    guide = page.locator('.br-guide')
    if touch:
        expect(guide).to_have_text('Halte GAS gedrückt. Lenke mit dem Regler rechts.', timeout=60000)
        assert page.locator('.br-gas').bounding_box()['x'] < page.locator('.br-stick').bounding_box()['x']
        page.locator('.br-brake').tap()
    else:
        expect(guide).to_have_text('Hold I to accelerate. Steer with J and L.', timeout=60000)
        page.keyboard.press('j')
    expect(guide).to_be_hidden()
    cp = page.locator('.br-dash b').nth(1)
    expect(cp).to_be_visible(timeout=60000)
    expect(page.locator('.br-dash b').nth(2)).to_have_text('Gegen die Uhr' if de else 'Race the clock')
    reset = page.locator('.br-reset').tap if touch else lambda: page.keyboard.press('p')
    reset()
    expect(page.locator('.br-toast')).to_contain_text('Die Zeit beginnt bei null' if de else 'The timer has restarted', timeout=30000)
    page.keyboard.down('i')
    expect(cp).to_have_text('Ziel' if de else 'Finish', timeout=45000)
    page.keyboard.up('i')
    reset()
    expect(page.locator('.br-toast')).to_contain_text('Zurück am Checkpoint' if de else 'back at the checkpoint', timeout=15000)
    expect(cp).to_have_text('Ziel' if de else 'Finish')
    # The preceding press expires in simulation time, even on a slow software GPU.
    expect(page.locator('.br-reset')).to_have_attribute('title', re.compile('1,2 Sekunden' if de else '1.2 seconds'), timeout=15000)
    expect(guide).to_be_hidden()
    reset()
    reset()
    expect(cp).to_have_text('1 / 1', timeout=15000)
    expect(guide).to_be_hidden()
    page.keyboard.down('i')
    page.locator('.br-result-dialog').wait_for()
    page.keyboard.up('i')
    expect(page.locator('.br-placement')).to_contain_text('Nicht veröffentlicht' if de else 'Not published')
    assert not uploads and page.evaluate("!!localStorage.getItem('buildrace.records.v1')")
    # Old snapshots did not have a privacy flag. Never infer permission from that.
    page.evaluate("""key => {
      const saved = JSON.parse(localStorage.getItem(key));
      delete saved.completedRun.privateRun;
      saved.completedRun.message = 'Verbindung geschlossen';
      localStorage.setItem(key, JSON.stringify(saved));
    }""", 'buildrace.single.race.v2')
    page.reload()
    action(page, 'mode-single')
    action(page, 'resume')
    expect(page.locator('.br-share-run')).to_be_visible(timeout=60000)
    assert not uploads
    if not de:
        with page.expect_response(lambda r: r.url == URL + '/api/leaderboard') as shared:
            page.locator('.br-share-run').click()
            page.locator('[data-decision=allow]').click()
        assert shared.value.ok and shared.value.json()['personal']['name'] == 'Einstellungen'
        assert len(uploads) == 1
    page.locator('.br-result-actions .br-primary').click()
    expect(page.locator('.br-guide')).to_be_hidden()
    expect(page.locator('.br-ghost-time')).to_contain_text('Persönlicher Ghost' if de else 'Personal ghost', timeout=60000)
    check_recovery(page, de, touch, custom=True)
    check_trial(page, de)
    page.close()
    print('PASS custom track, controls, both resets, private finish, restore and ghost', locale)


def check_tip_memory(browser):
    page = visit(browser, 'de-DE', touch=True, path=URL, saved={
        'buildrace.profile': {'name': 'Testfahrer', 'nameConfirmed': True},
        'buildrace.settings': {'volume': 0, 'quality': 'low', 'reducedMotion': True},
    })
    page.set_viewport_size({'width': 320, 'height': 568})
    turn = page.locator('.turn-hint')
    expect(turn).to_be_visible()
    expect(turn).to_have_count(0, timeout=15000)
    page.set_viewport_size({'width': 480, 'height': 320})
    action(page, 'quick')
    guide = page.locator('.br-guide')
    expect(guide).to_be_visible(timeout=30000)
    controls(page, '.br-guide, .br-grid-intro, .br-countdown:not([hidden]), .br-stick, .br-pedals button, '
                   '.br-race-tools button:not([hidden])')
    # Pause during the explanation, without triggering the separate learned-controls flag.
    page.keyboard.press('Escape')
    expect(guide).to_be_hidden()
    page.locator('.br-pause .br-primary').click()
    page.locator('.br-gauge').wait_for()
    expect(guide).to_be_hidden()
    page.keyboard.press('Escape')
    page.locator('.br-leave').click()
    page.set_viewport_size({'width': 320, 'height': 568})
    expect(page.locator('.hero')).to_be_visible()
    expect(turn).to_have_count(0)
    key = "JSON.parse(localStorage.getItem('buildrace.tips.v1'))"
    assert page.evaluate(key) is None
    action(page, 'settings')
    page.locator('.storage-options summary').click()
    page.locator('input[name=hints][value=true]').check()
    action(page, 'saveprefs')
    assert set(page.evaluate(key)) == {'rotate', 'start'}
    assert page.evaluate("localStorage.getItem('buildrace.controls-learned')") is None
    page.reload()
    expect(page.locator('.hero')).to_be_visible()
    expect(turn).to_have_count(0)
    action(page, 'quick')
    page.locator('.br-countdown').wait_for()
    expect(guide).to_be_hidden()
    page.locator('.br-gauge').wait_for()
    expect(guide).to_be_hidden()
    page.close()
    print('PASS one-time hints across timeout, pause, menu, opt-in, reload and a new race')


def check_online(browser):
    host = visit(browser, 'en-US', saved={'buildrace.race-series-2': {'mapId': 'skyport-rush'}})
    expect(host.locator('.hero h2')).to_have_text('SKYPORT RUSH')
    action(host, 'mode-online')
    action(host, 'create')
    host.locator('[data-decision=allow]').click()
    code = host.locator('.room-code').inner_text()
    guest = visit(browser, 'de-DE', 'de-CH', path=PORTAL + '?room=' + code)
    expect(guest.locator('#code')).to_have_value(code)
    expect(guest.locator('#netname')).to_have_value('Gastfahrer')
    action(guest, 'join')
    guest.locator('[data-decision=allow]').click()
    expect(guest.locator('.lobby-course')).to_contain_text('Skyport Rush')
    expect(host.locator('.person')).to_have_count(2)
    action(host, 'startmatch')
    for page in (host, guest):
        expect(page.locator('.br-dash b').nth(2)).to_have_text(re.compile('[12] / 2'), timeout=60000)
    guest.keyboard.press('r')
    expect(guest.locator('.br-toast')).to_contain_text('Rennuhr läuft weiter', timeout=30000)
    guest.close()
    host.close()
    print('PASS invited guest, live two-driver positions and shared race clock')


def check_editor(browser, locale):
    de = locale == 'de-DE'
    page = visit(browser, 'de-DE', 'de-CH' if de else 'zz-ZZ')
    expect(page.locator('[data-act=quick]')).to_have_text('Rennen fahren' if de else 'Play')
    action(page, 'quick-build')
    action(page, 'empty')
    page.get_by_role('button', name='Losbauen' if de else 'Start building').click()
    page.locator('[data-tool=filters]').click()
    expect(page.locator('.ed-search input')).to_have_accessible_name('Bauteile suchen' if de else 'Search parts')
    page.locator('[data-tool=file]').click()
    page.locator('.ed-import').set_input_files({'name': 'test.json', 'mimeType': 'application/json',
                                              'buffer': json.dumps(TRACK).encode()})
    expect(page.locator('.ed-heading strong')).to_have_text('Ziel')
    page.locator('[data-tool=proceed]').click()
    expect(page.locator('.br-dash')).to_contain_text('Testfahrt' if de else 'Test drive', timeout=60000)
    page.reload()
    page.route('**/api/community/rooms', lambda route: route.abort())
    action(page, 'mode-online')
    expect(page.locator('[data-rooms]')).to_contain_text('nicht erreichbar' if de else 'unavailable')
    page.close()
    print('PASS editor test drive and offline lobby', locale)


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
        try:
            check_first_visit(browser)
            check_tip_memory(browser)
            check_solo(browser, 'en-US', False)
            check_solo(browser, 'de-DE', True)
            check_online(browser)
            check_editor(browser, 'de-DE')
            check_editor(browser, 'fr-FR')
            assert not errors, errors
        finally:
            browser.close()
