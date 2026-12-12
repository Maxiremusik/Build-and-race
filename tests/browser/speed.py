"""Check the starting grid, moving lens, particles and suspension against Vite."""
import json
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 800, 'height': 450})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.route('**/__speed.html', lambda r: r.fulfill(content_type='text/html',
        body='<body style="margin:0;position:fixed;inset:0"></body>'))
    page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/') + '/__speed.html')
    page.evaluate("""async () => {
      const {WorldView} = await import('/client/render.js');
      const {createWorld, spawnCar, STEP} = await import('/shared/physics.js');
      const {dragTrack} = await import('/tests/support/drag-track.js');
      const track = dragTrack();
      for (const i of [2,3,4,5,6]) track.tiles[i].type='guardrail';
      track.tiles[7].type = 'tunnel';
      const world=createWorld(track), view=new WorldView(document.body,{quality:'medium',weather:'clear'});
      view.setTrack(track.tiles);
      view.setMode('drive');
      view.setTarget('me');
      view.setEffects(false,true);
      const car = {...spawnCar(world),id:'me',model:'sport',color:'#ec4d22'};
      const fast = {speed:50,vz:50,z:42};
      const scrape = {...fast,x:3.7799,vx:9,handbraking:true};
      const gl = view.renderer.getContext();
      const frame = (tick,pose={}) => {
        const spec = Object.freeze({...car,...pose});
        view.setCars([spec,{...spec, id:'ghost',ghost:true}]);
        view.draw(.1,tick*STEP,world);
        if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error');
        const {lines,smoke,sparks} = view.motion;
        const entry = view.cars.get('me');
        return {fov:view.camera.fov, lines:lines.visible, smoke:smoke.count, sparks:sparks.count,
          x:view.camera.position.x,z:view.camera.position.z, travel:entry.travel,
          chassis:entry.car.levels[0].object.userData.chassis.position.y,sheltered:view.sheltered};
      };
      window.grid = remaining => { view.gridRemaining=remaining; return frame(0); };
      window.fast = () => {
        const start = frame(1,fast);
        for(let i=0;i<15;i++) view.driveCamera(.1,i,world);
        return [start,frame(15,fast)];
      };
      window.contact = () => {
        let result;
        for (let t=18;t<=36;t+=3) result=frame(t,{...scrape,z:42+(t-36)*50*STEP});
        return result;
      };
      window.visible = () => {
        const {lines,sparks,smoke} = view.motion;
        function pixels(){
          view.renderer.render(view.scene,view.camera);
          const data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
          gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data);
          return data;
        }
        const all=pixels();
        return [lines,sparks.mesh,smoke.mesh].map(mesh=>{
          mesh.visible=false;
          const hidden=pixels();
          mesh.visible=true;
          return all.reduce((n,v,i)=>n+Number(Math.abs(v-hidden[i])>6),0);
        });
      };
      window.rest = () => {
        view.setEffects(true,true);
        const reduced=frame(38,scrape);
        view.setEffects(false,true);
        view.cameraStyle=2;
        const cockpit=frame(40,fast);
        view.cameraStyle=0;
        const tunnel=frame(41,{...fast,z:84});
        view.setQuality('low');
        view.setWeather('rain');
        const wet=frame(45,scrape);
        const airborne=frame(50,{...fast,grounded:false,wheelMask:0,vy:-10,y:1});
        frame(56,fast);
        const compression=frame(60,fast);
        const rebound=frame(67,fast);
        const respawn=frame(68,{respawns:1});
        view.setMode('editor');
        view.draw(STEP);
        const editor=view.camera.fov;
        view.dispose();
        return {reduced,cockpit,tunnel,wet,airborne,compression,rebound,respawn,editor};
      };
    }""")
    def capture(name):
        if 'BR_CAPTURE_DIR' in os.environ:
            page.screenshot(path=str(Path(os.environ['BR_CAPTURE_DIR']) / (name + '.png')))
    front = page.evaluate('grid(3)')
    capture('start')
    side = page.evaluate('grid(1.8)')
    capture('side')
    ready = page.evaluate('grid(.4)')
    page.evaluate('grid(0)')
    start, fast = page.evaluate('fast()')
    capture('fast')
    contact = page.evaluate('contact()')
    capture('contact')
    pixels = page.evaluate('visible()')
    rest = page.evaluate('rest()')
    print(browser.version, json.dumps(dict(start=start, fast=fast, contact=contact, pixels=pixels, **rest)))
    assert not errors, errors
    assert front['z'] > side['z'] > ready['z'] and side['x'] < front['x'] < ready['x']
    assert 61 < start['fov'] < fast['fov'] <= 73 and fast['lines']
    assert contact['sparks'] and contact['smoke'] and min(pixels) > 50
    reduced = rest['reduced']
    assert reduced['fov'] == 61 and not any(reduced[k] for k in ['lines','smoke','sparks'])
    assert 67 < rest['cockpit']['fov'] <= 73 and rest['tunnel']['sheltered']
    assert not rest['wet']['smoke'] and rest['wet']['sparks']
    assert rest['compression']['chassis'] < -.04 < 0 < rest['rebound']['chassis']
    assert rest['respawn']['travel'] == 0 and rest['respawn']['fov'] == 61 and rest['editor'] == 46
    browser.close()
