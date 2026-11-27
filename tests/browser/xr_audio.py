"""Render the VR engine mix in Chromium's real Web Audio engine. BASE_URL may point to Vite."""
import json
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'])
    page = browser.new_page()
    url = os.getenv('BASE_URL') or 'https://audio.test'
    def fixture(route):
        path = route.request.url.removeprefix(url).split('?')[0]
        if path in ['/client/audio.js', '/client/xr-audio.js']:
            route.fulfill(path=root / path[1:], content_type='application/javascript')
        else:
            route.fulfill(body='<!doctype html><title>Audio</title>', content_type='text/html')
    if 'BASE_URL' not in os.environ:
        page.route(url + '/**', fixture)
    page.goto(url + '/__xr_audio_test.html')
    result = page.evaluate("""async () => {
      const {CabinMix} = await import('/client/xr-audio.js');
      const {GameAudio} = await import('/client/audio.js');
      const head = yaw => ({elements:[Math.cos(yaw),0,-Math.sin(yaw),0,0,1,0,0,
        Math.sin(yaw),0,Math.cos(yaw),0, 0,1.2,0,1]});
      const car = (id, x, extra) => ({spec:{id,x,y:0,z:1.2,yaw:0,vx:0,vy:0,vz:0,
        speed:id==='own'?0:29,grounded:true,respawns:0,...extra}});
      const field = new Map([['own',car('own',0)],['other',car('other',5)]]);
      const rms = (buf,start,end) => {
        let sum = 0;
        for (let i=start; i<end; i++) sum += buf[i]**2;
        return Math.sqrt(sum/(end-start));
      };
      async function pass(yaw) {
        const ctx = new OfflineAudioContext(2, 48000, 48000);
        const mix = new CabinMix(ctx,ctx.destination);
        mix.update(head(yaw), field, 'own');
        const rendered = await ctx.startRendering();
        const channels = [0,1].map(c=>rms(rendered.getChannelData(c),24000,46000));
        mix.dispose();
        return channels;
      }
      const right = await pass(0), left = await pass(Math.PI);
      const ctx = new OfflineAudioContext(2,48000,48000);
      const mix = new CabinMix(ctx,ctx.destination);
      const cars = new Map(field);
      for (let i=0;i<5;i++) cars.set('car'+i,car('car'+i,9+i));
      cars.set('ghost',car('ghost',1,{ghost:true}));
      cars.set('done',car('done',2,{finished:true}));
      cars.set('far',car('far',200));
      mix.update(head(0),cars,'own');
      const picked = mix.engines.map(v=>v.id).sort();
      mix.dispose();
      const released = mix.engines.length === 0;
      // A silent car drops from a crest. Render through the actual one-shot
      // landing envelope, then check that it settles back to a silent standstill.
      const test = new OfflineAudioContext(2,48000,48000), landing = new CabinMix(test,test.destination);
      const alone = new Map([['own',car('own',0,{grounded:false,vy:-6})]]);
      landing.update(head(0),alone,'own');
      const change = test.suspend(0.23).then(async()=>{
        alone.get('own').spec.grounded=true;
        alone.get('own').spec.vy=0;
        landing.update(head(0),alone,'own');
        await test.resume();
      });
      const bounce = (await test.startRendering()).getChannelData(0);
      await change;
      const impact = [rms(bounce,2000,9000),rms(bounce,12000,16000),rms(bounce,20000,39000)];
      landing.dispose();
      const live = new GameAudio(.5);
      live.unlock();await live.ctx.resume();
      const session = Object.assign(new EventTarget(),{visibilityState:'visible'});
      const noDesktopMix = !live.cabin;
      live.setXRActive(session);
      async function controllerResumes(type){
        await live.ctx.suspend();
        const resumed=new Promise(resolve=>{
          const check=()=>{
            if(live.ctx.state==='running'){
              live.ctx.removeEventListener('statechange',check);
              resolve(true);
            }
          };
          live.ctx.addEventListener('statechange',check);
        });
        session.dispatchEvent(new Event(type));
        return Promise.race([resumed,new Promise(r=>setTimeout(()=>r(false),3000))]);
      }
      const selectResumed=await controllerResumes('selectstart');
      const squeezeResumed=await controllerResumes('squeezestart');
      live.updateXR(head(0),cars,'own',true);
      session.visibilityState='visible-blurred';session.dispatchEvent(new Event('visibilitychange'));
      const silentWhenBlurred = live.cabin.silent;
      live.level(0);
      const muted = !live.cabin;
      session.visibilityState='visible';live.level(.4);
      live.updateXR(head(0),cars,'own',true);
      const reopened = live.cabin.engines.length===3;
      session.dispatchEvent(new Event('end'));
      const ended = !live.cabin && !live.xrSession;
      live.dispose();
      return {right,left,picked,released,impact,noDesktopMix,silentWhenBlurred,muted,reopened,ended,selectResumed,squeezeResumed};
    }""")
    print(browser.version, json.dumps(result), flush=True)
    assert result['right'][1] > result['right'][0]*1.02 and result['right'][0] > 0, result
    assert result['left'][0] > result['left'][1]*1.02 and result['left'][1] > 0, result
    assert result['picked']==['car0','car1','other'], result
    assert result['impact'][1] > .001 and max(result['impact'][0],result['impact'][2]) < .00001, result
    assert all(result[k] for k in ['released','noDesktopMix','silentWhenBlurred','muted','reopened','ended','selectResumed','squeezeResumed']), result
    browser.close()
