"""Drive-camera framing and rendered vehicle contacts. Run against Vite with Chromium/Playwright.
Set BR_CAPTURE_DIR to save actual WebGL frames at first wheel contact and at the unsupported ledge.
"""
import json
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as api:
    browser = api.chromium.launch(
        executable_path=os.getenv("CHROME_BIN") or shutil.which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"],
    )
    page = browser.new_page(viewport={"width": 960, "height": 540})
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route("**/__driving_view_test.html", lambda r: r.fulfill(
        status=200, content_type="text/html", body="<!doctype html><body style='margin:0'></body>"))
    page.goto(os.getenv("BASE_URL", "http://127.0.0.1:5173") + "/__driving_view_test.html")
    results = page.evaluate("""async () => {
      const {WorldView} = await import('/client/render.js');
      const {createWorld,spawnCar,stepCar,LEVEL,STEP} = await import('/shared/physics.js');
      const view = new WorldView(document.body, {quality:'medium'});
      document.body.style.cssText = 'position:fixed;inset:0;margin:0';
      view.fit();
      const tiles = Array.from({length:7},(_,i)=>({
        id:'deck-'+i,type:i===0?'start':i===6?'finish':'straight',x:0,z:i-3,h:2,rot:0,
      }));
      const world = createWorld({tiles});
      view.setTrack(tiles);
      view.setMode('drive');
      const deck = 2 * LEVEL;
      const rigFor = (car,model='sport') => {
        view.setCars([{...car,model,id:'car',color:'#e65b38'}]);
        view.setTarget('car');
        return view.cars.get('car').car;
      };
      const car = spawnCar(world);
      Object.assign(car,{x:0,z:0,y:deck,speed:60,yaw:3.08});
      const cameraErrors = [];
      // A 216 km/h turn crosses the wrapped angle boundary. The vehicle remains
      // centred on screen on desktop and tablet refresh rates.
      for (const hz of [30,60,120]) {
        view.resetChase = true;
        rigFor(car);
        view.driveCamera(0,0);
        const arm = Math.hypot(car.x-view.camera.position.x,car.z-view.camera.position.z);
        let gapChange=0, headingError=0, centreError=0, screenHeightChange=0, firstY;
        for (let i=0;i<hz;i++) {
          // A deliberate full speed sweep makes any speed-dependent camera boom or aim visible.
          car.speed=60*Math.abs(Math.cos(2*Math.PI*i/hz));
          car.yaw = Math.atan2(Math.sin(car.yaw+1.2/hz),Math.cos(car.yaw+1.2/hz));
          car.x += Math.sin(car.yaw)*car.speed/hz;
          car.z += Math.cos(car.yaw)*car.speed/hz;
          rigFor(car);
          view.driveCamera(1/hz,i);
          view.camera.updateMatrixWorld();
          const dx=car.x-view.camera.position.x, dz=car.z-view.camera.position.z;
          const ang=car.yaw-Math.atan2(dx,dz);
          gapChange=Math.max(gapChange,Math.abs(Math.hypot(dx,dz)-arm));
          headingError=Math.max(headingError,Math.abs(Math.atan2(Math.sin(ang),Math.cos(ang))));
          const pixel=view.camera.position.clone().set(car.x,car.y+0.7,car.z).project(view.camera);
          centreError=Math.max(centreError,Math.abs(pixel.x)*480);
          firstY ??= pixel.y;
          screenHeightChange=Math.max(screenHeightChange,Math.abs(pixel.y-firstY)*270);
        }
        cameraErrors.push({hz,gapChange,headingError,centreError,screenHeightChange,arm});
      }
      // A close respawn can reverse heading without crossing a distance threshold.
      car.yaw+=Math.PI;car.respawns++;
      rigFor(car);view.driveCamera(STEP,0);
      const resetHeading=car.yaw-Math.atan2(car.x-view.camera.position.x,car.z-view.camera.position.z);
      const snapshot = {};
      let clearance = p => Math.abs(p.x)<=5 && Math.abs(p.z)<40 ? p.y-deck : Infinity;
      const pose = () => ({...spawnCar(world),x:0,y:deck,z:0});
      function wheelInfo(mesh) {
        const rig=mesh.levels[0].object;
        mesh.updateMatrixWorld(true);
        const tyre=rig.userData.tyres;
        return rig.userData.wheels.map(({knuckle}, index)=>{
          const point=mesh.position.clone(), transform=tyre.matrixWorld.clone();
          tyre.getMatrixAt(index, transform);
          transform.premultiply(tyre.matrixWorld);
          const attr=tyre.geometry.getAttribute('position');
          let minY=Infinity;
          for(let i=0;i<attr.count;i++){
            point.fromBufferAttribute(attr,i).applyMatrix4(transform);
            minY=Math.min(minY,clearance(point));
          }
          return {name:knuckle.name,centreY:knuckle.getWorldPosition(point).y-deck,minY};
        });
      }
      function chassisClearance(mesh) {
        const chassis=mesh.levels[0].object.userData.chassis;
        const point=mesh.position.clone(), transform=mesh.matrix.clone();
        let lo=Infinity;
        chassis.traverse(part=>{
          if(!part.geometry)return;
          const positions=part.geometry.getAttribute('position');
          for(let i=0;i<(part.isInstancedMesh ? part.count : 1); i++) {
            if(part.isInstancedMesh) {
              part.getMatrixAt(i,transform);transform.premultiply(part.matrixWorld);
            } else transform.copy(part.matrixWorld);
            for(let j=0;j<positions.count;j++) {
              point.fromBufferAttribute(positions,j).applyMatrix4(transform);
              lo=Math.min(lo,clearance(point));
            }
          }
        });
        return lo;
      }
      const landings=[];
      for(const model of ['sport','rally','buggy','muscle','kart']) {
        const car=Object.assign(pose(),{y:deck+3,grounded:false,wheelMask:0,vz:9,vy:-8});
        let minTyre=Infinity,minChassis=Infinity,contactTick=0;
        for(let t=1;t<=58;t++){
          stepCar(world,car,{},t);
          const mesh=rigFor(car,model);
          view.driveCamera(STEP,t,world);view.alignTyres(world,t);
          const wheels=wheelInfo(mesh);
          minTyre=Math.min(minTyre,...wheels.map(w=>w.minY));
          minChassis=Math.min(minChassis,chassisClearance(mesh));
          if(!contactTick && car.grounded){
            contactTick=t;
            if(model==='sport')snapshot.landing={car:{...car},model,t};
          }
        }
        landings.push({model,minTyre,minChassis,contactTick});
      }
      const edges=[];
      for(const side of [-1,1]){
        const car=Object.assign(pose(),{x:side*4.62,vz:2});
        let state;
        for(let t=1;t<100;t++){
          stepCar(world,car,{},t);
          if(Math.abs(car.roll)>.39 && car.grounded) {
            const mesh=rigFor(car,'buggy');
            view.driveCamera(STEP,t,world);view.alignTyres(world,t);
            const wheels=wheelInfo(mesh);
            state={side,roll:mesh.rotation.z,mask:car.wheelMask,wheels,
              chassis:chassisClearance(mesh),shadow:view.cars.get('car').shadow.visible};
            if(side>0)snapshot.edge={car:{...car},model:'buggy',t};
            break;
          }
        }
        edges.push(state);
      }
      const jumps=[];
      const rampTrack=[
        {type:'start',z:0}, {type:'jumpSmall',z:1},
        ...Array.from({length:8},(_,i)=>({type:'landing',z:i+3})),
      ].map((t,i)=>({...t,id:'jump-'+i,x:0,h:2,rot:0}));
      const rampWorld=createWorld({tiles:rampTrack});
      view.setTrack(rampTrack);
      clearance=p=>Math.abs(p.x)<5 && p.z>=30 && p.z<100 ? p.y-deck : Infinity;
      for(const model of ['sport','rally','buggy','muscle','kart']){
        const car=Object.assign(spawnCar(rampWorld),{x:0,vz:24});
        let flight=0,firstMask=0,minTyre=Infinity,minChassis=Infinity;
        for(let t=1;t<=145;t++){
          stepCar(rampWorld,car,{gas:car.z<16 ? .4:.1},t);
          if(car.z<18)continue;
          if(!firstMask && !car.grounded)flight++;
          const mesh=rigFor(car,model);
          view.driveCamera(STEP,t,rampWorld);view.alignTyres(rampWorld,t);
          minTyre=Math.min(minTyre,...wheelInfo(mesh).map(w=>w.minY));
          minChassis=Math.min(minChassis,chassisClearance(mesh));
          if(!firstMask && flight && car.grounded){
            firstMask=car.wheelMask;
            if(model==='sport')snapshot.touchdown={car:{...car},model,t};
          }
        }
        jumps.push({model,firstMask,flight,minTyre,minChassis});
      }
      window.capture=(id)=>{
        const {car,model,t}=snapshot[id];
        view.setTrack(id==='touchdown'?rampTrack:tiles);
        const mesh=rigFor(car,model);view.draw(STEP,t*STEP,id==='touchdown'?rampWorld:world);
        view.camera.position.set(car.x+(id==='edge'?7:5), car.y+(id==='edge'?2.6:1.45), car.z-6.5);
        view.camera.lookAt(car.x,car.y+0.54,car.z);view.camera.updateMatrixWorld(true);
        view.renderer.render(view.scene,view.camera);
      };
      window.shut=()=>view.dispose();
      return {cameraErrors,reset:Math.abs(Math.atan2(Math.sin(resetHeading),Math.cos(resetHeading))),landings,edges,jumps};
    }""")
    print(json.dumps(results, indent=2))
    for sample in results['cameraErrors']:
        assert sample['gapChange'] < .001 and sample['arm'] < 8, sample
        assert sample['screenHeightChange'] < .01, sample
        assert sample['headingError'] < .07 and sample['centreError'] < .1, sample
    assert results['reset'] < 1e-5, results
    for run in results['landings']:
        assert 1 < run['contactTick'] < 58, run
        assert run['minTyre'] > -.002 and run['minChassis'] > .1, run
    for edge in results['edges']:
        assert edge['side'] * edge['roll'] < -.39 and not edge['shadow'], edge
        assert edge['mask'] == (3 if edge['side'] > 0 else 12), edge
        supported = 'right' if edge['side'] > 0 else 'left'
        fixed = [w for w in edge['wheels'] if w['name'].endswith(supported)]
        falling = [w for w in edge['wheels'] if not w['name'].endswith(supported)]
        assert min(w['centreY'] for w in fixed) > max(w['centreY'] for w in falling) + .65, edge
        assert min(w['minY'] for w in fixed) > -.004, edge
        assert edge['chassis'] > -.025, edge
    for run in results['jumps']:
        assert run['flight'] > 30 and run['firstMask'] == 5, run
        assert run['minTyre'] > -.004 and run['minChassis'] > 0, run
    if 'BR_CAPTURE_DIR' in os.environ:
        for name in ['landing','edge','touchdown']:
            page.evaluate('(name)=>capture(name)',name)
            page.screenshot(path=str(Path(os.environ['BR_CAPTURE_DIR']) / ('br21-'+name+'.png')))
    assert not errors, errors
    page.evaluate('shut()')
    print('Chromium',browser.version, 'OK')
    browser.close()
