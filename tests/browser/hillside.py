"""Check the rolled-over car meshes on the actual Summit Run bank using Chromium and Vite."""
import json
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as api:
    browser = api.chromium.launch(
        executable_path=os.getenv("CHROME_BIN") or shutil.which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"],
    )
    page = browser.new_page(viewport={"width": 960, "height": 540})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/__hillside.html", lambda route: route.fulfill(
        content_type="text/html", body="<body style='position:fixed;inset:0;margin:0'></body>"))
    page.goto(os.getenv("BASE_URL", "http://127.0.0.1:5173") + "/__hillside.html")
    results = page.evaluate("""async () => {
      const {WorldView} = await import('/client/render.js');
      const {MODELS} = await import('/client/graphics/cars.js');
      const {getCourse} = await import('/shared/courses.js');
      const {createWorld, spawnCar, stepCar, landscapeSurface, STEP} = await import('/shared/physics.js');
      const track = getCourse('summit-run'), world = createWorld(track);
      const view = new WorldView(document.body, {quality: 'medium', theme: track.theme});
      view.setTrack(track.tiles, 'summit-run');
      view.setMode('drive');
      const x = world.start.cx - 13, z = world.start.cz;
      const car = Object.assign(spawnCar(world), {
        x, z, y: landscapeSurface(world, x, z).y + 2, yaw: -Math.PI / 2,
        roll: Math.PI * 0.92, vx: -3, vy: -2, grounded: false, roadContact: false, wheelMask: 0,
      });
      // Capture one authoritative trajectory. All five body styles must follow that same path.
      const samples = [];
      for (let tick = 1; tick <= 150; tick++) {
        stepCar(world, car, {}, tick);
        if ([8, 35, 60, 95, 120, 150].includes(tick)) samples.push({tick, pose: {...car}});
      }
      function meshClearance(carMesh) {
        const rig = carMesh.levels[0].object, body = rig.userData.chassis;
        // Antennas bend under an overturned car. Everything up to the roof of
        // the light body, which has none, must stay above the ground.
        const light = rig.userData.kit.geometry('body', true).getAttribute('position');
        let roof = 0;
        for (let i = 0; i < light.count; i++) roof = Math.max(roof, light.getY(i) + .02);
        carMesh.updateMatrixWorld(true);
        const point = carMesh.position.clone(), matrix = carMesh.matrix.clone();
        let lowest = Infinity;
        body.traverseVisible(mesh => {
          if (!mesh.isMesh) return;
          const vertices = mesh.geometry.getAttribute('position');
          for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
            if (mesh.isInstancedMesh) {
              mesh.getMatrixAt(k, matrix);
              matrix.premultiply(mesh.matrixWorld);
            } else matrix.copy(mesh.matrixWorld);
            for (let j = 0; j < vertices.count; j++) {
              if (mesh === rig.userData.parts.body && vertices.getY(j) > roof) continue;
              point.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
              const floor = landscapeSurface(world, point.x, point.z);
              if (floor) lowest = Math.min(lowest, point.y - floor.y);
            }
          }
        });
        return lowest;
      }
      const results = {};
      for (const model of MODELS) {
        results[model] = [];
        // The bodies are files now. Measure the finished model, not its stand-in.
        view.setCars([{...samples[0].pose, id: 'local', model, color: '#ed5427'}]);
        await view.ready();
        view.setTarget('local');
        view.draw(STEP, 0, world);
        for (const {pose, tick} of samples) {
          view.setCars([{...pose, id: 'local', model, color: '#ed5427'}]);
          view.setTarget('local');
          view.draw(STEP, tick * STEP, world);
          results[model].push(meshClearance(view.cars.get('local').car));
        }
      }
      view.dispose();
      return results;
    }""")
    print("Chromium", browser.version, json.dumps(results))
    for model, distances in results.items():
        assert min(distances) >= -0.008, (model, distances)
        assert abs(distances[-1]) < 0.008, (model, distances)
    assert not errors, errors
    browser.close()
