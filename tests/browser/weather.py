"""Run against Vite with Playwright and WebGL 2. BASE_URL defaults to http://127.0.0.1:5173."""
import json
import os
import shutil
from playwright.sync_api import sync_playwright
from profiles import returning_driver

with sync_playwright() as api:
    browser = api.chromium.launch(
        executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 640, 'height': 360}, locale='de',
                            is_mobile=True, has_touch=True, device_scale_factor=1.5)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    returning_driver(page)
    url = os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/')
    page.goto(url)
    page.locator('[data-act=settings]').click()
    page.locator('[data-pref=quality]').select_option('high')
    page.locator('[data-pref=weather]').select_option('rain')
    page.locator('[data-act=saveprefs]').click()
    page.reload()
    page.locator('[data-act=settings]').click()
    assert page.locator('[data-pref=quality]').input_value() == 'high'
    assert page.locator('[data-pref=weather]').input_value() == 'rain'
    page.locator('[data-pref=quality]').select_option('low')
    page.locator('[data-pref=weather]').select_option('clear')
    page.locator('[data-act=saveprefs]').click()
    page.locator('[data-act=mode-time]').click()
    page.locator('[data-track]').first.click()
    page.locator('.br-gauge').wait_for()
    canvas = page.locator('canvas[aria-label="Dreidimensionale Spielansicht"]')
    low_width = canvas.evaluate('el => el.width')
    page.get_by_role('button', name='Menü', exact=True).click()
    page.get_by_role('button', name='Einstellungen', exact=True).click()
    page.locator('[data-pref=quality]').select_option('high')
    page.locator('[data-pref=weather]').select_option('rain')
    page.locator('[data-act=saveprefs]').click()
    page.get_by_role('button', name='Weiterspielen', exact=True).click()
    assert canvas.evaluate('el => el.width') > low_width

    page.route('**/__weather.html', lambda route: route.fulfill(
        content_type='text/html', body='<meta name="viewport" content="width=device-width,initial-scale=1"><body style="position:fixed;inset:0;margin:0"></body>'))
    page.goto(url + '/__weather.html')
    result = page.evaluate("""async () => {
      const {WorldView} = await import('/client/render.js');
      const {createWorld, spawnCar, stepCar, STEP, CELL, LEVEL} = await import('/shared/physics.js');
      const {dragTrack} = await import('/tests/support/drag-track.js');
      const track = dragTrack();
      track.tiles[4].type = 'tunnel';
      const world = createWorld(track), reference = createWorld(track);
      const car = spawnCar(world), control = spawnCar(reference);
      const settings = JSON.parse(localStorage.getItem('buildrace.settings'));
      const view = new WorldView(document.body, settings);
      view.setTrack(track.tiles);
      view.setMode('drive');
      view.setTarget('own');
      const gl = view.renderer.getContext();
      const uniforms = view.course.surface.material.userData.weather;
      function frame(tick, pose = car, dt = STEP) {
        view.setCars([{...pose, id:'own', model:'sport'}, {...pose, id:'ghost', ghost:true}]);
        view.draw(dt, tick * STEP, world);
        if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error on ' + view.quality);
        const own = view.cars.get('own');
        return {
          wet: uniforms.wetness.value, drops: view.rain?.mesh.visible ? view.rain.mesh.geometry.drawRange.count : 0,
          mirror: uniforms.hasMirror.value, shadows: view.sun.shadow.map?.width ?? 0,
          spray: !!own.spray?.visible, ghostSpray: !!view.cars.get('ghost').spray,
          pixels: gl.drawingBufferWidth, bloom: !!view.colourPass, fog: view.scene.fog.density,
          sheltered: view.sheltered, textures: view.renderer.info.memory.textures,
        };
      }
      // Drive a second, unrendered car with exactly the same tick inputs.
      const rows = [];
      for (let tick = 1; tick <= 480; tick++) {
        const input = {gas: 1};
        stepCar(world, car, input, tick);
        stepCar(reference, control, input, tick);
        if (tick % 60 === 0) {
          const row = frame(tick);
          rows.push(row);
          view.setQuality(({high:'low', low:'medium', medium:'high'})[view.quality]);
        }
        if (JSON.stringify(car) !== JSON.stringify(control)) throw Error('Pose diverged on tick ' + tick);
        if (car.finished) break;
      }
      const moving = {...spawnCar(world), speed:24, z:17};
      view.setQuality('high');
      view.setWeather('rain');
      const high = frame(0, moving);
      const wet = view.renderer.domElement.toDataURL();
      const airborne = frame(0, {...moving, grounded:false, wheelMask:0, y:2});
      const tunnel = frame(0, {...moving,z:48});
      view.setWeather('clear');
      const clear = frame(0,moving);
      const changed = wet !== view.renderer.domElement.toDataURL();
      view.setWeather('fog');
      const fog = frame(0, moving);
      view.setWeather('rain');
      view.setQuality('medium');
      const medium = frame(0, moving);
      view.setQuality('low');
      const low = frame(0, moving);
      const released = !view.reflection && !view.colourPass && !view.sun.shadow.map;
      view.setQuality('auto');
      const auto = frame(0, moving);
      // Simulate sustained slow frames, independent of the CI machine's GPU.
      let congested;
      for (let i = 0; i < 8; i++) congested = frame(i, moving, .12);
      view.setQuality('low');
      view.setWeather('dynamic');
      view.replayTime = 40;
      const rain = frame(0, moving);
      view.replayTime = 0;
      const rewound = frame(0, moving);
      view.setWeather('rain');
      view.setEffects(true, false);
      const reduced = frame(0, moving);
      view.setEffects(false, false);
      view.setMode('editor');
      const editor = frame(0, moving);
      view.setGarage('sport', '#fa811c');
      view.draw(STEP);
      const garageDry = !view.rain.mesh.visible && view.conditions.wet === 0;

      // One render target serves both reflections. Exercise the switch in
      // both directions and then load the same geometry as an editor copy.
      const { getCourse } = await import('/shared/courses.js');
      const palm = getCourse('palm-sprint'), harbour = createWorld(palm);
      view.setTheme(palm.theme, false);
      view.setMode('drive');
      view.setTrack(palm.tiles, 'palm-sprint');
      view.setCars([{ ...spawnCar(harbour), id:'own', model:'sport' }]);
      view.setTarget('own');
      function mirrors(weather, quality = 'high') {
        view.setQuality(quality);
        view.setWeather(weather);
        view.draw(STEP, 0, harbour);
        if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error in harbour');
        const water = view.scenery.water.material.uniforms;
        const road = view.course.surface.material.userData.weather;
        return [water.hasMirror.value, road.hasMirror.value,
          !!view.reflection?.camera.layers.test(view.course.surface.layers)];
      }
      const harbourViews = [mirrors('clear'), mirrors('rain'), mirrors('clear'), mirrors('clear', 'medium')];

      // Isolate a strip of dry asphalt away from paint. With uniform textures
      // and ambient light, the same wheel path should have no dark patches.
      const {AmbientLight, DataTexture, OrthographicCamera, Scene} =
        await import('/node_modules/three/build/three.module.js');
      const tile = palm.tiles.find(t => t.type === 'straight' && t.rot === 0);
      const camera = new OrthographicCamera(-.1, .1, 5, -5, .1, 20);
      camera.position.set(tile.x * CELL + 2.7, tile.h * LEVEL + 10, tile.z * CELL);
      camera.rotation.x = -Math.PI / 2;
      const scene = new Scene(), surface = view.course.surface.clone();
      const flat = new DataTexture(new Uint8Array([160, 160, 160, 255]), 1, 1);
      flat.needsUpdate = true;
      surface.material.map = surface.material.userData.weather.grain.value = flat;
      scene.add(new AmbientLight(0xffffff, Math.PI), surface);
      view.renderer.render(scene, camera);
      const pixels = new Uint8Array(gl.drawingBufferHeight * 4);
      gl.readPixels(gl.drawingBufferWidth >> 1, 0, 1, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const blue = pixels.filter((_, i) => i % 4 === 2);
      const asphalt = [Math.min(...blue), Math.max(...blue)];
      flat.dispose();

      view.setTrack(palm.tiles);
      const custom = mirrors('clear');
      view.dispose();
      return {high, low, medium, auto, congested, airborne, clear, tunnel, fog, editor, released, garageDry, changed,
              rain, rewound, reduced, harbourViews, custom, asphalt,
              finished:car.finished, finishTick:car.finishTick, samples:rows.length};
    }""")
    print(browser.version, json.dumps(result))
    assert not errors, errors
    assert result['finished'] and result['samples'] >= 3
    high, medium, low = (result[k] for k in ('high', 'medium', 'low'))
    auto, slow = result['auto'], result['congested']
    assert auto['pixels'] == low['pixels'] > slow['pixels'] >= 640 * .65
    for row in (auto, slow):
        assert row['drops'] == low['drops'] and not row['shadows'] and not row['mirror']
        assert not row['spray'] and not row['bloom']
    assert high['drops'] > medium['drops'] > low['drops'] > 0
    assert high['shadows'] > medium['shadows'] > low['shadows'] == 0
    assert high['mirror'] and high['bloom'] and not medium['mirror'] and not low['bloom']
    assert high['spray'] and medium['spray'] and not low['spray'] and not high['ghostSpray']
    assert high['pixels'] > low['pixels'] and result['released'] and result['changed']
    assert not result['airborne']['spray'] and not result['airborne']['mirror']
    assert result['tunnel']['sheltered'] and not result['tunnel']['spray']
    assert result['fog']['fog'] > high['fog'] > result['clear']['fog']
    assert result['clear']['wet'] == result['editor']['wet'] == 0 and result['garageDry']
    assert result['clear']['drops'] == result['editor']['drops'] == 0
    assert result['rain']['drops'] > 0 and result['rewound']['wet'] == 0
    assert result['reduced']['drops'] == 0 and result['reduced']['wet'] == 1
    coast = [True, False, False]
    none = [False, False, False]
    assert result['harbourViews'] == [coast, [False, True, True], coast, none]
    assert result['custom'] == none
    darkest, lightest = result['asphalt']
    assert 0 < darkest <= lightest < 255 and lightest - darkest <= 1, result['asphalt']
    browser.close()
