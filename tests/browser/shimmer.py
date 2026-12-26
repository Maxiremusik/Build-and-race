"""Measure frame-to-frame brightness changes on fixed race views against Vite."""
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 640, 'height': 360})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.route('**/__shimmer.html', lambda r: r.fulfill(content_type='text/html',
        body='<body style="margin:0"><main style="position:fixed;inset:0"></main></body>'))
    page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/') + '/__shimmer.html')
    page.add_script_tag(path=Path(__file__).with_name('course_worlds.js'))
    for course, metres in [('neon-switchback', 62), ('skyport-rush', 70), ('midnight-express', 138)]:
        result = page.evaluate("""async ([course, metres]) => {
          const { view, world, poses, load, step } = await prepareLap(course, 'medium');
          load();
          await view.ready?.();
          const pose = poses.find(p => p.distance >= metres);
          view.replayTime = 7;
          view.setCars([pose]);
          view.draw(step, pose.tick * step, world);
          const { renderer, scene, camera } = view;
          const gl = renderer.getContext();
          // Freeze the lighting, actors and car. Only move the projection by
          // one pixel, in eighths, to isolate aliasing from scene motion.
          function capture(offset) {
            camera.setViewOffset(640, 360, offset, 0, 640, 360);
            renderer.render(scene, camera);
            const pixels = new Uint8Array(640 * 360 * 4);
            gl.readPixels(0, 0, 640, 360, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            if (gl.getError() !== gl.NO_ERROR) throw Error('Failed to read the frame');
            return pixels;
          }
          const frames = Array.from({length: 9}, (_, i) => capture(i / 8));
          function rms(x, y, w, h) {
            let sum = 0;
            for (let i = 1; i < frames.length; i++) {
              const a = frames[i - 1], b = frames[i];
              for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) {
                const k = 4 * ((359 - row) * 640 + col);
                const delta = (a[k] + a[k+1] + a[k+2] - b[k] - b[k+1] - b[k+2]) / 3;
                sum += delta * delta;
              }
            }
            return Math.sqrt(sum / (8 * w * h));
          }
          const result = { background: rms(50, 0, 540, 125), road: rms(238, 140, 164, 50) };
          view.dispose();
          return result;
        }""", [course, metres])
        print(course, result, flush=True)
        assert not errors, errors
        # Calibrated for Chromium with SwiftShader. Reject a blank render too.
        assert 0 < result['road'] < 5.3, result
        if course == 'neon-switchback':
            assert 0 < result['background'] < 8, result
    browser.close()
