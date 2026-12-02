"""Production UI smoke. Install Python playwright and Chromium. Set BR_URL to a running release."""
import os
import shutil
from playwright.sync_api import sync_playwright
from profiles import returning_driver

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv('CHROME_BIN',shutil.which('chromium')),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    url=os.getenv('BR_URL','http://localhost:3000')
    errors=[]
    def page(width,height,touch=False):
        context=browser.new_context(viewport={'width':width,'height':height},has_touch=touch)
        tab=context.new_page()
        tab.on('pageerror',lambda error: errors.append(str(error)))
        returning_driver(tab)
        tab.goto(url)
        return tab
    try:
        host,guest=page(1440,960),page(1194,834,True)
        host.locator('[data-act=start]').click()
        host.locator('#netname').fill('Sprint')
        host.locator('[data-act=create]').click()
        code=host.locator('.room-code').inner_text()
        guest.locator('[data-act=mode-online]').tap()
        guest.locator('#netname').fill('Rallye')
        guest.locator('#code').fill(code)
        guest.locator('[data-act=join]').tap()
        guest.locator('[data-act=profile]').tap()
        guest.locator('#pname').fill('Jade')
        guest.locator('#pmodel').select_option('buggy')
        guest.locator('[data-act=save]').tap()
        host.get_by_text('Jade',exact=True).wait_for()
        guest.locator('[data-act=ready]').tap()
        host.locator('.person').filter(has_text='Jade').get_by_text('✓ Bereit',exact=False).wait_for()
        host.locator('[data-rule=format]').select_option('best3')
        host.locator('[data-course]').select_option('midnight-express')
        host.locator('[data-act=apply]').click()
        guest.wait_for_function("document.querySelector('[data-rule=format]').value==='best3' && document.querySelector('[data-course]').value==='midnight-express'")
        host.locator('[data-act=startmatch]').click()
        for tab in [host,guest]:
            tab.locator('.br-gauge').wait_for(timeout=90000)
            tab.get_by_text('Midnight Express',exact=True).first.wait_for(state='attached')
            tab.wait_for_function("document.querySelector('.br-stage')?.textContent==='Rennen'",timeout=90000)
            assert tab.locator('.ed-catalog').count()==0
        assert not errors,errors
        print('PASS: lobby, profile, shared format/map, direct race on Midnight Express')
    finally:
        browser.close()
