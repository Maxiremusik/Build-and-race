"""Run the shipped website in isolated browser profiles against disposable servers."""
import json
import os
import re
import shutil
from urllib.parse import urlsplit, parse_qs

from profiles import start_private
from playwright.sync_api import expect, sync_playwright

from community import act, tool
from leaderboard import COURSE
from storage_access import server, rows


def visit(browser, origin, query=''):
    page = browser.new_page(ignore_https_errors=True, locale='de-DE', viewport={'width': 860, 'height': 570})
    page.set_default_timeout(45000)
    errors, calls, sockets = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('websocket', lambda ws: sockets.append(ws.url))
    page.on('request', lambda r: calls.append(r.url) if urlsplit(r.url).path.startswith('/api/') else None)
    page.add_init_script("""
      window.WebSocket = class extends WebSocket {
        send(raw) {
          const msg = JSON.parse(raw);
          if (msg.type === 'join') {
            window.serverRules = msg.ruleset;
          }
          super.send(raw);
        }
      };
      localStorage.setItem('buildrace.settings', JSON.stringify({quality:'low',volume:0,reducedMotion:true,language:'de'}));
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async s => {
        if (window.denied) throw Error('denied');
        window.copied = s;
      }}});
    """)
    page.goto(origin + '/' + query)
    game = page.main_frame
    if 'room=' in query:
        game.locator('#welcome-name').fill('Mira')
        game.locator('#welcome-profile button').press('Enter')
    else:
        start_private(game)
        game.locator('[data-skip]').click()
        game.locator('#welcome-name').fill('Testfahrer')
        game.locator('.skip-drive').click()
    game.locator('.hero').wait_for()
    game.evaluate('document.fonts.ready.then(() => true)')
    return page, game, calls, sockets, errors


def allow_publication(game):
    # Keyboard activation works even if the consent dialog reflows.
    decision = game.get_by_role('dialog', name='Was wird öffentlich?')
    decision.get_by_role('button', name='Freigeben', exact=True).press('Enter')
    expect(game.locator('.decision')).to_have_count(0)


def import_track(game):
    act(game, 'tracks')
    game.locator('#file').set_input_files(dict(
        name='test.json', mimeType='application/json', buffer=json.dumps(COURSE).encode()))
    game.locator('.track-card').filter(has_text=COURSE['name']).click()


def no_online(game):
    expect(game.locator('[data-act=rankings], [data-act=mode-online], [data-act=start], [data-act=host-here], '
                        '[data-act=course-ranking], [data-act=publish], [data-act=erasure], [data-act=publication], '
                        '[data-community-grid], [data-community-options], [data-tool=publish], .ed-public-note, '
                        '.br-share-run, .br-placement.confirmed')).to_have_count(0)
    expect(game.get_by_role('button', name='Streckenrangliste')).to_have_count(0)


def entry_modes(browser):
    for mode, web_online in [('solo', False), ('online', True)]:
        with server(mode) as (origin, db):
            page = browser.new_page(locale='de-DE')
            traffic = []
            page.on('websocket', lambda ws: traffic.append(ws.url))
            page.on('request', lambda r: traffic.append(r.url) if urlsplit(r.url).path.startswith('/api/') else None)
            page.goto(origin + '/?backend=online')
            start_private(page)
            page.locator('[data-skip]').click()
            page.locator('#welcome-name').fill('Ava')
            page.locator('.skip-drive').click()
            page.locator('.hero').wait_for()
            expect(page.locator('[data-act=mode-online]')).to_have_count(int(web_online))
            if not web_online:
                no_online(page)
                act(page, 'tracks')
                no_online(page)
            assert not traffic and not any(rows(db))
            page.close()
    print('PASS only the deployment can enable online play')


def solo(browser):
    with server('solo') as (origin, db):
        page, game, calls, sockets, errors = visit(browser, origin, query='?room=ABC234&backend=online')
        expect(game.locator('html')).to_have_attribute('data-backend', 'solo')
        expect(game.locator('#notice')).to_contain_text('sofort solo')
        game.get_by_text('Lokal spielbereit', exact=True).wait_for()
        no_online(game)
        act(game, 'profile')
        no_online(game)
        act(game, 'close')
        expect(game.locator('.footer-line .privacy-entry')).to_have_attribute('href', '/datenschutz')
        expect(game.locator('.footer-line .imprint-entry')).to_have_attribute('href', '/impressum')
        act(game, 'garage')
        game.locator('.garage-view canvas').wait_for()
        for car in ('sport', 'rally', 'buggy', 'muscle', 'kart'):
            act(game, 'car-' + car)
            expect(game.locator('[data-act=car-' + car + ']')).to_have_attribute('aria-pressed', 'true')
        act(game, 'paint-2')
        act(game, 'home')
        act(game, 'mode-single')
        expect(game.locator('[data-rule=collisions]')).to_have_count(0)
        for mode in ('cup', 'best3', 'single'):
            game.locator('[data-rule=format]').select_option(mode)
        no_online(game)
        act(game, 'close')
        act(game, 'mode-editor')
        act(game, 'examples')
        cards = game.locator('[data-series-grid] .track-card')
        expect(cards).to_have_count(8)
        act(game, 'tracks')
        for card in cards.all():
            card.click()
            no_online(game)
            act(game, 'close')
        import_track(game)
        act(game, 'edit')
        game.get_by_role('button', name='Losbauen').click()
        tool(game, 'file')
        no_online(game)
        name = 'Küsten-Test'
        game.locator('.ed-name').fill(name)
        game.get_by_role('radio', name='Neonstadt').check()
        tool(game, 'save')
        tool(game, 'exit')
        game.get_by_role('button', name='Zum Hauptmenü').click()
        act(game, 'tracks')
        own = game.locator('.track-card').filter(has_text=name)
        own.click()
        expect(game.locator('.course-facts')).to_contain_text('Neonstadt')
        act(game, 'edit')
        expect(game.locator('.ed-heading strong')).to_have_text(name)
        tool(game, 'proceed')
        expect(game.locator('.br-dash')).to_contain_text('Testfahrt', timeout=60000)
        game.get_by_role('button', name='Menü', exact=True).click()
        game.get_by_role('button', name='Zum Hauptmenü', exact=True).click()
        expect(game.locator('.hero')).to_be_visible()
        page.context.set_offline(True)
        # Keep the frame size steady while navigating. The compact landscape
        # layout moves the navigation controls to a different row.
        act(game, 'tracks')
        expect(game.locator('.page-title')).to_have_text('Streckenbibliothek')
        expect(own).to_have_count(1)
        own.click()
        act(game, 'drive')
        page.set_viewport_size({'width': 560, 'height': 380})
        best = None
        for lap in range(2):
            game.locator('.br-gauge').wait_for()
            if lap:
                expect(game.locator('.br-ghost-time')).to_contain_text('Persönlicher Ghost', timeout=60000)
            page.keyboard.down('w')
            game.locator('.br-result-dialog').wait_for(timeout=90000)
            page.keyboard.up('w')
            expect(game.locator('.br-finish-time')).to_have_text(re.compile(r'0:\d{2},\d{3}'))
            expect(game.locator('.br-sectors tbody tr')).to_have_count(2)
            no_online(game)
            record = game.evaluate("Object.values(JSON.parse(localStorage.getItem('buildrace.records.v1')))[0]")
            assert 0 < record['splits'][0] < record['splits'][1] and len(record['samples']) > 10
            assert abs(record['time'] - record['samples'][-1][0] / 60) < .001
            if not lap:
                best = record['time']
                game.get_by_role('button', name='Highlights ansehen').click()
                game.locator('.br-highlights').wait_for()
                # The speed readout keeps resizing the centred bar, so a pointer
                # click can wait for a steady button until the replay has ended.
                back = game.locator('.br-highlights button').filter(has_text='Zurück')
                expect(back).to_be_focused()
                back.press('Enter')
                game.get_by_role('button', name='Schlag deinen Ghost').click()
            else:
                assert record['time'] <= best
        game.get_by_role('button', name='Hauptmenü', exact=True).click()
        act(game, 'mode-single')
        act(game, 'resume')
        expect(game.locator('.br-placement')).to_have_text('Lokale Zielzeit')
        no_online(game)
        game.get_by_role('button', name='Hauptmenü', exact=True).click()
        act(game, 'mode-time')
        own.click()
        game.locator('.br-gauge').wait_for()
        expect(game.locator('.br-ghost-time')).to_contain_text('Persönlicher Ghost', timeout=60000)
        assert not errors and not calls and not sockets, (errors, calls, sockets)
        assert not any(rows(db))
        page.close()
        print('PASS solo, 8 courses, 5 cars, editor, 2 finishes, ghost, sectors, highlights, resume, time trial, 0 API/WS')


def race(host_browser, guest_browser):
    with server() as (origin, db):
        a, host, _, ws_a, errors_a = visit(host_browser, origin, query='?tag=private&ticket=never-share#frame')
        import_track(host)
        act(host, 'host-here')
        host.locator('#room-visibility').select_option('public')
        host.locator('#netname').fill('Nora')
        act(host, 'create')
        allow_publication(host)
        code = host.locator('.room-code').inner_text()
        expect(host.locator('[data-rule=collisions]')).to_have_count(0)
        host.evaluate('window.denied = true')
        act(host, 'invite')
        link = host.locator('#dialog input[readonly]').input_value()
        assert link == origin + '/?room=' + code
        act(host, 'close')
        host.evaluate('window.denied = false')
        act(host, 'invite')
        assert host.evaluate('copied') == link
        query = '?' + urlsplit(link).query + '&tag=preserved'
        b, guest, _, ws_b, errors_b = visit(guest_browser, origin, query=query)
        expect(guest.locator('#code')).to_have_value(code)
        # A browser may expose Storage yet silently discard writes. The guest
        # still needs the explicit grant and a consistent identity in this tab.
        guest.evaluate("""() => {
          for (const key of ['localStorage', 'sessionStorage']) Object.defineProperty(window, key, {
            value: { length: 0, getItem: () => null, setItem() {}, removeItem() {} }
          });
        }""")
        act(guest, 'join')
        expect(guest.locator('.decision')).to_have_count(1)
        allow_publication(guest)
        expect(guest.locator('.room-code')).to_have_text(code)
        assert parse_qs(urlsplit(guest.url).query) == {'room': [code], 'tag': ['preserved']}
        expect(host.locator('.person')).to_have_count(2)
        assert len(ws_a) == len(ws_b) == 1
        act(host, 'startmatch')
        for page, game in ((a, host), (b, guest)):
            page.set_viewport_size({'width': 530, 'height': 370})
            game.locator('.br-gauge').wait_for(timeout=60000)
            page.keyboard.down('w')
        for page, game in ((a, host), (b, guest)):
            expect(game.locator('.br-result-dialog')).to_be_visible(timeout=60000)
            page.keyboard.up('w')
            expect(game.locator('.br-result-dialog')).not_to_contain_text('DNF')
            expect(game.locator('.br-placement.confirmed')).to_contain_text('Streckenrang')
        assert rows(db)[3:5] == (2, 2)
        for game in (guest, host):
            game.get_by_role('button', name='Raum verlassen', exact=True).click()
        assert parse_qs(urlsplit(guest.url).query) == {'tag': ['preserved']}
        expect(guest.locator('dialog[open]')).to_have_count(0)
        assert not errors_a and not errors_b, (errors_a, errors_b)
        assert len(ws_a) == len(ws_b) == 1
        a.close()
        b.close()
        print('PASS 2 fresh browsers, invitation, blocked clipboard, two verified finishes and replays')


def lobby(browser):
    with server() as (origin, db):
        p, game, _, connections, errors = visit(browser, origin)
        act(game, 'mode-online')
        expect(game.locator('[data-rooms]')).to_contain_text('keine öffentliche Lobby')
        act(game, 'play-solo')
        game.locator('.br-gauge').wait_for()
        p.keyboard.down('w')
        expect(game.locator('.br-gauge strong')).to_have_text(re.compile(r'.*[1-9]\d'), timeout=60000)
        p.keyboard.up('w')
        game.get_by_role('button', name='Menü', exact=True).click()
        game.get_by_role('button', name='Zum Hauptmenü', exact=True).click()
        assert not connections

        rooms_url = origin + '/api/community/rooms'
        p.route(rooms_url, lambda r: r.fulfill(status=503), times=1)
        act(game, 'mode-online')
        expect(game.locator('[data-rooms]')).to_contain_text('nicht erreichbar')
        participants = []
        for public in (False, True, True):
            tab, host, _, _, err = visit(browser, origin)
            participants.append((tab, host, err))
            act(host, 'mode-online')
            if public:
                host.locator('#room-visibility').select_option('public')
            act(host, 'create')
            allow_publication(host)
            code = host.locator('.room-code').inner_text()
            act(game, 'reload-rooms')
            expect(game.locator('[data-room]')).to_have_count(len(participants) - 1)
        expect(game.locator('[data-room]').first).to_contain_text('Offen')
        expect(game.locator('[data-room]').first).to_contain_text('1 / 8')
        # Fill the last room while its old row is still visible to the joining driver.
        rules = host.evaluate('window.serverRules')
        host.evaluate("""async ruleset => {
          window.peers = [];
          await Promise.all(Array.from({length:7}, () => new Promise((resolve, reject) => {
            const socket = new WebSocket('ws://' + location.host + '/ws');
            peers.push(socket);
            socket.onopen = () => socket.send(JSON.stringify({type:'join', ruleset, publication:1,
              name:'Test', code: document.querySelector('.room-code').textContent}));
            socket.onmessage = event => {
              const reply = JSON.parse(event.data);
              if (reply.type === 'joined') resolve();
              if (reply.type === 'error') reject(Error(reply.error));
            };
          })));
        }""", rules)
        expect(host.locator('.person')).to_have_count(8)
        expect(host.locator('[data-act=invite]')).to_have_count(0)
        game.locator(f'[data-room="{code}"]').click()
        allow_publication(game)
        expect(game.locator('#netmsg')).to_contain_text('Raum voll')
        expect(game.locator('[data-room]')).to_have_count(1)
        host.evaluate("peers.forEach(p => p.send(JSON.stringify({type:'leave'})))")
        expect(host.locator('.person')).to_have_count(1)
        expect(host.locator('[data-act=invite]')).to_be_visible()
        act(game, 'reload-rooms')
        expect(game.locator('[data-room]')).to_have_count(2)
        act(host, 'exitroom')
        game.locator(f'[data-room="{code}"]').click()
        expect(game.locator('#netmsg')).to_contain_text('Raum geschlossen')
        expect(game.locator('[data-room]')).to_have_count(1)
        game.locator('[data-room]').click()
        expect(game.locator('.room-code')).to_be_visible()
        act(participants[1][1], 'exitroom')
        expect(game.locator('[data-act=startmatch]')).to_be_visible()
        act(game, 'leave-solo')
        game.locator('.br-gauge').wait_for()
        for tab, _, err in participants:
            assert not err, err
            tab.close()
        assert not errors, errors
        p.close()
        print('PASS empty list to driving, failed list, private, one and two public lobbies, closed during join, host change, solo')


def outage(browser):
    with server() as (origin, db):
        page, game, _, sockets, errors = visit(browser, origin)
        board = origin + '/api/leaderboard'
        writes = []
        page.on('request', lambda r: writes.append(r.method) if r.url == board else None)
        stalled = []
        page.route(origin + '/api/community/rooms', lambda route: stalled.append(route), times=1)
        act(game, 'mode-online')
        expect(game.locator('[data-rooms]')).to_contain_text('nicht erreichbar', timeout=13000)
        assert stalled
        stalled[0].abort()
        act(game, 'reload-rooms')
        expect(game.locator('[data-rooms]')).to_contain_text('keine öffentliche Lobby')
        act(game, 'close')
        import_track(game)
        act(game, 'drive')
        page.set_viewport_size({'width': 560, 'height': 380})
        game.locator('.br-gauge').wait_for()
        page.keyboard.down('w')
        expect(game.locator('.br-dash b').nth(1)).to_have_text('Ziel', timeout=60000)
        page.context.set_offline(True)
        share = game.locator('.br-share-run')
        share.wait_for(timeout=90000)
        page.keyboard.up('w')
        assert game.evaluate("Object.values(JSON.parse(localStorage['buildrace.records.v1']))[0].samples.length > 1")
        assert not writes and not any(rows(db))
        page.context.set_offline(False)
        page.route(board, lambda route: route.fulfill(status=503, json={'error': 'Keine Verbindung.'}), times=1)
        share.click()
        allow_publication(game)
        status = game.locator('.br-placement')
        expect(status).to_contain_text('Lokale Zielzeit')
        assert rows(db)[0] == 1 and rows(db)[3] == 0

        def lose_response(route):
            assert route.fetch().ok
            route.abort()

        page.route(board, lose_response, times=1)
        share.click()
        expect(status).to_contain_text('Streckenrang offen')
        assert rows(db)[3:5] == (1, 1)
        first = db.execute('SELECT id FROM best_replays').fetchone()
        share.click()
        expect(status).to_have_class(re.compile('confirmed'))
        assert db.execute('SELECT id FROM best_replays').fetchall() == [first]
        assert rows(db)[0] == 1 and rows(db)[3:5] == (1, 1) and len(writes) == 3
        game.get_by_role('button', name='Schlag deinen Ghost').click()
        expect(game.locator('.br-ghost-time')).to_contain_text('Persönlicher Ghost', timeout=60000)
        page.keyboard.down('w')
        share.wait_for(timeout=90000)
        page.keyboard.up('w')
        # A transport that disregards abort resolves after the next race starts.
        game.evaluate("""() => {
          const previous = window.fetch;
          window.fetch = (url, options) => {
            if (url.pathname !== '/api/leaderboard') return previous(url, options);
            window.pending = options.signal;
            return new Promise(resolve => {
              window.release = () => resolve(Response.json({entries: [], total: 999,
                personal: {rank: 999, time: 1}}));
            });
          };
        }""")
        share.click()
        expect(status).to_contain_text('geprüft')
        game.get_by_role('button', name='Schlag deinen Ghost').click()
        expect(game.locator('.br-ghost-time')).to_contain_text('Persönlicher Ghost', timeout=60000)
        assert game.evaluate('pending.aborted')
        game.evaluate('release()')
        assert game.evaluate("!JSON.parse(localStorage['buildrace.single.race.v2']).completedRun")
        assert not sockets and not errors, errors
        page.close()
        print('PASS real list timeout, disconnect after CP, 503, lost reply, one replay ID, abort and late response')


def launch(api):
    return api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])


if __name__ == '__main__':
    with sync_playwright() as api, launch(api) as chrome:
        entry_modes(chrome)
        solo(chrome)
        with launch(api) as other:
            race(chrome, other)
        lobby(chrome)
        outage(chrome)
