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
          systemInfo: {locale:'en-US'},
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


def web_popup(context):
    page = context.new_page()
    page.goto(origin)
    popup = page.locator('.storage-popup')
    expect(popup).to_be_visible()
    assert popup.evaluate("el => el.matches(':modal') && el.contains(document.activeElement)")
    expect(popup.locator('input[name=sync]')).to_have_count(0)
    expect(popup.locator('input[name=autoShare][value=true]')).not_to_be_checked()
    hints = popup.locator('input[name=hints]')
    expect(hints).not_to_be_checked()
    hints.check()
    popup.locator('[data-dismiss]').click()
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.hints')") is None
    page.reload()
    hints.check()
    popup.locator('[data-save]').click()
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.hints')") == '1'
    page.reload()
    expect(page.locator('[data-skip]')).to_be_visible(timeout=15000)
    expect(popup).to_have_count(0)

    # A returning player may close the popup without changing a previous decision.
    page.evaluate("""() => {
        localStorage.setItem('buildrace.profile', JSON.stringify({name: 'Pilot'}));
        localStorage.removeItem('buildrace.allow.v1.autoShare');
    }""")
    page.set_viewport_size({'width': 640, 'height': 360})
    page.reload()
    expect(popup).to_be_visible()
    expect(hints).to_be_checked()
    popup.locator('input[name=autoShare][value=true]').check()
    page.keyboard.press('Escape')
    expect(popup).to_have_count(0)
    page.locator('[data-act=quick]').click(trial=True)
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.autoShare')") is None
    entry = page.locator('[data-act=storage]')
    entry.click()
    popup.locator('[data-reject]').click()
    expect(entry).to_be_focused()
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.hints')") == '0'
    entry.click()
    popup.get_by_role('button', name='Accept all', exact=True).click()
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.hints')") == '1'
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.autoShare')") == '0'
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.sync')") is None
    expect(popup).to_have_count(0)

    # Accepting storage must not re-enable sharing revoked in another tab.
    entry.click()
    popup.locator('input[name=autoShare][value=true]').check()
    popup.locator('[data-accept]').click()
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.autoShare')") == '1'
    entry.click()
    peer = context.new_page()
    peer.goto(origin)
    peer.locator('[data-act=storage]').click()
    peer.locator('.storage-popup [data-reject]').click()
    popup.locator('[data-accept]').click()
    assert page.evaluate("localStorage.getItem('buildrace.allow.v1.autoShare')") == '0'
    context.close()
    print('PASS website popup, dismiss, reload, Accept all and cross-tab withdrawal')


def immediate_start(context):
    page, game = embed(context, {})
    target = "localStorage.getItem('br.cg.a:buildrace.portal-hub')"
    expect(game.locator('[data-first-drive]')).to_be_visible(timeout=15000)
    assert game.evaluate(target) is None
    game.get_by_role('button', name='Accept all', exact=True).click()
    for purpose, expected in [('hints', '1'), ('sync', '1'), ('autoShare', '0')]:
        assert game.evaluate("p => localStorage.getItem('br.cg.a:buildrace.allow.v1.' + p)", purpose) == expected
    game.locator('[data-first-drive]').click()
    game.wait_for_function(target + " === 'true'")
    page.reload()
    expect(page.frame(name='race').locator('[data-act=quick]')).to_be_visible()
    page.close()
    print('PASS portal immediate start remembered without completing a lap')


def tutorial(context):
    page, game = embed(context, {})
    popup = game.locator('.storage-popup')
    expect(popup.locator('input[type=checkbox]')).to_have_count(2)
    expect(popup.locator('input[type=checkbox]:checked')).to_have_count(0)
    expect(popup.get_by_role('radio', name='Private')).to_be_checked()
    popup.get_by_role('radio', name='Public').check()
    expect(popup.locator('#visibility-info')).to_contain_text('automatically checks', use_inner_text=True)
    popup.locator('input[name=sync]').check()
    popup.locator('[data-reject]').click()
    for purpose in ('hints', 'sync', 'autoShare'):
        assert game.evaluate("p => localStorage.getItem('br.cg.a:buildrace.allow.v1.' + p)", purpose) == '0'
    game.locator('[data-skip]').click()
    game.locator('.skip-drive').click()
    expect(game.locator('.avatar')).to_have_text('Guest')
    target = "localStorage.getItem('br.cg.a:buildrace.portal-hub')"
    assert game.evaluate(target) == 'true'
    assert game.evaluate("localStorage.getItem('br.cg.a:buildrace.portal-visited')") is None
    assert game.evaluate("localStorage.getItem('br.cg.a:buildrace.profile')") is None
    page.reload()
    game = page.frame(name='race')
    expect(game.locator('[data-act=quick]')).to_be_visible()
    expect(game.locator('.intro, #welcome-profile, .br-lesson')).to_have_count(0)
    expect(game.locator('.storage-popup')).to_have_count(0)
    assert game.evaluate('cloud') == {}
    game.locator('[data-act=settings]').click()
    game.locator('.storage-options summary').click()
    expect(game.locator('input[name=hints][value=false]')).to_be_checked()
    expect(game.locator('input[name=sync][value=false]')).to_be_checked()
    expect(game.locator('#portal-hub')).to_be_checked()
    game.locator('#portal-hub').uncheck()
    game.locator('[data-act=saveprefs]').click()
    page.reload()
    game = page.frame(name='race')
    expect(game.locator('[data-first-drive]')).to_be_visible(timeout=15000)
    game.locator('[data-skip]').click()
    game.locator('.skip-drive').click()
    expect(game.locator('.avatar')).to_be_visible()
    assert game.evaluate(target) == 'false'
    page.close()
    print('PASS portal tutorial skipped, automatic resume and persistent opt-out without cloud or name')


def race(context):
    page, game = embed(context, {})
    game.locator('.storage-popup [data-reject]').click()
    game.locator('[data-skip]').click()
    game.locator('.skip-drive').click()
    expect(game.locator('.avatar')).to_have_text('Guest')
    expect(game.locator('#welcome-name')).to_have_count(0)
    enable_sync(game)
    game.locator('[data-act=profile]').click()
    expect(game.locator('#pname')).to_have_value('Guest')
    game.locator('#pname').fill('Testpilot')
    game.locator('[data-act=save]').click()
    game.locator('[data-act=settings]').click()
    game.locator('[data-pref=language]').select_option('de')
    game.locator('[data-pref=quality]').select_option('low')
    game.locator('[data-act=saveprefs]').click()
    expect(game.locator('html')).to_have_attribute('lang', 'de')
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
    assert doc['profile']['name'] == 'Testpilot' and doc['profile']['nameConfirmed']
    assert doc['settings']['language'] == 'de'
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
    expect(page.frame(name='race').locator('.avatar')).to_have_text('Testpilot')
    return recovered


def enable_sync(game):
    game.locator('[data-act=settings]').click()
    game.locator('.storage-options summary').click()
    game.locator('input[name=sync][value=true]').check()
    game.locator('[data-act=saveprefs]').click()


def second_device(context, cloud, best):
    page, game = embed(context, cloud, blocked=True)
    popup = game.locator('.storage-popup')
    popup.locator('input[name=sync]').check()
    popup.locator('[data-save]').click()
    expect(popup).to_have_count(0)
    expect(game.locator('.intro')).to_have_count(0)
    expect(game.locator('.avatar')).to_have_text('Testpilot')
    expect(game.locator('html')).to_have_attribute('lang', 'de')
    expect(game.locator('[data-act=mute]')).to_have_attribute('aria-pressed', 'true')
    game.locator('[data-act=tracks]').click()
    game.locator('.track-card').filter(has_text='Testfahrt').click()
    minutes, remainder = divmod(int(best * 1000 + 0.5), 60000)
    seconds, millis = divmod(remainder, 1000)
    expect(game.locator('.record')).to_have_text(
        f'Persönliche Bestzeit · {minutes}:{seconds:02d},{millis:03d}')
    game.evaluate("login({userId:'b', username:'Fahrer'})")
    expect(game.locator('.avatar')).to_have_text('Guest')
    expect(game.locator('html')).to_have_attribute('lang', 'en')
    expect(game.locator('#welcome-name')).to_have_count(0)
    game.locator('[data-act=tracks]').click()
    expect(game.locator('.track-card').filter(has_text='Testfahrt')).to_have_count(0)
    game.evaluate("login(null)")
    expect(game.locator('html')).to_have_attribute('data-driver', 'guest')
    expect(game.locator('.avatar')).to_have_text('Guest')
    expect(game.locator('#welcome-name')).to_have_count(0)
    game.locator('[data-act=mode-editor]').click()
    game.locator('[data-act=empty]').click()
    game.get_by_role('button', name='Start building').click()
    game.locator('[data-tool=file]').click()
    example = Path(__file__).resolve().parents[2] / 'examples' / 'caldera-rift.json'
    game.locator('.ed-import').set_input_files(str(example))
    game.locator('.ed-import').wait_for(state='detached')
    game.locator('[data-tool=file]').click()
    game.evaluate("""() => {
      HTMLCanvasElement.prototype.toDataURL = () => { throw new DOMException('blocked', 'SecurityError'); };
    }""")
    game.locator('[data-tool=save]').click()
    expect(game.locator('.ed-message')).to_contain_text('session')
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
        web_popup(other.new_context(viewport={'width': 360, 'height': 640}))
        immediate_start(other.new_context())
        tutorial(other.new_context())
        second_device(other.new_context(), recovered, time)
    assert not errors, errors
    print('PASS: simulated Data Module, race, restart, offline write, guest, two accounts, blocked storage and JSON')
