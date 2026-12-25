// These fixtures are used from the local Vite server only. Both the headset
// test page and the repeatable Playwright samples follow the same recorded lap.
async function prepareLap(course, quality) {
  const { WorldView } = await import('/client/render.js');
  const { getCourse, getCourseLine, getCourseBranches } = await import('/shared/courses.js');
  const { createWorld, spawnCar, stepCar, STEP } = await import('/shared/physics.js');
  const { makeCourseDriver } = await import('/tests/support/course-driver.js');
  const track = getCourse(course);
  function driveLap(variant) {
    const world = createWorld(track), car = spawnCar(world);
    const drive = makeCourseDriver(getCourseLine(course, variant));
    const poses = [];
    let distance = 0;
    for (let tick = 0; tick < 14400 && !car.finished; tick++) {
      const { x, z } = car;
      poses.push({ ...car, id: 'own', model: 'sport', color: '#ff7432', tick, distance });
      stepCar(world, car, drive(car), tick + 1);
      distance += Math.hypot(car.x - x, car.z - z);
    }
    if (!car.finished || car.respawns) throw Error('Reference drive failed');
    return { world, poses };
  }
  const { world, poses } = driveLap('main');

  const view = new WorldView(document.querySelector('main'), { quality, theme: track.theme, weather: 'clear' });
  const renderer = view.renderer, gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  renderer.info.autoReset = false;
  function load() {
    view.setTrack(track.tiles, course);
    view.setMode('drive');
    view.setTarget('own');
  }
  const info = { gpu, quality, course, width: gl.drawingBufferWidth, height: gl.drawingBufferHeight };
  async function verifyCameras() {
    if (!view.surroundings || view.surroundings.group.name !== course) throw Error('Missing course world');
    const { checkCameras } = await import('/tests/support/course-cameras.js');
    const laps = [{ poses, world }];
    if (getCourseBranches(course).length) laps.push(driveLap('shortcut'));
    return checkCameras(view, laps);
  }
  return { view, world, poses, load, info, step: STEP, verifyCameras };
}

async function measureCourse({ course, quality, profile, frames }) {
  const { view, world, poses, load, info, step: STEP, verifyCameras } = await prepareLap(course, quality);
  const renderer = view.renderer, gl = renderer.getContext();
  function draw(pose, frame) {
    renderer.info.reset();
    view.resetChase = true;
    view.setCars([pose]);
    view.draw(STEP, pose.tick * STEP, world, frame);
    if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error at ' + pose.tick);
  }
  if (!profile) {
    load();
    // Request the models of the car as well, then wait for every download.
    view.setCars([poses[0]]);
    await view.ready?.();
    window.verifyCameras = verifyCameras;
    window.capture = (metres, time, weather, camera = 0) => {
      view.cameraStyle = camera;
      const pose = poses.find(p => p.distance >= metres);
      view.replayTime = time;
      view.setWeather(weather);
      draw(pose);
      return { metres, time, weather, tick: pose.tick, camera: view.camera.matrixWorld.toArray(),
        fov: view.camera.fov, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        data: renderer.domElement.toDataURL('image/webp', .9) };
    };
  } else {
    document.querySelector('button').onclick = async () => {
      const xr = profile === 'quest';
      if (xr) {
        const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'layers'] });
        await view.beginXR(session, { quality: 'balanced' });
      }
      const times = [], calls = [], triangles = [], pixel = new Uint8Array(4);
      let stage = -4, loadMs;
      renderer.setAnimationLoop((_, frame) => {
        if (xr && !frame) return;
        try {
          const start = performance.now();
          if (stage === -4) load();
          const pose = poses[Math.max(0, Math.floor(stage * poses.length / frames))];
          view.replayTime = pose.tick * STEP;
          draw(pose, frame);
          // Wait for the actual draw instead of just measuring command submission.
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          if (gl.getError() !== gl.NO_ERROR) throw Error('Framebuffer read failed');
          const ms = performance.now() - start;
          if (stage === -4) loadMs = ms;
          if (stage >= 0) {
            times.push(ms);
            calls.push(renderer.info.render.calls);
            triangles.push(renderer.info.render.triangles);
          }
          // Measure the finished course, not the placeholders of its textures.
          if (stage === -3 && view.loaded === false) return;
          if (++stage === frames) {
            renderer.setAnimationLoop(null);
            const sorted = [...times].sort((a, b) => a - b);
            const median = (sorted[Math.floor(frames / 2)] + sorted[Math.floor((frames - 1) / 2)]) / 2;
            const mean = values => values.reduce((a, b) => a + b) / frames;
            const eyes = xr ? renderer.xr.getCamera().cameras.length : 1;
            if (eyes !== (xr ? 2 : 1) || Math.min(...calls) < 1) throw Error('Missing draw');
            window.result = { loadMs, fps: 1000 / mean(times), median, p95: sorted[Math.ceil(frames * .95) - 1],
              spikes: times.filter(ms => ms > 2 * median).length, calls: mean(calls), triangles: mean(triangles),
              eyes, times };
          }
        } catch (error) {
          renderer.setAnimationLoop(null);
          window.failure = error.stack;
        }
      });
    };
  }
  return info;
}
