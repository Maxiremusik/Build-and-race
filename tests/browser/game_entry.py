"""Exercise both entry paths, invitation handling and reloads against BR_URL."""
import os
import shutil
from urllib.parse import parse_qs, urlsplit

from profiles import start_private
from playwright.sync_api import expect, sync_playwright
from crazygames_fixture import SDK_URL, mock_sdk

origin = os.environ.get('BR_URL', 'http://127.0.0.1:3000').rstrip('/')


def check_host_credit(page):
    # Simulate both variants of the credit appended by the public host.
    page.evaluate("""() => {
        const bar = document.createElement('footer');
        bar.style.display = 'block';
        bar.innerHTML = '<a href="https://maxiremusik.dev/">gemacht von maxiremusik.dev</a>';
        const link = document.createElement('a');
        link.href = 'https://maxiremusik.dev';
        link.textContent = 'gemacht von maxiremusik.dev';
        document.body.append(link, bar);
        window.scrollTo(0, document.body.scrollHeight);
    }""")
    expect(page.locator('body > footer')).to_be_hidden()
    expect(page.locator('body > a')).to_be_hidden()
    expect(page.locator('.footer-line .privacy-entry')).to_be_visible()
    expect(page.locator('.footer-line .imprint-entry')).to_be_visible()


def check_embedded_invite(page):
    # Some browsers deny access to the storage object itself in an iframe.
    page.add_init_script("""if (window !== window.top) {
        Object.defineProperty(window, 'sessionStorage', {
            get() { throw new DOMException('Storage denied', 'SecurityError'); }
        });
    }""")
    parent = origin + '/test-host'
    page.route(parent, lambda route: route.fulfill(
        content_type='text/html',
        body='<iframe width="960" height="640" src="/crazygames?room=TEST"></iframe>',
    ))
    page.goto(parent)
    game = page.frame_locator('iframe')
    expect(game.locator('#code')).to_have_value('TEST')
    page.reload()
    expect(game.locator('#code')).to_have_value('TEST')
    assert len(page.frames) == 2
    game.locator('[data-act=create]').click()
    expect(game.locator('.room-code')).to_be_visible()
    game.locator('[data-act=exitroom]').click()
    expect(game.locator('[data-act=mode-online]')).to_be_visible()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN', shutil.which('chromium')))
    context = browser.new_context(locale='de-DE')
    page = context.new_page()
    mock_sdk(page)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    requests = []
    page.on('request', lambda req: requests.append(req.url))
    page.add_init_script("""Object.defineProperty(navigator, 'clipboard', {
        value: {writeText: async text => { window.copied = text; }}
    })""")
    try:
        page.goto(origin + '/')
        expect(page.locator('html')).to_have_attribute('data-platform', 'web')
        start_private(page)
        page.locator('[data-skip]').click()
        name = page.locator('#welcome-name')
        name.fill('Testfahrer')
        page.locator('.skip-drive').press('Enter')
        expect(page.locator('[data-act=mode-online]')).to_be_visible()
        assert all(urlsplit(url).netloc == urlsplit(origin).netloc for url in requests), requests

        check_host_credit(page)

        # A stale landing-page link returns to the same origin and driver.
        response = page.goto(origin + '/lander')
        assert response.status == 200 and page.url == origin + '/'
        expect(page.locator('.avatar')).to_contain_text('Testfahrer')
        expect(page.locator('.storage-popup')).to_have_count(0)

        for path, profile in [
            ('/?platform=crazygames', 'web'),
            ('/crazygames', 'crazygames'),
            ('/crazygames/', 'crazygames'),
            ('/crazygames?room=TEST', 'crazygames'),
        ]:
            requests.clear()
            response = page.goto(origin + path)
            assert response.status == 200 and page.url == origin + path
            expect(page.locator('html')).to_have_attribute('data-platform', profile)
            expect(page.locator('[data-act=mode-online]')).to_be_visible()
            expect(page.locator('iframe')).to_have_count(0)
            assert requests.count(SDK_URL) == int(profile == 'crazygames'), requests
            if profile == 'crazygames':
                if path == '/crazygames':
                    start_private(page)
                check_host_credit(page)
                assert page.evaluate('sdkEvents.filter(e => e === "init").length') == 1
        expect(page.locator('#code')).to_have_value('TEST')

        for path in ['/', '/crazygames/']:
            url = origin + path + '?invite=a%2Bb&tag=one&tag=two#hub'
            page.goto(url)
            page.locator('[data-act=mode-online]').click()
            page.locator('[data-act=create]').click()
            if path == '/':
                page.locator('[data-decision=allow]').click()
            code = page.locator('.room-code').inner_text()
            page.reload()
            expect(page.locator('.room-code')).to_have_text(code)
            current = urlsplit(page.url)
            assert current.path == path and current.fragment == 'hub'
            assert parse_qs(current.query) == {'invite': ['a+b'], 'tag': ['one', 'two'], 'room': [code]}
            page.locator('[data-act=invite]').click()
            # This SDK fixture cannot create links. Never copy a frame URL.
            assert page.evaluate('window.copied') == (origin + '/?room=' + code if path == '/' else code)
            page.locator('[data-act=exitroom]').click()
            expect(page).to_have_url(url)
        # A deletion request is tied to this browser guest. No key belongs in the body.
        page.locator('[data-act=profile]').click()
        page.locator('[data-act=erasure]').click()
        with page.expect_response(lambda r: r.url.endswith('/api/community/erasure')) as deletion:
            page.locator('[data-decision=erase]').click()
        assert deletion.value.ok and deletion.value.request.post_data_json == {'confirm': True}
        expect(page.locator('.publication-controls')).to_contain_text('Vorgangsnummer')
        page.keyboard.press('Escape')
        # A blocked host must not prevent a guest from reaching the hub.
        page.route(SDK_URL, lambda route: route.abort())
        page.goto(origin + '/crazygames')
        expect(page.locator('.avatar')).to_contain_text('Testfahrer')
        expect(page.locator('html')).to_have_attribute('lang', 'de')
        page.get_by_text('Lokal spielbereit', exact=True).wait_for()
        check_embedded_invite(page)
        # Revoking in a second tab must also close the existing public session.
        page.goto(origin + '/')
        page.locator('[data-act=mode-online]').click()
        page.locator('[data-act=create]').click()
        code = page.locator('.room-code').inner_text()
        profile = context.new_page()
        profile.goto(origin + '/')
        profile.locator('[data-act=profile]').click()
        profile.locator('[data-act=publication]').click()
        profile.locator('[data-decision=deny]').click()
        expect(page.locator('[data-act=mode-online]')).to_be_visible()
        profile.close()
        connections = []
        page.on('websocket', lambda socket: connections.append(socket.url))
        page.goto(origin + '/?room=' + code)
        page.locator('[data-act=join]').click()
        expect(page.locator('#netmsg [data-act=publication]')).to_be_visible()
        expect(page.locator('.decision')).to_have_count(0)
        expect(page.locator('#code')).to_have_value(code)
        assert not any(urlsplit(url).path == '/ws' for url in connections)
        assert not errors, errors
        print('PASS: game entries, invitations and lobby reloads on', origin)
    finally:
        browser.close()
