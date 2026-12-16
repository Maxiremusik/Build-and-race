"""Check WebGL cockpit instruments from two eye positions, without an XR runtime.

Run with Vite at BASE_URL. BR_CAPTURE_DIR optionally saves a reference image.
The browser preview uses a real game scene and does not measure headset optics.
"""
import json
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv("CHROME_BIN") or shutil.which("chromium"),
        args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    page = browser.new_page(viewport={"width":1250,"height":870})
    page.route("**/__xr_instruments", lambda route: route.fulfill(content_type="text/html", body=
        "<!doctype html><head><link rel='stylesheet' href='/client/hub.css'></head>"
        "<body style='position:fixed;inset:0;margin:0'></body>"))
    page.goto(os.getenv("BASE_URL","http://127.0.0.1:5173").rstrip('/')+"/__xr_instruments")
    report=page.evaluate(r"""async () => {
      const { WorldView } = await import('/client/render.js');
      const { XRCockpitHUD } = await import('/client/graphics/xr-hud.js');
      const { headsetHint } = await import('/client/guidance.js');
      // Reuse the renderer’s copy after a Vite hot reload adds a version query.
      const { setLanguage } = await import(performance.getEntriesByType('resource')
        .find(r => new URL(r.name).pathname === '/client/i18n.js')?.name || '/client/i18n.js');
      setLanguage('de');
      const { RaceMap } = await import('/client/minimap.js');
      const { getCourse, getCourseLine } = await import('/shared/courses.js');
      const { createWorld, spawnCar, sampleSurface } = await import('/shared/physics.js');
      const { Group, Vector3, Raycaster } = await import('/node_modules/three/build/three.module.js');
      await Promise.all(['700 24px Barlow','700 24px Condensed','italic 800 64px Display'].map(f=>document.fonts.load(f)));
      const course = getCourse('palm-sprint'), line = getCourseLine('palm-sprint'), world = createWorld(course);
      const view = new WorldView(document.body,{quality:'medium'}), mount=new Group();
      view.scene.add(mount);
      view.setTrack(course.tiles,'palm-sprint');
      view.setMode('drive');
      view.cameraStyle=2; view.setTarget('player');
      const map=new RaceMap(); map.setTrack(course,'palm-sprint'); map.node.hidden=false;
      const pose=(index,model,id,color)=>{
        const [x,z]=line[index], [nx,nz]=line[index+1], road=sampleSurface(world,x,z);
        return {...spawnCar(world), id,model,color,x,z,y:road.y,yaw:Math.atan2(nx-x,nz-z),speed:25.3};
      };
      const player=pose(68,'sport','player','#ed6237'), rival=pose(75,'rally','rival','#ffa943');
      const hud=new XRCockpitHUD(mount);
      map.paint(player,{player,rival});
      const state={speed:Math.round(player.speed*3.6),time:'0:14.83',position:'2 / 2',checkpoint:'1 / 4',
        round:'Rennen 1 / 3',connection:'24 ms',map:map.canvas,sector:map.next.textContent,distance:map.distance.textContent};
      hud.update(state,0);
      const sampled=hud.instruments.texture.version;
      for(let i=1;i<125;i++)hud.update(state,i);
      if(hud.instruments.texture.version!==sampled)throw Error('Repeated telemetry uploads between samples');
      const ray=new Raycaster(), os=[], eye=new Vector3();
      function setCar(model){
        Object.assign(player,{model});
        view.setCars([player,rival]); view.draw(1/60,0,world);
        const rig=view.cars.get('player').car.levels[0].object;
        view.xrMount.follow(view.cars.get('player').car,rig.userData.driverEye,1/60,true);
        mount.position.copy(view.xrMount.position);
        mount.quaternion.copy(view.xrMount.quaternion);
        mount.updateMatrixWorld(true);
        return rig;
      }
      for(const model of ['sport','rally','buggy','muscle','kart']){
        const rig=setCar(model), surfaces=[];
        rig.traverseVisible(o=>{if(o.isMesh)surfaces.push(o)});
        for(const ipdSide of [-.032,.032]){
          mount.localToWorld(eye.set(ipdSide,0,0));
          for(const panel of [hud.instruments,hud.navigation,hud.dialog,hud.signal]){
            const {width,height}=panel.mesh.geometry.parameters;
            for(const x of [-.40,0,.40])for(const y of [-.30,0,.30]){
              const target=panel.mesh.localToWorld(new Vector3(width*x,height*y,0));
              const dir=target.clone().sub(eye);ray.set(eye,dir.clone().normalize());
              ray.far=dir.length()-.015;
              if(ray.intersectObjects(surfaces,false).length)os.push([model,ipdSide,panel.mesh.name,x,y]);
            }
          }
        }
      }
      const menu={title:'Rennmenü',subtitle:'Online · Rennen läuft weiter',actions:[
        {id:'resume',label:'Weiterspielen'},{id:'reset',label:'Sitz zentrieren'},{id:'exit',label:'VR beenden'}]};
      hud.update({...state,menu},200);hud.move(-1);
      if(hud.selectedAction()!=='exit')throw Error('Selection did not wrap');
      hud.update({...state,menu},201);const dialogVersion=hud.dialog.texture.version;
      for(let i=0;i<60;i++)hud.update({...state,menu},205+i);
      if(hud.dialog.texture.version!==dialogVersion)throw Error('Static menu uploaded again');
      const results={title:'Rundenergebnis',rows:Array.from({length:8},(_,i)=>({place:String(i+1),name:i===0?'Marina':'Fahrer '+(i+1),value:'1:19.503',points:String(8-i),own:i===0})),actions:[{id:'next',label:'Nächstes Rennen'}]};
      hud.update({...state,menu:results},300);
      if(hud.selectedAction()!=='next')throw Error('Result menu selected stale pause action');
      hud.update({...state,countdown:'3'},400);
      if(!hud.signal.mesh.visible || hud.dialog.mesh.visible || hud.selectedAction()!==null)throw Error('Countdown focus');
      hud.update(state,500);
      if(hud.signal.mesh.visible || !hud.navigation.mesh.visible)throw Error('Race visibility');
      // Observe the strings painted onto the stereo menu, including the
      // capped-width labels. The hand layout must work even at the results.
      const words=[];
      for(const panel of [hud.dialog,hud.signal,hud.navigation,hud.instruments]) {
        const draw=panel.ctx.fillText.bind(panel.ctx);
        panel.ctx.fillText=(text,...args)=>{words.push(text);draw(text,...args)};
      }
      const handState={...state,inputMode:'hands',pedals:{gas:.75,brake:0},menuProgress:.6};
      const handMenu={...menu,actions:[{id:'resume',label:'Weiterspielen'},
        {id:'respawn',label:'Fahrzeug zurücksetzen'},{id:'recenter',label:'Sitz zentrieren'}]};
      hud.update({...handState,menu:handMenu},510);
      const footer=()=>words.includes('Links Daumen + Zeigefinger · Weiter')&&
        words.includes('Rechts Daumen + Zeigefinger · OK');
      if(!footer()||!words.includes('Rechter Mittelfinger')||words.some(w=>w.includes('Stick')||w.endsWith('…')))
        throw Error('Hand help is missing, truncated or contains controller bindings: '+words);
      hud.move(1);
      if(hud.selectedAction()!=='respawn')throw Error('Hand menu lost respawn');
      words.length=0;
      hud.update({...handState,menu:results},520);
      if(!footer()||hud.selectedAction()!=='next')throw Error('Hand result navigation');
      words.length=0;
      const hint = headsetHint('hands');
      hud.update({...handState,countdown:'2',message:hint},680);
      if(!['2',...hint.split('\n'),'BREMSE','GAS','Menü · Daumen + Mittelfinger links'].every(t=>words.includes(t)))
        throw Error('Hand start grid and calibration instructions: '+words);
      for(const language of ['en','de']) {
        setLanguage(language);
        for(const inputMode of ['hands','controllers']) {
          const message = headsetHint(inputMode);
          words.length=0;
          hud.update({...handState,inputMode,countdown:inputMode==='hands'?'2':'',message},690);
          if(!message.split('\n').every(t=>words.includes(t)))
            throw Error('Clipped driving tip: '+words);
        }
      }
      hud.update({...handState,countdown:'2',message:hint},700);
      const readPixel=(panel,x,y)=>panel.ctx.getImageData(x,y,1,1).data.slice(0,3).toString();
      const pedal=(x)=>readPixel(hud.instruments,x,149);
      if(pedal(123)!=='131,234,213'||pedal(177)!=='59,80,87'||pedal(32)!=='59,80,87')
        throw Error('Throttle and brake gauge values');
      if(readPixel(hud.navigation,100,260)!=='255,172,93')throw Error('Hold gesture progress');
      hud.update({...handState,pedals:{gas:0,brake:1},menuProgress:0},860);
      if(pedal(100)!=='255,172,93'||pedal(123)!=='59,80,87')throw Error('Brake and released gas');
      words.length=0;
      hud.update({...handState,missingPedal:'gas'},1120);
      if(!words.includes('GAS !')||!words.includes('Gas · rechte Finger kurz öffnen')||words.includes('BREMSE !'))
        throw Error('Single fingertip recovery');
      words.length=0;
      hud.update({...state,inputMode:'controllers',menu:{...menu,handTracking:true}},1130);
      if(!words.includes('A    Bestätigen')||!words.includes('Hände nutzen · Controller ablegen')||words.includes('HANDSTEUERUNG'))
        throw Error('Controller menu did not return');
      setCar('sport');
      // Neutral seated view, a single eye's projection for an optional flat preview.
      view.camera.position.copy(mount.position);
      view.camera.quaternion.copy(mount.quaternion);
      view.camera.rotateX(-.10);
      view.camera.fov=66;view.camera.updateProjectionMatrix();
      window.headsetReference=(mode)=>{
        const hands=mode.startsWith('hand-');
        const screen=mode.replace('hand-','');
        hud.update({...(hands?handState:state),menuProgress:0,message:screen==='tip'?headsetHint(hands?'hands':'controllers'):'',
          menu:screen==='menu'?(hands?handMenu:menu):screen==='results'?results:null},performance.now());
        view.renderer.render(view.scene,view.camera);
      };
      window.cleanHeadsetHUD=()=>{
        hud.dispose(); const n=mount.children.length; view.dispose();return n;
      };
      window.headsetReference('race');
      return {obstructed:os,models:5,ipd:64,handPedals:true,menuGestures:true};
    }""")
    print(browser.version,json.dumps(report),flush=True)
    assert not report['obstructed'],report
    if capture:=os.getenv("BR_CAPTURE_DIR"):
        dest=Path(capture);dest.mkdir(parents=True,exist_ok=True)
        for mode in ['race','menu','results','hand-race','hand-menu','tip','hand-tip']:
            page.evaluate("mode=>window.headsetReference(mode)",mode)
            page.screenshot(path=str(dest/f'vr-{mode}.png'),timeout=90000)
    assert page.evaluate("window.cleanHeadsetHUD()")==0,"Leaked HUD panels"
    browser.close()
