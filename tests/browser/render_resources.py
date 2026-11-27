"""Measure live renderer counters while changing tracks and themes.
Start Vite first, then set BASE_URL if it differs from http://127.0.0.1:5173.
Requires Playwright for Python, Chromium and WebGL 2.
"""
import json
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH") or shutil.which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-sandbox"],
    )
    page = browser.new_page(viewport={"width": 640, "height": 400})
    # Keep measurement independent of the hub and hot reload during a development run.
    page.route("**/__resource-test.html", lambda route: route.fulfill(
        status=200, content_type="text/html", body="<!doctype html><body></body>"
    ))
    page.goto(os.getenv("BASE_URL", "http://127.0.0.1:5173").rstrip("/") + "/__resource-test.html")
    result = page.evaluate("""async () => {
      const {WorldView}=await import('/client/render.js');
      const {TILE_DEFS}=await import('/shared/tiles.js');
      const {COURSES,getCourse}=await import('/shared/courses.js');
      const root=document.createElement('section');
      root.style.cssText='position:fixed;inset:0;width:640px;height:400px';
      document.body.append(root);
      const view=new WorldView(root,{quality:'low'}), gl=view.renderer.getContext();
      const renderer=gl.getExtension('WEBGL_debug_renderer_info');
      const device=renderer?gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL):'unknown';
      const movers=Object.keys(TILE_DEFS).filter(k=>TILE_DEFS[k].moving);
      const full=Array.from({length:500},(_,i)=>({id:'t'+i,x:i%25-12,z:Math.floor(i/25)-10,
        h:0,rot:0,type:i<20?movers[i%movers.length]:'straight'}));
      const samples=[];
      for(let cycle=0;cycle<7;cycle++){
        const row={};
        for(const [index,{theme,id}] of COURSES.entries()){
          const course=getCourse(id);
          view.setTheme(theme);view.setTrack(full);
          view.setMode('drive');
          view.setCars(Array.from({length:8},(_,i)=>({id:'c'+i,model:['rally','kart','buggy','muscle','sport'][i%5],
              color:'#f48240',x:i*2-7,z:0,y:0,yaw:0})));
          view.setTarget('c'+(index%5));
          view.cameraStyle=2;
          view.draw(1/60,cycle*.2);
          const crowded=view.renderer.info.memory.geometries;
          view.setCars([]);view.setTrack(course.tiles,id);view.setMode('editor');
          view.setPreview({id:'ghost',type:'hammer',x:1,z:1,h:0,rot:0},true);
          view.draw(1/60,cycle*.2);view.setPreview(null);
          view.draw(1/60,cycle*.2);
          row[id]={crowded,course:view.renderer.info.memory.geometries,
            textures:view.renderer.info.memory.textures,programs:view.renderer.info.programs.length};
        }
        samples.push(row);
      }
      view.dispose();const attached=!!root.querySelector('canvas');root.remove();
      return {device,samples,attached};
    }""")
    print("Chromium", browser.version)
    print(json.dumps(result, ensure_ascii=False))
    assert not result["attached"], "disposed renderer left a canvas in the page"
    assert result["samples"][-1] == result["samples"][-2] == result["samples"][-3], "resource counts kept changing"
    browser.close()
