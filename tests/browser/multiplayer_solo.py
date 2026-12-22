"""Run the shipped game in isolated, cross-origin frames. All portal traffic is simulated."""
import json
import os
import re
import shutil
from urllib.parse import urlsplit, parse_qs, quote

from profiles import start_private
from playwright.sync_api import expect, sync_playwright

from community import act, tool
from crazygames_fixture import SDK_URL
from leaderboard import COURSE
from storage_access import server, rows
from portal_server import parent_site

# Decode the synthetic SDK link in the test host. Only the local HTTPS parent is loaded.
GAME = 'https://www.crazygames.com/game/local-race-test'
SDK = """
window.cloud = {};
window.events = [];
window.CrazyGames = { SDK: {
  init: async () => {},
  user: {systemInfo: {locale:'de-CH'}, getUser: async () => window.instant && window.params.room ? {username:'Mira.Cloud'} : null,
         addAuthListener: fn => window.switchAccount = fn},
  game: {
    settings: {disableChat:false},
    addSettingsChangeListener: fn => window.setGameSettings = fn,
    removeSettingsChangeListener: () => window.setGameSettings = null,
    isInstantMultiplayer: window.instant,
    inviteParams: window.params,
    getInviteParam: key => window.params[key],
    inviteLink(params) {
      events.push(['link', params]);
      return 'https://www.crazygames.com/game/local-race-test?' + new URLSearchParams({
        czy_invite: 'true', utm_source: 'invite', czy_invite_params: new URLSearchParams(params).toString()
      });
    },
    updateRoom(room) {
      events.push(['room', room]);
      document.documentElement.dataset.joinable = room.isJoinable;
      if (!room.isJoinable) document.documentElement.dataset.unavailable = 'true';
    },
    leftRoom: () => events.push(['left']),
    addJoinRoomListener: fn => window.joinRoom = fn,
    removeJoinRoomListener: () => window.joinRoom = null
  },
  data: {
    getItem: key => cloud[key] ?? null,
    setItem: (key, raw) => cloud[key] = raw
  }
}};
"""


def embedded(browser, parent, origin, sdk=True, link=GAME, query='', instant=False):
    page = browser.new_page(ignore_https_errors=True, locale='de-DE', viewport={'width': 860, 'height': 570})
    page.set_default_timeout(45000)
    errors, calls, sockets = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('websocket', lambda ws: sockets.append(ws.url))
    page.on('request', lambda r: calls.append(r.url) if urlsplit(r.url).path.startswith('/api/') else None)
    page.add_init_script("""if (window !== top) {
      window.sentReactions = 0;
      window.WebSocket = class extends WebSocket {
        send(raw) {
          const msg = JSON.parse(raw);
          if (msg.type === 'reaction') window.sentReactions++;
          if (msg.type === 'join') {
            window.serverRules = msg.ruleset;
            window.roomDefaults = [msg.settings?.format, msg.settings?.mapId, msg.settings?.raceTime,
                                   msg.listed, !!msg.track, !!msg.communityId];
            window.connection = this;
          }
          super.send(raw);
        }
      };
      // A cross-site frame may refuse even the test's preload. Keep the
      // clipboard and WebSocket probes active and let the game handle denial.
      try {
        localStorage.setItem('buildrace.settings', JSON.stringify({quality:'low',volume:0,reducedMotion:true,language:'de'}));
      } catch (error) { if (error.name !== 'SecurityError') throw error; }
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async s => {
        if (window.denied) throw Error('denied');
        window.copied = s;
      }}});
    }""")
    packed = parse_qs(urlsplit(link).query).get('czy_invite_params', [''])[0]
    params = {k: v[0] for k, v in parse_qs(packed).items()}
    if instant:
        page.add_init_script("""if (window !== top) {
          try {
            localStorage.setItem('buildrace.race-series-2',
              JSON.stringify({format:'cup',mapId:'custom',raceTime:15,shuffle:true}));
          } catch (error) { if (error.name !== 'SecurityError') throw error; }
        }""")

    def route(req):
        url = req.request.url
        if url == SDK_URL:
            if not sdk:
                return req.abort()
            return req.fulfill(content_type='text/javascript',
                body='window.instant=' + json.dumps(instant) + ';window.params=' + json.dumps(params) + ';' + SDK)
        if url.startswith((origin + '/', parent + '/')):
            return req.continue_()
        return req.abort()

    page.route('**/*', route)
    page.goto(parent + '/?' + quote(origin + '/crazygames' + query, safe=''))
    game = page.frame(name='game')
    if not instant and not params.get('room') and 'room=' not in query:
        start_private(game)
        game.locator('[data-skip]').click()
        game.locator('.skip-drive').click()
    game.locator('.hero').wait_for()
    game.evaluate('document.fonts.ready.then(() => true)')
    return page, game, calls, sockets, errors


def allow_publication(game):
    # Keyboard activation works even if the embedded consent dialog reflows.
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
    for mode, web_online in [('solo', False), ('web-only', True)]:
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
    with server() as (origin, db):
        page = browser.new_page(locale='de-DE')
        page.route(SDK_URL, lambda route: route.fulfill(content_type='text/javascript',
            body="window.CrazyGames={SDK:{init:async()=>{},user:{systemInfo:{locale:'de-DE'}},game:{isOfflineMode:true,inviteParams:{room:'ABC234'}}}}"))
        page.goto(origin + '/crazygames/')
        page.locator('.hero').wait_for()
        no_online(page)
        expect(page.locator('html')).to_have_attribute('data-backend', 'solo')
        assert not any(rows(db))
        page.close()
    print('PASS web-only preserves online web, solo disables it, SDK offline overrides online')


def solo(browser, sdk):
    with parent_site() as parent, server('web-only', parent) as (origin, db):
        page, game, calls, sockets, errors = embedded(browser, parent, origin, sdk, query='?room=ABC234&backend=online')
        expect(game.locator('html')).to_have_attribute('data-backend', 'solo')
        expect(game.locator('#notice')).to_contain_text('sofort solo')
        game.get_by_text('Lokal spielbereit', exact=True).wait_for()
        no_online(game)
        act(game, 'profile')
        no_online(game)
        act(game, 'close')
        if sdk:
            act(game, 'settings')
            game.locator('.storage-options summary').click()
            game.locator('[name=sync][value=true]').check()
            act(game, 'saveprefs')
        game.locator('.footer-line .privacy-entry').click()
        privacy = game.get_by_role('dialog', name='Datenschutz')
        expect(privacy.locator('details').first).to_be_visible()
        privacy.get_by_role('button', name='Schliessen').click()
        act(game, 'imprint')
        expect(game.locator('.imprint')).to_contain_text('Kontakt')
        act(game, 'close')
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
                game.locator('.br-highlights button').filter(has_text='Zurück').click()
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
        if sdk:
            game.evaluate("window.dispatchEvent(new Event('online'))")
            synced = json.loads(game.evaluate('Object.values(cloud)[0]'))
            assert synced['records'] and synced['profile']['car'] == 'kart'
            assert 'samples' not in next(iter(synced['records'].values()))
        assert not errors and not calls and not sockets, (errors, calls, sockets)
        assert not any(rows(db))
        page.close()
        print(f'PASS solo SDK={sdk}, 8 courses, 5 cars, editor, 2 finishes, ghost, sectors, highlights, resume, time trial, 0 API/WS')


def race(host_browser, guest_browser):
    with parent_site() as parent, server(parent=parent) as (origin, db):
        a, host, _, ws_a, errors_a = embedded(host_browser, parent, origin, query='?tag=private&ticket=never-share#frame')
        import_track(host)
        act(host, 'host-here')
        host.locator('#room-visibility').select_option('public')
        host.locator('#netname').fill('Nora')
        act(host, 'create')
        allow_publication(host)
        code = host.locator('.room-code').inner_text()
        expect(host.locator('[data-rule=collisions]')).to_have_count(0)
        assert host.evaluate('events') == [['room', {'roomId': host.evaluate('events[0][1].roomId'),
            'isJoinable': True, 'inviteParams': {'room': code}}]]
        host.evaluate('window.denied = true')
        act(host, 'invite')
        link = host.locator('#dialog input[readonly]').input_value()
        assert link == GAME + '?czy_invite=true&utm_source=invite&czy_invite_params=room%3D' + code
        act(host, 'close')
        host.evaluate('window.denied = false')
        act(host, 'invite')
        assert host.evaluate('copied') == link
        frame_query = '?' + urlsplit(link).query + '&tag=preserved'
        b, guest, _, ws_b, errors_b = embedded(guest_browser, parent, origin, link=link, query=frame_query)
        expect(guest.locator('.decision')).to_be_visible()
        # Some frames expose Storage yet silently discard writes. The guest
        # still needs the explicit grant and a consistent identity in this tab.
        guest.evaluate("""() => {
          for (const key of ['localStorage', 'sessionStorage']) Object.defineProperty(window, key, {
            value: { length: 0, getItem: () => null, setItem() {}, removeItem() {} }
          });
        }""")
        guest.evaluate('joinRoom(params)')
        expect(guest.locator('.decision')).to_have_count(1)
        allow_publication(guest)
        expect(guest.locator('.room-code')).to_have_text(code)
        assert parse_qs(urlsplit(guest.url).query) == {'room': [code], 'tag': ['preserved']}
        guest.evaluate('joinRoom(params)')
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
            assert game.evaluate('events.filter(e => e[0] === "room").at(-1)[1].isJoinable') is False
        assert rows(db)[3:5] == (2, 2)
        for game in (guest, host):
            game.get_by_role('button', name='Raum verlassen', exact=True).click()
            assert game.evaluate('events.at(-1)') == ['left']
        assert parse_qs(urlsplit(guest.url).query) == {'tag': ['preserved']}
        guest.evaluate("switchAccount({userId:'next'})")
        expect(guest.locator('html')).to_have_attribute('data-driver', 'account')
        expect(guest.locator('dialog[open]')).to_have_count(0)
        assert not errors_a and not errors_b, (errors_a, errors_b)
        assert len(ws_a) == len(ws_b) == 1
        a.close()
        b.close()
        print('PASS 2 fresh browsers, SDK invite, blocked clipboard, duplicate listener, two verified finishes and replays')


def friends(browser):
    with parent_site() as parent, server(parent=parent) as (origin, db):
        query = '?instantJoin=true&tag=keep'
        page, game, calls, sockets, errors = embedded(browser, parent, origin, instant=True, query=query)
        expect(game.locator('.decision')).to_contain_text('CrazyGames erhält den Raumcode')
        game.locator('[data-decision=deny]').click()
        expect(game.locator('#dialog')).to_be_hidden()
        expect(game.locator('#notice')).to_contain_text('Freigabe ändern')
        act(game, 'start')
        act(game, 'create')
        expect(game.locator('#netmsg [data-act=publication]')).to_be_visible()
        expect(game.locator('.decision')).to_have_count(0)
        assert not sockets and not calls and not errors and not any(rows(db))
        page.close()

        a, host, calls, sockets, errors = embedded(browser, parent, origin, instant=True, query=query)
        expect(host.locator('.decision')).to_be_visible()
        assert not calls and not sockets
        allow_publication(host)
        code = host.locator('.room-code').inner_text()
        # Instant join can reach the lobby without a click on the start screen.
        expect(host.locator('.storage-popup')).to_have_count(0)
        assert host.evaluate('roomDefaults') == ['single', 'palm-sprint', 480, False, False, False]
        assert parse_qs(urlsplit(host.url).query) == {'room': [code], 'tag': ['keep']}
        assert a.request.get(origin + '/api/community/rooms').json()['rooms'] == []
        initial = host.evaluate('events[0][1]')
        assert initial['roomId'] != code and initial['isJoinable'] and initial['inviteParams'] == {'room': code}
        act(host, 'invite')
        link = host.evaluate('copied')
        b, guest, _, guest_ws, guest_errors = embedded(browser, parent, origin, link=link, instant=True)
        allow_publication(guest)
        expect(guest.locator('.room-code')).to_have_text(code)
        expect(host.locator('.person').filter(has_text='Mira.Cloud')).to_be_visible()
        expect(guest.locator('.storage-popup')).to_have_count(0)
        # Following the invite takes precedence over starting another party.
        assert len(guest_ws) == 1 and guest.evaluate('events[0][1]') == {
            'roomId': initial['roomId'], 'isJoinable': False, 'inviteParams': {}}
        # The platform setting takes precedence for both sending and displaying reactions.
        react = host.locator('[data-act=react]')
        expect(react).to_be_visible()
        host.evaluate("""() => {
          setGameSettings({disableChat:true});
          connection.addEventListener('message', event => {
            if (typeof event.data === 'string' && JSON.parse(event.data).type === 'reaction')
              document.documentElement.dataset.reactionReceived = 'yes';
          });
        }""")
        expect(react).to_be_hidden()
        react.evaluate('button => button.click()')
        assert host.evaluate('sentReactions') == 0
        act(guest, 'react')
        expect(host.locator('html')).to_have_attribute('data-reaction-received', 'yes')
        expect(host.locator('#notice')).not_to_contain_text('Viel Glück!')
        host.evaluate('setGameSettings({disableChat:false})')
        act(host, 'react')
        expect(host.locator('#notice')).to_contain_text('Viel Glück!')
        assert host.evaluate('sentReactions') == 1
        host.evaluate('connection.close()')
        expect(host.locator('html')).to_have_attribute('data-unavailable', 'true')
        expect(host.locator('html')).to_have_attribute('data-joinable', 'true')
        assert len(sockets) == 2 and host.evaluate('events.at(-1)[1]') == initial
        act(guest, 'exitroom')
        act(host, 'exitroom')
        assert host.evaluate('events.at(-1)') == ['left']
        assert parse_qs(urlsplit(host.url).query) == {'tag': ['keep']}
        assert not errors and not guest_errors, (errors, guest_errors)
        a.close()
        b.close()
        print('PASS SDK party, decline, unlisted defaults, join, username, chat settings, reconnect and leave')


def lobby(browser):
    with parent_site() as parent, server(parent=parent) as (origin, db):
        p, game, _, connections, errors = embedded(browser, parent, origin)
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
            tab, host, _, _, err = embedded(browser, parent, origin)
            participants.append((tab, host, err))
            act(host, 'mode-online')
            notice = host.locator('[data-private-notice]')
            expect(notice).to_be_visible()
            if public:
                host.locator('#room-visibility').select_option('public')
                expect(notice).to_be_hidden()
            act(host, 'create')
            allow_publication(host)
            code = host.locator('.room-code').inner_text()
            reported = host.evaluate('events[0][1]')
            assert reported['isJoinable'] and reported['inviteParams'] == {'room': code}
            assert reported['roomId'] != code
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
        expect(host.locator('html')).to_have_attribute('data-joinable', 'false')
        assert host.evaluate('events.at(-1)[1].inviteParams') == {}
        game.locator(f'[data-room="{code}"]').click()
        allow_publication(game)
        expect(game.locator('#netmsg')).to_contain_text('Raum voll')
        expect(game.locator('[data-room]')).to_have_count(1)
        host.evaluate("peers.forEach(p => p.send(JSON.stringify({type:'leave'})))")
        expect(host.locator('.person')).to_have_count(1)
        expect(host.locator('html')).to_have_attribute('data-joinable', 'true')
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
    with parent_site() as parent, server(parent=parent) as (origin, db):
        page, game, _, sockets, errors = embedded(browser, parent, origin)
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
        friends(chrome)
        solo(chrome, False)
        solo(chrome, True)
        with launch(api) as other:
            race(chrome, other)
        lobby(chrome)
        outage(chrome)
