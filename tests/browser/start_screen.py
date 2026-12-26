"""Check that the loading screen follows the click at once and shows progress."""
import os
import shutil

from playwright.sync_api import sync_playwright
from profiles import returning_driver

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN', shutil.which('chromium')), args=[
        '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
    try:
        for quality in ['low', 'medium']:
            context = browser.new_context(locale='de-DE', viewport={'width': 640, 'height': 360})
            returning_driver(context)
            context.add_init_script("""localStorage.setItem('buildrace.settings',
                JSON.stringify({quality: '%s', volume: 0, language: 'de'}));
            window.order = [];
            window.widths = [];
            new MutationObserver(() => {
                const cover = document.querySelector('.boot:not(#boot)');
                if (cover && !order.length) {
                    order.push('loading screen');
                    requestAnimationFrame(() => order.push('frame'));
                }
                if (document.querySelector('.play-root') && !order.includes('world')) order.push('world');
                const width = parseInt(cover?.querySelector('.loadbar div').style.width);
                if (width >= 0 && width !== widths.at(-1)) widths.push(width);
            }).observe(document, {subtree: true, childList: true, attributes: true, attributeFilter: ['style']});
            """ % quality)
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(os.getenv('BR_URL', 'http://127.0.0.1:3000'))
            # The game is in memory now, so nothing waits for the network any more.
            page.get_by_text('Lokal spielbereit', exact=True).wait_for()
            page.locator('[data-act=quick]').click(no_wait_after=True)
            page.locator('.br-gauge').wait_for(timeout=60000)
            page.locator('.boot').wait_for(state='detached', timeout=60000)
            order, widths = page.evaluate('[order, widths]')
            assert order == ['loading screen', 'frame', 'world'], order
            # The bar moves while shaders are built, after all files are there.
            assert widths == sorted(widths) and len([w for w in widths if 55 < w < 100]) >= 3, widths
            assert not errors, errors
            context.close()
        print('PASS: the loading screen appears before the world is built and its bar keeps moving')
    finally:
        browser.close()
