"""Check rendered tyre marks against the same WebGL frame with the mark mesh hidden.
Run against Vite using BASE_URL=http://127.0.0.1:5173 python tests/browser/tyre_marks.py.
"""
import json
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium'),
        args=['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 800, 'height': 480})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Shader' in m.text else None)
    page.route('**/__marks.html', lambda route: route.fulfill(content_type='text/html', body='<body></body>'))
    page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/')+'/__marks.html')
    result = page.evaluate("""async () => {
      const {WorldView} = await import('/client/render.js');
      const {createWorld, spawnCar, stepCar, STEP} = await import('/shared/physics.js');
      const {dragTrack} = await import('/tests/support/drag-track.js');
      const root = document.createElement('section');
      root.style.cssText='position:fixed;inset:0';
      document.body.append(root);
      const view = new WorldView(root, {quality:'medium'});
      const track = dragTrack(), world = createWorld(track), car = spawnCar(world);
      view.setTrack(track.tiles); view.setMode('drive'); view.setTarget('driver');
      let tick = 0;
      function frame(input, render) {
        stepCar(world, car, input, ++tick);
        if (render) {
          view.setCars([{...car,id:'driver',model:'sport',color:'#ea4936'}]);
          view.draw(1/30, tick*STEP, world);
        }
      }
      for (let i=0; i<99; i++) frame({gas:1}, i%2===0);
      const cruising = view.tyreMarks.count;
      for (let i=0; i<32; i++) frame({handbrake:true,steer:0.18},i%2===1);
      const segments = view.tyreMarks.count;
      const gl = view.renderer.getContext();
      function pixels(visible) {
        view.tyreMarks.mesh.visible=visible;
        view.renderer.render(view.scene,view.camera);
        const img=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,img);
        return img;
      }
      const bare = pixels(false), rubber = pixels(true);
      let dark = 0, max = 0;
      for(let i=0; i<bare.length; i+=4) {
        const delta=(bare[i]+bare[i+1]+bare[i+2]-rubber[i]-rubber[i+1]-rubber[i+2])/3;
        if(delta>5) dark++;
        max=Math.max(max,delta);
      }
      view.setTrack(track.tiles);
      const afterReload=view.tyreMarks.count;
      view.dispose();
      return {cruising,segments,dark,max,afterReload,canvasRetained:!!root.querySelector('canvas')};
    }""")
    print(browser.version, json.dumps(result))
    assert result['cruising'] == 0 and result['segments'] >= 8, result
    assert result['dark'] >= 90 and result['max'] > 12, result
    assert result['afterReload'] == 0 and not result['canvasRetained'], result
    assert not errors, errors
    browser.close()
