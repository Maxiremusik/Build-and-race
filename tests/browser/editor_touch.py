"""Run after npm run build, or set BR_URL to an existing client.
BR_URL=auto CHROMIUM_PATH=/usr/bin/chromium python tests/browser/editor_touch.py
Requires the Python package playwright and Chromium. Uses fresh isolated profiles.
"""
import json
import os
import argparse
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright
from ui_wait import wait_until
from profiles import returning_driver

URL = os.environ.get("BR_URL", "http://localhost:5173")
EXAMPLE = Path(__file__).resolve().parents[2] / "examples" / "caldera-rift.json"


def run(browser, touch):
    width, height = (1194, 834) if touch else (1440, 900)
    context = browser.new_context(locale='de-DE', viewport={"width": width, "height": height},
                                  has_touch=touch, is_mobile=touch, device_scale_factor=1)
    context.add_init_script("""(() => {
    const counts = Object.create(null);
    const proto = WebGL2RenderingContext.prototype;
    for (const resource of ['Buffer', 'VertexArray', 'Texture', 'Program', 'Framebuffer', 'Renderbuffer']) {
        counts[resource] = 0;
        const create = proto['create'+resource], remove = proto['delete'+resource];
        const live = new WeakSet();
        proto['create'+resource] = function(...args) {
            const result = create.apply(this, args);
            if (result) {live.add(result); counts[resource]++;}
            return result;
        };
        proto['delete'+resource] = function(obj) {
            if (obj && live.delete(obj)) counts[resource]--;
            return remove.call(this, obj);
        };
    }
    window.brTestResources = counts;
})()""")
    returning_driver(context)
    page = context.new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    press = lambda loc: loc.tap() if touch else loc.click()
    tool = lambda name: press(page.locator('[data-tool="' + name + '"]'))
    menu = lambda name: press(page.locator('[data-act="' + name + '"]'))
    try:
        page.goto(URL)
        menu("mode-editor")
        menu("empty")
        press(page.get_by_role("button", name="Losbauen"))
        print("Editor ready:", width, height, flush=True)
        cells = page.locator(".ed-usage")
        assert cells.inner_text().startswith("0/"), cells.inner_text()
        tool("top")
        tool("raise")
        tool("right")
        point = (int(width * .56), int(height * .57))
        if touch:
            page.touchscreen.tap(*point)
        else:
            page.mouse.click(*point)
        wait_until(page, "document.querySelector('.ed-usage')?.textContent.startsWith('1/')")
        tile = page.evaluate("JSON.parse(localStorage.getItem('build-race:editor-draft:v1')).track.tiles[0]")
        assert tile["h"] == 1 and tile["rot"] == 1
        tool("undo")
        assert cells.inner_text().startswith("0/")
        tool("redo")
        assert cells.inner_text().startswith("1/")
        tool("favorite")
        page.locator(".ed-categories").select_option("Favoriten")
        assert page.locator(".ed-part").count() == 1
        page.locator(".ed-categories").select_option("Alle")
        print("Placement, transform, undo/redo and favourites checked.", flush=True)
        tool("file")
        page.locator(".ed-import").set_input_files(str(EXAMPLE))
        example = json.loads(EXAMPLE.read_text())
        wait_until(page, "count => document.querySelector('.ed-usage')?.textContent.startsWith(count + '/')",
                               arg=len(example["tiles"]))
        tool("file")
        page.locator(".ed-name").fill("Werkstatt-Abnahme")
        tool("save")
        stored = page.evaluate("""() => Object.keys(localStorage).filter(k => k.startsWith('build-race:track:'))
                                  .map(k => JSON.parse(localStorage[k]))""")
        assert len(stored) == 1 and stored[0]["name"] == "Werkstatt-Abnahme"
        assert stored[0]["preview"].startswith("data:image/")
        assert stored[0]["track"]["tiles"] == example["tiles"]
        tool("file")
        with tempfile.TemporaryDirectory() as tmp:
            with page.expect_download() as download:
                tool("export")
            filename = Path(tmp) / "track.json"
            download.value.save_as(filename)
            assert json.loads(filename.read_text()) == stored[0]["track"]
        tool("closeDialog")
        print("Import, save and export checked.", flush=True)
        resource_counts = []
        for _ in range(4):
            tool("proceed")
            press(page.get_by_role("button", name="Zum Editor", exact=True))
            assert cells.inner_text().startswith(str(len(example["tiles"])) + "/")
            page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
            resource_counts.append(page.evaluate("({...window.brTestResources})"))
        print("Live WebGL handles after four test/editor changes:", resource_counts, flush=True)
        for key in resource_counts[-1]:
            assert resource_counts[-1][key] <= resource_counts[1][key], (key, resource_counts)
        page.reload()
        menu("mode-editor")
        menu("draft")
        assert cells.inner_text().startswith(str(len(example["tiles"])) + "/")
        assert page.locator(".ed-heading strong").inner_text() == "Werkstatt-Abnahme"
        assert not errors, errors
        print(f"OK {width}×{height}, touch={touch}: placement, rotation, level, undo/redo, "
              "favorites, import, saved thumbnail, export, test drive, editor return, draft restore")
    except Exception:
        print("Client:", page.locator("body").inner_text()[-2500:], "Browser errors:", errors, flush=True)
        raise
    finally:
        context.close()

def touch_controls(browser, url):
    context = browser.new_context(locale='de-DE', viewport={"width": 1194, "height": 834}, has_touch=True,
                                  is_mobile=True, device_scale_factor=1)
    returning_driver(context)
    page = context.new_page()
    try:
        context.add_init_script("""if (!localStorage.getItem('buildrace.settings')) {
            localStorage.setItem('buildrace.settings', JSON.stringify({ volume: 0.25,
                throttleResponse: 'direct', bindings: { handbrake: 'KeyH' } }));
        }""")
        page.goto(url)
        page.locator('[data-act=settings]').tap()
        saved = page.evaluate("JSON.parse(localStorage.getItem('buildrace.settings'))")
        assert saved == {"volume": 0.25, "bindings": {"handbrake": "KeyH"}}, saved
        assert page.locator('[data-pref=throttleResponse]').count() == 0
        page.locator('[data-pref=quality]').select_option("low")
        page.locator('[data-pref=reducedMotion]').tap()
        page.locator('[data-act=saveprefs]').tap()
        page.locator('[data-act=mode-editor]').tap()
        page.locator('[data-act=empty]').tap()
        page.get_by_role("button", name="Losbauen").tap()
        page.locator('[data-tool=fullscreen]').tap()
        wait_until(page, "!!document.fullscreenElement || document.body.classList.contains('focus-view')")
        page.locator('[data-tool=fullscreen]').tap()
        wait_until(page, "!document.fullscreenElement && !document.body.classList.contains('focus-view')")
        # Two real CDP touch contacts in build mode must never place a tile.
        cdp = context.new_cdp_session(page)
        for event, points in [
            ("touchStart", [{"x": 600, "y": 430, "id": 1}, {"x": 700, "y": 430, "id": 2}]),
            ("touchMove", [{"x": 585, "y": 420, "id": 1}, {"x": 755, "y": 420, "id": 2}]),
            ("touchEnd", []),
        ]:
            cdp.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": points})
        assert page.locator(".ed-usage").inner_text().startswith("0/")
        cdp.detach()
        page.locator('[data-tool=exit]').tap()
        page.get_by_role("button", name="Einstellungen", exact=True).tap()
        assert page.locator('[data-pref=quality]').input_value() == "low"
        assert page.locator('[data-pref=throttleResponse]').count() == 0
        assert 'throttleResponse' not in page.evaluate("JSON.parse(localStorage.getItem('buildrace.settings'))")
        assert page.locator('[data-pref=reducedMotion]').is_checked()
        page.locator('[data-act=saveprefs]').tap()
        page.get_by_role("button", name="Weiterspielen", exact=True).tap()
        print("OK 1194×834: real touch settings, persistence, editor fullscreen enter/exit, "
              "two-finger camera gesture without placement, in-game settings and pause/resume", flush=True)
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", choices=["all", "editor", "touch-controls"], default="all")
    choice = parser.parse_args().profile
    server = None
    if URL == "auto":
        class Static(SimpleHTTPRequestHandler):
            def log_message(self, fmt, *args):
                pass
        root = Path(__file__).resolve().parents[2] / "dist"
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Static, directory=str(root)))
        Thread(target=server.serve_forever, daemon=True).start()
        URL = f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH") or None,
            headless=True,
            args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                  "--disable-dev-shm-usage"],
        )
        print("Chromium", browser.version)
        try:
            if choice in ["all", "editor"]:
                run(browser, True)
                run(browser, False)
            if choice in ["all", "touch-controls"]:
                touch_controls(browser, URL)
        finally:
            browser.close()
            if server:
                server.shutdown()
