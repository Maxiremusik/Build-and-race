"""Exercise the two real headset menu paths against the live server.

Use BR_URL and IWER_BUNDLE as described in quest_hands.py.
"""
import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright
from profiles import returning_driver
from quest_vr import URL, immersive
from quest_hands import FIXTURE, index_click, pose, settle, start_peer, wait


def controller_button(page, number):
    page.evaluate('i=>questProbe.controllerButton(i,true)', number)
    settle(page, 90)
    page.evaluate('i=>questProbe.controllerButton(i,false)', number)
    settle(page, 90)


def menu(page, mode):
    if mode == 'hands':
        pose(page, 'left', middle=True)
        page.locator('.br-dialog').wait_for()
        pose(page, 'left', middle=False)
        settle(page, 210)
    else:
        controller_button(page, 5)
        page.locator('.br-dialog').wait_for()
    wait(page, "questProbe.selectedLabel==='Weiterspielen'")


def choose(page, mode, label):
    for _ in range(10):
        selected = page.evaluate('questProbe.selectedLabel')
        if selected == label:
            break
        if mode == 'hands':
            index_click(page, 'left')
        else:
            page.evaluate('questProbe.menuAxis(1)')
            settle(page, 90)
            page.evaluate('questProbe.menuAxis(0)')
            settle(page, 90)
        wait(page, 'last=>questProbe.selectedLabel!==last', arg=selected)
    else:
        raise AssertionError('Did not find headset menu action ' + label)
    if mode == 'hands':
        index_click(page, 'right')
    else:
        controller_button(page, 4)
    page.locator('.br-dialog').wait_for(state='detached')


def verify(browser, bundle):
    ctx = browser.new_context(viewport={'width': 620, 'height': 400})
    returning_driver(ctx)
    ctx.add_init_script(script=bundle + ';\n' + FIXTURE.read_text())
    ctx.add_init_script("localStorage.setItem('buildrace.settings', JSON.stringify({quality:'low',xrQuality:'performance',volume:0}))")
    other = browser.new_context()
    page, peer = ctx.new_page(), other.new_page()
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    try:
        page.goto(URL)
        page.locator('[data-act=tracks]').click()
        tiles = [{'id':f'r{i}', 'type':'straight', 'x':0, 'z':i-10, 'h':0, 'rot':0} for i in range(22)]
        tiles[0]['type'] = 'start'
        tiles[1].update(type='checkpoint', order=1)
        tiles[-1]['type'] = 'finish'
        track = {'schema':1, 'theme':'coast', 'name':'VR Rückkehrtest', 'tiles':tiles}
        page.locator('#file').set_input_files({'name':'xr.json', 'mimeType':'application/json', 'buffer':json.dumps(track).encode()})
        page.locator('.track-card').filter(has_text=track['name']).click()
        page.locator('[data-act=host-here]').click()
        page.locator('[data-act=create]').click()
        page.locator('[data-choice=allow]').click()
        code = page.locator('.room-code').inner_text()
        start_peer(peer, URL, code, page.evaluate('handWire.ruleset'))
        page.bring_to_front()
        page.locator('[data-act=startmatch]').click()
        wait(page, "document.querySelector('.br-stage')?.textContent==='Rennen'")
        page.set_viewport_size({'width':160,'height':110})
        page.locator('[data-xr-enter]:visible').first.press('Enter')
        immersive(page)
        driver = page.evaluate('handWire.id')
        for mode in ('hands', 'controllers'):
            if mode == 'controllers':
                page.evaluate('questProbe.controllers(true)')
            wait(page, 'hands=>questProbe.sources?.length===2 && questProbe.sources.every(s=>!!s.joints===hands)', arg=(mode == 'hands'))
            settle(page, 600)
            if mode == 'hands':
                pose(page, 'right', index=1)
            else:
                page.evaluate('questProbe.pedal(1)')
            wait(peer, 'id=>observer.cars[id]?.[21]===1', arg=driver)
            if mode == 'hands':
                pose(page, 'right', index=0)
            else:
                page.evaluate('questProbe.pedal(0)')
            settle(page, 220)
            original = peer.evaluate('id=>observer.cars[id]', driver)
            if mode == 'hands':
                menu(page, mode)
                choose(page, mode, 'Zum Checkpoint')
            else:
                controller_button(page, 4)
            wait(peer, '([id,n])=>observer.cars[id][23]===n+1', arg=[driver,original[23]])
            checkpoint = peer.evaluate('id=>observer.cars[id]', driver)
            assert checkpoint[21] == 1 and checkpoint[29] == original[29]
            # Leave the double-tap window by a wide margin. Slow menu navigation
            # must still restart the attempt with just one deliberate confirmation.
            settle(page, 1500)
            menu(page, mode)
            choose(page, mode, 'Vom Start fahren')
            wait(peer, '([id,last])=>observer.cars[id][21]===0 && observer.cars[id][29]>last', arg=[driver,checkpoint[29]])
            restarted = peer.evaluate('id=>observer.cars[id]', driver)
            assert restarted[23] == checkpoint[23] + 1
            assert peer.evaluate('observer.cars[observer.id][29]') == 0
            assert restarted[2] == (-120 + 4) * 1000, restarted
            print(mode, 'checkpoint retained; one confirmed menu input restarted only this driver, server tick', restarted[29], flush=True)
        assert not errors, errors
        print('PASS Chromium', browser.version, 'Quest 3 IWER 2.8.0, two real WebSocket clients.', flush=True)
    finally:
        ctx.close()
        other.close()


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=shutil.which('chromium'), args=[
            '--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle',
            '--use-angle=' + os.getenv('BR_HAND_GL', 'gl-egl'), '--ignore-gpu-blocklist',
            '--disable-dev-shm-usage', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'])
        try:
            verify(browser, Path(os.environ['IWER_BUNDLE']).read_text())
        finally:
            browser.close()
