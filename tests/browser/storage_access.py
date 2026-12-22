"""Audit the packaged game in fresh Chromium contexts with a disposable SQLite database.
Keep only operation categories and counts. No browser trace, storage dump or HAR.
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
from leaderboard import COURSE

ROOT = Path(__file__).resolve().parents[2]
PROBE = """
if (location.pathname === '/') {
  const counts = window.audit = {};
  const count = kind => counts[kind] = (counts[kind] || 0) + 1;
  const category = key => {
    if (key.includes('buildrace.allow.v1.')) return 'choice';
    if (['controls-learned', 'editor-preferences:v1', 'tips.v1'].some(k => key.endsWith(k))) return 'hints';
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


@contextmanager
def server(backend='online', **settings):
    with tempfile.TemporaryDirectory() as directory:
        command = """import('./build/server/index.js').then(async ({createRaceServer}) => {
          const app = createRaceServer({dataDir: process.argv[1], backend: process.argv[2]});
          console.log((await app.listen(0, '127.0.0.1')).port);
          process.once('SIGTERM', () => app.close());
        })"""
        with subprocess.Popen(['node', '-e', command, directory, backend], cwd=ROOT, text=True,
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


def choose(game, enabled, save=True):
    action(game, 'settings')
    game.locator('.storage-options summary').click()
    game.locator(f'input[name=hints][value={str(enabled).lower()}]').check()
    action(game, 'saveprefs' if save else 'close')


def check(browser, blocked=False):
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
            if not req.url.startswith(origin + '/'):
                traffic['external'] += 1
                return route.abort()
            path = urlsplit(req.url).path
            if path.startswith('/api/'):
                if path not in ('/api/community/rooms', '/api/community/tracks') or req.method != 'GET':
                    traffic['unexpected_api'] += 1
                headers = req.all_headers()
                if 'cookie' in headers or 'referer' in headers or (
                        'authorization' in headers and path != '/api/community/tracks'):
                    traffic['credentials'] += 1
            route.continue_()

        context.route('**/*', route_request)
        page.goto(origin)
        game = page.main_frame
        game.locator('.storage-popup [data-dismiss]').click()
        game.locator('[data-skip]').click()
        game.locator('#welcome-name').fill('Testfahrt')
        game.locator('.skip-drive').click()
        expect(game.locator('.avatar')).to_be_visible()
        expect(game.locator('dialog[open]')).to_have_count(0)

        def snapshot(optional=False):
            events = Counter(game.evaluate('window.audit'))
            assert not events['cookie']
            assert not context.cookies()
            assert not any(traffic[k] for k in ('error', 'cookie', 'credentials', 'unexpected_api', 'external')), traffic
            if not optional:
                assert not any('.hints.' in k for k in events), events
            return events

        snapshot()
        assert not traffic['ws'] and not any(rows(db))
        choose(game, True, save=False)
        assert not snapshot()['local.choice.write']
        choose(game, False)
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
            print('PASS', 'blocked storage, local import and finish')
            return

        choose(game, True)
        action(game, 'mute')
        action(game, 'quick-build')
        action(game, 'empty')
        game.get_by_role('button', name='Losbauen').click()
        game.locator('[data-tool=exit]').click()
        game.get_by_role('button', name='Zum Hauptmenü').click()
        events = snapshot(optional=True)
        assert events['local.hints.read'] and events['local.hints.write'], events
        assert not any(rows(db)) and not traffic['ws']

        # Leave an old form open in this tab while another tab revokes.
        action(game, 'settings')
        other = context.new_page()
        other.goto(page.url)
        peer = other.main_frame
        expect(peer.locator('[data-act=settings]')).to_be_visible()
        # The first tab skipped the sharing question. Saving other settings is independent.
        peer.locator('[data-share=false]').click()
        expect(peer.locator('.storage-popup')).to_have_count(0)
        choose(peer, False)
        game.evaluate("Object.keys(audit).forEach(k => delete audit[k])")
        action(game, 'saveprefs')
        action(game, 'mute')
        snapshot()
        other.close()
        page.reload()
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
        print('PASS', 'default, decline, private finish, grant, cross-tab revoke, reload, lobby')


if __name__ == '__main__':
    with sync_playwright() as api, api.chromium.launch(
        executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
    ) as browser:
        check(browser)
        check(browser, blocked=True)
