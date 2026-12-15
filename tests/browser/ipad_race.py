"""Two isolated browser clients race with real touch events on a zoomed tablet viewport.

Run against the production client and server with BR_URL=http://localhost:3000.
Requires Python Playwright and Chromium. BR_TABLET_CAPTURE optionally saves the
visible trial frame. BR_TABLET_DPR can reduce the software raster cost while
keeping the tablet's CSS geometry. The CDP zoom and touch operations require Chromium.
"""
import json
import os
import shutil
import time

from playwright.sync_api import sync_playwright
from profiles import returning_driver

URL = os.getenv('BR_URL', 'http://localhost:3000')
GEOMETRY = """() => {
  const v=visualViewport, boxes={};
  for(const sel of ['.br-stick','.br-gas','.br-brake','.br-drift','.br-race-tools','.br-gauge','.br-hud','.br-dash']){
    const r=document.querySelector(sel).getBoundingClientRect();
    boxes[sel] = {x:r.left-v.offsetLeft,y:r.top-v.offsetTop,w:r.width,h:r.height};
  }
  return {w:v.width,h:v.height,x:v.offsetLeft,y:v.offsetTop,s:v.scale,boxes};
}"""


class Wire:
    def __init__(self, page):
        self.slot = None
        self.cars = {}
        self.latest_input = {}
        self.sequence = 0
        self.tick = 0
        page.on('websocket', self.connect)

    def connect(self, ws):
        ws.on('framesent', self.sent)
        ws.on('framereceived', self.received)

    def sent(self, data):
        m = json.loads(data)
        if m['type'] == 'input':
            self.latest_input = m['input']
            self.sequence = m['seq']

    def received(self, data):
        m = json.loads(data)
        if m['type'] == 'joined':
            self.slot = m['id']
        elif m['type'] == 'frame' and m.get('phase') == 'race':
            self.cars, self.tick = m['cars'], m['tick']


def wait_for(page, fn, message, seconds=15):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if fn():
            return
        page.wait_for_timeout(40)
    raise AssertionError(message)


def zoom_and_pan(page, cdp):
    cdp.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1.5})
    # Ask the browser to pan its real visual viewport to lower-left, as can
    # happen when an on-screen keyboard or browser zoom changes the visible area.
    page.evaluate("""() => {
      const anchor=document.createElement('span');
      anchor.style.cssText='position:fixed;left:34%;top:92%;width:1px;height:1px;pointer-events:none';
      document.body.append(anchor);
      anchor.scrollIntoView({block:'center',inline:'center'});
      anchor.remove();
    }""")
    page.wait_for_function("visualViewport.scale > 1.49 && visualViewport.offsetTop > 100")
    # CDP can return a new visualViewport between compositor frames. Read the
    # controls after a frame has actually painted, also on software WebGL.
    page.evaluate("""() => new Promise((resolve,reject) => {
        const timer=setTimeout(()=>reject(new Error('No tablet animation frame after zoom')),15000);
        requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve()}));
    })""")


def controls_inside(page):
    g = page.evaluate(GEOMETRY)
    clipped = [name for name, r in g['boxes'].items()
               if r['w'] <= 0 or r['h'] <= 0 or r['x'] < -1 or r['y'] < -1
               or r['x'] + r['w'] > g['w'] + 1 or r['y'] + r['h'] > g['h'] + 1]
    if clipped:
        print('Visible area and controls', json.dumps(g), flush=True)
    assert not clipped, 'Touch controls or HUD outside visual viewport: ' + ', '.join(clipped)
    return g


def point(g, sel, finger, fraction=.5):
    box = g['boxes'][sel]
    return {'id': finger, 'x': box['x'] + box['w'] * fraction,
            'y': box['y'] + box['h'] * .5}


def touch(cdp, event, *points):
    cdp.send('Input.dispatchTouchEvent', {'type': event, 'touchPoints': list(points)})


def tap_camera(page, cdp):
    # A viewport resize and its first painted HUD can arrive on separate frames.
    page.wait_for_function("""size => {
      const r=document.querySelector('.br-play')?.getBoundingClientRect(), v=visualViewport;
      return r && v.scale===1 && Math.abs(v.width-size.width)<1 && Math.abs(v.height-size.height)<1 &&
        Math.abs(r.x-v.offsetLeft)<1 && Math.abs(r.y-v.offsetTop)<1 &&
        Math.abs(r.width-v.width)<1 && Math.abs(r.height-v.height)<1;
    }""", arg=page.viewport_size, polling=100, timeout=60000)
    centre=page.get_by_role('button',name='Kamera',exact=True).evaluate("""b => {
      const r=b.getBoundingClientRect(),v=visualViewport,x=r.left+r.width/2,y=r.top+r.height/2;
      const hit=document.elementFromPoint(x,y);
      window.cameraReceivedTouch=false;
      b.addEventListener('click',e=>{window.cameraReceivedTouch=e.isTrusted;},{once:true});
      return {x:x-v.offsetLeft,y:y-v.offsetTop,reachable:b.contains(hit)&&!b.disabled,
        width:r.width,height:r.height};
    }""")
    assert centre['reachable'] and min(centre['width'],centre['height']) >= 48, centre
    touch(cdp,'touchStart',{'id':19,'x':centre['x'],'y':centre['y']})
    touch(cdp,'touchEnd')
    page.wait_for_function("window.cameraReceivedTouch",polling=100,timeout=60000)


def verify():
    with sync_playwright() as api:
        def launch():
            return api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
                args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader',
                    '--disable-dev-shm-usage','--disable-renderer-backgrounding',
                    '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows'])
        # Separate browser processes keep both devices active when the guest gets focus.
        browser = launch()
        desktop = None
        try:
            desktop = launch()
            def create(engine,viewport, tablet=False):
                dpr=float(os.getenv('BR_TABLET_DPR', '1'))
                context = engine.new_context(viewport=viewport,is_mobile=tablet,has_touch=tablet,device_scale_factor=dpr)
                returning_driver(context)
                quality = 'medium' if tablet and os.getenv('BR_TABLET_CAPTURE') else 'low'
                context.add_init_script(f"""if (!localStorage.getItem('buildrace.settings'))
                    localStorage.setItem('buildrace.settings',JSON.stringify({{quality:'{quality}',volume:0}}));""")
                tab = context.new_page()
                wire = Wire(tab)
                return tab, wire

            host, host_wire = create(desktop,{'width': 640,'height': 420})
            tablet, wire = create(browser,{'width': 1194,'height': 710}, True)
            errors = []
            host.on('pageerror', lambda error: errors.append(str(error)))
            tablet.on('pageerror', lambda error: errors.append(str(error)))
            host.goto(URL)
            host.locator('[data-act=start]').click()
            host.locator('#netname').fill('Marina')
            host.locator('[data-act=create]').click()
            host.locator('[data-choice=allow]').click()
            code=host.locator('.room-code').inner_text()
            tablet.goto(URL)
            tablet.locator('[data-act=mode-online]').tap()
            tablet.locator('#netname').fill('Küste')
            tablet.locator('#code').fill(code)
            tablet.locator('[data-act=join]').tap()
            tablet.locator('[data-choice=allow]').click()
            tablet.locator('[data-act=ready]').tap()
            host.locator('[data-act=startmatch]').click()
            tablet.bring_to_front()
            tablet.wait_for_function("document.querySelector('.br-stage')?.textContent==='Rennen'",timeout=90000)
            wait_for(tablet,lambda: len(wire.cars)==2 and len(host_wire.cars)==2,'Two racing slots',30)
            assert {host_wire.slot,wire.slot}==set(wire.cars)
            cdp=tablet.context.new_cdp_session(tablet)
            controls_inside(tablet)
            zoom_and_pan(tablet, cdp)
            g=controls_inside(tablet)
            gas=point(g,'.br-gas',1)
            steer=point(g,'.br-stick',2,.57)
            touch(cdp,'touchStart',gas)
            touch(cdp,'touchStart',gas,steer)
            wait_for(tablet,lambda:wire.latest_input.get('gas',0)>.9 and wire.latest_input['steer']>.05,
                     'Two independent real touch contacts: throttle and right steering')
            # The speed coordinate in the server wire representation is m/s ×1000.
            wait_for(tablet,lambda: host_wire.cars.get(wire.slot,[0]*8)[7] > 2500,
                     'Host sees authoritative tablet movement')
            touch(cdp,'touchCancel')
            wait_for(tablet,lambda: wire.latest_input.get('gas')==0 and wire.latest_input['steer']==0,
                     'Cancellation releases both contacts')
            touch(cdp,'touchStart',gas)
            wait_for(tablet,lambda:wire.latest_input.get('gas',0)>.9,'Can acquire gas after cancellation')

            # Simulate OS background/foreground callbacks while a finger is down.
            previous_seq, previous_tick=wire.sequence,wire.tick
            tablet.evaluate("window.dispatchEvent(new Event('blur'))")
            wait_for(tablet,lambda:wire.sequence>previous_seq and wire.latest_input.get('gas')==0,
                     'A focus loss releases held inputs online')
            touch(cdp,'touchCancel')
            tablet.evaluate("window.dispatchEvent(new Event('focus'))")
            wait_for(tablet,lambda: wire.tick>previous_tick+8,'State resumes after foregrounding')
            tablet.get_by_text('Die Serverzeit läuft weiter.', exact=False).wait_for()
            tablet.get_by_role('button', name='Weiterspielen').tap()
            g=controls_inside(tablet)
            touch(cdp,'touchStart',point(g,'.br-brake',3))
            wait_for(tablet,lambda: wire.latest_input.get('brake') and not wire.latest_input.get('gas'),
                     'Fresh brake input after foregrounding')
            touch(cdp,'touchEnd')

            cdp.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1})
            tablet.set_viewport_size({'width':1194,'height':744})
            tap_camera(tablet, cdp)
            tablet.wait_for_function("document.querySelector('.br-toast').textContent==='Fahrersicht'")
            assert tablet.evaluate("JSON.parse(localStorage.getItem('buildrace.settings')).cameraStyle")==2
            if path:=os.getenv('BR_TABLET_CAPTURE'):
                capture_g=controls_inside(tablet)
                touch(cdp,'touchStart',point(capture_g,'.br-gas',1))
                wait_for(tablet,lambda:host_wire.cars[wire.slot][7]>3000,'Capture active race')
                tablet.locator('.br-toast.show').wait_for(state='hidden')
                tablet.screenshot(path=path)
                touch(cdp,'touchEnd')
            # Reopen the hub in the same browser profile (without a room link)
            # and start another race. This discards the previous WebGL scene.
            host.context.close()
            tablet.goto(URL)
            tablet.locator('[data-act=quick]').tap()
            tablet.wait_for_function("document.querySelector('.br-stage')?.textContent==='Rennen'",timeout=90000)
            tap_camera(tablet, cdp)
            # A new race starting in the stored driver view advances to wide chase.
            tablet.wait_for_function("document.querySelector('.br-toast').textContent==='Weite Verfolgerkamera'")
            assert not errors,errors
            print(f'PASS Chromium {browser.version}. Two WS clients, two distinct cars, 1194×710, '
                  f'zoom {g["s"]:.2f} at offset ({g["x"]:.1f},{g["y"]:.1f}), two-finger drive, '
                  f'cancellation, simulated focus loss, renewed brake and cockpit preference after reload.',flush=True)
        finally:
            if desktop:
                desktop.close()
            browser.close()


if __name__=='__main__':
    verify()
