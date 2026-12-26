"""Run against the production server. BR_URL defaults to http://localhost:3000."""
import os
import shutil
from playwright.sync_api import sync_playwright
from ui_wait import wait_until
from profiles import returning_driver

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv('CHROME_BIN',shutil.which('chromium')),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    try:
        context=browser.new_context(locale='de-DE', viewport={'width':1194,'height':834})
        returning_driver(context)
        p=context.new_page()
        missing=[]
        p.on('console',lambda m: missing.append(m.text) if 'Kept the placeholder' in m.text else None)
        p.goto(os.getenv('BR_URL','http://localhost:3000'))
        p.get_by_text('Lokal spielbereit',exact=True).wait_for()
        context.set_offline(True)
        p.locator('[data-act=mode-single]').click()
        p.locator('[data-act=solo-go]').click()
        p.locator('.br-gauge').wait_for()
        assert p.locator('.ed-catalog').count()==0
        # The course and the car that the hub offers are complete without network.
        p.locator('.boot').wait_for(state='detached')
        assert not missing, missing
        p.get_by_role('button',name='Menü',exact=True).click()
        p.get_by_role('button',name='Zum Hauptmenü',exact=True).click()
        p.locator('[data-act=mode-time]').click()
        p.locator('[data-track]').first.click()
        p.locator('.br-gauge').wait_for()
        p.keyboard.down('ArrowUp')
        wait_until(p, "Number(document.querySelector('.br-gauge strong').textContent)>0")
        p.keyboard.up('ArrowUp')
        print('PASS: direct solo race and time trial drive after network disabled')
        context.close()
        context=browser.new_context(locale='de-DE')
        context.add_init_script("""const original=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:original.call(this,kind,...args)}""")
        returning_driver(context)
        p=context.new_page()
        p.goto(os.getenv('BR_URL','http://localhost:3000'))
        p.locator('[data-act=mode-single]').click()
        p.locator('[data-act=solo-go]').click()
        p.get_by_text('Spiel konnte nicht starten',exact=True).wait_for()
        assert 'WebGL 2' in p.locator('#dialog').inner_text()
        print('PASS: missing WebGL 2 produces actionable message')
    finally:
        browser.close()
