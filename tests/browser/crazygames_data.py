"""Build and start the game first. SDK data is simulated, never sent to CrazyGames."""
import json
import os
import shutil
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from crazygames_fixture import SDK_URL

origin = os.getenv('BR_URL', 'http://127.0.0.1:3000').rstrip('/')
launch = dict(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
              args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
errors = []


def embed(context, cloud, blocked=False):
    page = context.new_page()
    page.set_default_timeout(45000)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route(origin + '/frame', lambda route: route.fulfill(content_type='text/html', body="""
      <iframe sandbox="allow-scripts allow-same-origin allow-forms"
        name="race" width="1100" height="680" src="/crazygames"></iframe>"""))
    if blocked:
        page.add_init_script("""if (window !== top) {
          for (const key of ['localStorage', 'sessionStorage'])
            Object.defineProperty(window, key, { get() { throw new DOMException('blocked', 'SecurityError'); } });
        }""")
    page.route(SDK_URL, lambda route: route.fulfill(content_type='text/javascript', body="""
      window.cloud = """ + json.dumps(cloud) + """;
      let loaded = false;
      window.CrazyGames = {SDK: {
        init: async () => { loaded = true; },
        user: {
          getUser: async () => ({userId:'a', username:'Fahrer'}),
          addAuthListener: fn => { window.login = fn; }
        },
        data: {
          getItem(key) { if (!loaded) throw Error(); return cloud[key] ?? null; },
          setItem(key, raw) {
            if (window.interrupt) throw Error('offline');
            cloud[key] = raw;
          }
        }
      }};"""))
    page.goto(origin + '/frame')
    return page, page.frame(name='race')


def race(context):
    page, game = embed(context, {})
    expect(game.locator('#welcome-name')).to_have_value('Fahrer')
    game.locator('#welcome-name').press('Enter')
    game.locator('[data-act=tracks]').click()
    track = dict(schema=1, name='Testfahrt', theme='coast', tiles=[
        dict(id=f't{z}', x=0, z=z, rot=0, h=0,
             type={0: 'start', 5: 'checkpoint', 9: 'finish'}.get(z, 'straight'),
             **({'order': 1} if z == 5 else {})) for z in range(10)])
    game.locator('#file').set_input_files(dict(
        name='test.json', mimeType='application/json', buffer=json.dumps(track).encode()))
    game.locator('.track-card').filter(has_text='Testfahrt').click()
    game.locator('[data-act=drive]').click()
    game.locator('.br-countdown').wait_for()
    page.keyboard.down('ArrowUp')
    game.locator('.br-result-dialog').wait_for(timeout=90000)
    page.keyboard.up('ArrowUp')
    game.evaluate("window.dispatchEvent(new Event('online'))")
    cloud = game.evaluate('cloud')
    doc = json.loads(next(iter(cloud.values())))
    best = next(iter(doc['records'].values()))
    assert len(best['splits']) == 2 and 'samples' not in best
    assert 'preview' not in doc['tracks'][0]
    game.evaluate('window.interrupt = true')
    game.get_by_role('button', name='Hauptmenü').click()
    game.locator('[data-act=mute]').click()
    game.evaluate("window.dispatchEvent(new Event('online'))")
    expect(game.locator('#notice')).to_contain_text('CrazyGames-Speicherung')
    assert game.evaluate('cloud') == cloud
    return cloud, best['time']


def reload(context, cloud):
    page, game = embed(context, cloud)
    mute = game.locator('[data-act=mute]')
    expect(mute).to_have_attribute('aria-pressed', 'true')
    game.evaluate("window.dispatchEvent(new Event('online'))")
    recovered = game.evaluate('cloud')
    assert json.loads(next(iter(recovered.values())))['settings']['muted']
    page.reload()
    expect(page.frame(name='race').locator('.avatar')).to_contain_text('Fahrer')
    return recovered


def second_device(context, cloud, best):
    page, game = embed(context, cloud, blocked=True)
    expect(game.locator('[data-act=mute]')).to_have_attribute('aria-pressed', 'true')
    game.locator('[data-act=tracks]').click()
    game.locator('.track-card').filter(has_text='Testfahrt').click()
    expect(game.locator('.record')).to_contain_text(f'{best:.2f} s')
    game.evaluate("login({userId:'b', username:'Fahrer'})")
    expect(game.locator('#welcome-name')).to_be_visible()
    game.locator('#welcome-name').press('Enter')
    game.locator('[data-act=tracks]').click()
    expect(game.locator('.track-card').filter(has_text='Testfahrt')).to_have_count(0)
    game.evaluate("login(null)")
    expect(game.locator('#welcome-name')).to_have_value('')
    game.locator('#welcome-name').fill('Gast')
    game.locator('#welcome-name').press('Enter')
    game.locator('[data-act=mode-editor]').click()
    game.locator('[data-act=empty]').click()
    game.get_by_role('button', name='Losbauen').click()
    game.locator('[data-tool=file]').click()
    example = Path(__file__).resolve().parents[2] / 'examples' / 'caldera-rift.json'
    game.locator('.ed-import').set_input_files(str(example))
    game.locator('.ed-import').wait_for(state='detached')
    game.locator('[data-tool=file]').click()
    game.locator('[data-tool=save]').click()
    expect(game.locator('.ed-message')).to_contain_text('Sitzung')
    game.locator('[data-tool=file]').click()
    downloads = []
    page.on('download', lambda download: downloads.append(download))
    game.locator('[data-tool=export]').click()
    game.locator('[data-tool=selectJson]').click()
    assert json.loads(game.locator('.ed-json').input_value()) == json.loads(example.read_text())
    assert game.locator('.ed-json').evaluate('el => el.selectionEnd === el.value.length')
    assert not downloads


with sync_playwright() as api, tempfile.TemporaryDirectory() as profile:
    with api.chromium.launch_persistent_context(profile, **launch) as device:
        snapshot, time = race(device)
    with api.chromium.launch_persistent_context(profile, **launch) as reopened:
        recovered = reload(reopened, snapshot)
    with api.chromium.launch(**launch) as other:
        second_device(other.new_context(), recovered, time)
    assert not errors, errors
    print('PASS: simulated Data Module, race, restart, offline write, guest, two accounts, blocked storage and JSON')
