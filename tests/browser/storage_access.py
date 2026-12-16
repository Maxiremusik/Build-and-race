"""Audit the packaged game in fresh Chromium contexts with a disposable SQLite database.
Keep only operation categories and counts. No browser trace, real SDK, storage dump or HAR.
"""
from collections import Counter
from contextlib import closing, contextmanager
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from ui_wait import wait_until

from crazygames_fixture import SDK_URL
from leaderboard import COURSE

ROOT = Path(__file__).resolve().parents[2]
PROBE = """
if (location.pathname === '/' || location.pathname === '/crazygames') {
  const counts = window.audit = {};
  const count = window.countAccess = kind => counts[kind] = (counts[kind] || 0) + 1;
  const category = key => {
    if (key.includes('buildrace.allow.v1.')) return 'choice';
    if (['controls-learned', 'portal-visited', 'editor-preferences:v1', 'tips.v1'].some(k => key.endsWith(k))) return 'hints';
    if (key.endsWith('buildrace.portal-hub')) return 'hub';
    if (key === 'br.guest') return 'guest';
    if (key === 'br.local-driver') return 'recording-owner';
    if (key.endsWith('buildrace.publication.v1')) return 'publication';
    if (key.startsWith('br.room.')) return 'ticket';
    if (key.endsWith('records.v1')) return 'record';
    if (key.includes('build-race:track:')) return 'track';
    return 'game';
  };
  const list = Storage.prototype.key;
  Storage.prototype.key = function(index) {
    count('enumerate');
    return list.call(this, index);
  };
  for (const [method, op] of [['getItem', 'read'], ['setItem', 'write'], ['removeItem', 'delete']]) {
    const original = Storage.prototype[method];
    Storage.prototype[method] = function(key, ...args) {
      const store = this === window.sessionStorage ? 'tab' : 'local';
      count([store, category(key), op].join('.'));
      return original.call(this, key, ...args);
    };
  }
  const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  Object.defineProperty(document, 'cookie', {
    get() { count('cookie'); return cookie.get.call(this); },
    set(v) { count('cookie'); cookie.set.call(this, v); }
  });
}
"""
SDK = """
const saves = new Map();
window.CrazyGames = { SDK: {
  init() { countAccess('init'); },
  user: {
    systemInfo: {locale: 'de-DE'},
    getUser: async () => null,
    addAuthListener(fn) { window.login = fn; }
  },
  get ad() { countAccess('ad'); },
  get data() {
    countAccess('module');
    return {
      getItem(key) { countAccess('sdk.read'); return saves.get(key) ?? null; },
      setItem(key, raw) {
        countAccess('sdk.write');
        if (/br[.]guest|br[.]room|allow[.]v1|samples|inputs|preview/.test(raw)) countAccess('leak');
        saves.set(key, raw);
      }
    };
  }
}};
"""


@contextmanager
def server(backend='online', parent='', **settings):
    with tempfile.TemporaryDirectory() as directory:
        command = """import('./build/server/index.js').then(async ({createRaceServer}) => {
          const app = createRaceServer({dataDir: process.argv[1], backend: process.argv[2], frameAncestors: process.argv[3]});
          console.log((await app.listen(0, '127.0.0.1')).port);
          process.once('SIGTERM', () => app.close());
        })"""
        with subprocess.Popen(['node', '-e', command, directory, backend, parent], cwd=ROOT, text=True,
                              env={**os.environ, **settings}, stdout=subprocess.PIPE) as process:
            try:
                port = int(process.stdout.readline())
                with closing(sqlite3.connect(f'file:{directory}/build-race.sqlite?mode=ro', uri=True)) as db:
                    yield f'http://127.0.0.1:{port}', db
            finally:
                process.terminate()


def rows(db):
    return tuple(db.execute(f'SELECT count(*) FROM {table}').fetchone()[0] for table in
                 ('guests', 'tracks', 'results', 'best_runs', 'best_replays', 'community_tracks', 'community_votes',
                  'reports', 'automod', 'restrictions'))


def action(game, name):
    game.locator(f'[data-act="{name}"]').click()


def choose(game, enabled, portal, save=True):
    action(game, 'settings')
    game.locator('.storage-options summary').click()
    expect(game.locator('input[name=sync]')).to_have_count(2 if portal else 0)
    for purpose in (['hints', 'sync'] if portal else ['hints']):
        game.locator(f'input[name={purpose}][value={str(enabled).lower()}]').check()
    action(game, 'saveprefs' if save else 'close')


def check(browser, portal, blocked=False):
    with server() as (origin, db), browser.new_context(locale='de-DE', viewport={'width': 690, 'height': 380}) as context:
        page = context.new_page()
        traffic = Counter()
        page.set_default_timeout(60000)
        page.on('pageerror', lambda _: traffic.update(['error']))
        page.on('websocket', lambda _: traffic.update(['ws']))
        page.on('response', lambda res: traffic.update(['cookie']) if res.header_value('set-cookie') else None)
        context.add_init_script(PROBE)
        if blocked:
            page.add_init_script("""
            for (const key of ['localStorage', 'sessionStorage'])
              Object.defineProperty(window, key, { get() { throw new DOMException('blocked', 'SecurityError'); } });
            """)

        def route_request(route):
            req = route.request
            if req.url == SDK_URL:
                traffic['sdk'] += 1
                assert 'referer' not in req.headers
                return route.fulfill(content_type='text/javascript', body=SDK)
            if not req.url.startswith(origin + '/'):
                traffic['external'] += 1
                return route.abort()
            path = urlsplit(req.url).path
            if path == '/frame':
                return route.fulfill(content_type='text/html', body="""
                  <body style="margin:0"><iframe name="race" width="690" height="380" style="border:0"
                    sandbox="allow-scripts allow-same-origin allow-forms" src="/crazygames"></iframe>""")
            if path.startswith('/api/'):
                if path not in ('/api/community/rooms', '/api/community/tracks') or req.method != 'GET':
                    traffic['unexpected_api'] += 1
                headers = req.all_headers()
                if 'cookie' in headers or 'referer' in headers or (
                        'authorization' in headers and path != '/api/community/tracks'):
                    traffic['credentials'] += 1
            route.continue_()

        context.route('**/*', route_request)
        page.goto(origin + ('/frame' if portal else '/'))
        game = page.frame(name='race') if portal else page.main_frame
        game.locator('.storage-popup [data-dismiss]').click()
        game.locator('[data-skip]').click()
        if not portal:
            game.locator('#welcome-name').fill('Testfahrt')
        game.locator('.skip-drive').click()
        expect(game.locator('.avatar')).to_be_visible()
        expect(game.locator('dialog[open]')).to_have_count(0)

        def snapshot(optional=False):
            events = Counter(game.evaluate('window.audit'))
            assert not events['cookie'] and not events['ad'] and not events['leak']
            assert not context.cookies()
            assert not any(traffic[k] for k in ('error', 'cookie', 'credentials', 'unexpected_api', 'external')), traffic
            if not optional:
                assert not any(events[k] for k in ('module', 'sdk.read', 'sdk.write')), events
                assert not any('.hints.' in k for k in events), events
            return events

        assert snapshot()['init'] == int(portal) and traffic['sdk'] == int(portal)
        assert snapshot()['local.hub.write'] == int(portal and not blocked)
        assert not traffic['ws'] and not any(rows(db))
        choose(game, True, portal, save=False)
        assert not snapshot()['local.choice.write']
        choose(game, False, portal)
        action(game, 'tracks')
        game.locator('#file').set_input_files(dict(name='test.json', mimeType='application/json',
                                                    buffer=json.dumps(COURSE).encode()))
        game.locator('.track-card').filter(has_text=COURSE['name']).click()
        action(game, 'drive')
        game.locator('.br-countdown').wait_for()
        page.keyboard.down('ArrowUp')
        game.locator('.br-share-run').wait_for(timeout=90000)
        page.keyboard.up('ArrowUp')
        events = snapshot()
        assert not events['local.guest.write'] and not traffic['ws'] and not any(rows(db))
        if not blocked:
            assert events['local.record.write'] and events['local.track.write'] and events['local.recording-owner.write']
            assert events['enumerate']
        game.get_by_role('button', name='Hauptmenü').click()
        if blocked:
            action(game, 'tracks')
            expect(game.locator('.track-card').filter(has_text=COURSE['name'])).to_be_visible()
            snapshot()
            print('PASS', 'iframe' if portal else 'web', 'blocked storage, local import and finish')
            return

        choose(game, True, portal)
        action(game, 'mute')
        game.evaluate("window.dispatchEvent(new Event('online'))")
        action(game, 'quick-build')
        action(game, 'empty')
        game.get_by_role('button', name='Losbauen').click()
        game.locator('[data-tool=exit]').click()
        game.get_by_role('button', name='Zum Hauptmenü').click()
        events = snapshot(optional=True)
        assert events['local.hints.read'] and events['local.hints.write'], events
        assert all(bool(events[k]) == portal for k in ('module', 'sdk.read', 'sdk.write'))
        assert not any(rows(db)) and not traffic['ws']
        if portal:
            # No grant follows a login. The original guest's choice survives logout.
            game.evaluate("login({userId:'synthetic'})")
            expect(game.locator('html')).to_have_attribute('data-driver', 'account')
            action(game, 'mute')
            game.evaluate("window.dispatchEvent(new Event('online'))")
            after_login = snapshot(optional=True)
            assert all(after_login[k] == events[k] for k in ('module', 'sdk.read', 'sdk.write'))
            game.evaluate('login(null)')
            expect(game.locator('html')).to_have_attribute('data-driver', 'guest')
            assert snapshot(optional=True)['module'] > events['module']

        # Leave an old form open in this tab while another tab revokes.
        action(game, 'settings')
        other = context.new_page()
        other.goto(page.url)
        peer = other.frame(name='race') if portal else other.main_frame
        expect(peer.locator('[data-act=settings]')).to_be_visible()
        # The first tab skipped the sharing question. Saving other settings is independent.
        peer.locator('[data-share=false]').click()
        expect(peer.locator('.storage-popup')).to_have_count(0)
        choose(peer, False, portal)
        game.evaluate("Object.keys(audit).forEach(k => delete audit[k])")
        action(game, 'saveprefs')
        action(game, 'mute')
        game.evaluate("window.dispatchEvent(new Event('online'))")
        page.wait_for_timeout(1100)
        snapshot()
        if portal:
            # The original tab must start syncing again without saving its own form or reloading.
            choose(peer, True, portal)
            wait_until(game, "() => audit['sdk.read'] > 0", timeout=10000)
            writes = snapshot(optional=True)['sdk.write']
            action(game, 'mute')
            wait_until(game, "n => audit['sdk.write'] > n", arg=writes, timeout=10000)
            choose(peer, False, portal)
            game.evaluate("Object.keys(audit).forEach(k => delete audit[k])")
        other.close()
        page.reload()
        game = page.frame(name='race') if portal else page.main_frame
        action(game, 'mode-single')
        action(game, 'resume')
        game.locator('.br-share-run').wait_for()
        game.get_by_role('button', name='Hauptmenü').click()
        snapshot()
        assert not any(rows(db))

        action(game, 'mode-online')
        action(game, 'create')
        game.locator('[data-decision=cancel]').click()
        expect(game.locator('.decision')).to_have_count(0)
        action(game, 'create')
        game.locator('[data-decision=deny]').click()
        expect(game.locator('.decision')).to_have_count(0)
        assert not traffic['ws'] and not any(rows(db))
        action(game, 'create')
        expect(game.locator('#netmsg [data-act=publication]')).to_be_visible()
        expect(game.locator('#netmsg')).to_contain_text('Du bleibst privat.')
        expect(game.locator('.decision')).to_have_count(0)
        action(game, 'publication')
        expect(game.locator('.decision')).to_contain_text('Freigabe abgelehnt')
        game.locator('[data-decision=allow]').click()
        expect(game.locator('#netmsg')).to_have_text('Freigabe aktiv')
        assert not traffic['ws'] and not any(rows(db))
        action(game, 'create')
        game.locator('.room-code').wait_for()
        action(game, 'exitroom')
        action(game, 'mode-online')
        expect(game.locator('[data-act=reload-rooms]')).to_be_enabled()
        events = snapshot()
        assert events['local.guest.write'] and events['tab.ticket.write'] and events['tab.ticket.delete']
        assert events['local.publication.write']
        assert traffic['ws'] == 1 and rows(db)[0] == 1 and not any(rows(db)[1:])
        print('PASS', 'iframe' if portal else 'web', 'default, decline, private finish, grant, cross-tab revoke, reload, lobby')


def cross_site_choices(browser):
    # Two virtual HTTPS sites, served exclusively from the disposable local build.
    parent, site = 'https://portal.example', 'https://game.example'
    with server(parent=parent) as (origin, _), browser.new_context(locale='de-DE') as context:
        page = context.new_page()
        page.add_init_script(PROBE)
        page.add_init_script("""
            for (const key of ['localStorage', 'sessionStorage'])
              Object.defineProperty(window, key, { get() { throw new DOMException('blocked', 'SecurityError'); } });
        """)
        user = None
        instant = False
        unexpected = []

        def route_request(route):
            req = route.request
            if req.url == parent + '/':
                return route.fulfill(content_type='text/html', body=f"""
                    <iframe name="race" sandbox="allow-scripts allow-same-origin"
                        width="960" height="540" src="{site}/crazygames"></iframe>""")
            if req.url == SDK_URL:
                script = SDK.replace('getUser: async () => null', 'getUser: async () => (' + json.dumps(user) + ')')
                if instant:
                    script += 'window.CrazyGames.SDK.game = { isInstantMultiplayer: true };'
                return route.fulfill(content_type='text/javascript', body=script)
            if req.url.startswith(site + '/'):
                if 'cookie' in req.all_headers() and urlsplit(req.url).path != '/crazygames':
                    unexpected.append('cookie outside portal')
                return route.fulfill(response=route.fetch(url=origin + req.url[len(site):]))
            unexpected.append('external request')
            route.abort()

        page.route('**/*', route_request)

        attempts = []

        def reject_room(socket):
            attempts.append(socket.url)
            socket.on_message(lambda _: socket.close(code=1008, reason='Raum nicht gefunden'))

        page.route_web_socket('wss://game.example/ws', reject_room)

        def start():
            if page.url == parent + '/':
                page.reload()
            else:
                page.goto(parent)
            game = page.frame(name='race')
            expect(game.locator('html')).to_have_attribute('data-driver', 'account' if user else 'guest')
            expect(game.locator('[data-first-drive]')).to_be_visible()
            return game

        def try_room(game):
            expect(game.locator('.storage-popup')).to_have_count(0)
            game.locator('[data-skip]').click()
            game.locator('.skip-drive').click()
            action(game, 'mode-online')
            game.locator('#code').fill('ABC123')
            action(game, 'join')
            return game

        def check_sharing(game):
            nonlocal instant
            before = len(attempts)
            try_room(game).locator('[data-decision=deny]').click()
            expect(game.locator('.decision')).to_have_count(0)
            instant = True
            page.reload()
            party = page.frame(name='race')
            expect(party.locator('#notice')).to_contain_text('Freigabe ändern')
            expect(party.locator('dialog[open]')).to_have_count(0)
            instant = False
            game = try_room(start())
            expect(game.locator('#netmsg [data-act=publication]')).to_be_visible()
            expect(game.locator('.decision')).to_have_count(0)
            assert len(attempts) == before
            action(game, 'publication')
            game.locator('[data-decision=allow]').click()
            expect(game.locator('#netmsg')).to_have_text('Freigabe aktiv')
            expect(game.locator('#code')).to_have_value('ABC123')
            game = try_room(start())
            expect(game.locator('#netmsg')).to_contain_text('Raum geschlossen oder Code falsch')
            expect(game.locator('.decision')).to_have_count(0)
            assert len(attempts) == before + 1

        guest = start()
        assert not context.cookies() and not guest.evaluate('audit.module')
        guest.locator('[data-accept]').click()
        guest.locator('[data-dismiss]').click()
        guest = start()
        expect(guest.locator('[data-accept]')).to_have_count(0)
        guest.locator('[data-share=false]').click()
        guest = start()
        expect(guest.locator('.storage-popup')).to_have_count(0)
        assert guest.evaluate('audit["sdk.read"] > 0')
        check_sharing(guest)

        user = dict(username='Pilot', __dangerousUserId='synthetic-id')
        account = start()
        assert not account.evaluate('audit.module')
        account.locator('[data-reject]').click()
        account.locator('[data-share=true]').click()
        account = start()
        expect(account.locator('.storage-popup')).to_have_count(0)
        assert not account.evaluate('audit.module')
        check_sharing(account)
        cookies = context.cookies()
        assert cookies and all(c['secure'] and c['path'] == '/crazygames' and c['partitionKey'] == parent
                               and (c['value'] == 'true' if c['name'].endswith('-publication.v1') else c['value'] in ('0', '1'))
                               and 'synthetic-id' not in c['name']
                               and 'Pilot' not in c['name'] for c in cookies)
        user = None
        guest = start()
        expect(guest.locator('.storage-popup')).to_have_count(0)
        assert guest.evaluate('audit["sdk.read"] > 0')
        context.clear_cookies()
        expect(start().locator('[data-accept]')).to_be_visible()
        assert not unexpected, unexpected
        print('PASS cross-site portal, blocked Web Storage, startup and lobby choices, profile isolation and clear')


if __name__ == '__main__':
    with sync_playwright() as api, api.chromium.launch(
        executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
    ) as browser:
        cross_site_choices(browser)
        for embedded in (False, True):
            check(browser, embedded)
            check(browser, embedded, blocked=True)
