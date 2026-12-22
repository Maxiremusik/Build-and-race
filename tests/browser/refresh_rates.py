"""Compare real solo recordings with synthetic RAF timestamps, no monitor benchmark."""
import os
import shutil

from playwright.sync_api import sync_playwright

from leaderboard import URL, import_course
from profiles import returning_driver
from ui_wait import wait_until


def drive(browser, hz):
    page = browser.new_page(viewport={'width': 640, 'height': 360}, locale='de-DE')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    returning_driver(page)
    page.add_init_script("""
      localStorage.setItem('buildrace.settings', '{"quality":"low","volume":0}');
      const schedule = requestAnimationFrame.bind(window);
      let previous, virtual;
      window.framesDriven = 0;
      // All callbacks on one real frame receive the same simulated timestamp.
      // Keep WebGL setup on the real clock. Switch on the starting grid.
      window.requestAnimationFrame = callback => schedule(now => {
        if (!window.hz) return callback(now);
        if (now !== previous) {
          previous = now;
          virtual = virtual === undefined ? now : virtual + 1000 / window.hz;
          window.framesDriven++;
        }
        callback(virtual);
      });
    """)
    page.goto(URL)
    import_course(page)
    page.locator('[data-act=drive]').click()
    page.locator('.br-countdown').wait_for(timeout=45000)
    page.keyboard.down('ArrowUp')
    page.evaluate('hz => { window.hz = hz; }', hz)
    # A software renderer must draw proportionally more frames at higher simulated rates.
    wait_until(page, "!!localStorage.getItem('buildrace.records.v1')", polling=150, timeout=180000 * hz // 60)
    page.keyboard.up('ArrowUp')
    frames, records = page.evaluate("""() => [framesDriven,
        Object.values(JSON.parse(localStorage.getItem('buildrace.records.v1')))]""")
    page.close()
    assert len(records) == 1 and not errors, (hz, len(records), errors)
    run = records[0]
    assert run['samples'] and len(run['splits']) >= 1
    assert frames >= hz * run['time'], (hz, frames, run['time'])
    print(f'{hz} Hz, {frames} frames, {len(run["samples"])} samples, {run["time"]:.6f} s')
    return run['time'], run['splits'], run['samples']


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        try:
            reference = drive(browser, 60)
            for rate in (144, 165):
                assert drive(browser, rate) == reference, rate
            print('PASS identical finish, split times and ghost poses at all three simulated rates')
        finally:
            browser.close()
