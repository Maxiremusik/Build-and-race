"""Compare plants as models and as distant cards under nine suns against Vite."""
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 320, 'height': 180})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.route('**/__plants.html', lambda r: r.fulfill(content_type='text/html',
        body='<body style="margin:0"><main style="position:fixed;inset:0"></main></body>'))
    page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/') + '/__plants.html')
    page.add_script_tag(path=Path(__file__).with_name('course_worlds.js'))
    for quality in ['medium', 'low']:
        rows = page.evaluate("""async quality => {
          const { view, world, poses, load } = await prepareLap('palm-sprint', quality);
          load();
          view.setCars([poses[0]]);
          await view.ready();
          view.draw(1 / 60, 0, world);
          // Vite serves Three.js under a hashed name. The modules under test must share it.
          const source = await (await fetch('/client/graphics/flora.js')).text();
          const T = await import(source.match(/from "([^"]*three\\.js[^"]*)"/)[1]);
          const { Flora } = await import('/client/graphics/flora.js');
          const { air } = await import('/client/graphics/atmosphere.js');
          const { renderer } = view;
          // Only sun and sky: no shadow, haze, rain, wind or shelter.
          air.sunShadow[0] = air.haze[3] = air.climate[0] = air.climate[2] = 0;
          air.shelter.fill(0);
          const rows = [];
          for (const [kind, height, variants] of [['palm', 8, 2], ['fir', 9, 3], ['bush', 1.4, 4], ['quiver', 5, 1]]) {
            // About as many pixels per metre as a race view has at the switch.
            const size = kind === 'bush' ? 64 : 256;
            const target = new T.WebGLRenderTarget(size, size, { type: T.FloatType, samples: 4 });
            const scene = new T.Scene(), sun = new T.DirectionalLight(0xfff0dd, 3), flora = new Flora(view.p);
            scene.fog = new T.FogExp2(0, .001);
            scene.background = new T.Color(0, 0, 0);
            for (let i = 0; i < 6; i++) flora.plant(kind, (i - 2.5) * height * .9, 0, 0, height, { variant: i % variants, yaw: i * 1.3 });
            scene.add(sun, sun.target, flora.build());
            await view.ready();
            const camera = new T.PerspectiveCamera(2 * Math.atan(height / 20) * 180 / Math.PI, 1, 1, 200);
            camera.position.set(0, height * .4, 60);
            camera.lookAt(0, height * .5, 0);
            camera.updateMatrixWorld();
            const [species] = flora.species, pixels = new Float32Array(size * size * 4);
            function brightness(close) {
              species.near = species.uniforms.range.value.x = close ? 500 : 0;
              species.eye.x = Infinity;
              flora.update(camera.position);
              air.present[0] = 1;
              renderer.setRenderTarget(target);
              renderer.render(scene, camera);
              renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
              renderer.setRenderTarget(null);
              let sum = 0, cover = 0;
              for (let i = 0; i < pixels.length; i += 4) {
                const peak = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
                if (peak <= 1e-4) continue;
                cover++;
                // Undo the tone curve of the target.
                sum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / (1 - Math.min(.999, peak));
              }
              return { mean: sum / cover, cover };
            }
            for (const elevation of [15, 40, 65]) for (const azimuth of [0, 90, 180]) {
              const e = elevation * Math.PI / 180, a = azimuth * Math.PI / 180;
              const ray = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
              air.sunRay.set([...ray, 1]);
              sun.position.set(...ray).multiplyScalar(50);
              sun.updateMatrixWorld();
              const model = brightness(true), card = brightness(false);
              rows.push({ kind, elevation, azimuth, light: card.mean / model.mean, cover: card.cover / model.cover });
            }
            target.dispose();
          }
          view.dispose();
          return rows;
        }""", quality)
        assert not errors, errors
        assert len(rows) == 36, rows
        for kind in ['palm', 'fir', 'bush', 'quiver']:
            light = [row['light'] for row in rows if row['kind'] == kind]
            print(quality, kind, f'{min(light):.2f} to {max(light):.2f}', flush=True)
        # Before both were matched the cards ran from .55 to 1.6 of the model.
        for row in rows:
            assert .78 < row['light'] < 1.22, (quality, row)
            assert .5 < row['cover'] < 2, (quality, row)
    browser.close()
