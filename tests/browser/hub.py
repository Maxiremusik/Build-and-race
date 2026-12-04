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
        guest.locator('[data-act=garage]').tap()
        guest.locator('[data-act=cockpit]').tap()
        for model in ['rally','buggy','muscle','kart','sport']:
            button = guest.locator(f'[data-act=car-{model}]')
            button.tap()
            assert button.get_attribute('aria-pressed') == 'true', model
            assert guest.locator('[data-act=cockpit]').get_attribute('aria-pressed') == 'true'
        guest.locator('[data-act=car-kart]').tap()
        guest.locator('[data-act=cockpit]').tap()
        assert guest.locator('[data-act=cockpit]').get_attribute('aria-pressed') == 'false'
        guest.reload()
        host.evaluate("localStorage.setItem('buildrace.race-series-2', JSON.stringify({mapId:'palm-sprint'}))")
        host.reload()
        assert host.locator('.hero-loc b').inner_text() == '01 / 01'
        assert host.locator('.track-card').count() == 1
        card = host.locator('.track-card').filter(has_text='Caldera Rift')
        assert 'Extrem schwierig' in card.inner_text() and 'neu' in card.inner_text().lower()
        card.click()
        assert host.locator('.stage-briefing li').count() == 4
        with host.expect_response(lambda r: r.url.endswith('/api/leaderboard/query')) as board:
            host.locator('[data-act=course-ranking]').click()
        assert board.value.ok
        assert host.locator('#ranking-course option').all_text_contents() == ['Caldera Rift']
        host.locator('[data-act=home]').first.click()
        host.locator('[data-act=mode-online]').click()
        host.locator('#netname').fill('Sprint')
        host.locator('[data-act=create]').click()
        code=host.locator('.room-code').inner_text()
        guest.locator('[data-act=mode-online]').tap()
        guest.locator('#netname').fill('Rallye')
        guest.locator('#code').fill(code)
        guest.locator('[data-act=join]').tap()
        guest.locator('[data-act=profile]').tap()
        assert guest.locator('#pmodel').input_value() == 'kart'
        guest.locator('#pname').fill('Jade')
        guest.locator('#pmodel').select_option('buggy')
        guest.locator('[data-act=save]').tap()
        host.get_by_text('Jade',exact=True).wait_for()
        guest.locator('[data-act=ready]').tap()
        host.locator('.person').filter(has_text='Jade').get_by_text('✓ Bereit',exact=False).wait_for()
        host.locator('[data-rule=format]').select_option('best3')
        host.locator('[data-course]').select_option('caldera-rift')
        host.locator('[data-act=apply]').click()
        guest.wait_for_function("document.querySelector('[data-rule=format]').value==='best3' && document.querySelector('[data-course]').value==='caldera-rift'")
        host.locator('[data-act=startmatch]').click()
        for tab in [host,guest]:
            tab.locator('.br-gauge').wait_for(timeout=90000)
            tab.get_by_text('Caldera Rift',exact=True).first.wait_for(state='attached')
            tab.wait_for_function("document.querySelector('.br-stage')?.textContent==='Rennen'",timeout=90000)
            assert tab.locator('.ed-catalog').count()==0
        assert not errors,errors
        print('PASS: lobby, profile, shared format/map, direct race on Caldera Rift')
    finally:
        browser.close()
