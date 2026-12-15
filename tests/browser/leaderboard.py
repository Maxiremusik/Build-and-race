"""Drive, publish, watch and challenge verified runs from two isolated browser profiles.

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


def welcome(page, name):
    page.locator('[data-skip]').click()
    form = page.locator('#welcome-profile')
    expect(form).to_be_visible()
    field = form.locator('#welcome-name')
    field.fill('')
    field.press('Enter')
    expect(form).to_be_visible()
    field.fill(name)
    form.locator('.skip-drive').click()
    expect(page.locator('.avatar')).to_contain_text(name)


def ranked_finish(page, name):
    with page.expect_response(lambda r: r.request.method == 'POST' and
                              r.url.endswith('/api/leaderboard'), timeout=65000) as finish:
        page.locator('.br-share-run').click(timeout=60000)
        page.locator('[data-decision=allow]').click()
    page.keyboard.up('w')
    response = finish.value
    assert response.ok, (response.status, response.text())
    best = response.json()['personal']
    assert best['name'] == name and best['time'] > 0, best
    cp, finish = best['splits']
    assert 0 < cp < finish == best['time'] and best['replayId'], best
    return best


def sector_ms(best, index):
    end = round(best['splits'][index] * 1000)
    return end - (round(best['splits'][index - 1] * 1000) if index else 0)


def time_label(seconds):
    millis = round(seconds * 1000)
    return f'{millis // 60000}:{millis // 1000 % 60:02},{millis % 1000:03}'


def open_board(page):
    import_course(page)
    page.locator('[data-act=course-ranking]').click()
    expect(page.locator('#board-results')).to_have_attribute('aria-busy', 'false')


def run():
    with sync_playwright() as api:
        chrome = api.chromium.launch(
            executable_path=os.environ.get('CHROME_BIN') or shutil.which('chromium'),
            args=['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle',
                  '--use-angle=' + os.environ.get('BR_ANGLE', 'gl-egl'),
                  '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
        )
        try:
            racer = chrome.new_context(locale='de-DE', viewport={'width': 840, 'height': 548})
            racer.add_init_script("""if (!localStorage.getItem('buildrace.settings'))
                localStorage.setItem('buildrace.settings', '{"quality":"low","volume":0}')""")
            page = racer.new_page()
            errors = []
            page.on('pageerror', lambda err: errors.append(str(err)))
            name = 'Kurventest ' + uuid.uuid4().hex[:6]
            page.goto(URL)
            welcome(page, name)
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
            open_board(page)
            page.locator('[data-act=board-drive]').click()
            expect(checkpoint(page)).to_have_text('1 / 1', timeout=60000)
            # A small viewport keeps the unattended GPU workload low.
            page.set_viewport_size({'width': 490, 'height': 330})
            page.wait_for_function("""() => Number(document.querySelector('.br-dash b')?.textContent.split(':')[1].replace(',', '.')) > 1.5""")
            page.keyboard.press('r')
            page.wait_for_function("""() => Number(document.querySelector('.br-dash b')?.textContent.split(':')[1].replace(',', '.')) < 1""", timeout=4000)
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
            first = ranked_finish(page, name)
            expect(page.locator('.br-sector-results')).to_be_visible()
            page.set_viewport_size({'width': 840, 'height': 548})
            page.reload()
            expect(page.locator('.avatar')).to_contain_text(name)
            expect(page.locator('#welcome-profile')).not_to_be_visible()
            open_board(page)
            expect(page.locator('.board-personal')).to_contain_text('Deine Bestzeit')
            expect(page.locator('.rank-table')).to_contain_text(name)
            for width in (360, 740, 840, 1194):
                page.set_viewport_size({'width': width, 'height': 740})
                assert page.evaluate("""() => [...document.querySelectorAll('.mast button, .rank-table')].every(el => {
                      const box = el.getBoundingClientRect();
                      return box.left >= 0 && box.right <= innerWidth + 1;
                    })"""), f'Controls clipped at {width}px'
            page.locator('[data-act=board-drive]').click()
            expect(page.locator('.br-ghost-time')).to_contain_text(time_label(first['time']), timeout=60000)
            racer.close()

            # The other browser does not own the first guest's key or local ghost.
            viewer = chrome.new_context(locale='de-DE', viewport={'width': 1024, 'height': 768}, has_touch=True)
            tablet = viewer.new_page()
            tablet.on('pageerror', lambda err: errors.append(str(err)))
            other = 'Rivale ' + uuid.uuid4().hex[:6]
            tablet.goto(URL)
            welcome(tablet, other)
            open_board(tablet)
            expect(tablet.locator('.rank-table')).to_contain_text(name)
            expect(tablet.locator('.board-personal')).to_have_count(0)
            tablet.locator('#ranking-mode').select_option('contact')
            expect(tablet.locator('#board-results')).to_have_attribute('aria-busy', 'false')
            assert name not in tablet.locator('#board-results').inner_text()
            tablet.locator('#ranking-mode').select_option('standard')
            row = tablet.locator('.rank-table tr').filter(has_text=name)
            with tablet.expect_response(lambda r: r.url.endswith('/replay/' + first['replayId'])) as response:
                row.locator('[data-replay]').tap()
            replay = response.value.json()
            assert replay['splits'] == first['splits']
            assert replay['samples'][0][0] == 0 < replay['samples'][-1][0]
            assert len(replay['samples']) > 2
            dialog = tablet.locator('dialog.replay-dialog')
            expect(dialog.locator('canvas')).to_be_visible()
            seek = dialog.locator('[data-replay-seek]')
            toggle = dialog.locator('[data-replay-toggle]')
            expect(toggle).to_be_enabled()
            seek.focus()
            seek.press('End')
            expect(seek).to_have_js_property('valueAsNumber', float(seek.get_attribute('max')))
            toggle.tap()
            tablet.wait_for_function("""() => {
                const bar = document.querySelector('[data-replay-seek]');
                return bar.valueAsNumber > 0 && bar.valueAsNumber < Number(bar.max)
            }""")
            toggle.tap()
            paused = seek.input_value()
            tablet.wait_for_timeout(250)
            assert seek.input_value() == paused, 'Playback continued after pausing'
            dialog.locator('[data-replay-challenge]').tap()
            expect(tablet.locator('.br-ghost-time')).to_contain_text(name, timeout=60000)
            expect(tablet.locator('.br-ghost-time')).to_contain_text(time_label(first['time']))
            tablet.set_viewport_size({'width': 490, 'height': 330})
            tablet.wait_for_function("Number(document.querySelector('.br-dash b').textContent.split(':')[1].replace(',', '.')) > 2")
            tablet.keyboard.down('w')
            expect(tablet.locator('.br-sector-live')).to_be_visible(timeout=45000)
            expect(tablet.locator('.br-sector-live')).to_contain_text('+')
            second = ranked_finish(tablet, other)
            assert second['splits'][0] > first['splits'][0]
            expect(tablet.locator('.br-sector-results')).to_contain_text(time_label(second['splits'][0]))
            tablet.set_viewport_size({'width': 1024, 'height': 768})
            tablet.reload()
            open_board(tablet)
            tablet.get_by_role('tab', name='Sektorvergleich').tap()
            for selector, driver in [('#split-driver', other), ('#split-reference', name)]:
                select = tablet.locator(selector)
                option = select.locator('option').filter(has_text=driver)
                select.select_option(option.get_attribute('value'))
            splits = tablet.locator('.split-table')
            for index, label in enumerate(['Start → CP 1', 'CP 1 → Ziel']):
                own = sector_ms(second, index)
                delta = own - sector_ms(first, index)
                sign = '+' if delta > 0 else '−' if delta < 0 else '±'
                row = splits.locator('tbody tr').filter(has_text=label)
                expect(row.locator('td').nth(0)).to_have_text(time_label(own / 1000))
                expect(row.locator('td').nth(1)).to_have_text(time_label(sector_ms(first, index) / 1000))
                expect(row.locator('td').nth(2)).to_contain_text(sign + f'{abs(delta) / 1000:.3f}'.replace('.', ','))
            screenshot = os.environ.get('BR_BOARD_SCREENSHOT')
            if screenshot:
                tablet.set_viewport_size({'width': 1194, 'height': 740})
                tablet.screenshot(path=Path(screenshot), full_page=True)
            assert not errors, errors
            print(f'PASS Chromium {chrome.version}: first-visit username and reload, verified finishes '
                  f'{first["time"]:.3f} s / {second["time"]:.3f} s, ghost toggle and best time, '
                  'manual restarts, replay scrubbing/play/pause, rival race and sector comparison '
                  'in two isolated browser contexts.', flush=True)
        finally:
            chrome.close()


if __name__ == '__main__':
    run()
