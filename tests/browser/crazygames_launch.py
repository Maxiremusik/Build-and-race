"""Basic Launch, cold production builds with a local SDK double. No portal traffic."""
import json
import os
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from crazygames_fixture import SDK_URL

ORIGIN = os.getenv('BR_URL', 'http://127.0.0.1:3000').rstrip('/')
SIZES = {
    'desktop': [(907, 510), (1216, 684), (1077, 606), (821, 462),
                (1366, 768), (1920, 1080), (1536, 864), (1280, 720)],
    'mobile': [(800, 450), (390, 844)],
    'tablet': [(1080, 607)],
}
SDK = """
const events = window.sdkEvents = [];
window.CrazyGames = {SDK: {
  init: async () => events.push('init'),
  user: {systemInfo: INFO, getUser: async () => ({username:'Test driver'})},
  game: {
    settings: {muteAudio:true, disableChat:true},
    loadingStart: () => events.push('loadingStart'), loadingStop: () => events.push('loadingStop'),
    gameplayStart() {
      events.push('start');
      document.documentElement.dataset.started = Math.round(performance.now());
    },
    gameplayStop() { events.push('stop'); }
  },
  get ad() { events.push('ad'); }
}};
"""


def check_layout(page, frame, size, edges, selectors):
    page.set_viewport_size(dict(zip(('width', 'height'), size)))
    problems = frame.evaluate("""async ([width, height, edges, selectors]) => {
      await document.fonts.ready;
      ['top','right','bottom','left'].forEach((edge, i) =>
        document.documentElement.style.setProperty('--safe-area-inset-' + edge, edges[i] + 'px'));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const [top, right, bottom, left] = edges;
      const issues = [], boxes = [];
      if (devicePixelRatio !== 1 || innerWidth !== width || innerHeight !== height)
        issues.push([devicePixelRatio, innerWidth, innerHeight]);
      for (const selector of selectors) {
        const el = document.querySelector(selector);
        const b = el?.getBoundingClientRect();
        if (!b?.width || !b.height || getComputedStyle(el).visibility === 'hidden' ||
            b.left < left - .5 || b.right > width - right + .5 ||
            b.top < top - .5 || b.bottom > height - bottom + .5)
          issues.push([selector, b?.toJSON()]);
        if (!b) continue;
        if (el.matches('button') && !el.contains(document.elementFromPoint(
            b.left + b.width/2, b.top + b.height/2))) issues.push(['covered', selector]);
        for (const [name, other] of boxes) {
          if (Math.min(other.right,b.right) - Math.max(other.left,b.left) > 1 &&
              Math.min(other.bottom,b.bottom) - Math.max(other.top,b.top) > 1)
            issues.push(['overlap', selector, name]);
        }
        boxes.push([selector, b]);
      }
      return issues;
    }""", [*size, edges, selectors])
    assert not problems, (size, edges, problems)


def launch(browser, device, sizes):
    # The hybrid laptop reports touch support but the SDK selects desktop.
    page = browser.new_page(locale='de-CH', has_touch=True, device_scale_factor=1,
                            viewport=dict(zip(('width', 'height'), sizes[0])))
    errors, sdk, sizes_seen = [], [], []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('websocket', lambda ws: errors.append('unexpected multiplayer connection'))
    page.on('console', lambda m: errors.append(m.text) if 'Missing translation' in m.text else None)
    page.add_init_script("""window.cspErrors = [];
        addEventListener('securitypolicyviolation', e => cspErrors.push(e.effectiveDirective));""")
    page.on('response', lambda r: sizes_seen.append(int(r.headers.get('content-length', 0))))
    info = {'locale': 'de-CH' if device == 'mobile' else 'fr-FR', 'device': {'type': device}}
    parent = ORIGIN + '/test-launch'
    path = '/crazygames/' if device == 'tablet' else '/crazygames'

    def route(req):
        url = req.request.url
        if url == parent:
            req.fulfill(content_type='text/html', body=f"""<!doctype html><body style="margin:0">
              <iframe name="race" sandbox="allow-scripts allow-same-origin" allow="autoplay; fullscreen"
                style="position:fixed;inset:0;width:100%;height:100%;border:0" src="{path}"></iframe>""")
        elif url == SDK_URL:
            sdk.append(url)
            req.fulfill(content_type='text/javascript', body=SDK.replace('INFO', json.dumps(info)))
        elif (urlsplit(url).netloc != urlsplit(ORIGIN).netloc or
              ('/api/' in url and urlsplit(url).path != '/api/datenschutz')):
            errors.append(urlsplit(url).path)
            req.abort()
        else:
            req.continue_()

    page.route('**/*', route)
    page.goto(parent)
    game = page.frame(name='race')
    start = game.locator('[data-first-drive]')
    expect(start).to_be_visible(timeout=15000)
    expect(game.locator('html')).to_have_attribute('lang', 'de' if device == 'mobile' else 'en')
    expect(game.locator('[data-sound]')).to_be_hidden()
    expect(game.locator('[data-act=full]')).to_have_count(0)
    insets = [28, 35, 24, 44] if device != 'desktop' else [0] * 4
    popup = game.locator('dialog.storage-popup:modal')
    expect(popup).to_be_visible()
    labels = (['Alle ablehnen', 'Alle akzeptieren'] if device == 'mobile' else ['Reject all', 'Accept all'])
    expect(popup.locator('footer button:visible')).to_have_text(labels)
    expect(popup.locator('input[name=autoShare]')).to_have_count(0)
    for size in sizes:
        check_layout(page, game, size, insets, ['[data-dismiss]', '[data-customize]', '[data-reject]', '[data-accept]'])
    popup.locator('[data-customize]').click()
    expect(popup.locator('[data-sync]')).to_have_text(
        'Nur Spielstand abgleichen' if device == 'mobile' else 'Sync progress only')
    check_layout(page, game, sizes[-1], insets,
                 ['[data-dismiss]', '[data-sync]', '[data-hints]', '[data-reject]', '[data-accept]'])
    if device == 'tablet':
        game.locator('.storage-popup .privacy-entry').click()
        expect(game.locator('.privacy-dialog summary').first).to_be_visible()
        page.keyboard.press('Escape')
        expect(game.locator('.storage-popup .privacy-entry')).to_be_focused()
    assert game.locator('.intro video').evaluate('video => video.paused && !video.currentTime')
    game.locator('[data-reject]').click()
    expect(popup.locator('h2')).to_be_focused()
    answers = (['Privat bleiben', 'Automatisch teilen'] if device == 'mobile' else
               ['Stay private', 'Share automatically'])
    expect(popup.locator('[data-share] strong')).to_have_text(answers)
    for size in sizes:
        check_layout(page, game, size, insets, ['[data-dismiss]', '[data-share=false]', '[data-share=true]'])
    assert game.locator('.intro video').evaluate('video => video.paused && !video.currentTime')
    popup.locator('[data-share=false]').click()
    for size in sizes:
        check_layout(page, game, size, insets,
                     ['[data-skip]', '[data-first-drive]', '.intro .privacy-entry', '.intro-caption'])
    if device == 'tablet':
        game.locator('.intro .privacy-entry').click()
        expect(game.locator('.privacy-dialog summary').first).to_be_visible()
        game.locator('.privacy-dialog button').first.click()
    assert game.evaluate('sdkEvents') == ['init']
    start.click()
    game.locator('html[data-started]').wait_for(timeout=60000)
    ms = game.evaluate('document.documentElement.dataset.started')
    # Conservative local indicator, including any cancelled media ranges. A
    # portal account and its real SDK must still be measured in the preview.
    assert 0 < sum(sizes_seen) <= 20_000_000, sum(sizes_seen)
    expect(game.locator('.br-play')).to_have_attribute('data-lesson', 'gas')
    selectors = ['.br-lesson', '.br-race-tools button:last-child', '.br-dash']
    if device == 'desktop':
        expect(game.locator('.br-lesson kbd').first).to_be_visible()
    else:
        selectors.extend(['.br-stick', '.br-gas', '.br-brake', '.br-drift'])
    events = ['init', 'loadingStart', 'loadingStop', 'start']
    assert game.evaluate('sdkEvents') == events
    for size in sizes:
        if size[1] > size[0]:
            page.set_viewport_size(dict(zip(('width', 'height'), size)))
            resume = game.get_by_role('button', name='Weiterspielen')
            expect(resume).to_be_visible()
            assert game.evaluate('sdkEvents') == events + ['stop']
            resume.tap()
            events.extend(['stop', 'start'])
        check_layout(page, game, size, insets, selectors)
    if device != 'desktop':
        check_layout(page, game, sizes[0], [0] * 4, selectors)
    assert game.evaluate('sdkEvents') == events
    game.locator('.br-race-tools button').last.click()
    assert game.evaluate('sdkEvents.slice(-2)') == ['start', 'stop']
    assert sdk == [SDK_URL] and not errors and not game.evaluate('cspErrors'), (sdk, errors, game.evaluate('cspErrors'))
    print(f'PASS {device}, {len(sizes)} layouts, start observed at {ms} ms, response sizes {sum(sizes_seen)} B')
    page.close()


if __name__ == '__main__':
    files = [p for p in Path('dist').rglob('*') if p.is_file()]
    assert 0 < len(files) <= 1500 and sum(p.stat().st_size for p in files) <= 250_000_000
    with sync_playwright() as api:
        chromium = api.chromium.launch(executable_path=os.getenv('CHROME_BIN', shutil.which('chromium')),
                                       args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        for kind, layouts in SIZES.items():
            launch(chromium, kind, layouts)
        chromium.close()
