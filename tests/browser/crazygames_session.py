"""Run against a local production build. The SDK request is fulfilled in Chromium."""
import os
import shutil
import time

from playwright.sync_api import expect, sync_playwright
from crazygames_fixture import SDK_URL, mock_sdk
from profiles import returning_driver

origin = os.getenv('BR_URL', 'http://127.0.0.1:3000').rstrip('/')


def wait_for(game, condition):
    # Playwright's wait_for_function uses eval on each animation frame.
    # Poll from the test runner so the portal can keep its strict script policy.
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        if game.evaluate(condition):
            return
        game.wait_for_timeout(50)
    raise AssertionError(f'Timed out waiting for {condition}')


def run(browser):
    page = browser.new_page(locale='de-DE', viewport={'width': 1100, 'height': 750})
    errors, requests = [], []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('request', lambda request: requests.append(request.url))
    returning_driver(page)
    mock_sdk(page)
    page.add_init_script("""if (window !== top) {
      // Observe the actual Web Audio output, including cues and highlights.
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function(target, ...args) {
        if (target === this.context.destination) window.master = this.gain;
        return connect.call(this, target, ...args);
      };
      const tiles = Array.from({length: 10}, (_, z) => ({
        id: 'tile-' + z, x: 0, z, h: 0, rot: 0,
        type: z === 0 ? 'start' : z === 5 ? 'checkpoint' : z === 9 ? 'finish' : 'straight',
        ...(z === 5 ? {order: 1} : {})
      }));
      const track = {schema: 1, name: 'Teststrecke', theme: 'coast', tiles};
      localStorage.setItem('build-race:track:test', JSON.stringify({id: 'test', track, updated: 1}));
      localStorage.setItem('buildrace.settings', JSON.stringify({quality: 'low', volume: .6, weather: 'rain'}));
    }""")
    page.goto(origin + '/?platform=crazygames&ads=1')
    page.get_by_text('Lokal spielbereit', exact=True).wait_for()
    assert SDK_URL not in requests
    page.route(origin + '/parent', lambda route: route.fulfill(content_type='text/html', body="""
      <button id="outside">Outside</button>
      <iframe name="game" width="900" height="560" src="/crazygames/?ads=1"></iframe>
      <div style="height:1500px"></div>"""))
    page.goto(origin + '/parent')
    game = page.frame(name='game')
    game.get_by_text('Lokal spielbereit', exact=True).wait_for()
    assert requests.count(SDK_URL) == 1
    loads = ['init', 'loadingStart', 'loadingStop']
    assert game.evaluate('sdkEvents') == loads
    expect(game.locator('html')).to_have_attribute('data-device', 'tablet')

    mute = game.locator('[data-act=mute]')
    mute.click()
    game.evaluate("hostUser({userId:'a', username:'Pilot'})")
    expect(game.locator('.avatar')).to_contain_text('Gastfahrer')
    expect(game.locator('#welcome-name')).to_have_count(0)
    game.locator('[data-act=profile]').click()
    expect(game.locator('#pname')).to_have_value('Gastfahrer')
    game.locator('#pname').fill('Alice')
    game.locator('[data-act=publication]').click()
    game.locator('[data-decision=allow]').click()
    game.locator('[data-act=save]').click()
    expect(mute).to_have_attribute('aria-pressed', 'false')
    game.evaluate("hostUser({userId:'b', username:'Pilot'})")
    expect(game.locator('.avatar')).to_contain_text('Gastfahrer')
    expect(game.locator('#welcome-name')).to_have_count(0)
    game.locator('[data-act=profile]').click()
    game.locator('[data-act=publication]').click()
    expect(game.locator('.decision')).to_contain_text('Noch keine Freigabe')
    game.locator('[data-decision=deny]').click()
    game.evaluate("hostUser({userId:'a', username:'Pilot'})")
    expect(game.locator('.avatar')).to_contain_text('Alice')
    game.locator('[data-act=profile]').click()
    game.locator('[data-act=publication]').click()
    expect(game.locator('.decision')).to_contain_text('Freigabe aktiv')
    game.locator('[data-decision=deny]').click()
    game.locator('[data-act=publication]').click()
    expect(game.locator('.decision')).to_contain_text('Freigabe abgelehnt')
    game.evaluate('hostUser(null)')
    expect(game.locator('.decision')).to_have_count(0)
    expect(game.locator('.avatar')).to_contain_text('Testfahrer')
    expect(mute).to_have_attribute('aria-pressed', 'true')
    game.evaluate('hostSettings({muteAudio:true})')
    mute.click()
    expect(mute).to_have_attribute('aria-pressed', 'false')
    assert game.evaluate("JSON.parse(localStorage.getItem('buildrace.settings')).volume") == .6
    game.locator('[data-act=tracks]').click()
    game.locator('.track-card').filter(has_text='Teststrecke').click()
    game.locator('[data-act=drive]').click()
    countdown = game.locator('.br-countdown')
    countdown.wait_for()
    wait_for(game, 'window.master && master.value === 0')
    outside = page.locator('#outside')
    resume = game.get_by_role('button', name='Weiterspielen')
    # Pause immediately. Waiting for a stable click target can outlast the
    # entire countdown when Chromium uses software rendering.
    page.keyboard.press('Escape')
    resume.wait_for()
    # The paused HUD is hidden behind the menu. The frozen countdown must
    # still be there when focus and visibility change.
    expect(countdown).to_be_hidden()
    outside.click()
    number = countdown.text_content()
    assert number and number.isdigit(), number
    # Focus and visibility can return in a different order.
    game.evaluate("""() => {
      Object.defineProperty(document, 'hidden', {value:true, configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      document.querySelector('.br-primary').click();
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    page.wait_for_timeout(3200)
    expect(resume).to_be_visible()
    assert countdown.text_content() == number
    events = game.evaluate('sdkEvents')
    assert events == loads, events
    resume.click()
    wait_for(game, "sdkEvents.at(-1) === 'start'")
    game.evaluate('hostSettings({muteAudio:false})')
    wait_for(game, 'master.value > .2')
    race_mute = game.locator('.br-mute')
    race_mute.click()
    wait_for(game, 'master.value === 0')
    game.evaluate('hostSettings({muteAudio:true}); hostSettings({muteAudio:false})')
    assert game.evaluate('master.value') == 0
    race_mute.click()
    wait_for(game, 'master.value > .2')
    page.keyboard.press('r')
    assert game.evaluate("""() => {
      const press = (el, code) => {
        const taken = !el.dispatchEvent(new KeyboardEvent('keydown', {code, cancelable:true, bubbles:true}));
        el.dispatchEvent(new KeyboardEvent('keyup', {code, bubbles:true}));
        return taken;
      };
      const input = document.body.appendChild(document.createElement('input'));
      const ok = !press(input, 'Space') && !press(input, 'ArrowDown') && !press(document.body, 'Tab')
        && press(document.body, 'Space') && press(document.body, 'ArrowDown');
      input.remove();
      return ok;
    }""")
    scroll = page.evaluate('scrollY')
    page.keyboard.down('ArrowUp')
    wait_for(game, "Number(document.querySelector('.br-gauge strong').textContent) >= 10")
    expect(game.locator('.br-touch')).to_be_hidden()
    outside.click()
    page.keyboard.up('ArrowUp')
    resume.wait_for()
    wait_for(game, 'master.value === 0')
    assert game.evaluate('!document.hidden && !document.hasFocus()')
    saved = "JSON.parse(localStorage.getItem('buildrace.single.race.v2'))"
    before = game.evaluate(saved)
    assert before['car']['speed'] > 0
    game.locator('.br-dialog h2').click()
    # Another interruption must not close the menu, even as focus comes back.
    game.evaluate("""window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));""")
    game.get_by_role('button', name='Einstellungen').click()
    game.locator('[data-pref=volume]').fill('0.7')
    game.locator('[data-act=saveprefs]').click()
    page.wait_for_timeout(450)
    assert before == game.evaluate(saved)
    assert game.evaluate('master.value') == 0
    assert game.evaluate('sdkEvents') == loads + ['start', 'stop']
    resume.click()
    wait_for(game, 'master.value > .26')
    page.wait_for_timeout(500)
    # The car must not accelerate from the pre-blur key or jump to the finish.
    assert int(game.locator('.br-gauge strong').inner_text()) <= round(before['car']['speed'] * 3.6) + 1
    page.keyboard.down('ArrowUp')
    game.locator('.br-result-dialog').wait_for(timeout=60000)
    page.keyboard.up('ArrowUp')
    expected = loads + ['start', 'stop', 'start', 'stop']
    assert game.evaluate('sdkEvents') == expected
    assert page.evaluate('scrollY') == scroll
    game.get_by_role('button', name='Highlights ansehen').click()
    game.evaluate('hostSettings({muteAudio:true})')
    wait_for(game, 'master.value === 0')
    game.get_by_role('button', name='Hauptmenü').wait_for()
    game.get_by_role('button', name='Hauptmenü').click()
    expect(mute).to_have_attribute('aria-pressed', 'false')
    assert game.evaluate('sdkEvents') == expected
    assert requests.count(SDK_URL) == 1
    assert not errors, errors
    print('PASS: accounts, SDK once, focus, clock, sound, inputs, finish, highlights, no ads', expected)


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
    try:
        run(browser)
    finally:
        browser.close()
