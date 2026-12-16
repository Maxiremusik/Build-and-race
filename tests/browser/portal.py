"""Local production acceptance. No BR_URL or existing database is used."""
import json
import os
import re
import shutil
from urllib.parse import quote, urlencode, urlsplit

from profiles import start_private
from playwright.sync_api import expect, sync_playwright
from community import act, tool
from crazygames_fixture import SDK_URL
from game_assets import exercise_hub
from leaderboard import COURSE, welcome
from portal_server import deployment, parent_site


def check_http(stack):
    stack.check_headers()
    assert stack.request('/metrics')[0] == 404
    metrics = stack.compose('exec', '-T', 'game', 'node', '-e',
        "fetch('http://127.0.0.1:3000/metrics').then(r=>r.text()).then(console.log)")
    assert json.loads(metrics)['persistenceErrors'] == 0
    print('PASS TLS, GET/HEAD, ancestors, health and internal metrics')


def embed(parent, child):
    return parent + '/?' + quote(child, safe='')


def check_denied(browser, stack):
    # The same local HTTPS server has a second, unlisted hostname.
    denied = stack.parent.replace('127.0.0.1', 'localhost')
    portal = stack.origin + '/crazygames'
    for url in [embed(denied, portal), embed(stack.parent, stack.origin + '/'),
                embed(denied, embed(stack.parent, portal))]:
        page = browser.new_page(ignore_https_errors=True)
        page.route(SDK_URL, lambda route: route.abort())
        loaded = []
        page.on('request', lambda req: loaded.append(req.url) if req.resource_type == 'script' else None)
        with page.expect_console_message(lambda msg: 'frame-ancestors' in msg.text, timeout=10000):
            page.goto(url)
        assert not loaded, loaded
        page.close()
    print('PASS blocked parent, blocked homepage and blocked outer ancestor')


def open_game(browser, stack, path, sdk=False):
    page = browser.new_page(ignore_https_errors=True, locale='de-DE', viewport={'width': 1100, 'height': 760})
    errors, sockets, requests = [], [], []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda msg: errors.append(msg.text) if 'Content Security Policy' in msg.text else None)
    page.on('websocket', lambda ws: sockets.append(ws.url))
    page.on('request', lambda req: requests.append(req.url))
    page.on('response', lambda res: errors.append((res.status, res.url)) if res.status >= 400 else None)
    # A preloaded SDK needs no request. Otherwise simulate a blocked download
    # and exercise the guest fallback without contacting the public SDK.
    page.route(SDK_URL, lambda route: route.abort())
    # This suite uses German selectors even with a blocked SDK. The explicit
    # saved language or, with blocked storage, the browser language is German.
    page.add_init_script("""if (window !== top) localStorage.setItem('buildrace.settings',
        JSON.stringify({language:'de'}))""")
    if sdk:
        page.add_init_script("""if (window !== top) window.CrazyGames = {SDK: {init: async () => {}}}""")
    url = stack.origin + path
    embedded = path.startswith('/crazygames')
    page.goto(embed(stack.parent, url) if embedded else url)
    game = page.frame(name='game') if embedded else page.main_frame
    expect(game.locator('html')).to_have_attribute('data-platform', 'crazygames' if embedded else 'web')
    assert game.url == url and game.evaluate('!!window.CrazyGames?.SDK') == sdk
    if embedded and 'room=' not in path:
        start_private(game)
        game.locator('[data-skip]').click()
        game.locator('.skip-drive').click()

    def verify(min_sockets=0):
        assert not errors, errors
        assert requests.count(SDK_URL) == int(embedded and not sdk), requests
        for req in requests:
            if req == SDK_URL or req == embed(stack.parent, url):
                continue
            assert req.startswith(stack.origin + '/'), req
            assert not urlsplit(req).path.startswith('/crazygames/api/'), req
        assert len(sockets) >= min_sockets
        assert all(ws == 'wss://' + urlsplit(stack.origin).netloc + '/ws' for ws in sockets), sockets

    return page, game, verify


def check_cold_start(browser, stack):
    for path, sdk in [('/', False), ('/crazygames', True), ('/crazygames/', False)]:
        page, game, verify = open_game(browser, stack, path, sdk)
        if path == '/':
            welcome(game, 'Testfahrer')
        else:
            expect(game.locator('.hero h2')).to_have_text('PALM SPRINT')
            expect(game.locator('#welcome-name')).to_have_count(0)
        game.get_by_text('Lokal spielbereit', exact=True).wait_for()
        exercise_hub(game)
        page.set_viewport_size({'width': 600, 'height': 400})
        page.keyboard.down('w')
        expect(game.locator('.br-gauge strong')).to_have_text(re.compile(r'[1-9]\d'), timeout=45000)
        page.keyboard.up('w')
        if path == '/':
            page.reload()
            act(game, 'mode-online')
            act(game, 'create')
            game.locator('[data-decision=allow]').click()
            expect(game.locator('.room-code')).to_be_visible()
            act(game, 'exitroom')
        verify(1 if path == '/' else 0)
        page.close()
        print(f'PASS {path} SDK={sdk}, 8 briefings, garage, editor and acceleration')


def check_guests(browser, stack):
    params = '?' + urlencode({'api': 'https://example.invalid', 'ws': 'wss://example.invalid', 'tag': 'a+b'})
    a, host, verify_a = open_game(browser, stack, '/crazygames' + params, True)
    act(host, 'mode-online')
    host.locator('#netname').fill('Nora')
    host.locator('#room-visibility').select_option('public')
    act(host, 'create')
    host.locator('[data-decision=allow]').click()
    code = host.locator('.room-code').inner_text()
    invite = '/crazygames/' + params + '&room=' + code
    b, racer, verify_b = open_game(browser, stack, invite)
    racer.locator('#netname').fill('Mira')
    expect(racer.locator('#code')).to_have_value(code)
    act(racer, 'join')
    racer.locator('[data-decision=allow]').click()
    expect(racer.locator('.room-code')).to_have_text(code)
    expect(host.locator('.person')).to_have_count(2)
    assert racer.url == stack.origin + invite
    # Caddy reload closes active tunnels. Node and the two reserved slots stay alive.
    slots = host.locator('[data-ping]').evaluate_all('els => els.map(e => e.dataset.ping)')
    with a.expect_websocket(), b.expect_websocket():
        stack.compose('exec', '-T', 'caddy', 'caddy', 'reload', '--force', '--config', '/etc/caddy/Caddyfile')
    # Either driver can become host when both streams reconnect.
    for game in (host, racer):
        expect(game.locator('#notice')).to_have_text('Verbunden')
        expect(game.locator('.person').filter(has_text='Verbunden')).to_have_count(2)
    act(racer, 'react')
    expect(host.locator('#notice')).to_contain_text('Mira · Viel Glück!')
    assert host.locator('[data-ping]').evaluate_all('els => els.map(e => e.dataset.ping)') == slots
    act(racer, 'exitroom')
    act(host, 'exitroom')
    print('PASS invitation, two WSS guests and reconnect to the original slots')

    # Publish directly from the editor even when third-party storage is unavailable.
    act(host, 'mode-editor')
    act(host, 'empty')
    host.get_by_role('button', name='Losbauen').click()
    tool(host, 'file')
    host.locator('.ed-import').set_input_files({'name': 'test.json', 'mimeType': 'application/json',
                                               'buffer': json.dumps(COURSE).encode()})
    expect(host.locator('.ed-heading strong')).to_have_text(COURSE['name'])
    tool(host, 'file')
    with a.expect_response(lambda r: r.url == stack.origin + '/api/community/tracks' and
                           r.request.method == 'POST') as publication:
        tool(host, 'publish')
    track_id = publication.value.json()['id']
    author = publication.value.json()['guestKey']
    assert publication.value.request.headers.get('authorization') == 'Bearer ' + author
    tool(host, 'exit')
    host.get_by_role('button', name='Zum Hauptmenü').click()
    act(racer, 'tracks')
    racer.locator('[data-community-grid] button').filter(has_text=COURSE['name']).click()
    with b.expect_response(lambda r: r.url.endswith(f'/tracks/{track_id}/vote')) as vote:
        act(racer, 'like')
    expect(racer.locator('[data-act=like]')).to_have_attribute('aria-pressed', 'true')
    act(racer, 'course-ranking')
    expect(racer.locator('#board-results')).to_have_attribute('aria-busy', 'false')
    key = vote.value.json()['guestKey']
    assert key != author and vote.value.request.headers.get('authorization') == 'Bearer ' + key
    act(racer, 'board-drive')
    expect(racer.locator('.br-gauge')).to_be_visible(timeout=60000)
    b.set_viewport_size({'width': 540, 'height': 390})
    b.keyboard.down('w')
    racer.locator('.br-share-run').wait_for(timeout=90000)
    b.keyboard.up('w')
    with b.expect_response(lambda r: r.url == stack.origin + '/api/leaderboard', timeout=90000) as run:
        racer.locator('.br-share-run').click()
    assert run.value.json()['guestKey'] == key
    best = run.value.json()['personal']
    assert best['name'] == 'Mira' and 0 < best['splits'][0] < best['time']
    replay_path = '/api/leaderboard/replay/' + best['replayId']
    act(host, 'rankings')
    host.locator('#ranking-course').select_option('community-' + str(track_id))
    with a.expect_response(lambda r: r.url == stack.origin + replay_path) as response:
        host.locator('[data-replay]').first.click()
    replay = response.value.json()
    assert replay['splits'] == best['splits'] and len(replay['samples']) > 2
    expect(host.locator('dialog.replay-dialog canvas')).to_be_visible()
    print('PASS publication, vote, verified run and replay in the second profile')

    verify_a(2)
    verify_b(2)
    a.close()
    b.close()
    return track_id, key, best, replay


def snapshot(stack, track_id, key, best, replay):
    def read(path, body=None):
        status, _, data = stack.request('/api/' + path, 'POST' if body else 'GET', body, key)
        assert status == 200, path
        return json.loads(data)

    track = read(f'community/tracks/{track_id}')
    board = read('leaderboard/query', {'track': track['track']})
    recording = read('leaderboard/replay/' + best['replayId'])
    assert track['track'] == COURSE and track['vote'] == track['likes'] == 1
    assert board['personal'] == best and recording == replay
    return track, board, recording


def run():
    with parent_site() as parent:
        with deployment(parent) as stack:
            check_http(stack)
            with sync_playwright() as api:
                browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
                    args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
                check_denied(browser, stack)
                check_cold_start(browser, stack)
                result = check_guests(browser, stack)
                browser.close()
            original = snapshot(stack, *result)
            backup = stack.backup_and_restart()
            assert snapshot(stack, *result) == original
            print('PASS identical publication, vote, leaderboard and replay after restart')
        with deployment(parent, backup) as restored:
            assert snapshot(restored, *result) == original
            print('PASS identical results after restore into a new SQLite volume')


if __name__ == '__main__':
    run()
