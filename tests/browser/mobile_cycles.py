"""Ten full scene lifetimes on the shipped server, including Web Audio and highlights."""
import json
import os
import shutil

from playwright.sync_api import sync_playwright

from leaderboard import COURSE
from profiles import returning_driver

PROBE = """
(() => {
  const contexts = new Set(), audio = new Set(), sources = new Set();
  let lost = 0, peak = 0, started = 0, last = 0;
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const gl = get.call(this, type, ...args);
    if (type === 'webgl2' && gl && !contexts.has(gl)) {
      contexts.add(gl);
      // WorldView deliberately loses detached contexts on dispose.
      this.addEventListener('webglcontextlost', () => { if (this.isConnected) lost++ });
    }
    return gl;
  };
  for (const prototype of [AudioBufferSourceNode.prototype, OscillatorNode.prototype]) {
    const play = prototype.start;
    prototype.start = function(...args) {
      play.apply(this, args);
      started++;
      audio.add(this.context);
      sources.add(this);
      this.addEventListener('ended', () => sources.delete(this), {once:true});
    };
  }
  function update(t) {
    if (last) peak = Math.max(peak, t-last);
    last = t;
    requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
  window.snapshot = () => {
    const row = {created:contexts.size, lost, started, peak:Math.round(peak)};
    for (const gl of contexts) if (gl.isContextLost()) contexts.delete(gl);
    for (const ctx of audio) if (ctx.state === 'closed') audio.delete(ctx);
    for (const node of sources) if (node.context.state === 'closed') sources.delete(node);
    peak = started = last = 0;
    return {...row, contexts:contexts.size, audio:audio.size, sources:sources.size};
  };
})();
"""


def sample(page, cdp):
    page.locator('[data-act=quick]').wait_for()
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(200)
    row = page.evaluate('snapshot()')
    cdp.send('HeapProfiler.collectGarbage')
    counters = cdp.send('Memory.getDOMCounters')
    row.update(listeners=counters['jsEventListeners'], nodes=counters['nodes'],
               heapMiB=round(cdp.send('Runtime.getHeapUsage')['usedSize']/2**20, 2))
    print(json.dumps(row), flush=True)
    assert not any(row[k] for k in ['lost', 'contexts', 'audio', 'sources']), row
    return row


def cycle(page):
    page.locator('[data-act=garage]').tap()
    page.locator('.garage-view canvas').wait_for()
    page.locator('[data-act=home]').tap()
    page.locator('[data-act=quick-build]').tap()
    # Reopen our own empty draft rather than asking to replace it on every visit.
    draft = page.locator('[data-act=draft]')
    (draft if draft.count() else page.locator('[data-act=empty]')).tap()
    page.locator('.ed-catalog').wait_for()
    intro = page.get_by_role('button', name='Losbauen')
    if intro.is_visible():
        intro.tap()
    page.locator('[data-tool=exit]').tap()
    page.get_by_role('button', name='Zum Hauptmenü').tap()
    page.locator('[data-act=tracks]').tap()
    page.locator('[data-track]').filter(has_text=COURSE['name']).tap()
    page.locator('[data-act=drive]').tap()
    page.locator('.br-result-dialog').wait_for()
    assert 'DNF' not in page.locator('.br-finish-time').inner_text()
    page.get_by_role('button', name='Highlights ansehen').tap()
    page.locator('.br-highlights strong').wait_for()
    page.locator('.br-highlights').wait_for(state='detached')
    page.get_by_role('button', name='Hauptmenü', exact=True).tap()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
        print('Chromium', browser.version, 'SwiftShader, 640x360, auto')
        page = browser.new_page(viewport={'width': 640, 'height': 360}, is_mobile=True, has_touch=True, locale='de')
        page.set_default_timeout(60000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        returning_driver(page)
        page.add_init_script(PROBE)
        page.add_init_script(f"""
            localStorage.setItem('build-race:track:test', JSON.stringify({{id:'test',track:{json.dumps(COURSE)},updated:1}}));
            localStorage.setItem('buildrace.settings', JSON.stringify({{gasAuto:true,quality:'auto',volume:.45}}));
        """)
        page.goto(os.getenv('BR_URL', 'http://127.0.0.1:3000'))
        cdp = page.context.new_cdp_session(page)
        sample(page, cdp)
        rows = []
        for _ in range(10):
            cycle(page)
            row = sample(page, cdp)
            assert row['created'] >= 3 and row['started'] >= 2, row
            rows.append(row)
        assert not errors, errors
        # Allow one-off lazy initialization, reject accumulating registrations.
        assert rows[-1]['listeners'] <= max(row['listeners'] for row in rows[1:4]) + 2, rows
        browser.close()
