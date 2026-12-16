"""Run on Linux with Python Playwright and its WebKit browser (playwright install --with-deps webkit).

BR_URL points to a local production or development server. This checks actual WebKit
layout, WebGL and trusted single-finger taps. Multi-touch is covered by ipad_race.py.
"""
import os

from playwright.sync_api import sync_playwright
from profiles import returning_driver


def check_controls(page):
    controls = page.evaluate("""() => {
      const v = visualViewport;
      return [...document.querySelectorAll('.br-stick,.br-pedals button,.br-race-tools button')]
        .filter(el => !(el.matches('[data-xr-enter]') && el.hidden))
        .map(el => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return {name:el.getAttribute('aria-label') || el.textContent,
            hit:hit && el.contains(hit), width:r.width, height:r.height,
            inside:r.left >= v.offsetLeft - 1 && r.top >= v.offsetTop - 1 &&
              r.right <= v.offsetLeft + v.width + 1 && r.bottom <= v.offsetTop + v.height + 1};
        });
    }""")
    assert len(controls) >= 7, controls
    for control in controls:
        assert control['hit'] and control['inside'], control
        assert min(control['width'], control['height']) >= 48, control


def verify():
    with sync_playwright() as api:
        browser = api.webkit.launch()
        try:
            context = browser.new_context(locale='de-DE', viewport={'width': 1194, 'height': 710},
                has_touch=True, is_mobile=True, device_scale_factor=1)
            returning_driver(context)
            context.add_init_script("""
              localStorage.setItem('buildrace.settings',JSON.stringify({quality:'low',volume:0}));
            """)
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(os.getenv('BR_URL', 'http://localhost:3000'))
            page.locator('[data-act=mode-single]').tap()
            page.locator('[data-act=solo-go]').tap()
            try:
                page.wait_for_function("document.querySelector('.br-stage')?.textContent === 'Rennen'",
                                       timeout=90000)
            except Exception:
                print('Race startup:', page.locator('body').inner_text()[:1000], errors, flush=True)
                raise
            assert page.locator('.br-world canvas').evaluate("c => !!c.getContext('webgl2')")
            check_controls(page)
            print('WebKit tablet race started; all control centres are reachable.', flush=True)
            # Observe after the game's own input listeners. Never synthesize events
            # or directly change the attributes whose behaviour we are verifying.
            page.evaluate("""() => {
              window.observedControls = [];
              // Check the rendered position independently of the CSS unit used for steering.
              window.stickOffset = () => {
                const field = document.querySelector('.br-stick').getBoundingClientRect();
                const knob = document.querySelector('.br-knob').getBoundingClientRect();
                return (knob.left + knob.right - field.left - field.right) / 2;
              };
              window.addEventListener('pointerdown', e => {
                if (!e.target.closest('.br-touch')) return;
                observedControls.push({type:e.pointerType, trusted:e.isTrusted,
                  pedal:e.target.dataset.action, pressed:e.target.classList.contains('pressed'),
                  axis:stickOffset()});
              });
            }""")
            for action in ['gas', 'brake', 'handbrake']:
                pedal = page.locator(f'.br-touch [data-action={action}]')
                pedal.tap()
                last = page.evaluate('observedControls.at(-1)')
                assert last['trusted'] and last['type'] == 'touch', last
                assert last['pedal'] == action and last['pressed'], last
                assert not pedal.evaluate("el => el.classList.contains('pressed')")
            stick = page.locator('.br-stick')
            size = stick.bounding_box()
            for fraction, sign in [(.2, -1), (.8, 1)]:
                stick.tap(position={'x': size['width'] * fraction, 'y': size['height'] * .5})
                axis = page.evaluate("observedControls.at(-1).axis")
                assert sign * axis > 10, (sign, axis)
                page.wait_for_function("!document.querySelector('.br-stick.steering') && Math.abs(stickOffset()) < 1")
            page.get_by_role('button', name='Kamera', exact=True).tap()
            page.wait_for_function("JSON.parse(localStorage.getItem('buildrace.settings')).cameraStyle === 2")
            page.wait_for_function("document.querySelector('.br-toast')?.textContent === 'Fahrersicht'")
            if path := os.getenv('BR_WEBKIT_CAPTURE'):
                # Allow the GPU process to present the new camera image after
                # the UI has confirmed the switch, including on software GL.
                page.evaluate("""() => new Promise(done => {
                  let count = 0;
                  function frame() { if (++count === 5) done(); else requestAnimationFrame(frame); }
                  requestAnimationFrame(frame);
                })""")
                page.screenshot(path=path)
            for width, height in [(834, 1100), (1024, 640), (1194, 620)]:
                page.set_viewport_size({'width': width, 'height': height})
                page.wait_for_function("""([w,h]) => {
                  const r = document.querySelector('.br-play').getBoundingClientRect();
                  return Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1;
                }""", arg=[width, height])
                check_controls(page)
            page.get_by_role('button', name='Menü', exact=True).tap()
            page.get_by_role('button', name='Zum Hauptmenü', exact=True).tap()
            page.locator('[data-act=mode-single]').wait_for()
            assert not errors, errors
            print(f'PASS Linux WebKit {browser.version}, WebGL 2. Trusted pedal and left/right stick '
                  'taps, neutral releases, driver view, menu, portrait and landscape hit targets.')
        finally:
            browser.close()


if __name__ == '__main__':
    verify()
