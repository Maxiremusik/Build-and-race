"""Start Vite, then run with Playwright and Chromium. BASE_URL may point to another dev port."""
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':640,'height':360},has_touch=True)
    errors=[]
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.goto(os.getenv('BASE_URL','http://127.0.0.1:5173')+'/shared/tiles.js')
    page.evaluate("""async() => {
      const {WorldView}=await import('/client/render.js');
      const {DriveInput}=await import('/client/input.js');
      const {spawnCar,stepCar,createWorld}=await import('/shared/physics.js');
      const {makeTrack}=await import('/shared/tiles.js');
      document.body.replaceChildren();
      const host=document.createElement('div'), touch=document.createElement('div');document.body.append(host,touch);
      host.style='position:fixed;inset:0';touch.style='position:fixed;bottom:0;left:0';
      const input=new DriveInput(touch,{},{active:()=>true,neutral:()=>{},menu:()=>{},camera:()=>{}});
      window.sample=()=>input.sample();
      window.setSensitivity=value=>input.configure({sensitivity:value});
      const view=new WorldView(host,{quality:'low'});
      const track=makeTrack('coast'), world=createWorld(track);view.setTrack(track.tiles);view.setMode('drive');
      input.stick.style='width:160px;height:48px;touch-action:none';
      window.drive=()=>{
        const car=spawnCar(world);
        const inputValue=input.sample();
        const startX=car.x, startZ=car.z;
        const key='visual';
        view.setCars([{...car,id:key,model:'buggy',color:'#ed743b'}]);view.setTarget(key);view.resetChase=true;view.draw(0,0,world);
        const cam=view.camera.clone();
        // Compare against the original camera basis to isolate real trajectory from camera lag.
        const p0=cam.position.clone().set(startX,car.y,startZ);
        for(let tick=1;tick<=38;tick++)stepCar(world,car,{...inputValue,gas:1},tick);
        view.setCars([{...car,id:key,model:'buggy',color:'#ed743b'}]);view.draw(1/60,38/60,world);
        const p1=cam.position.clone().set(car.x,car.y,car.z);
        const dx=p1.project(cam).x-p0.project(cam).x;
        const rig=view.cars.get(key).car.levels[0].object;
        return {input:inputValue.steer,screenX:dx,lean:car.roll,front:rig.userData.wheels.filter(w=>w.front).map(w=>w.knuckle.rotation.y),
          rear:rig.userData.wheels.filter(w=>!w.front).map(w=>w.knuckle.rotation.y),spin:rig.userData.wheels[0].roller.rotation.x};
      };
      window.checkSuspension=()=>{
        const ramp=[{id:'base',type:'straight',x:0,z:0,h:0,rot:0},{id:'up',type:'up',x:0,z:1,h:0,rot:0}];
        const w=createWorld({tiles:ramp}); view.setTrack(ramp);
        view.setCars([{id:'visual',model:'buggy',color:'#ed743b',x:0,y:0,z:5.45,yaw:0,pitch:0,grounded:true,steerAngle:-.45}]);
        view.draw(1/60,0,w);
        const wheels=view.cars.get('visual').car.levels[0].object.userData.wheels;
        return Object.fromEntries(wheels.map(({knuckle,radius})=>[knuckle.name,knuckle.position.y-radius]));
      };
      window.shut=()=>{view.dispose();input.dispose()};
    }""")
    def check(result,sign):
        assert result['input']*sign>.6 and result['screenX']*sign>.01,result
        assert all(v*sign<0 for v in result['front']) and result['rear']==[0,0],result
        assert abs(result['lean'])<.06 and result['spin']>0,result
    for key,sign in [('d',1),('ArrowRight',1),('a',-1),('ArrowLeft',-1)]:
        page.keyboard.down(key)
        result=page.evaluate('drive()')
        page.keyboard.up(key)
        check(result,sign)
        print(key,result)
    stick=page.locator('.br-stick').bounding_box()
    session=page.context.new_cdp_session(page)
    for frac,sign in [(.82,1),(.18,-1)]:
        session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':stick['x']+stick['width']*frac,'y':stick['y']+stick['height']/2}]})
        result=page.evaluate('drive()')
        session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        check(result,sign)
        print('Touch',sign,result)
    def point(fraction, finger):
        return {'x': stick['x'] + stick['width']*fraction, 'y': stick['y'] + stick['height']/2, 'id': finger}

    def touch(kind, *points):
        session.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': list(points)})
        return page.evaluate('sample().steer')

    # Rest a thumb a few pixels off centre. A second contact must never take over.
    assert touch('touchStart', point(.52, 1)) == 0
    assert touch('touchStart', point(.52, 1), point(.15, 2)) == 0
    assert .15 < touch('touchMove', point(.60, 1), point(.88, 2)) < .25
    assert touch('touchMove', point(1.2, 1), point(.88, 2)) == 0
    assert touch('touchEnd') == 0
    page.evaluate('setSensitivity(.5)')
    assert .45 < touch('touchStart', point(.89, 1)) <= .5
    assert touch('touchEnd') == 0
    compression=page.evaluate('checkSuspension()')
    assert compression['front-left']>.1 and compression['rear-left']==0,compression
    print('Ramp contact',compression)
    if os.getenv('BR_STEERING_SCREENSHOT'):
        page.screenshot(path=os.environ['BR_STEERING_SCREENSHOT'])
    page.evaluate('shut()')
    assert not errors,errors
    print('Chromium',browser.version)
    browser.close()
