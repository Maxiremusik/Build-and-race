"""Check the first visit, keyboard controls and responsive menus against BR_URL."""
import os
import shutil

from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('BR_URL', 'http://127.0.0.1:3000')
SIZES = [(320, 568), (390, 844), (667, 330), (768, 1024), (1024, 768), (1440, 900)]


def check_widths(page, view):
    page.evaluate('document.fonts.ready')
    for width, height in SIZES:
        page.set_viewport_size({'width': width, 'height': height})
        problems = page.evaluate("""() => {
            const root = document.querySelector('#dialog[open]') || document.documentElement;
            const errors = [];
            if (root.scrollWidth > root.clientWidth + 1) errors.push('horizontal scroll');
            const submit = root.querySelector('#welcome-profile button');
            if (submit && submit.getBoundingClientRect().bottom > innerHeight)
                errors.push('start button below viewport');
            const controls = [...root.querySelectorAll('button, h1, h2, .mode-title, .hero-stats')]
                .filter(el => el.getClientRects().length);
            for (const el of controls) {
                const box = el.getBoundingClientRect();
                if (box.left < -1 || box.right > innerWidth + 1)
                    errors.push('clipped ' + (el.dataset.act || el.textContent));
            }
            const buttons = controls.filter(el => el.closest('.mast, .hero'));
            buttons.forEach((el, i) => {
                const a = el.getBoundingClientRect();
                for (const other of buttons.slice(i + 1)) {
                    const b = other.getBoundingClientRect();
                    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
                        errors.push('overlap ' + el.textContent + ' / ' + other.textContent);
                }
            });
            const rows = new Map();
            for (const card of root.querySelectorAll('.mode-card')) {
                const top = card.getBoundingClientRect().top;
                const title = card.querySelector('.mode-title').getBoundingClientRect().top;
                if (rows.has(top) && rows.get(top) !== title) errors.push('misaligned mode titles');
                rows.set(top, title);
            }
            return errors;
        }""")
        assert not problems, (view, width, height, problems)


def run(browser):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    name = page.locator('#welcome-name')
    expect(name).to_be_visible()
    check_widths(page, 'welcome')
    name.fill('   ')
    name.press('Enter')
    expect(name).to_be_visible()
    name.fill('W' * 24)
    name.press('Enter')
    expect(page.locator('.avatar')).to_contain_text('W' * 24)
    check_widths(page, 'hub')
    next_course = page.locator('[data-act=next]')
    next_course.focus()
    for _ in range(5):
        page.keyboard.press('Enter')
        expect(next_course).to_be_focused()
    expect(page.locator('.hero h2')).to_have_text('MIDNIGHT EXPRESS')
    check_widths(page, 'long course name')

    for action in ['mode-single', 'mode-online', 'mode-editor', 'settings', 'profile']:
        page.locator(f'[data-act={action}]').tap()
        expect(page.locator('#dialog')).to_be_visible()
        if action == 'settings':
            volume = page.locator('[data-pref=volume]')
            volume.press('End')
            expect(volume.locator('..').locator('[data-percent]')).to_have_text('100 %')
        if action == 'mode-online':
            page.locator('[data-act=join]').tap()
            expect(page.locator('#code')).to_be_focused()
            expect(page.locator('#netmsg')).to_contain_text('Raumcode')
        check_widths(page, action)
        page.keyboard.press('Escape')

    page.locator('[data-act=library]').tap()
    expect(page.locator('[data-act=tracks]')).to_have_attribute('aria-current', 'page')
    check_widths(page, 'library')
    page.locator('[data-series-grid] [data-track]').first.tap()
    expect(page.locator('#dialog')).to_have_accessible_name('Skyport Rush')
    check_widths(page, 'briefing')
    page.locator('[data-act=course-ranking]').tap()
    expect(page.locator('#board-results')).to_have_attribute('aria-busy', 'false')
    check_widths(page, 'leaderboard')
    assert not errors, errors
    print('PASS: first visit, keyboard course selection and responsive Race Hub menus')


if __name__ == '__main__':
    with sync_playwright() as api:
        chromium = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'))
        try:
            run(chromium)
        finally:
            chromium.close()
