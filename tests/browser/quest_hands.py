"""Quest hand-tracking acceptance on the actual browser game and WebSocket server.

BR_URL is a running local copy (default http://localhost:3000). Set IWER_BUNDLE
to iwer@2.8.0/build/iwer.min.js. Requires Python Playwright and Chromium with
WebGL 2. BR_HAND_CAPTURE optionally writes a stereo PNG from the running race.
"""
import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright
from ui_wait import wait_until
from profiles import returning_driver
from quest_vr import URL, frames, immersive

FIXTURE = Path(__file__).with_name('quest_hand_fixture.js')


def wait(page, condition, **kwargs):
    wait_until(page, condition, polling=55, timeout=50000, **kwargs)


def pose(page, side, **values):
    page.evaluate('([side,patch]) => questProbe.pose(side,patch)', [side, values])


def settle(page, duration=260):
    start = page.evaluate('[questProbe.frames, performance.now()]')
    wait(page, '([frame,time,ms])=> questProbe.frames>=frame+3 && performance.now()>=time+ms',
         arg=[*start, duration])


def index_click(page, side):
    pose(page, side, index=1)
    settle(page, 120)
    pose(page, side, index=0)
    settle(page, 110)


def start_peer(peer, game_url, room, ruleset):
    # A second browser in a separate storage context observes authoritative
    # snapshots as a stationary driver at the starting grid. It does no GPU rendering.
    peer.goto(game_url + '/health')
    peer.evaluate("""([code,ruleset])=>{
      const address = new URL('/ws',location.href);
      address.protocol=location.protocol==='https:'?'wss:':'ws:';
      const ws = new WebSocket(address);
      const p=window.observer={closes:[],cars:{}};
      ws.onopen=()=>ws.send(JSON.stringify({type:'join',publication:1,ruleset,code,name:'Boxenmauer'}));
      ws.onmessage=e=>{
        const m=JSON.parse(e.data);
        if(m.type==='joined') p.id=m.id;
        if(m.type==='frame') p.cars=m.cars;
      };
      ws.onclose=e=>p.closes.push([e.code,e.reason]);
    }""", [room, ruleset])
    wait(peer, '!!observer.id')


def check(browser, bundle):
    ctx = browser.new_context(locale='de-DE', viewport={'width': 620, 'height': 375}, device_scale_factor=1)
    returning_driver(ctx)
    ctx.add_init_script(script=bundle+';\n'+FIXTURE.read_text())
    ctx.add_init_script("""try {
      localStorage.setItem('buildrace.settings',JSON.stringify({
        quality:'low',xrQuality:'performance',volume:.2
      }));
    } catch {}""")
    other = browser.new_context(locale='de-DE')
    page, peer = ctx.new_page(), other.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(60000)
    try:
        page.goto(URL)
        page.locator('[data-act=tracks]').click()
        tiles = [{'id':f'h{z}', 'type':'straight', 'x':0, 'z':z-13, 'h':0, 'rot':0} for z in range(26)]
        tiles[0]['type']='start'
        tiles[13].update(type='checkpoint',order=1)
        tiles[-1]['type']='finish'
        track = {'schema':1,'theme':'canyon','name':'Handtracking-Prüfstrecke','tiles':tiles}
        page.locator('#file').set_input_files({
            'name':'handtest.json','mimeType':'application/json','buffer':json.dumps(track).encode()})
        page.locator('.track-card').filter(has_text=track['name']).click()
        page.locator('[data-act=host-here]').click()
        page.locator('#netname').fill('Handfahrer')
        page.locator('[data-act=create]').click()
        room = page.locator('.room-code').inner_text()
        print('Quest host opened private room.', flush=True)
        start_peer(peer, URL, room, page.evaluate('handWire.ruleset'))
        page.bring_to_front()
        page.locator('[data-act=startmatch]').click()
        print('Second browser joined; starting shared race.', flush=True)
        wait(page, "document.querySelector('.br-stage')?.textContent==='Rennen'")
        page.set_viewport_size({'width':int(os.getenv('BR_HAND_WIDTH', '160')),
                                'height':int(os.getenv('BR_HAND_HEIGHT', '110'))})
        entry = page.locator('[data-xr-enter]:visible').first
        entry.focus()
        entry.press('Enter')
        print('Requested immersive mode from the race toolbar.',flush=True)
        immersive(page)
        print('Entered immersive session.',flush=True)
        wait(page, "questProbe.sources?.length===2 && questProbe.sources.every(s=>s.joints===25)")
        assert 'hand-tracking' in page.evaluate('questProbe.features')
        settle(page, 500)
        wait(page, "questProbe.hints.some(text=>text.includes('neigen'))")
        driver = page.evaluate('handWire.id')
        print('Quest runtime enabled hand-tracking: 2 XRHand sources, 25 joints each.', flush=True)
        print('Frame intervals and framebuffer',page.evaluate(
            '[questProbe.intervals,questProbe.device.canvasDimensions,window.innerWidth,window.innerHeight,questProbe.renderer]'),flush=True)
        pose(page,'right',index=1)
        wait(page, 'handWire.input?.gas>.70')
        print('Gas command reached network.', flush=True)
        wait(peer, 'id=>observer.cars[id]?.[7]>2000', arg=driver)
        print('Peer received nonzero speed.', flush=True)
        pose(page,'left',y=1.52)
        pose(page,'right',y=1.34)
        wait(page, 'handWire.input?.steer>.20')
        wait(peer, 'id=>observer.cars[id]?.[8]>140', arg=driver)
        if output := os.getenv('BR_HAND_CAPTURE'):
            page.screenshot(path=output, timeout=60000)
        print('Right pinch and wheel tilt moved and turned the server car at the second browser.', flush=True)
        pose(page,'left',y=1.43,index=1)
        pose(page,'right',y=1.43)
        wait(page, 'handWire.input.brake>.65 && handWire.input.gas===0')
        pose(page,'left',index=0)
        wait(page, 'handWire.input.gas>.70')

        # Suppress one real tracking sample at the emulator boundary.
        page.evaluate("questProbe.blip='begin'")
        wait(page, "questProbe.blip==='done'")
        gap = page.evaluate('questProbe.blipMs')
        if gap < 110:
            frames(page, 3)
            assert page.evaluate('handWire.input.gas') > .35, f'{gap:.1f}ms'
            print(f'One sampled finger-tip dropout ({gap:.1f} ms), held gas recovered.', flush=True)
        else:
            # Software rendering can turn a single frame into a long gap.
            print(f'One missing sample left {gap:.1f} ms between valid tracking reports.', flush=True)

        # Lose a wrist: IWER removes that input source. Even after it returns,
        # a pinch held throughout recovery must not re-engage acceleration.
        pose(page,'right',missing=['wrist'])
        wait(page, 'questProbe.sources?.length===1 && handWire.input.gas===0 && handWire.input.steer===0')
        settle(page, 320)
        pose(page,'right',missing=[])
        settle(page, 400)
        assert page.evaluate('handWire.input.gas') == 0
        pose(page,'right',index=0)
        settle(page, 400)
        pose(page,'right',index=1)
        wait(page, 'handWire.input.gas>.7')
        pose(page,'right',index=0)
        settle(page, 210)
        print('Lost wrist cleared driving, held pinch stayed disarmed, fresh open/pinch restored gas.', flush=True)

        pose(page,'left',middle=True)
        page.locator('.br-dialog').wait_for()
        pose(page,'left',middle=False)
        settle(page, 300)
        initial_resets=peer.evaluate('id=>observer.cars[id][23]',driver)
        index_click(page,'left')
        pose(page,'right',index=1)
        wait(peer,'([id,n])=>observer.cars[id]?.[23]>n',arg=[driver,initial_resets])
        page.locator('.br-dialog').wait_for(state='detached')
        assert page.evaluate('handWire.menuRespawns') == 1
        pose(page,'right',index=0)
        settle(page,300)
        pose(page,'left',middle=True)
        page.locator('.br-dialog').wait_for()
        pose(page,'left',middle=False)
        settle(page,300)
        # The menu starts on Resume, followed by Respawn and Recenter.
        index_click(page,'left')
        index_click(page,'left')
        pose(page,'right',index=1)
        wait(page,"document.querySelector('.br-toast')?.textContent==='Sitz zentriert'")
        pose(page,'right',index=0)
        settle(page, 220)
        pose(page,'left',middle=True)
        page.locator('.br-dialog').wait_for(state='detached')
        pose(page,'left',middle=False)
        settle(page, 350)
        print('Left middle/thumb opened the menu; one-shot respawn reached the server and seat recenter was confirmed.', flush=True)

        page.evaluate('questProbe.controllers(true)')
        wait(page, 'questProbe.sources.length===2 && questProbe.sources.every(s=>!s.joints)')
        settle(page, 800)
        page.evaluate('questProbe.pedal(.92)')
        wait(page, 'handWire.input.gas>.7')
        page.evaluate('questProbe.pedal(0);questProbe.controllers(false)')
        wait(page, 'questProbe.sources.length===2 && questProbe.sources.every(s=>s.joints===25)')
        settle(page, 820)
        pose(page,'right',index=1)
        wait(page, 'handWire.input.gas>.7')
        pose(page,'right',index=0)
        print('Switched to two Touch Plus controllers and back to two hands in the same live race.',flush=True)

        assert page.evaluate('questProbe.sessions') == 1
        assert not errors, errors
        assert not page.evaluate('handWire.closes') and not peer.evaluate('observer.closes')
        page.evaluate('questProbe.session.end()')
        page.locator('.br-play.br-immersive').wait_for(state='detached')
        print('PASS Chromium',browser.version,'IWER 2.8.0 synthetic hand joints, real server, no socket closures.',flush=True)
    except Exception:
        state=page.evaluate("""()=>({notice:document.querySelector('#notice')?.textContent, stage:document.querySelector('.br-stage')?.textContent,
          panel:document.querySelector('.br-dialog')?.textContent?.slice(0,180), toast:document.querySelector('.br-toast')?.textContent,
          source:window.questProbe?.sources, frames:window.questProbe?.frames, rightGap:window.questProbe?.rightGap,
          intervals:window.questProbe?.intervals,hints:window.questProbe?.hints,features:window.questProbe?.features, wire:window.handWire})""")
        print('Browser diagnostic:',state,errors,flush=True)
        raise
    finally:
        ctx.close()
        other.close()


if __name__=='__main__':
    bundle = Path(os.environ['IWER_BUNDLE']).read_text()
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle='+os.getenv('BR_HAND_GL','gl-egl'),'--ignore-gpu-blocklist','--disable-dev-shm-usage',
                  '--disable-renderer-backgrounding','--disable-background-timer-throttling'])
        try:
            check(browser, bundle)
        finally:
            browser.close()
