"""Optional local SDK v3 check. Pass the official file, never a production URL."""
import hashlib
import os
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from profiles import start_private
from playwright.sync_api import sync_playwright, expect

from crazygames_fixture import SDK_URL

origin = os.getenv('BR_URL', 'http://127.0.0.1:3000').rstrip('/')
site = urlsplit(origin)
if site.scheme != 'http' or site.hostname not in ('localhost', '127.0.0.1', '::1') or site.path:
    raise SystemExit('Use the local game server for this check.')
source = Path(sys.argv[1]).read_bytes()
print('SDK SHA-256', hashlib.sha256(source).hexdigest())
errors, scripts = [], []


def route(request):
    url = request.request.url
    if url == SDK_URL:
        scripts.append(url)
        request.fulfill(content_type='text/javascript', body=source)
    elif url.startswith(origin + '/'):
        request.continue_()
    else:
        errors.append('Unexpected external request')
        request.abort()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    try:
        page = browser.new_page(locale='de-CH', viewport={'width': 907, 'height': 510}, service_workers='block')
        page.on('pageerror', lambda error: errors.append(error.name))
        page.route('**/*', route)
        page.add_init_script("""window.violations = [];
          addEventListener('securitypolicyviolation', e => violations.push(e.effectiveDirective));""")
        page.goto(origin + '/crazygames?muteAudio=true&disableChat=true')
        page.locator('[data-first-drive]').wait_for(timeout=15000)
        state = page.evaluate("""() => {
          const sdk = window.CrazyGames.SDK;
          const url = new URL(sdk.game.inviteLink({room:'ABC234'}));
          return [sdk.environment, sdk.game.settings.muteAudio, sdk.game.settings.disableChat,
                  url.searchParams.get('czy_invite_params'), typeof sdk.data.getItem,
                  typeof sdk.data.setItem, sdk.user.systemInfo.device.type];
        }""")
        assert state[:6] == ['local', True, True, 'room=ABC234', 'function', 'function'], state
        expect(page.locator('html')).to_have_attribute('data-device', state[6])
        expect(page.locator('[data-sound]')).to_be_hidden()
        start_private(page)
        page.locator('[data-first-drive]').click()
        expect(page.locator('.br-play')).to_have_attribute('data-lesson', 'gas', timeout=45000)
        assert page.locator('.br-world canvas').evaluate("c => !!c.getContext('webgl2')")
        page.locator('.br-race-tools button').last.click()
        expect(page.locator('.br-dialog')).to_be_visible()
        violations = page.evaluate('violations')
        assert scripts == [SDK_URL] and not violations and not errors, (scripts, violations, errors)
        print('PASS SDK local, one load, settings, invite format, Data API, WebGL training, pause and CSP')
    finally:
        browser.close()
