"""Run against npm start after npm run build. Each case gets a cold cache."""
import os
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from profiles import returning_driver
from crazygames_fixture import SDK_URL, mock_sdk

origin = os.environ.get('BR_URL', 'http://127.0.0.1:3000').rstrip('/')
mime = {
    '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
    '.mp4': 'video/mp4', '.webp': 'image/webp', '.woff2': 'font/woff2',
}


def check_game(browser, path):
    page = browser.new_page(locale='de-DE', viewport={'width': 1194, 'height': 834})
    mock_sdk(page)
    errors, files, scripts = [], set(), []

    def response(res):
        if res.url == SDK_URL:
            scripts.append(res.status)
            return
        url = urlsplit(res.url)
        if not res.ok or url.netloc != urlsplit(origin).netloc:
            errors.append((res.status, res.url))
        ext = Path(url.path).suffix
        if ext in mime:
            content_type = res.headers.get('content-type', '').split(';')[0]
            base = '/fonts/' if ext == '.woff2' else '/assets/'
            if content_type != mime[ext] or not url.path.startswith(base):
                errors.append((content_type, res.url))
            files.add(url.path)

    def failed(req):
        # Skipping the film cancels any video ranges still in flight.
        if req.resource_type != 'media' or req.failure != 'net::ERR_ABORTED':
            errors.append((req.failure, req.url))

    page.on('response', response)
    page.on('requestfailed', failed)
    page.on('pageerror', lambda err: errors.append(str(err)))
    document = page.goto(origin + path)
    page.locator('.storage-popup [data-reject]').click()
    page.locator('[data-skip]').click()
    expect(page.locator('.welcome-title')).to_have_text('Wie heißt du?')
    if path == '/':
        # Parse the actual response without running the client a second time.
        source = page.evaluate("""html => {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            return {
                title: doc.title,
                heading: doc.querySelector('h1').textContent,
                description: doc.querySelector('meta[name=description]').content,
                intro: doc.querySelector('.game-intro').textContent,
                canonical: doc.querySelector('link[rel=canonical]').href,
                game: doc.querySelector('script[type="application/ld+json"]').textContent
            };
        }""", document.text())

        def check_home():
            expect(page).to_have_title(source['title'])
            expect(page.locator('h1')).to_have_text(source['heading'])
            expect(page.locator('.game-intro')).to_be_visible()
            expect(page.locator('.game-intro')).to_have_text(source['intro'])
            expect(page.locator('link[rel=canonical]')).to_have_attribute('href', source['canonical'])
            expect(page.locator('meta[name=description]')).to_have_attribute('content', source['description'])
            assert page.locator('script[type="application/ld+json"]').text_content() == source['game']

        check_home()
        page.locator('.welcome-art[src]').evaluate('img => img.decode()')
        assert not any(f.startswith(('/assets/three-', '/assets/play-', '/assets/render-')) for f in files)
        page.locator('#welcome-name').fill('Testfahrer')
        page.locator('.skip-drive').click()
    else:
        expect(page.locator('#welcome-name')).to_have_value('Gastfahrer')
        page.locator('.skip-drive').click()
        expect(page.locator('.avatar')).to_contain_text('Gastfahrer')
        expect(page.locator('#welcome-name')).to_have_count(0)
    page.get_by_text('Lokal spielbereit', exact=True).wait_for()
    if path == '/':
        check_home()
    exercise_hub(page)
    assert scripts == ([] if path == '/' else [200]), scripts
    assert len([f for f in files if f.startswith('/fonts/')]) == 7, files
    assert len([f for f in files if f.startswith('/assets/previews/')]) == 8, files
    assert '/assets/mark.svg' in files and '/assets/coast-hero.webp' in files, files
    assert not errors, errors
    print(f'PASS {path}: {len(files)} assets, 8 briefings, 7 fonts, garage, editor and race')
    page.close()


def exercise_hub(page):
    page.locator('.hero-art').evaluate('img => img.decode()')
    page.locator('[data-act=tracks]').click()
    cards = page.locator('[data-series-grid] .track-card')
    expect(cards).to_have_count(8)
    for card in cards.all():
        card.click()
        card.locator('img').evaluate('img => img.decode()')
        page.locator('dialog img.cover').evaluate('img => img.decode()')
        page.locator('[data-act=close]').click()

    page.locator('[data-act=garage]').click()
    page.locator('.garage-view canvas').wait_for()
    page.locator('[data-act=home]').click()
    page.locator('[data-act=mode-editor]').click()
    page.locator('[data-act=empty]').click()
    page.get_by_role('button', name='Losbauen').click()
    page.locator('.ed-catalog').wait_for()
    page.locator('[data-tool=exit]').click()
    page.get_by_role('button', name='Zum Hauptmenü').click()
    page.locator('[data-act=quick]').click()
    page.locator('.br-gauge').wait_for()
    fonts = page.evaluate("""async () => {
        const faces = await Promise.all([...document.fonts].map(face => face.load()));
        return faces.map(face => face.status);
    }""")
    assert fonts == ['loaded'] * 7, fonts


def check_retry(browser, pattern, action, locale):
    # For lazy imports the SDK locale wins over the browser. A missing
    # entry module must still have a browser-only recovery path.
    lazy = not pattern.startswith('index')
    browser_locale = ('de-DE' if locale == 'en-US' else 'en-US') if lazy else locale
    page = browser.new_page(locale=browser_locale)
    page.add_init_script(f"window.testLocale = '{locale}';")
    mock_sdk(page)
    returning_driver(page)
    request_url = origin + '/crazygames/?tag=a%2Bb'
    url = request_url + '#hub'
    documents = []
    page.on('request', lambda req: documents.append(req.url) if req.is_navigation_request() else None)
    page.route('**/assets/' + pattern, action)
    page.goto(url)
    page.locator('#app [data-retry]').wait_for()
    if pattern.startswith('render'):
        page.locator('[data-act=garage]').click()
        retry = page.locator('.garage-view [data-retry]')
    elif pattern.startswith('play'):
        page.locator('[data-act=quick]').click()
        retry = page.locator('#dialog [data-retry]')
    else:
        retry = page.locator('#app [data-retry]')
    expect(retry).to_have_text('Try again' if locale != 'de-DE' else 'Erneut versuchen')
    assert documents == [request_url], documents
    page.unroute('**/assets/' + pattern)
    retry.click()
    page.get_by_text('Ready to play locally' if locale != 'de-DE' else 'Lokal spielbereit', exact=True).wait_for()
    assert documents == [request_url, request_url] and page.url == url, documents
    print('PASS manual retry:', pattern, locale)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(
            executable_path=os.getenv('CHROME_BIN', shutil.which('chromium')),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
        )
        try:
            for pattern in ['index-*.js', 'index-*.css', 'render-*.js']:
                check_retry(browser, pattern, lambda route: route.fulfill(status=404), 'de-DE')
            check_retry(browser, 'index-*.js', lambda route: route.abort(), 'fr-FR')
            for pattern in ['play-*.js', 'play-*.css']:
                check_retry(browser, pattern, lambda route: route.abort(), 'en-US')
            for path in ['/', '/crazygames', '/crazygames/']:
                check_game(browser, path)
        finally:
            browser.close()
