"""Browser VR acceptance with Meta's Quest 3 emulation runtime.

Install iwer@2.8.0 into a temporary tool directory and set IWER_BUNDLE to its
node_modules/iwer/build/iwer.min.js. BR_URL is the running game (default
http://localhost:3000). Requires Python Playwright, Chromium and WebGL 2.
BR_VR_CAPTURE is an optional PNG path for the running stereo cockpit.
BR_VR_GL selects the Chromium ANGLE backend (default swiftshader).
"""
import argparse
import json
import math
import os
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright
from profiles import returning_driver

URL = os.getenv('BR_URL', 'http://localhost:3000').rstrip('/')
FIXTURE = Path(__file__).with_name('quest_emulator.js')
MOUNTED = '.br-play.br-immersive'


def click_visible(page, loc):
    box=loc.bounding_box(timeout=60000)
    assert box and min(box['width'],box['height'])>0
    page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)


def immersive(page):
    page.wait_for_function("!!document.querySelector('.br-play.br-immersive') && !!questProbe.session",polling=140,timeout=120000)


def frames(page, count=2):
    start = page.evaluate('questProbe.frames')
    page.wait_for_function('n => questProbe.frames >= n', arg=start + count,polling=120, timeout=60000)


def button(page, hand, name):
    page.evaluate('([side,name])=>questProbe.button(side,name,1)', [hand, name])
    frames(page,2)
    page.evaluate('([side,name])=>questProbe.button(side,name,0)', [hand, name])
    frames(page,1)


def stick(page, x, y):
    page.evaluate('([x,y])=>questProbe.stick(x,y)', [x, y])
    frames(page,1)


def center(poses):
    return [(a+b)/2 for a,b in zip(poses[0]['pos'], poses[1]['pos'])]


def angle(a,b):
    return math.acos(max(-1,min(1,sum(x*y for x,y in zip(a,b)))))


def start_context(browser, bundle=None, width=1024, height=580, *, controller_only=False):
    ctx = browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1)
    returning_driver(ctx)
    if bundle is not None:
        config = 'window.questControllerOnly=true;\n' if controller_only else ''
        ctx.add_init_script(script=config+bundle+';\n'+FIXTURE.read_text())
    ctx.add_init_script("""try {
      if (!localStorage.getItem('buildrace.settings'))
        localStorage.setItem('buildrace.settings', JSON.stringify({quality:'low', volume:0.3}));
    } catch {}""")
    page = ctx.new_page()
    page.set_default_timeout(60000)
    exceptions = []
    page.on('pageerror', lambda error: exceptions.append(str(error)))
    return ctx, page, exceptions


def diagnostic(page,errors):
    try:
        state=page.evaluate('''()=>({title:document.title, body:(document.body.innerText || '').slice(-600),
          views: window.questProbe?.stereoPose?.(), frames: window.questProbe?.frames,
          stage:document.querySelector('.br-stage')?.textContent, session:!!window.questProbe?.session,
          visibility:document.visibilityState, focused:document.hasFocus(), socketCloses:window.xrWireCloses, input:window.xrWire?.lastInput,
          notice:document.querySelector('#notice')?.textContent, toast:document.querySelector('.br-toast')?.textContent})''')
        print('Browser state',state,errors,flush=True)
    except Exception as error: print('Diagnostic unavailable',error,flush=True)


def flat(browser):
    ctx,page,errors = start_context(browser)
    try:
        page.goto(URL)
        assert not page.evaluate("async()=>navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')")
        page.locator('[data-act=quick]').click()
        page.wait_for_function("document.querySelector('.br-stage')?.textContent === 'Rennen'",polling=100)
        assert not page.locator('[data-xr-enter]:visible').count()
        page.keyboard.down('ArrowUp')
        page.wait_for_function("Number(document.querySelector('.br-gauge strong').textContent) >= 9",polling=100)
        page.keyboard.up('ArrowUp')
        assert not errors, errors
        print('PASS flat browser: no immersive device, normal race with keyboard.',flush=True)
    finally:
        ctx.close()


def solo(browser,bundle,capture):
    ctx,page,errors = start_context(browser,bundle, 1040 if capture else 740, 525 if capture else 440,
                                    controller_only=True)
    try:
        page.goto(URL)
        launch = page.locator('[data-act=vr-drive]:visible').first
        launch.wait_for()
        print('VR hub entry available',flush=True)
        page.evaluate('questProbe.rejectNext=true')
        click_visible(page,launch)
        page.wait_for_function("!questProbe.rejectNext && !questProbe.session",polling=100)
        click_visible(page,launch)
        immersive(page)
        assert page.evaluate("questProbe.optionalFeatures.includes('hand-tracking') && !questProbe.session.enabledFeatures.includes('hand-tracking')")
        gpu = page.evaluate("""() => {
          const gl = questProbe.session.renderState.baseLayer.context;
          if (!gl) return null;
          const ext=gl.getExtension('WEBGL_debug_renderer_info');
          return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        }""")
        if gpu: print('Stereo WebGL renderer:',gpu,flush=True)
        print('Entered headset from hub',flush=True)
        page.wait_for_function("document.querySelector('.br-stage')?.textContent === 'Rennen' && questProbe.stereoPose()",polling=100)
        frames(page,4)
        baseline = page.evaluate('questProbe.stereoPose()')
        assert .055 < math.dist(baseline[0]['pos'], baseline[1]['pos']) < .08, baseline
        page.evaluate('questProbe.head(.25,1.77,0,.42)')
        frames(page,3)
        moved = page.evaluate('questProbe.stereoPose()')
        shift,turn = math.dist(center(baseline), center(moved)), angle(baseline[0]['forward'],moved[0]['forward'])
        assert .21 < shift < .31 and .38 < turn < .46,(shift,turn)
        print('Both eyes tracked head movement',flush=True)
        button(page,'left','x-button')
        centered = page.evaluate('questProbe.stereoPose()')
        assert math.dist(center(baseline),center(centered))<.045 and angle(baseline[0]['forward'],centered[0]['forward'])<.04, (baseline,centered)
        profiles = page.evaluate("questProbe.session.inputSources.map(s=>[s.handedness,s.profiles[0],s.gamepad.mapping])")
        assert {tuple(p) for p in profiles} == {('left','meta-quest-touch-plus','xr-standard'),('right','meta-quest-touch-plus','xr-standard')},profiles
        page.evaluate("questProbe.button('right','trigger',.94)")
        page.wait_for_function("Number(document.querySelector('.br-gauge strong').textContent) >= 36",polling=90)
        print('Accelerating in XR',flush=True)
        if capture:
            page.screenshot(path=capture,timeout=60000)
        page.evaluate("questProbe.button('right','trigger',0);questProbe.button('left','trigger',1)")
        page.wait_for_function("Number(document.querySelector('.br-gauge strong').textContent) <= 30",polling=90)
        page.evaluate("questProbe.button('left','trigger',0)")
        button(page,'right','b-button')
        page.wait_for_function("!!document.querySelector('.br-dialog')",polling=90)
        first_clock = page.locator('.br-dash b').first.inner_text()
        frames(page,3)
        assert page.locator('.br-dash b').first.inner_text() == first_clock
        button(page,'right','a-button')
        page.wait_for_function("!document.querySelector('.br-dialog')",polling=100)
        page.evaluate("questProbe.device.updateVisibilityState('visible-blurred')")
        page.wait_for_function("!!document.querySelector('.br-dialog')",polling=100)
        page.evaluate("questProbe.device.updateVisibilityState('visible')")
        frames(page,4)
        print('VR menu and visibility pause working',flush=True)
        for index in range(1,5):
            stick(page,0,1)
            stick(page,0,0)
            if index in (2,3):
                button(page,'right','a-button')
                key = 'xrComfort' if index==2 else 'xrHaptics'
                assert page.evaluate("key=>JSON.parse(localStorage.getItem('buildrace.settings'))[key]",key) is False,key
        page.evaluate("questProbe.button('right','a-button',1)")
        page.locator(MOUNTED).wait_for(state='detached')
        page.wait_for_function("questProbe.ended===1 && !questProbe.session",polling=100)
        page.evaluate("questProbe.button('right','a-button',0)")
        # Exiting the headset pauses the solo race; the pause menu has the same
        # VR entry button as the toolbar.
        click_visible(page,page.locator('[data-xr-enter]:visible').last)
        immersive(page)
        frames(page)
        assert page.evaluate('questProbe.sessions')==2
        page.evaluate('questProbe.session.end()')
        page.locator(MOUNTED).wait_for(state='detached')
        assert not errors,errors
        print(f'PASS solo: controller-only runtime, declined and retried hub entry, 2 stereo eyes, {shift:.3f} m translation, '
              f'{math.degrees(turn):.1f} degrees yaw, seated recenter, acceleration, brake, '
              f'menu & visibility pause, controller exit, re-entry and headset exit.',flush=True)
    except Exception:
        diagnostic(page,errors)
        raise
    finally:
        ctx.close()


def network(browser,bundle):
    hc,host,host_errors=start_context(browser,None,420,270)
    gc,guest,guest_errors=start_context(browser,bundle,660,380)
    # Keep measurement inside each browser process. Streaming every snapshot
    # to DevTools and on to Python adds latency to a software-rendered race.
    for ctx in [hc,gc]:
        ctx.add_init_script("""const NativeWS=WebSocket;
            const wire=window.xrWire={closes:[], lastInput:{}, cars:{}, slot:null};
            window.xrWireCloses=wire.closes;
            window.WebSocket=class extends NativeWS {
                constructor(...args) {
                    super(...args);
                    this.addEventListener('close',e=>wire.closes.push([e.code,e.reason]));
                    this.addEventListener('message',e=>{
                        const msg=JSON.parse(e.data);
                        if(msg.type==='joined') wire.slot=msg.id;
                        if(msg.type==='frame') wire.cars=msg.cars;
                    });
                }
                send(data) {
                    const msg=JSON.parse(data);
                    if(msg.type==='input') wire.lastInput=msg.input;
                    return super.send(data);
                }
            };""")
    def command(expression):
        guest.wait_for_function("()=>{const input=xrWire.lastInput;return "+expression+"}",
                                polling=120,timeout=60000)
    try:
        host.goto(URL);host.locator('[data-act=tracks]').click()
        # A short circuit keeps software rendering and initial map transfer
        # small enough for a reproducible real-time two-browser session.
        tiles=[{'id':f'xr-{z}','x':0,'z':z,'h':0,'rot':0,'type':'straight'} for z in range(20)]
        tiles[0]['type']='start';tiles[10].update(type='checkpoint',order=1);tiles[-1]['type']='finish'
        track={'schema':1,'name':'Headset-Teststrecke','theme':'neon','tiles':tiles}
        host.locator('#file').set_input_files({'name':'xr-test.json','mimeType':'application/json','buffer':json.dumps(track).encode()})
        host.locator('.track-card').filter(has_text=track['name']).click()
        host.locator('[data-act=host-here]').click()
        host.locator('#netname').fill('Boxenmauer');host.locator('[data-act=create]').click()
        host.locator('[data-choice=allow]').click()
        code=host.locator('.room-code').inner_text()
        guest.goto(URL);guest.locator('[data-act=mode-online]').click()
        guest.locator('#netname').fill('Quest');guest.locator('#code').fill(code)
        guest.locator('[data-act=join]').click()
        guest.locator('[data-choice=allow]').click()
        guest.locator('[data-act=ready]').click()
        host.locator('[data-act=startmatch]').click()
        print('Independent flat and Quest clients started online race',flush=True)
        guest.bring_to_front()
        guest.wait_for_function("document.visibilityState==='visible' && document.hasFocus()",polling=100)
        guest.wait_for_function("document.querySelector('.br-stage')?.textContent==='Rennen'",polling=100,timeout=120000)
        print('Guest in live race; requesting immersive presentation',flush=True)
        click_visible(guest,guest.locator('[data-xr-enter]:visible').first)
        immersive(guest);frames(guest)
        print('VR guest racing against flat browser',flush=True)
        guest.evaluate("questProbe.button('right','trigger',.83);questProbe.stick(.55,0)")
        command('input.gas>.65 && input.steer>.2')
        guest_id=guest.evaluate('xrWire.slot')
        host.wait_for_function('id=>xrWire.cars?.[id]?.[7]>3400',arg=guest_id,polling=120,timeout=60000)
        guest.evaluate("questProbe.button('right','trigger',0);questProbe.stick(0,0)")
        frames(guest,3)
        assert guest.evaluate('questProbe.originalGripEmulation') is True
        guest.evaluate("questProbe.button('left','squeeze',1)")
        frames(guest)
        guest.evaluate("questProbe.device.controllers.left.position.y+=.15")
        frames(guest)
        command('input.steer===0')
        guest.evaluate("questProbe.button('left','squeeze',0);questProbe.reportTrackedGrips=true")
        frames(guest)
        # Calibrate the two grip poses and then tilt them. Only IWER's tracking
        # quality flag has been changed; position matrices come from the profile.
        guest.evaluate("""() => { const c=questProbe.device.controllers;
            c.left.position.set(-.23,1.32,-.45);c.right.position.set(.23,1.32,-.45);
            questProbe.button('left','squeeze',1) }""")
        frames(guest,4)
        guest.evaluate("questProbe.device.controllers.left.position.y=1.45;questProbe.device.controllers.right.position.y=1.19")
        command('input.steer>.2')
        print('Host received VR gas, stick and the tracked-grip test',flush=True)
        guest.evaluate("questProbe.button('left','squeeze',0);questProbe.button('right','trigger',1)")
        command('input.gas>.8')
        guest.evaluate("questProbe.device.updateVisibilityState('visible-blurred')")
        command('input.gas===0 && input.steer===0')
        guest.evaluate("questProbe.device.updateVisibilityState('visible');questProbe.button('right','trigger',0)")
        frames(guest,4)
        guest.evaluate('questProbe.session.end()')
        guest.locator(MOUNTED).wait_for(state='detached')
        assert not host_errors+guest_errors,host_errors+guest_errors
        assert not guest.evaluate('window.xrWireCloses') and not host.evaluate('window.xrWireCloses')
        print('PASS online: independent flat and VR browser clients, thumbstick and two-grip tilt, '
              'gas and steering on wire, movement on host and neutral commands when headset loses focus.',flush=True)
    except Exception:
        diagnostic(guest,guest_errors)
        diagnostic(host,host_errors)
        raise
    finally:
        gc.close();hc.close()


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--case',choices=['all','flat','solo','network'],default='all')
    args=p.parse_args()
    bundle=Path(os.environ['IWER_BUNDLE']).read_text() if args.case!='flat' else None
    with sync_playwright() as api:
        b=api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle',
                  '--use-angle='+os.getenv('BR_VR_GL','swiftshader'),'--ignore-gpu-blocklist',
                  '--disable-dev-shm-usage','--disable-renderer-backgrounding','--disable-background-timer-throttling'])
        try:
            print('Chromium',b.version,'/ IWER 2.8.0 / synthetic 6DoF and Touch Plus inputs',flush=True)
            if args.case in ('all','flat'): flat(b)
            if args.case in ('all','solo'): solo(b,bundle,os.getenv('BR_VR_CAPTURE'))
            if args.case in ('all','network'): network(b,bundle)
        finally:b.close()
