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

from playwright.sync_api import expect, sync_playwright

from leaderboard import time_label

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path(__file__).with_name('mixed-board-server.mjs')


def verify(browser, data):
    base = f'http://127.0.0.1:{data["port"]}'
    context = browser.new_context(viewport={'width': 900, 'height': 600}, has_touch=True)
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
        client = context.request
        endpoint = base + '/api/leaderboard'
        auth = {'Authorization': 'Bearer ' + data['guest']}

        def submit(name, inputs, headers=None):
            result = client.post(endpoint, headers=headers,
                                 data={'name': name, 'ruleset': data['ruleset'],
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
        page.locator('#file').set_input_files({'name': 'fixture.json', 'mimeType': 'application/json',
                                              'buffer': json.dumps(data['track']).encode()})
        page.locator('[data-track]').filter(has_text=data['track']['name']).tap()
        page.locator('[data-act=course-ranking]').tap()
        table = page.locator('.rank-table tbody')
        expect(table.locator('tr')).to_have_count(3)
        expect(page.locator('#ranking-ruleset')).to_have_count(0)
        own = table.locator('tr').filter(has_text='Mira')
        expect(own).to_contain_text(time_label(best['time']).replace('.', ','))
        expect(page.locator('.board-personal')).to_contain_text('Platz 2')
        expect(table.locator('tr').filter(has_text='Lea').locator('[data-replay]')).to_have_count(0)
        expect(page.locator('#split-driver option:checked')).to_contain_text('Mira')
        expect(page.locator('#split-reference option:checked')).to_contain_text('Nico')
        split = page.locator('.split-table tbody tr').first.locator('td')
        expect(split.first).to_have_text(time_label(best['splits'][0]).replace('.', ','))
        expected = round(best['splits'][0] * 1000) - round(rival['splits'][0] * 1000)
        assert expected < 0
        expect(split.nth(1)).to_contain_text('−' + f'{abs(expected)/1000:.3f}'.replace('.', ','))

        page.locator('#ranking-mode').select_option('contact')
        expect(table.locator('tr')).to_have_count(1)
        expect(table).to_contain_text('Kontaktlauf')
        page.locator('#ranking-mode').select_option('standard')
        with page.expect_response(lambda r: r.url.endswith('/replay/' + best['replayId'])) as response:
            own.locator('[data-replay]').tap()
        replay = response.value.json()
        assert replay['ruleset'] == data['oldRules'] and replay['time'] == data['archiveTime']
        dialog = page.locator('dialog.replay-dialog')
        expect(dialog.locator('canvas')).to_be_visible()
        page.wait_for_function("Number(document.querySelector('[data-replay-seek]').value) > 0")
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
