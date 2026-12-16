"""Production UI smoke. Install Python playwright and Chromium. Set BR_URL to a running release."""
import os
import shutil
from playwright.sync_api import sync_playwright
from ui_wait import wait_until
from profiles import returning_driver

courses = ['Skyport Rush', 'Caldera Rift', 'Palm Sprint', 'Tidal Viaduct', 'Neon Switchback',
           'Midnight Express', 'Redrock Rally', 'Summit Run']

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv('CHROME_BIN',shutil.which('chromium')),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    url=os.getenv('BR_URL','http://localhost:3000')
    errors=[]
    def page(width,height,touch=False):
        context=browser.new_context(locale='de-DE', viewport={'width':width,'height':height},has_touch=touch)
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
        cards = host.locator('[data-series-grid] .track-card')
        assert host.locator('.hero-loc b').inner_text() == '01 / 08'
        assert cards.locator('.track-info b').all_text_contents() == courses
        assert cards.filter(has_text='Neu ·').locator('.track-info b').all_text_contents() == ['Skyport Rush']
        assert 'Schwer' in cards.first.inner_text()
        host.locator('[data-act=prev]').click()
        assert host.locator('.hero-loc b').inner_text() == '08 / 08'
        host.locator('[data-act=next]').click()
        assert host.locator('.hero-loc b').inner_text() == '01 / 08'
        for index, name in enumerate(courses):
            cards.nth(index).click()
            assert host.locator('.dlg-title').text_content() == name
            assert host.locator('.stage-briefing li').count() == 4
            wait_until(host, "document.querySelector('dialog img.cover')?.naturalWidth > 0")
            path = '/assets/previews/' + name.lower().replace(' ', '-') + '.webp'
            assert host.locator('dialog img.cover').evaluate(
                '(img, path) => new URL(img.src).origin === location.origin && new URL(img.src).pathname === path',
                path)
            assert cards.nth(index).locator('img').evaluate('(img) => img.naturalWidth > 0')
            host.locator('[data-act=close]').click()
        for action in ['library', 'mode-time', 'mode-editor']:
            host.locator(f'[data-act={action}]').first.click()
            if action == 'mode-editor':
                host.locator('[data-act=examples]').click()
            assert cards.locator('.track-info b').all_text_contents() == courses
            host.locator('[data-act=home]').first.click()
        host.evaluate("localStorage.setItem('buildrace.race-series-2', JSON.stringify({mapId:'palm-sprint'}))")
        host.reload()
        assert host.locator('.hero-loc b').inner_text() == '03 / 08'
        assert host.locator('.hero h2').inner_text().split() == ['PALM', 'SPRINT']
        cards.filter(has_text='Palm Sprint').click()
        with host.expect_response(lambda r: '/api/leaderboard?layout=' in r.url) as board:
            host.locator('[data-act=course-ranking]').click()
        assert board.value.ok
        assert host.locator('#ranking-course > option').all_text_contents() == courses
        assert host.locator('#ranking-course option:checked').inner_text() == 'Palm Sprint'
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
        assert [option.split(' · ')[0] for option in host.locator('[data-course] > option').all_text_contents()] == courses
        host.locator('[data-rule=format]').select_option('best3')
        host.locator('[data-course]').select_option('midnight-express')
        host.locator('[data-act=apply]').click()
        wait_until(guest, "document.querySelector('[data-rule=format]').value==='best3' && document.querySelector('[data-course]').value==='midnight-express'")
        host.locator('[data-act=startmatch]').click()
        for tab in [host,guest]:
            tab.locator('.br-gauge').wait_for(timeout=90000)
            tab.get_by_text('Midnight Express',exact=True).first.wait_for(state='attached')
            wait_until(tab, "document.querySelector('.br-stage')?.textContent==='Rennen'",timeout=90000)
            assert tab.locator('.ed-catalog').count()==0
        assert not errors,errors
        print('PASS: eight courses, previews, editor, time trials, rankings and two-player Midnight Express start')
    finally:
        browser.close()
