"""Compare local production builds with the same first-visit profile."""
import os
import shutil
import statistics
import sys
from pathlib import Path

from profiles import start_private
from playwright.sync_api import sync_playwright


def measure(browser, origin, script):
    page = browser.new_page(
        viewport={'width': 390, 'height': 844}, device_scale_factor=2,
        is_mobile=True, has_touch=True, locale='de-DE',
    )
    try:
        session = page.context.new_cdp_session(page)
        session.send('Network.enable')
        session.send('Network.emulateNetworkConditions', {
            'offline': False, 'latency': 80,
            'downloadThroughput': 500_000, 'uploadThroughput': 125_000,
        })
        session.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        page.add_init_script(script)
        page.goto(origin.rstrip('/') + '/', wait_until='domcontentloaded')
        page.locator('#welcome-name:enabled, .storage-popup').first.wait_for()
        if page.locator('.storage-popup').count():
            start_private(page)
        name = page.locator('#welcome-name')
        name.wait_for()
        # Keep the same observation windows even when the asset set changes.
        page.wait_for_timeout(3400)
        size = page.evaluate("""performance.getEntriesByType('resource')
            .reduce((sum, entry) => sum + entry.transferSize, 0)""")
        name.tap()
        page.keyboard.type('Racer', delay=64)
        page.locator('#welcome-profile .skip-drive, #welcome-profile > button[type=submit]').tap()
        page.locator('[data-act=quick]').wait_for()
        page.wait_for_timeout(1500)
        return dict(page.evaluate('window.stats'), bytes=size)
    finally:
        page.close()


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit('Usage: mobile_vitals.py PATH_TO_WEB_VITALS_IIFE_JS URL [URL ...]')
    script = Path(sys.argv[1]).read_text() + """
        window.stats = {};
        for (const key of ['LCP', 'CLS', 'INP', 'FCP', 'TTFB'])
            webVitals['on' + key](metric => window.stats[key] = metric.value, {reportAllChanges: true});
    """
    with sync_playwright() as api:
        browser = api.chromium.launch(
            executable_path=os.getenv('CHROME_BIN', shutil.which('chromium')),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        )
        for url in sys.argv[2:]:
            runs = []
            for _ in range(5):
                runs.append(measure(browser, url, script))
                print(url, runs[-1], flush=True)
            print(url, 'median', {key: statistics.median(run[key] for run in runs)
                                  for key in ['LCP', 'CLS', 'INP', 'FCP', 'TTFB', 'bytes']})
        browser.close()
