"""Check the complete local-file to private-lobby path on a production server."""
import json
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright
from ui_wait import wait_until
from profiles import returning_driver

url = os.getenv("BR_URL", "http://localhost:3000")
root = Path(__file__).resolve().parents[2]
with sync_playwright() as api:
    browser = api.chromium.launch(
        executable_path=os.getenv("CHROME_BIN") or shutil.which("chromium"),
        args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
    )
    try:
        host = browser.new_page(locale='de-DE', viewport={"width": 1250, "height": 860})
        guest = browser.new_page(locale='de-DE', viewport={"width": 1000, "height": 720})
        returning_driver(host)
        host.goto(url)
        host.evaluate("document.fonts.ready")
        if os.getenv("BR_HUB_SCREENSHOT"):
            host.screenshot(path=os.environ["BR_HUB_SCREENSHOT"])
        host.locator('[data-act=tracks]').click()
        sample = json.loads((root / "examples" / "caldera-rift.json").read_text())
        sample["name"] = "Mein privater Hafen"
        host.locator("#file").set_input_files({
            "name": "hafen.json", "mimeType": "application/json",
            "buffer": json.dumps(sample).encode(),
        })
        host.locator(".track-card").filter(has_text=sample["name"]).click()
        host.locator('[data-act=host-here]').click()
        host.locator('[data-act=create]').click()
        code = host.locator('.room-code').inner_text()
        guest.goto(url+"?room="+code)
        guest.locator('#welcome-name').fill('Mitfahrer')
        guest.locator('#welcome-profile button[type=submit]').click()
        assert guest.locator('#netname').input_value() == 'Mitfahrer'
        guest.locator('[data-act=join]').click()
        guest.locator('[data-decision=allow]').click()
        wait_until(guest, "document.querySelector('[data-course]')?.selectedOptions[0]?.textContent.includes('Mein privater Hafen')")
        host.locator('[data-act=startmatch]').click()
        for tab in [host,guest]:
            tab.locator('.br-gauge').wait_for(timeout=90000)
            tab.get_by_text(sample["name"],exact=True).first.wait_for(state="attached")
            wait_until(tab, "document.querySelector('.br-stage')?.textContent==='Rennen'",timeout=90000)
            assert not tab.locator('[data-tool=build]').count()
        print("PASS: local import → custom briefing → room creation → guest joins → same custom race")
    finally:
        browser.close()
