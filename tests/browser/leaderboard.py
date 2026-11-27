"""Verify a ranked browser drive, manual restarts, guest identity and the ghost preference.

Run against a test instance with BR_URL. Requires Chromium, Playwright and WebGL 2.
"""
import json
import os
from pathlib import Path
import shutil
import uuid

from playwright.sync_api import sync_playwright, expect

URL = os.environ.get('BR_URL', 'http://127.0.0.1:3000')
COURSE = {
    'schema': 1, 'name': 'Kuppen-Testgerade', 'theme': 'canyon',
    'tiles': [
        {'id': 't' + str(z), 'type': kind, 'x': 0, 'h': 0, 'z': z, 'rot': 0,
         **({'order': 1} if kind == 'checkpoint' else {})}
        for z, kind in enumerate(['start', 'straight', 'checkpoint', 'straight',
                                 'straight', 'straight', 'straight', 'finish'])
    ],
}


def import_course(page):
    page.locator('[data-act=tracks]').click()
    course = page.locator('[data-track]').filter(has_text=COURSE['name'])
    if not course.count():
        page.locator('#file').set_input_files({
            'name': 'test.json', 'mimeType': 'application/json',
            'buffer': json.dumps(COURSE).encode(),
        })
    course.click()


def clock_seconds(page):
    clock = page.locator('.br-dash b').first.inner_text()
    minutes, seconds = clock.replace(',', '.').split(':')
    return int(minutes) * 60 + float(seconds)


def checkpoint(page):
    return page.locator('.br-dash b').nth(1)


def run():
    with sync_playwright() as api:
        chrome = api.chromium.launch(
            executable_path=os.environ.get('CHROME_BIN') or shutil.which('chromium'),
            args=['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle',
                  '--use-angle=' + os.environ.get('BR_ANGLE', 'gl-egl'),
                  '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
        )
        try:
            racer = chrome.new_context(viewport={'width': 840, 'height': 548})
            racer.add_init_script("""if (!localStorage.getItem('buildrace.settings'))
                localStorage.setItem('buildrace.settings', '{"quality":"low","volume":0}')""")
            page = racer.new_page()
            errors = []
            page.on('pageerror', lambda err: errors.append(str(err)))
            name = 'Kurventest ' + uuid.uuid4().hex[:6]
            page.goto(URL)
            page.locator('[data-act=profile]').click()
            page.locator('#pname').fill(name)
            page.locator('[data-act=save]').click()
            expect(page.locator('.avatar')).to_contain_text(name)
            page.locator('[data-act=settings]').click()
            ghost = page.locator('[data-pref=showGhost]')
            expect(ghost).to_be_checked()
            ghost.uncheck()
            page.locator('[data-act=saveprefs]').click()
            page.reload()
            page.locator('[data-act=settings]').click()
            expect(ghost).not_to_be_checked()
            ghost.check()
            page.locator('[data-act=saveprefs]').click()
            import_course(page)
            page.locator('[data-act=course-ranking]').click()
            expect(page.locator('#board-results')).to_have_attribute('aria-busy', 'false')
            page.locator('[data-act=board-drive]').click()
            expect(checkpoint(page)).to_have_text('1 / 1', timeout=60000)
            # A small viewport keeps the unattended GPU workload low.
            page.set_viewport_size({'width': 490, 'height': 330})
            page.wait_for_function("""() => Number(document.querySelector('.br-dash b')?.textContent.split(':')[1]) > 1.5""")
            page.keyboard.press('r')
            page.wait_for_function("""() => Number(document.querySelector('.br-dash b')?.textContent.split(':')[1]) < 1""", timeout=4000)
            page.keyboard.down('w')
            expect(checkpoint(page)).to_have_text('Ziel', timeout=45000)
            page.keyboard.up('w')
            elapsed = clock_seconds(page)
            page.keyboard.press('r')
            page.wait_for_function("() => parseInt(document.querySelector('.br-gauge strong').textContent, 10) < 3", timeout=3000)
            assert clock_seconds(page) >= elapsed - .05
            expect(checkpoint(page)).to_have_text('Ziel')
            page.keyboard.press('r')
            expect(checkpoint(page)).to_have_text('1 / 1', timeout=3000)
            assert clock_seconds(page) < 1.5
            page.keyboard.down('w')
            with page.expect_response(lambda response:
                                      response.url.endswith('/api/leaderboard') and
                                      response.request.method == 'POST', timeout=65000) as finish:
                page.locator('.br-dialog h2').first.wait_for(timeout=60000)
            page.keyboard.up('w')
            response = finish.value
            assert response.ok, response.status
            result = response.json()
            assert result['personal']['name'] == name and result['personal']['time'] > 0, result
            page.set_viewport_size({'width': 840, 'height': 548})
            page.reload()
            expect(page.locator('.avatar')).to_contain_text(name)
            import_course(page)
            page.locator('[data-act=course-ranking]').click()
            expect(page.locator('.board-personal')).to_contain_text('Deine Bestzeit')
            expect(page.locator('.rank-table')).to_contain_text(name)
            for width in (360, 740, 840, 1194):
                page.set_viewport_size({'width': width, 'height': 740})
                assert page.evaluate("""() => [...document.querySelectorAll('.mast button, .rank-table')].every(el => {
                      const box = el.getBoundingClientRect();
                      return box.left >= 0 && box.right <= innerWidth + 1;
                    })"""), f'Controls clipped at {width}px'
            screenshot = os.environ.get('BR_BOARD_SCREENSHOT')
            if screenshot:
                page.screenshot(path=Path(screenshot))
            # The second browser has neither the first browser's key nor its local records.
            viewer = chrome.new_context(viewport={'width': 1024, 'height': 768}, has_touch=True)
            tablet = viewer.new_page()
            tablet.goto(URL)
            import_course(tablet)
            tablet.locator('[data-act=course-ranking]').tap()
            expect(tablet.locator('.rank-table')).to_contain_text(name)
            expect(tablet.locator('.board-personal')).to_have_count(0)
            tablet.locator('#ranking-mode').select_option('contact')
            expect(tablet.locator('#board-results')).to_have_attribute('aria-busy', 'false')
            assert name not in tablet.locator('#board-results').inner_text()
            assert not errors, errors
            print('PASS: driver name, ghost preference after reload, all three reset cases, '
                  'verified finish, own best and cross-browser standings. '
                  f'Time {result["personal"]["time"]:.3f} s, rank {result["personal"]["rank"]}.', flush=True)
        finally:
            chrome.close()


if __name__ == '__main__':
    run()
