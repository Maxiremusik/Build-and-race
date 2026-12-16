"""Regression for capability changes, saved Quest options and declined course entry.

Run against the client with BR_URL, using Python Playwright and Chromium.
This exercises a simulated permission failure. Stereo coverage lives in quest_vr.py.
"""
import os
import shutil

from playwright.sync_api import sync_playwright
from profiles import returning_driver


def verify():
    url = os.environ.get("BR_URL", "http://localhost:3000")
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv("CHROME_BIN") or shutil.which("chromium"),
                                      args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        try:
            page = browser.new_page(locale="de-DE", viewport={"width": 1180, "height": 800})
            returning_driver(page)
            page.add_init_script("""(() => {
                const probe = new EventTarget();
                window.xrProbe = probe;
                probe.available = false;
                probe.isSessionSupported = async mode => mode === 'immersive-vr' && probe.available;
                probe.requestSession = async () => {
                    if (!navigator.userActivation.isActive) throw Error('lost gesture');
                    throw new DOMException('simulated rejection', 'NotAllowedError');
                };
                Object.defineProperty(navigator, 'xr', {value:probe});
            })();""")
            page.goto(url)
            hub_button = page.locator("main [data-act=vr-drive]")
            assert hub_button.is_hidden()
            page.evaluate("xrProbe.available = true; xrProbe.dispatchEvent(new Event('devicechange'))")
            hub_button.wait_for(state="visible")
            page.locator("[data-act=settings]").click()
            assert page.locator(".vr-prefs").evaluate("el => el.open")
            page.locator("[data-pref=xrQuality]").select_option("performance")
            page.locator("[data-pref=xrComfort]").uncheck()
            page.locator("[data-pref=xrHaptics]").uncheck()
            page.locator("[data-act=saveprefs]").click()
            page.reload()
            page.locator("[data-act=settings]").click()
            page.locator(".vr-prefs summary").click()
            assert page.locator("[data-pref=xrQuality]").input_value() == "performance"
            assert not page.locator("[data-pref=xrComfort]").is_checked()
            assert not page.locator("[data-pref=xrHaptics]").is_checked()
            page.locator("#dialog [data-act=close]").click()
            page.evaluate("xrProbe.available = true; xrProbe.dispatchEvent(new Event('devicechange'))")
            page.locator("[data-track]").first.click()
            entry = page.locator("#dialog [data-act=vr-drive]")
            entry.click()
            page.locator("[data-vr-error]").filter(has_text="abgelehnt").wait_for()
            assert entry.is_enabled() and not page.locator(".br-play").count()
            page.locator("#dialog [data-act=close]").click()
            page.evaluate("xrProbe.available = false; xrProbe.dispatchEvent(new Event('devicechange'))")
            hub_button.wait_for(state="hidden")
            print("PASS Quest capability changes, saved VR presets and a declined request from the course briefing.")
        finally:
            browser.close()


if __name__ == "__main__":
    verify()
