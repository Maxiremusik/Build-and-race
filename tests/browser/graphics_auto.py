"""Check touch multisampling and Auto's response to simulated frame times on Vite."""
import os
import shutil
from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
    for touch, quality in [(False, 'auto'), (True, 'auto'), (True, 'low')]:
        page = browser.new_page(viewport={'width': 480, 'height': 270}, is_mobile=touch, has_touch=touch)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route('**/__auto.html', lambda r: r.fulfill(content_type='text/html',
            body='<meta name="viewport" content="width=device-width"><body style="margin:0"></body>'))
        page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/') + '/__auto.html')
        result = page.evaluate("""async quality => {
          const { WorldView, startQuality } = await import('/client/render.js');
          const first = [startQuality(), startQuality('medium')];
          const view = new WorldView(document.body, { quality });
          const gl = view.renderer.getContext();
          const read = () => [gl.drawingBufferWidth, view.detail, view.carDetailDistance];
          const samples = gl.getParameter(gl.SAMPLES);
          const start = read();
          // Feed frame times through the actual Auto controller without
          // rendering hundreds of frames or relying on the test GPU's speed.
          view.drawScene = () => {};
          const run = (fps, frames) => {
            for (let i = 0; i < frames; i++) view.draw(1 / fps);
            return read();
          };
          const slow = run(20, 15);
          const busy = run(40, 122);
          const fast = run(60, 1300);
          view.dispose();
          return { samples, start, slow, busy, fast, first };
        }""", quality)
        print(touch, quality, result)
        assert not errors, errors
        # This browser has no graphics chip. Only Auto on a desktop reacts to that.
        assert result['first'] == ['auto' if touch else 'low', 'medium']
        if quality == 'low':
            assert result['samples'] == 0
            assert result['start'] == result['slow'] == result['fast'] == [360, 'low', 25]
        else:
            assert result['samples'] > 0
            assert result['start'] == ([360, 'low', 25] if touch else [480, 'medium', 55])
            assert result['slow'][0] < result['start'][0]
            assert result['slow'][1:] == ['low', 25]
            assert result['slow'] == result['busy']
            assert result['fast'] == [480, *result['start'][1:]]
        page.close()
    # A dense screen gives up sharpness first and keeps the light and effects.
    page = browser.new_page(viewport={'width': 480, 'height': 270}, device_scale_factor=2)
    page.route('**/__auto.html', lambda r: r.fulfill(content_type='text/html', body='<body style="margin:0"></body>'))
    page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/') + '/__auto.html')
    STEPS = """async () => {
      const { WorldView } = await import('/client/render.js');
      const view = new WorldView(document.body, { quality: 'auto' });
      const gl = view.renderer.getContext();
      view.drawScene = () => {};
      const run = (fps, frames) => {
        for (let i = 0; i < frames; i++) view.draw(1 / fps);
        return [gl.drawingBufferWidth, view.detail];
      };
      return [run(60, 1), run(40, 122), run(40, 600), run(60, 1300)];
    }"""
    steps = page.evaluate(STEPS)
    print('dense screen', steps)
    assert steps == [[696, 'medium'], [624, 'medium'], [480, 'medium'], [480, 'medium']]
    page.close()
    # An ordinary screen has less to give, so it only drops to 85 percent.
    # Both keep their ceiling, climbing back would only repeat the drop.
    page = browser.new_page(viewport={'width': 480, 'height': 270})
    page.route('**/__auto.html', lambda r: r.fulfill(content_type='text/html', body='<body style="margin:0"></body>'))
    page.goto(os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/') + '/__auto.html')
    steps = page.evaluate(STEPS)
    print('ordinary screen', steps)
    assert steps == [[480, 'medium'], [408, 'medium'], [408, 'medium'], [408, 'medium']]
    browser.close()
