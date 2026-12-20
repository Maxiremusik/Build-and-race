"""Run after npm run build. Uses the packaged game and a temporary solo server."""
import json
import math
import os
import re
import shutil
import subprocess

from profiles import start_private
from playwright.sync_api import expect, sync_playwright

from crazygames_fixture import mock_sdk
from hub_layout import check_start
from leaderboard import COURSE
from mobile_landscape import controls, hold_gas
from storage_access import server, rows

DRAFT = 'build-race:editor-draft:v1'
RECORDS = 'buildrace.records.v1'
RESUME = 'buildrace.single.race.v2'
TRACKS = """Object.keys(localStorage).filter(k => k.startsWith('build-race:track:'))
            .map(k => JSON.parse(localStorage[k]))"""


def visit(browser, origin, touch):
    page = browser.new_page(locale='en' if touch else 'de', has_touch=touch,
                            viewport={'width': 800, 'height': 450}, reduced_motion='reduce')
    page.set_default_timeout(60000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if 'Missing translation' in m.text else None)
    page.add_init_script("""if (!localStorage['buildrace.settings'])
        localStorage['buildrace.settings'] = JSON.stringify({quality:'low', muted:true})""")
    mock_sdk(page)
    page.goto(origin + '/crazygames')
    start_private(page)
    page.locator('[data-skip]').click()
    # Confirm a local name so the later reloads reopen the hub without
    # depending on optional storage of the onboarding hints.
    page.locator('#welcome-name').fill('Testfahrer')
    page.locator('.skip-drive').click()
    page.locator('.hero').wait_for()
    check_start(page)
    return page, errors


def drive_touch(page, destination):
    page.locator('.br-gas').wait_for()
    cdp = hold_gas(page, page)
    try:
        page.locator(destination).wait_for(timeout=90000)
    finally:
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        cdp.detach()


def touch_build(browser, origin):
    page, errors = visit(browser, origin, True)
    tap = lambda name: page.locator(f'[data-act={name}]').tap()
    tool = lambda name: page.locator(f'[data-tool={name}]').tap()
    expect(page.locator('.course-progress')).to_contain_text('0/8 tracks finished')
    draft = json.dumps({'track': COURSE, 'updated': 123, 'view': {}})
    page.evaluate('([key, value]) => localStorage.setItem(key, value)', [DRAFT, draft])
    tap('quick-build')
    tap('lesson')
    page.locator('.ed-part[data-type=curve90]').tap()
    tool('gap')
    expect(page.locator('[data-tool=proceed]')).to_be_disabled()
    expect(page.locator('[data-tool=file]')).to_be_hidden()
    expect(page.locator('.ed-heading')).to_contain_text('Undo')
    tool('undo')
    page.locator('.ed-part[data-type=straight]').tap()
    tool('right')
    tool('gap')
    expect(page.locator('[data-tool=proceed]')).to_be_enabled()
    tool('proceed')
    drive_touch(page, '.ed-lesson')
    expect(page.locator('.ed-heading')).to_contain_text('Finished!')
    assert not page.evaluate('key => localStorage.getItem(key)', RECORDS)
    tool('file')
    expect(page.locator('[data-tool=publish]')).to_have_count(0)
    page.locator('.ed-name').fill('First sprint')
    tool('save')
    expect(page.locator('.ed-heading')).to_contain_text('Open your track')
    original, = page.evaluate(TRACKS)
    assert len(original['track']['tiles']) == 7
    assert page.evaluate('key => localStorage.getItem(key)', DRAFT) == draft

    page.reload()
    tap('tracks')
    page.locator('.track-card').filter(has_text='First sprint').tap()
    tap('drive')
    drive_touch(page, '.br-result-dialog')
    expect(page.locator('.br-result-actions .br-primary')).to_have_text('Beat your ghost')
    expect(page.locator('.br-key-sector')).to_contain_text('Longest sector')
    expect(page.locator('.br-result-actions')).not_to_contain_text('Next track')
    record = page.evaluate('key => localStorage.getItem(key)', RECORDS)
    page.locator('.br-result-actions .br-primary').tap()
    expect(page.locator('.br-ghost-time')).to_contain_text('Personal ghost', timeout=60000)
    expect(page.locator('.br-dash b').first).to_have_text(re.compile(r'0:(0[5-9]|[1-5]\d)\.'), timeout=30000)
    drive_touch(page, '.br-result-dialog')
    expect(page.locator('.br-key-sector')).to_contain_text('Time to gain')
    expect(page.locator('.br-result-actions .br-primary')).to_have_text('Beat your ghost')
    assert page.evaluate('key => localStorage.getItem(key)', RECORDS) == record
    page.get_by_role('button', name='Edit this track').tap()
    page.locator('[data-decision=cancel]').tap()
    page.get_by_role('button', name='Edit this track').tap()
    page.locator('[data-decision=keep]').tap()
    page.get_by_role('button', name='Start building').tap()
    expect(page.locator('.ed-heading strong')).to_have_text('First sprint · Copy')
    tool('background')
    page.get_by_role('radio', name='Neon city').check()
    page.get_by_role('button', name='Done', exact=True).tap()
    tool('proceed')
    drive_touch(page, '.ed-heading')
    tool('file')
    page.locator('.ed-name').fill('Neon copy')
    tool('save')
    expect(page.locator('.ed-heading strong')).to_have_text('Neon copy')
    tracks = page.evaluate(TRACKS)
    assert len(tracks) == 2 and original in tracks
    copy = next(item for item in tracks if item['id'] != original['id'])
    assert copy['name'] == 'Neon copy' and copy['track']['theme'] == 'neon'
    assert page.evaluate('key => localStorage.getItem(key)', RECORDS) == record
    assert page.evaluate('key => localStorage.getItem(key)', DRAFT) == draft
    page.reload()
    expect(page.locator('.course-progress')).to_contain_text('0/8 tracks finished')
    tap('tracks')
    page.locator('.track-card').filter(has_text='First sprint').tap()
    expect(page.locator('.record')).to_contain_text('Personal best')
    tap('close')
    page.locator('.track-card').filter(has_text='Neon copy').tap()
    expect(page.locator('.record')).to_contain_text('No personal best')
    tap('timetrial')
    drive_touch(page, '.br-result-dialog')
    assert not errors, errors
    page.close()
    print('PASS touch lesson, wrong tile, undo, first finish, slower run, independent copy, draft and records')


def keyboard_progress(browser, origin):
    page, errors = visit(browser, origin, False)
    press = lambda name: page.locator(f'[data-act={name}]').press('Enter')
    key = page.keyboard.press
    expect(page.locator('.course-progress')).to_contain_text('0/8 Strecken geschafft')
    page.set_viewport_size({'width': 1280, 'height': 800})
    check_start(page)
    press('quick-build')
    press('lesson')
    gap = page.locator('[data-tool=gap]')
    expect(gap).to_be_focused(timeout=60000)
    key('Enter')
    expect(page.locator('[data-tool=proceed]')).to_be_disabled()
    key('Control+z')
    key('e')
    key('Enter')
    expect(page.locator('[data-tool=proceed]')).to_be_focused()
    page.locator('[data-tool=skip]').press('Enter')
    page.get_by_role('button', name='Losbauen').press('Enter')
    expect(page.locator('.ed-usage')).to_contain_text('0/500')
    assert not page.evaluate(TRACKS)
    page.set_viewport_size({'width': 800, 'height': 450})
    page.reload()
    # The quick race can feature a different course after a reload.
    expect(page.locator('[data-act=goal]')).to_contain_text('Palm Sprint')
    press('goal')
    page.locator('.br-gauge').wait_for()
    page.reload()
    page.locator('.hero').wait_for()
    saved = page.evaluate('key => JSON.parse(localStorage[key])', RESUME)
    assert saved['game']['phase'] == 'race'
    # Stage only the approach. The actual gate crossing, timing, save and
    # rollout still run in the game. This old save has no complete recording.
    gate = next(t for t in saved['game']['track']['tiles'] if t['type'] == 'finish')
    assert gate['rot'] == 3 and gate['h'] == 0
    saved['car'].update(x=gate['x'] * 12 + 8, z=gate['z'] * 12, yaw=-math.pi / 2,
                        checkpoint=4, lastCheckpointTick=3300)
    saved.update(tick=3600, clock=63, splits=[11, 27, 42, 55])
    saved.pop('recording', None)
    page.evaluate('([key, save]) => localStorage.setItem(key, JSON.stringify(save))', [RESUME, saved])
    press('mode-single')
    press('resume')
    page.locator('.br-gauge').wait_for()
    page.keyboard.down('ArrowUp')
    page.locator('.br-result-dialog').wait_for()
    page.keyboard.up('ArrowUp')
    expect(page.locator('.br-result-actions .br-primary')).to_have_text('Erneut fahren')
    expect(page.locator('.br-result-actions')).to_contain_text('Diese Strecke bearbeiten')
    controls(page, '.br-result-actions button')
    page.get_by_role('button', name='Nächste Strecke', exact=True).press('Enter')
    expect(page.locator('.br-grid-intro strong')).to_have_text('Tidal Viaduct', timeout=60000)
    page.reload()
    expect(page.locator('.course-progress')).to_contain_text('1/8 Strecken geschafft')
    expect(page.locator('[data-act=goal]')).to_contain_text('Tidal Viaduct')
    page.evaluate('key => localStorage.setItem(key, JSON.stringify({mapId:"palm-sprint", format:"cup"}))',
                  'buildrace.race-series-2')
    legacy = subprocess.check_output(['node', '--input-type=module', '-e', """
        import {COURSES, getCourse} from './shared/courses.js';
        import {versionOf} from './shared/tiles.js';
        const keys = COURSES.map(c => JSON.stringify([versionOf(getCourse(c.id)), 'br-legacy', 'standard']));
        console.log(JSON.stringify(Object.fromEntries(keys.map(k => [k, {time: 90}]))));
    """], text=True)
    page.evaluate('([key, times]) => localStorage[key] = JSON.stringify({...JSON.parse(localStorage[key]), ...times})',
                  [RECORDS, json.loads(legacy)])
    page.reload()
    expect(page.locator('.course-progress')).to_contain_text('8/8 Strecken geschafft')
    expect(page.locator('[data-act=goal]')).to_contain_text('Schlag deine Bestzeit · Palm Sprint')
    press('goal')
    expect(page.locator('.br-grid-intro strong')).to_have_text('Palm Sprint', timeout=60000)
    assert page.evaluate("JSON.parse(localStorage['buildrace.race-series-2']).format") == 'cup'
    assert not errors, errors
    page.close()
    print('PASS keyboard exercise, skip, incomplete recording, next track, 0/1/8 with reload, saved cup intact')


if __name__ == '__main__':
    with sync_playwright() as api, server('solo') as (origin, db):
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        keyboard_progress(browser, origin)
        touch_build(browser, origin)
        assert not any(rows(db))
        browser.close()
