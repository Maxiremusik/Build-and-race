"""Check historical and current times in one leaderboard on a packaged localhost server.

Run npm run build, then python3 tests/browser/unified_leaderboard.py.
Requires Playwright and Chromium (CHROME_BIN overrides the executable).
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from profiles import start_private
from playwright.sync_api import expect, sync_playwright
from ui_wait import wait_until

from leaderboard import time_label

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path(__file__).with_name('mixed-board-server.mjs')


def verify(browser, data):
    base = f'http://127.0.0.1:{data["port"]}'
    context = browser.new_context(locale='de-DE', viewport={'width': 900, 'height': 600}, has_touch=True)
    try:
        context.add_init_script("""
          localStorage.setItem('buildrace.profile', JSON.stringify({name:'Mira'}));
          localStorage.setItem('buildrace.settings', JSON.stringify({quality:'low',volume:0}));
        """)
        context.add_init_script(f"localStorage.setItem('br.guest', {json.dumps(data['guest'])})")
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        page.goto(base)
        start_private(page)
        client = context.request
        endpoint = base + '/api/leaderboard'
        auth = {'Authorization': 'Bearer ' + data['guest']}

        def submit(name, inputs, headers=None):
            result = client.post(endpoint, headers=headers,
                                 data={'publication': 1, 'name': name, 'ruleset': data['ruleset'],
                                       'track': data['track'], 'inputs': inputs})
            assert result.ok, result.text()
            return result.json()

        # These are new runs validated by the production input-replay worker.
        assert submit('Mira', data['slowerInputs'], auth)['personal']['time'] == data['archiveTime']
        rival = submit('Nico', data['rivalInputs'])['personal']
        response = client.get(endpoint, params={'layout': data['layout']}, headers=auth)
        assert response.ok, response.text()
        board = response.json()
        entries = board['entries']
        assert board['total'] == 3
        assert [(r['rank'], r['name']) for r in entries] == [(1, 'Lea'), (2, 'Mira'), (3, 'Nico')]
        assert not entries[0].get('replayId') and not entries[0].get('splits')
        best = board['personal']
        assert best['time'] == data['archiveTime'] < rival['time']
        assert best['rank'] == 2 and entries[1]['isMe']
        assert best['replayId'] == entries[1]['replayId']
        assert best['splits'] == entries[1]['splits'] and len(best['splits']) == 2

        page.locator('[data-act=tracks]').tap()
        # Copies share the board, but opening one should keep its own name and identity.
        copy_name = 'Kopie & "Test"'
        for name in (data['track']['name'], copy_name):
            page.locator('#file').set_input_files({'name': 'fixture.json', 'mimeType': 'application/json',
                                                  'buffer': json.dumps({**data['track'], 'name': name}).encode()})
            expect(page.locator('[data-track]').filter(has_text=name)).to_have_count(1)
        page.locator('[data-track]').filter(has_text=data['track']['name']).tap()
        page.locator('[data-act=course-ranking]').tap()
        course = page.locator('#ranking-course')
        expect(course.locator('option:checked')).to_have_text(data['track']['name'])
        course.select_option(label=copy_name)
        expect(page.locator('.board-course h1')).to_have_text(copy_name)
        course.select_option(label=data['track']['name'])
        expect(page.locator('.board-course h1')).to_have_text(data['track']['name'])
        table = page.locator('.rank-table tbody')
        expect(table.locator('tr')).to_have_count(3)
        expect(page.locator('#ranking-ruleset')).to_have_count(0)
        own = table.locator('tr').filter(has_text='Mira')
        expect(own).to_contain_text(time_label(best['time']).replace('.', ','))
        expect(page.locator('.board-personal')).to_contain_text('Platz 2')
        expect(own).to_contain_text('Frühere Physik (br-bicycle-v6)')
        expect(table.locator('tr').filter(has_text='Lea')).to_contain_text('Regelstand unbekannt')
        expect(table.locator('tr').filter(has_text='Nico')).not_to_contain_text('Frühere Physik')
        expect(table.locator('tr').filter(has_text='Lea').locator('[data-replay]')).to_have_count(0)
        page.get_by_role('tab', name='Sektorvergleich').tap()
        expect(page.locator('#split-driver option:checked')).to_contain_text('Mira')
        expect(page.locator('#split-reference option:checked')).to_contain_text('Nico')
        split = page.locator('.split-table tbody tr').first.locator('td')
        expect(split.first).to_have_text(time_label(best['splits'][0]).replace('.', ','))
        expected = round(best['splits'][0] * 1000) - round(rival['splits'][0] * 1000)
        assert expected < 0
        expect(split.nth(1)).to_have_text(time_label(rival['splits'][0]).replace('.', ','))
        expect(split.nth(2)).to_contain_text('−' + f'{abs(expected)/1000:.3f}'.replace('.', ','))

        page.get_by_role('tab', name='Platzierungen').tap()
        expect(page.locator('#ranking-mode, [data-act=board-lobby]')).to_have_count(0)
        expect(page.locator('[data-act=board-drive]')).to_be_visible()
        expect(table).not_to_contain_text('Kontaktlauf')
        with page.expect_response(lambda r: r.url.endswith('/replay/' + best['replayId'])) as response:
            own.locator('[data-replay]').tap()
        replay = response.value.json()
        assert replay['ruleset'] == data['oldRules'] and replay['time'] == data['archiveTime']
        dialog = page.locator('dialog.replay-dialog')
        expect(dialog.locator('canvas')).to_be_visible()
        wait_until(page, "Number(document.querySelector('[data-replay-seek]').value) > 0")
        # Aim around the historical car without advancing its recorded position.
        seek = dialog.locator('[data-replay-seek]')
        seek.press('End')
        frozen = seek.input_value()
        canvas = dialog.locator('canvas')
        def camera_image():
            return canvas.screenshot(style='canvas { outline: none !important }')

        behind = camera_image()
        box = canvas.bounding_box()
        x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + 150, y + 20, steps=4)
        page.mouse.up()
        turned = camera_image()
        assert turned != behind, 'Dragging did not rotate the paused camera'
        assert seek.input_value() == frozen
        canvas.press('+')
        assert camera_image() != turned, 'Keyboard zoom did not change the view'
        dialog.locator('[data-replay-reset]').tap()
        assert camera_image() == behind, 'Camera did not return to the rear of the car'

        touch = context.new_cdp_session(page)
        def fingers(event, points):
            touch.send('Input.dispatchTouchEvent', {'type': event, 'touchPoints': [
                {'id': i, 'x': px, 'y': y} for i, px in enumerate(points)]})
        try:
            fingers('touchStart', [x - 30, x + 30])
            fingers('touchMove', [x - 60, x + 60])
            fingers('touchEnd', [])
            assert camera_image() != behind, 'Pinching did not zoom the paused camera'
        finally:
            touch.detach()
        assert seek.input_value() == frozen
        dialog.locator('[data-replay-challenge]').tap()
        hud = page.locator('.br-ghost-time')
        expect(hud).to_contain_text('Mira', timeout=60000)
        expect(hud).to_contain_text(time_label(best['time']))
        assert not errors, errors
        print(f'PASS Chromium {browser.version}: ranked historical record {best["time"]:.3f} s, '
              f'current rival {rival["time"]:.3f} s, own slower current run, time-only guest, '
              'cross-era sector comparison, historical replay and ghost challenge.')
    finally:
        context.close()


def run():
    with tempfile.TemporaryDirectory(prefix='br-combined-board-') as db:
        with subprocess.Popen(['node', FIXTURE, db], cwd=ROOT, stdout=subprocess.PIPE,
                              text=True) as server:
            try:
                line = server.stdout.readline()
                if not line:
                    raise RuntimeError('Testserver konnte nicht starten. Ist npm run build abgeschlossen?')
                data = json.loads(line)
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
                        args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
                              '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
                    try:
                        verify(browser, data)
                    finally:
                        browser.close()
            finally:
                server.terminate()


if __name__ == '__main__':
    run()
