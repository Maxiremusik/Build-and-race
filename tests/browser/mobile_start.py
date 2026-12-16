"""Measure the production quick race on loopback. Never route requests (disables HTTP cache)."""
import json
import os
import shutil

from profiles import start_private
from playwright.sync_api import sync_playwright

URL = os.getenv('BR_URL', 'http://127.0.0.1:3000').rstrip('/') + '/crazygames'
# Observe the same milestones on older builds without changing the game clock.
PROBE = """
(() => {
  const t = window.milestones = {}, gaps = window.gaps = [];
  const mark = key => t[key] ??= Math.round(performance.now());
  window.CrazyGames = {SDK: {
    async init() {},
    game: {settings: {}, loadingStart() {}, loadingStop() {mark('loaded')},
           gameplayStart() {mark('go')}, gameplayStop() {}},
    user: {systemInfo: {device: {type: 'mobile'}, locale:'en'}, getUser: async () => null}
  }};
  addEventListener('click', e => { if (e.target.closest('[data-act=quick]')) mark('click') }, true);
  addEventListener('pointerdown', e => { if (e.target.closest('.br-gas')) mark('gas') }, true);
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    if (type === 'webgl2') mark('context');
    return get.call(this, type, ...args);
  };
  const proto = WebGL2RenderingContext.prototype, compile = proto.compileShader;
  proto.compileShader = function(shader) {
    if (t.shader == null) {
      mark('shader');
      // All draws in this callback precede the fence. Poll without a blocking readback.
      queueMicrotask(() => {
        mark('submitted');
        const fence = this.fenceSync(this.SYNC_GPU_COMMANDS_COMPLETE, 0);
        this.flush();
        const ready = () => {
          const status = this.clientWaitSync(fence, 0, 0);
          if (status === this.TIMEOUT_EXPIRED) return requestAnimationFrame(ready);
          this.deleteSync(fence);
          if (status !== this.WAIT_FAILED) mark('image');
        };
        requestAnimationFrame(ready);
      });
    }
    return compile.call(this, shader);
  };
  let last;
  function frame() {
    const now = performance.now();
    if (!t.hub && document.querySelector('[data-act=quick]')?.offsetWidth) mark('hub');
    const count = document.querySelector('.br-countdown');
    if (count?.offsetWidth) mark('count' + count.textContent);
    if (t.go) {
      if (last) gaps.push(Math.round(now - last));
      last = now;
      if (Number(document.querySelector('.br-gauge strong')?.textContent)) mark('speed');
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
"""


def drive(page, cdp):
    page.goto(URL, wait_until='domcontentloaded')
    page.locator('[data-skip], [data-act=quick]').first.wait_for()
    if page.locator('[data-skip]').count():
        start_private(page)
        page.locator('[data-skip]').tap()
        page.locator('.skip-drive').tap()
    page.locator('[data-act=quick]').wait_for()
    page.evaluate('new Promise(requestAnimationFrame)')
    page.locator('[data-act=quick]').tap()
    gas = page.evaluate('''new Promise((done, fail) => {
        setTimeout(() => fail('No gas button'), 30000);
        function locate() {
            const button = document.querySelector('.br-gas');
            if (!button) return false;
            done(button.getBoundingClientRect().toJSON());
            return true;
        }
        const observer = new MutationObserver(() => { if (locate()) observer.disconnect() });
        if (!locate()) observer.observe(document.body, {childList:true, subtree:true});
    })''')
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [
        {'x': gas['x'] + gas['width']/2, 'y': gas['y'] + gas['height']/2}]})
    page.evaluate('''new Promise((done, fail) => {
        setTimeout(() => fail(JSON.stringify(milestones)), 60000);
        requestAnimationFrame(function poll() {
            if (milestones.speed && milestones.image && gaps.length >= 10) done();
            else requestAnimationFrame(poll);
        });
    })''')
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    return page.evaluate(r"""() => {
      const t = milestones, nav = performance.getEntriesByType('navigation')[0];
      const assets = performance.getEntriesByType('resource').filter(e => /\/assets\/.*\.js$/.test(e.name));
      const applied = performance.getEntriesByName('race-input')[0]?.startTime;
      const ordered = gaps.toSorted((a,b) => a-b);
      return {html:Math.round(nav.responseEnd), js:Math.round(Math.max(...assets.map(e=>e.responseEnd))),
        jsBytes:assets.reduce((n,e)=>n+e.transferSize,0), ...t,
        hubWait:t.click-t.hub, input:applied && Math.round(applied),
        inputWithoutWait:applied && Math.round(applied)-t.click+t.hub,
        speedWithoutWait:t.speed-t.click+t.hub, p95:ordered[Math.ceil(.95*gaps.length)-1],
        fps:+(1000*gaps.length/gaps.reduce((a,b)=>a+b)).toFixed(1),
        max:ordered.at(-1), frames:gaps.length};
    }""")


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
        print('Chromium', browser.version, 'SwiftShader, 640x360, DPR 2, touch, Palm Sprint, auto')
        for _ in range(int(os.getenv('BR_RUNS', '3'))):
            page = browser.new_page(viewport={'width': 640, 'height': 360}, device_scale_factor=2,
                                    is_mobile=True, has_touch=True)
            page.add_init_script(PROBE)
            cdp = page.context.new_cdp_session(page)
            for cache in ('cold', 'warm'):
                row = drive(page, cdp)
                print(cache, json.dumps(row), flush=True)
                assert (row['jsBytes'] > 0) == (cache == 'cold'), row
                assert row['loaded'] <= row['go'] <= row['speed'], row
                if not os.getenv('BR_BASELINE'):
                    assert row['image'] <= row['count3'] < row['count2'] < row['count1'] < row['go'], row
                    assert row['gas'] < row['go'] <= row['input'] <= row['speed'], row
            page.close()
        browser.close()
