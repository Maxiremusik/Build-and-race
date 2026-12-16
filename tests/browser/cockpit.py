"""WebGL driver-eye tests. Run against Vite using BASE_URL; BR_CAPTURE_DIR saves a series-course frame."""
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
    page = browser.new_page(viewport={"width": 1194, "height": 834}, has_touch=True)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route("**/__cockpit_test.html", lambda r: r.fulfill(
        content_type="text/html", body="<!doctype html><body style='position:fixed;inset:0;margin:0'></body>"))
    page.goto(os.getenv("BASE_URL", "http://127.0.0.1:5173") + "/__cockpit_test.html")
    report = page.evaluate("""async () => {
      const {WorldView} = await import('/client/render.js');
      // Use the renderer's own language module, including Vite's live-edit revision.
      const locale = performance.getEntriesByType('resource').find(
        entry => new URL(entry.name).pathname === '/client/i18n.js'
      );
      const {setLanguage} = await import(locale.name);
      setLanguage('de');
      const {LAMP_MOUNTS} = await import('/client/graphics/car-lights.js');
      const {MODELS} = await import('/client/graphics/cars.js');
      const {getCourse,getCourseLine} = await import('/shared/courses.js');
      const {createWorld,spawnCar,sampleSurface,stepCar,STEP} = await import('/shared/physics.js');
      const {makeCourseDriver} = await import('/tests/support/course-driver.js');
      const view = new WorldView(document.body, {quality:'low'});
      const course = getCourse('palm-sprint'), world = createWorld(course);
      view.setTrack(course.tiles, 'palm-sprint');
      view.setMode('drive');
      const line = getCourseLine('palm-sprint');
      function pose(index, id, model, color) {
        const [x,z]=line[index], [nx,nz]=line[index+1], road=sampleSurface(world,x,z);
        const yaw=Math.atan2(nx-x,nz-z);
        return {...spawnCar(world),x,z,y:road.y,yaw,model,color,id,
          pitch:-Math.atan(road.sx*Math.sin(yaw)+road.sz*Math.cos(yaw))};
      }
      const player = pose(306,'player','sport','#ee5c31');
      const other = pose(311,'other','rally','#efca60');
      const vec = () => view.camera.position.clone();
      const direction = () => view.camera.getWorldDirection(vec());
      const set = (id = 'player') => {view.setCars([player,other]); view.setTarget(id)};
      function draw() {view.draw(1/60,0,world)}
      set();
      const first = view.cycleCamera();
      const models = [];
      for (const model of MODELS) {
        player.model = model;
        set(); draw();
        const entry=view.cars.get('player'),rig=entry.car.levels[0].object;
        const p=rig.userData, eye=entry.car.worldToLocal(vec().copy(view.camera.position));
        const beams = p.chassis.children.filter(child => child.isSpotLight);
        const {x} = LAMP_MOUNTS[model];
        if (beams.length !== 2 || ![-x, x].every(sx => beams.some(b => b.position.x === sx)))
          throw Error(model + ': expected a beam at each front lens');
        for (const beam of beams) {
          const source = entry.car.worldToLocal(beam.getWorldPosition(vec()));
          const target = entry.car.worldToLocal(beam.target.getWorldPosition(vec()));
          const direction = target.sub(source).normalize();
          const roadDistance = -source.y / direction.y;
          if (beam.intensity <= 0 || direction.z <= 0 || !(roadDistance > 0 && roadDistance < beam.distance))
            throw Error(model + ': dipped beam misses road in front of car');
        }
        const wheel = p.steeringWheel.getWorldPosition(vec()).project(view.camera);
        const hood = entry.car.localToWorld(vec().set(0,model==='kart'?.42:model==='buggy'?.66:.78,
          model==='kart'||model==='buggy'?1.45:1.8)).project(view.camera);
        // Trace actual visible triangles on the car along five sight lines
        // through the area of windshield used to read track and opponents.
        const occluded=[];
        for(const [x,y] of [[0,0],[-.28,0],[.28,0],[0,.15],[0,-.075]]) {
          view.ray.setFromCamera(view.ndc.set(x,y),view.camera);
          const meshes=[];
          rig.traverseVisible(o=>{if(o.isMesh)meshes.push(o)});
          if(view.ray.intersectObjects(meshes,false).length) occluded.push([x,y]);
        }
        models.push({model,eye:eye.toArray(),wheelY:wheel.y,hoodY:hood.y,
          hoodX:hood.x,carVisible:entry.car.visible,cockpit:p.cockpit.visible,
          glass:p.chassis.userData.exteriorGlass?.visible??false,occluded});
      }
      player.model='sport';
      set();draw();
      const rig=view.cars.get('player').car.levels[0].object;
      player.steerAngle=-0.26;
      set();draw();
      const wheelTurnsRight = rig.userData.steeringWheel.rotation.z>0;
      const before=direction();
      player.yaw+=0.5;
      set();view.driveCamera(1/60,0);
      const directHeading=Math.atan2(direction().x,direction().z);
      const headingError=Math.abs(Math.atan2(Math.sin(directHeading-player.yaw),Math.cos(directHeading-player.yaw)));
      player.pitch=-.30;player.roll=.9;player.grounded=false;
      set();
      view.driveCamera(1/60,0);
      const firstLift=direction().y-before.y;
      for(let i=0;i<120;i++)view.driveCamera(1/60,0);
      const uphill=direction().y, bank=view.driverRoll;
      view.setEffects(true,false);player.roll=.5;set();
      for(let i=0;i<120;i++)view.driveCamera(1/60,0);
      const reducedBank=view.driverRoll;
      player.respawns++; player.pitch=0; player.roll=0;player.yaw=0;
      set();view.driveCamera(1/60,0);
      const returnPitch=view.driverPitch, returnRoll=view.driverRoll;
      Object.assign(other,{x:player.x,y:player.y,z:player.z,yaw:player.yaw});
      set();draw();
      const insideOpponent=!view.cars.get('other').car.visible;
      other.z+=6;
      set();draw();
      const beyondOpponent=view.cars.get('other').car.visible;
      set('other');draw();
      const switched=!rig.userData.cockpit.visible && rig.userData.chassis.userData.exteriorGlass.visible;
      if(view.viewerHeadlights.some(beam => beam.parent !== view.cars.get('other').car.levels[0].object.userData.chassis))
        throw Error('Headlight did not follow spectator target');
      const wide=view.cycleCamera();
      draw();
      const chaseRestored=view.camera.up.y===1 && view.camera.fov===61 &&
        !view.cars.get('other').car.levels[0].object.userData.cockpit.visible;
      const chase=view.cycleCamera();
      draw();
      const summit = createWorld(getCourse('summit-run'));
      const hillCar = {...spawnCar(summit),id:'summit-car',model:'sport',color:'#eb6336'};
      const drive = makeCourseDriver(getCourseLine('summit-run'));
      const crest = {airFrames:0,maxPitchStep:0,minRoadDistance:Infinity,landed:false};
      view.cycleCamera();
      let lastPitch;
      for (let t=1;t<=470;t++) {
        stepCar(summit,hillCar,drive(hillCar),t);
        view.setCars([hillCar]);view.setTarget(hillCar.id);
        view.driveCamera(STEP,t,summit);
        const cam=view.camera.position;
        const deck=sampleSurface(summit,cam.x,cam.z,cam.y,t);
        if(deck)crest.minRoadDistance=Math.min(crest.minRoadDistance,cam.y-deck.y);
        if(lastPitch!==undefined)crest.maxPitchStep=Math.max(crest.maxPitchStep,Math.abs(view.driverPitch-lastPitch));
        lastPitch=view.driverPitch;
        if(!hillCar.wheelMask)crest.airFrames++;
        if(crest.airFrames && hillCar.wheelMask===15){crest.landed=true;break;}
      }
      Object.assign(player,pose(306,'player','sport','#ee5c31'));
      Object.assign(other,pose(311,'other','rally','#efca60'));
      set();draw();
      window.showCourse = (index, model) => {
        if(view.quality!=='high') view.setQuality('high');
        Object.assign(player,pose(index,'player',model,'#ed5427'),{steerAngle:0});
        Object.assign(other,pose(index+5,'other','rally','#cba544'));
        player.respawns++;set();draw();
      };
      window.showCourse(306,'sport');
      return {models,crest,first,wide,chase,wheelTurnsRight,headingError,firstLift,uphill,bank,reducedBank,
        returnPitch,returnRoll,insideOpponent,beyondOpponent,switched,chaseRestored};
    }""")
    capture = os.getenv("BR_CAPTURE_DIR")
    if capture:
        Path(capture).mkdir(exist_ok=True, parents=True)
        for index, model in [(306, "sport"), (32, "sport"), (70, "kart"), (300, "rally")]:
            page.evaluate(f"window.showCourse({index},'{model}')")
            page.locator("canvas").screenshot(path=str(Path(capture) / f"palm-sprint-{model}-{index}.png"))
    print(json.dumps(report, indent=2))
    for model in report["models"]:
        assert model["carVisible"] and model["cockpit"] and not model["glass"], model
        assert not model["occluded"], model
        assert -1.25 < model["wheelY"] < -.47 and -1 < model["hoodY"] < -.09, model
        assert abs(model["hoodX"]) < .25, model
    assert len({tuple(m["eye"]) for m in report["models"]}) == 5
    assert [report["first"],report["wide"],report["chase"]] == ["Fahrersicht","Weite Verfolgerkamera","Verfolgerkamera"]
    crest = report["crest"]
    assert crest["landed"] and 4 <= crest["airFrames"] <= 45, crest
    assert crest["maxPitchStep"] < .055 and crest["minRoadDistance"] > .85, crest
    assert report["headingError"] < 1e-6 and report["wheelTurnsRight"]
    assert 0 < report["firstLift"] < .09 and .17 < report["uphill"] < .28
    assert .18 < report["bank"] <= .23 and report["reducedBank"] < .09
    assert abs(report["returnPitch"] - .05)<1e-8 and abs(report["returnRoll"])<1e-8
    assert all(report[key] for key in ["insideOpponent", "beyondOpponent","switched","chaseRestored"])
    assert not errors, errors
    browser.close()
