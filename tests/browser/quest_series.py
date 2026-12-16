"""Real single-player series with Quest emulation. Same dependencies as quest_vr.py."""
import argparse
from pathlib import Path
import os
import shutil

from playwright.sync_api import sync_playwright
from ui_wait import wait_until
from profiles import returning_driver
from quest_vr import URL, start_context, frames, button, immersive, diagnostic, click_visible
from quest_hands import FIXTURE, pose, settle, index_click


def verify(browser, bundle, use_hands=False):
    if use_hands:
        ctx = browser.new_context(locale='de-DE', viewport={'width': 540, 'height': 360})
        returning_driver(ctx)
        ctx.add_init_script(script=bundle + ';\n' + FIXTURE.read_text())
        page, errors = ctx.new_page(), []
        page.on('pageerror', lambda error: errors.append(str(error)))
    else:
        ctx, page, errors = start_context(browser, bundle, width=640, height=400)
    try:
        ctx.add_init_script("""try {
          const prefs=JSON.parse(localStorage.getItem('buildrace.settings') || '{}');
          localStorage.setItem('buildrace.settings', JSON.stringify({...prefs,quality:'low',xrQuality:'performance'}));
        } catch {}""")
        page.goto(URL)
        # A short, saved layout keeps the software renderer lightweight. The
        # normal course selector and track schema validate this fixture.
        page.evaluate("""theme => {
          const types=['start','straight','checkpoint','straight','finish'];
          const tiles=types.map((type,z)=>({id:'s'+z,type,z,x:0,h:0,rot:0,...(type==='checkpoint'?{order:1}:{})}));
          const track={schema:1,theme,name:'Quest-Prüfstrecke',tiles};
          localStorage.setItem('build-race:track:quest-test',
            JSON.stringify({id:'quest-test',name:track.name,theme:track.theme,track,modified:Date.now()}));
        }""", 'canyon' if use_hands else 'coast')
        page.locator('[data-act=mode-single]').click()
        page.locator('[data-rule=format]').select_option('best3')
        page.locator('[data-course]').select_option('local-quest-test')
        page.locator('[data-rule=raceTime]').fill('90' if use_hands else '5')
        page.locator('[data-act=solo-go]').click()
        if use_hands:
            # IWER derives its software stereo buffer from the browser viewport.
            # Keep the real-time tracking watchdog active on this test renderer.
            page.set_viewport_size({'width': int(os.getenv('BR_HAND_WIDTH', '240')),
                                    'height': int(os.getenv('BR_HAND_HEIGHT', '160'))})
        entry = page.locator('[data-xr-enter]:visible').first
        if use_hands:
            entry.press('Enter')
        else:
            click_visible(page, entry)
        immersive(page)
        print('Quest series entered', flush=True)
        # Controller regression exercises three DNFs. Hands drive to the flag
        # and win the best-of-three in two rounds without a clock override.
        for round_number in range(1, 3 if use_hands else 4):
            if use_hands:
                wait_until(page, """n => document.querySelector('.br-stage')?.textContent === 'Rennen'
                    && document.querySelector('.br-lap').textContent.endsWith(n+' / 3')""",
                    arg=round_number, polling=100, timeout=90000)
                settle(page, 350)
                pose(page, 'right', index=1)
            wait_until(page, """n => document.querySelector('.br-dialog h2')?.textContent === 'Rundenergebnis'
                && document.querySelector('.br-lap').textContent.endsWith(n+' / 3')""",
                arg=round_number,polling=120,timeout=120000)
            first = page.locator('.br-table tbody').inner_text()
            if use_hands:
                assert 'DNF' not in first and '10' in first, first
            else:
                assert first.startswith('DNF'), first
            print('Round', round_number, 'classified', flush=True)
            frames(page, 2)
            if use_hands:
                pose(page, 'right', index=0)
                settle(page, 210)
                index_click(page, 'right')
            else:
                button(page, 'right', 'a-button')
        wait_until(page, "document.querySelector('.br-dialog h2')?.textContent === 'Gesamtwertung'",polling=120)
        frames(page, 5)
        # Observe the first new grid in the page itself. A slow GPU can already
        # be racing the second map by the time the automation reads the mirror.
        page.evaluate("""() => {
          window.questRestart = [];
          const observer=new MutationObserver(()=>{
            const title=document.querySelector('.br-stage')?.textContent;
            const lap=document.querySelector('.br-lap')?.textContent;
            const mark=title+'|'+lap;
            if(mark!==questRestart.at(-1)) questRestart.push(mark);
          });
          observer.observe(document.querySelector('.br-hud'), {childList:true,subtree:true,characterData:true});
        }""")
        if use_hands:
            index_click(page, 'right')
        else:
            page.evaluate("questProbe.button('right','a-button',1)")
        wait_until(page, "questRestart.includes('Startaufstellung|Best of Three · 1 / 3')",polling=120,timeout=90000)
        if not use_hands:
            page.evaluate("questProbe.button('right','a-button',0)")
        wait_until(page, "questRestart.includes('Rennen|Best of Three · 1 / 3')",polling=120,timeout=90000)
        assert page.evaluate('questProbe.sessions') == 1
        assert not errors, errors
        print('PASS two hand-driven finishes, ranking and rematch by finger pinch.' if use_hands else
              'PASS three Quest rounds, final ranking and rematch using A in one immersive session.', flush=True)
    except Exception:
        diagnostic(page,errors)
        raise
    finally:
        ctx.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hands', action='store_true', help='Drive and confirm results using only tracked fingers.')
    args = parser.parse_args()
    bundle = Path(os.environ['IWER_BUNDLE']).read_text()
    with sync_playwright() as api:
        backend = os.getenv('BR_HAND_GL', 'swiftshader') if args.hands else 'swiftshader'
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=' + backend,
                  '--ignore-gpu-blocklist','--disable-dev-shm-usage'])
        try:
            verify(browser, bundle, args.hands)
        finally:
            browser.close()
