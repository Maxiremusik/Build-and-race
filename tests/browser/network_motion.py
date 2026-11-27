"""Exercise startPlay with a controlled 60 Hz authority, 20 Hz snapshots and jitter.
Run against Vite with BASE_URL, Chromium and Python Playwright.
"""
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 640, 'height': 360})
    page.route('**/__network_motion.html', lambda r: r.fulfill(
        content_type='text/html', body='<body style="margin:0"><div id="root"></div></body>'))
    page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173') + '/__network_motion.html')
    try:
        results = page.evaluate("""async () => {
          const {startPlay} = await import('/client/play.js');
          const {WorldView} = await import('/client/render.js');
          const {createWorld,spawnCar,stepCar,STEP} = await import('/shared/physics.js');
          const {packCar,unpackCar} = await import('/shared/wire.js');
          const tiles = Array.from({length:32},(_,i)=>({
            id:'road-'+i, type:i===0?'start':i===31?'finish':i===22?'checkpoint':'straight',
            x:0,z:i-16,h:0,rot:0, ...(i===22?{order:1}:{})
          }));
          const track={schema:1,name:'Betonpiste',theme:'coast',tiles};
          const profile={id:'me',name:'Me',color:'#e65b38',car:'sport'};
          const other={...profile,id:'other',name:'Gast',car:'rally'};
          const state={phase:'race',phaseAt:0,round:1,revision:0,deadline:60,players:[profile,other],
                       track,settings:{mapId:'custom',rounds:1,format:'single'}};
          const root=document.querySelector('#root'), results=[];
          let paint,send,me,guest,tilt;
          const originalDraw=WorldView.prototype.draw;
          const raf=window.requestAnimationFrame,timer=window.setInterval;
          // The game still constructs its real WebGL world, observation uses the
          // transforms supplied to the renderer. Decouple sampling times from GPU speed.
          WorldView.prototype.draw=function(){
            const e=this.cars.get('me');
            me=e?.car.position.z;
            guest=this.cars.get('other')?.car.position.z;
            tilt=e?.car.levels[0].object.userData.chassis.rotation.x;
          };
          window.requestAnimationFrame=fn=>{paint=fn;return 0};
          window.setInterval=(fn,ms,...args)=>ms===50?(send=fn,0):timer(fn,ms,...args);
          const key=(type,code)=>document.body.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
          try {
            for (const hz of [30,60,120]) {
              for (const lag of [0.04,0.24]) {
                let time=0, seq=0, tick=0, cb, controls={}, nextSend=0, lastGas, lastBrake;
                let pendingInputs=[], pendingFrames=[];
                const net={id:'me',state,status:'connected',rtt:lag*2000,
                  // Deliberate two-way clock estimate revisions cannot move opponents backwards.
                  now:()=>time + (time>2.25 && time<2.65 ? -.16 : 0),
                  subscribe:fn=>{cb=fn;return ()=>{};},input:cmd=>{
                    pendingInputs.push({cmd:{...cmd},at:time+0.04});return ++seq;}};
                const world=createWorld(track), authoritative=spawnCar(world,0), remote=spawnCar(world,1);
                const run=startPlay({root,mode:'online',net,settings:{quality:'low',volume:0},profile});
                const epoch=performance.now();
                let zeros=0,reverse=0,maxTilt=0,minRemoteStep=1,prior,priorGuest,samples=0;
                for(let i=1;i<=hz*5;i++){
                  time=i/hz;
                  const gas=time<2.1 || time>3.1, brake=time>2.45 && time<2.9;
                  if(gas!==lastGas)key(gas?'keydown':'keyup','KeyW');
                  if(brake!==lastBrake)key(brake?'keydown':'keyup','KeyS');
                  lastGas=gas;lastBrake=brake;
                  if(time>=nextSend){send();nextSend+=.05;}
                  while((tick+1)*STEP<=time+1e-8){
                    ++tick;
                    while(pendingInputs[0]?.at<=tick*STEP)controls=pendingInputs.shift().cmd;
                    stepCar(world,authoritative,controls,tick);
                    stepCar(world,remote,controls,tick);
                    if(tick%3===0) {
                      const frame={phase:'race',phaseAt:0,time:tick*STEP,tick,acks:{me:seq},
                        cars:{me:unpackCar(packCar(authoritative)),other:unpackCar(packCar(remote))}};
                      const jitter=(tick%15)*.001;
                      pendingFrames.push({frame,at:tick*STEP+lag+jitter});
                    }
                  }
                  while(pendingFrames[0]?.at<=time){
                    net.frame=pendingFrames.shift().frame;cb.onFrame(net.frame);
                  }
                  paint(epoch+time*1000);
                  if(time>1.25 && prior!==undefined && priorGuest!==undefined){
                    samples++;
                    const dz=me-prior;
                    if(Math.abs(dz)<1e-6)zeros++;
                    reverse=Math.max(reverse,-dz);
                    minRemoteStep=Math.min(minRemoteStep,guest-priorGuest);
                    maxTilt=Math.max(maxTilt,Math.abs(tilt));
                  }
                  prior=me;priorGuest=guest;
                }
                key('keyup','KeyW');key('keyup','KeyS');run.dispose();
                results.push({hz,lag,samples,zeros,reverse,maxTilt,minRemoteStep,final:prior,
                              authority:authoritative.z,speed:authoritative.speed});
              }
            }
          } finally {
            WorldView.prototype.draw=originalDraw;window.requestAnimationFrame=raf;window.setInterval=timer;
          }
          return results;
        }""")
        for r in results:
            print(r)
            assert r['samples'] >= 100 and r['speed'] > 20, r
            assert r['zeros'] == 0 and r['reverse'] < 0.00001, r
            assert r['minRemoteStep'] > 0.001 and r['maxTilt'] < 0.00001, r
            assert abs(r['authority']-r['final']) < 1.5, r
        print('Chromium', browser.version, 'OK')
    finally:
        browser.close()
