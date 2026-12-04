"""Count actual stereo WebGL primitives and draw calls in the Balanced VR cockpit.

Run against Vite with BASE_URL and point IWER_BUNDLE to IWER 2.8.0's browser
bundle (the same test-only installation as quest_vr.py). No frame rate is inferred.
"""
import json
import os
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright

bundle = Path(os.environ['IWER_BUNDLE'])
if bundle.is_dir():
    bundle = bundle / 'build' / 'iwer.min.js'
base = os.getenv('BASE_URL', 'http://localhost:5173').rstrip('/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    try:
        page = browser.new_page(viewport={'width':640,'height':340})
        page.on('console', lambda msg: print(msg.text, file=sys.stderr, flush=True) if msg.text.startswith('course metrics') else None)
        page.on('pageerror', lambda error: print(error, file=sys.stderr, flush=True))
        page.add_init_script(script=bundle.read_text()+';\n'+Path(__file__).with_name('quest_emulator.js').read_text())
        page.route('**/__vr_budget.html',lambda r:r.fulfill(content_type='text/html',
            body='<meta charset=utf-8><button id="go">VR</button><main style="position:fixed;inset:60px 0 0"></main>'))
        page.goto(base+'/__vr_budget.html')
        page.evaluate("""async () => {
          const {WorldView}=await import('/client/render.js');
          const {XRCockpitHUD}=await import('/client/graphics/xr-hud.js');
          const {COURSES,getCourse}=await import('/shared/courses.js');
          const {spawnCar,createWorld}=await import('/shared/physics.js');
          const v=new WorldView(document.querySelector('main'),{quality:'auto'});
          const map=document.createElement('canvas');
          const rnd=v.renderer, info=rnd.info;
          let world, own, hud;
          function setup(course){
            const track=getCourse(course.id);
            v.setTheme(track.theme);v.setTrack(track.tiles,course.id);
            world=createWorld(track);
            own={...spawnCar(world),id:'player',model:'sport',color:'#ff8045'};
            v.setMode('drive');v.setTarget(own.id);v.setCars([own]);
            hud.update({speed:82,phase:'Rennen',round:'Einzelrennen',time:'0:21.50',checkpoint:'1/4',
              position:'1/8',map,course:course.name,connection:'Online'});
          }
          function field(formation) {
            const states=[own], models=['sport','rally','buggy','muscle','kart'];
            if(formation!=='solo') for(let i=0;i<7;i++){
              const lateral=(i%2===0?-1:1)*2.2;
              const longitudinal= formation==='near' ? 7+3.2*i : 70+4*i;
              const x=own.x+lateral*Math.cos(own.yaw)+longitudinal*Math.sin(own.yaw);
              const z=own.z-lateral*Math.sin(own.yaw)+longitudinal*Math.cos(own.yaw);
              states.push({...own,id:'r'+i,x,z,model:models[i%5],color:'#91aac4'});
            }
            v.setCars(states);
          }
          // Count actual draw operations, including both eyes and any multipass
          // materials. Triangle counts are submitted primitives, before rasterization.
          let byGroup={};
          function observe(root,label){
            root?.traverse(o=>{
              if(!o.isMesh || o.userData.budgetProbe)return;
              o.userData.budgetProbe=true;
              const before=o.onBeforeRender,after=o.onAfterRender;
              o.onBeforeRender=function(...args){
                before.apply(this,args);
                this.userData.submittedBefore=info.render.triangles;
              };
              o.onAfterRender=function(...args){
                const data=byGroup[label]??={tris:0,objects:0};
                data.tris+=info.render.triangles-this.userData.submittedBefore;
                data.objects++;
                after.apply(this,args);
              };
            });
          }
          const gl=rnd.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
          window.gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown';
          go.onclick=async()=>{
            try{
              const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','layers']});
              await v.beginXR(session,{comfort:true,quality:'balanced'});
              hud=new XRCockpitHUD(v.xrMount);
              const formations=['solo','near','far'],rows=[];
              let stage=0,pass=0;
              rnd.setAnimationLoop((time,frame)=>{
                if(!frame)return;
                try{
                  const course=COURSES[Math.floor(stage/3)], formation=formations[stage%3];
                  if(pass===0){
                    if(stage%3===0)setup(course);
                    field(formation);
                  }
                  if(pass===1){
                    observe(v.course.group,'course');observe(v.scenery.group,'world');observe(v.xrMount,'hud');
                    for(const {car,shadow} of v.cars.values()){observe(car,'cars');observe(shadow,'shadows');}
                  }
                  byGroup={};
                  v.draw(1/72,8.5,world,frame);
                  if(++pass<2)return;
                  const cameras=rnd.xr.getCamera().cameras;
                  const row={course:course.id,formation,eyes:cameras.length,calls:info.render.calls,
                    triangles:info.render.triangles,geometries:info.memory.geometries,textures:info.memory.textures,
                    breakdown:byGroup};
                  rows.push(row);
                  console.log('course metrics',row.course,row.formation,row.calls,row.triangles);
                  if(rows.length===COURSES.length*formations.length){
                    window.rows=rows;hud.dispose();rnd.setAnimationLoop(null);
                    session.end().then(()=>{v.dispose();window.done=true;});
                  }else{stage++;pass=0;}
                }catch(e){window.error=e.stack;rnd.setAnimationLoop(null);}
              });
            }catch(e){window.error=e.stack;}
          };
        }""")
        page.click('#go')
        page.wait_for_function('window.done || window.error',timeout=300000)
        assert not page.evaluate('window.error'),page.evaluate('window.error')
        rows=page.evaluate('window.rows')
        assert {r['formation'] for r in rows}=={'solo','near','far'} and all(r['eyes']==2 and r['calls']>0 and r['triangles']>0 for r in rows)
        report={'browser':browser.version,'device':page.evaluate('window.gpu'),'rows':rows}
        print(json.dumps(report),flush=True)
    finally:
        browser.close()
