"""Publish, rate, race and select a community track on a disposable production server."""
import json
import os
import shutil
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright
from leaderboard import COURSE, welcome

url = os.environ.get('BR_URL', 'http://127.0.0.1:3000')
name = 'Hafenrunde ' + uuid4().hex[:8]


def driver(browser, nickname):
    context = browser.new_context(locale='de-DE', viewport={'width': 950, 'height': 700})
    context.add_init_script("""localStorage.setItem('buildrace.settings',
        JSON.stringify({quality:'low',volume:0}))""")
    page = context.new_page()
    page.goto(url)
    welcome(page, nickname)
    return page


def act(page, action):
    page.locator(f'[data-act="{action}"]').click()


def tool(page, action):
    page.locator(f'[data-tool="{action}"]').click()


def report(page, button, kind):
    button.click()
    with page.expect_response(lambda r: r.url.endswith('/api/community/reports')) as sent:
        page.locator(f'[data-choice="{kind}"]').click()
    assert sent.value.ok
    request = sent.value.request
    assert 'authorization' not in request.headers
    assert request.post_data_json['kind'] == kind
    assert set(request.post_data_json) <= {'kind', 'trackId', 'room', 'playerId', 'runId'}
    expect(button).to_have_text('Gemeldet')


def run(browser):
    host = driver(browser, 'Nora')
    racer = driver(browser, 'Mira')
    errors = []
    for page in [host, racer]:
        page.on('pageerror', lambda error: errors.append(str(error)))

    act(host, 'mode-editor')
    host.get_by_role('radio', name='Wüsten-Canyon').check()
    act(host, 'empty')
    host.get_by_role('button', name='Losbauen').click()
    tool(host, 'background')
    expect(host.get_by_role('radio', name='Wüsten-Canyon')).to_be_checked()
    host.get_by_role('button', name='Fertig').click()
    tool(host, 'file')
    host.locator('.ed-import').set_input_files({'name': 'hafen.json', 'mimeType': 'application/json',
                                               'buffer': json.dumps({**COURSE, 'name': name}).encode()})
    expect(host.locator('.ed-heading strong')).to_have_text(name)
    expect(host.locator('.ed-gates [data-placed=true]')).to_have_count(3)
    tool(host, 'background')
    host.get_by_role('radio', name='Neonstadt').check()
    host.get_by_role('button', name='Fertig').click()
    tool(host, 'undo')
    tool(host, 'background')
    expect(host.get_by_role('radio', name='Wüsten-Canyon')).to_be_checked()
    host.get_by_role('radio', name='Neonstadt').check()
    host.get_by_role('button', name='Fertig').click()
    tool(host, 'file')
    tool(host, 'save')
    act(racer, 'tracks')
    expect(racer.locator('[data-community-pages]')).not_to_contain_text('werden geladen')
    expect(racer.locator('[data-community-grid]')).not_to_contain_text(name)
    tool(host, 'file')
    with host.expect_response(lambda r: r.url.endswith('/api/community/tracks') and r.request.method == 'POST') as result:
        tool(host, 'publish')
        host.locator('[data-choice=allow]').click()
    assert result.value.ok, result.value.text()
    choice = 'community-' + str(result.value.json()['id'])
    host.reload()

    # Publish a second course from the local library and compare their order after voting.
    other = 'Küstenrunde ' + name.split()[-1]
    act(host, 'tracks')
    host.locator('#file').set_input_files({'name': 'kueste.json', 'mimeType': 'application/json',
        'buffer': json.dumps({**COURSE, 'name': other, 'theme': 'coast'}).encode()})
    host.locator('.track-card').filter(has_text=other).click()
    act(host, 'publish')
    expect(host.locator('.community-rating')).to_contain_text('Nora')
    act(host, 'close')
    act(racer, 'tracks')
    grid = racer.locator('[data-community-grid] .track-info b')
    racer.locator('[data-community-grid]').get_by_text(other, exact=True).wait_for()
    assert grid.all_text_contents().index(other) < grid.all_text_contents().index(name)
    racer.locator('[data-community-grid] button').filter(has_text=name).click()
    expect(racer.locator('.course-facts')).to_contain_text('Neonstadt')
    expect(racer.locator('.course-preview')).to_be_visible()
    expect(racer.locator('.community-rating')).to_contain_text('Nora')
    for kind in ['title', 'layout', 'driver']:
        report(racer, racer.locator('.community-rating [data-report]'), kind)
    for vote in ['like', 'dislike', 'like']:
        act(racer, vote)
        expect(racer.locator(f'[data-act={vote}]')).to_have_attribute('aria-pressed', 'true')
    expect(racer.locator('[data-act=dislike]')).to_have_text('0')
    expect(racer.locator('[data-community-grid] button').filter(has_text=name).locator('.card-votes')).to_have_attribute(
        'aria-label', '1 Like, 0 Dislikes')
    assert grid.all_text_contents().index(name) < grid.all_text_contents().index(other)
    act(racer, 'course-ranking')
    expect(racer.locator('#ranking-course')).to_have_value(choice)
    act(racer, 'board-drive')
    racer.set_viewport_size({'width': 540, 'height': 390})
    expect(racer.locator('.br-gauge')).to_be_visible(timeout=60000)
    with racer.expect_response(lambda r: r.url.endswith('/api/leaderboard') and r.request.method == 'POST',
                               timeout=90000) as finish:
        racer.keyboard.down('w')
        racer.locator('.br-share-run').click(timeout=85000)
        racer.locator('[data-choice=allow]').click()
    racer.keyboard.up('w')
    assert finish.value.ok, finish.value.text()
    assert finish.value.json()['personal']['name'] == 'Mira'
    racer.reload()
    racer.set_viewport_size({'width': 950, 'height': 700})

    act(host, 'rankings')
    host.locator('#ranking-course').select_option(choice)
    expect(host.get_by_role('heading', level=1, name=name, exact=True)).to_be_visible()
    expect(host.locator('.rank-table')).to_contain_text('Mira')
    report(host, host.locator('.rank-table tr').filter(has_text='Mira').locator('[data-report]'), 'driver')

    act(host, 'home')
    act(host, 'mode-online')
    host.locator('#room-visibility').select_option('public')
    act(host, 'create')
    expect(host.locator('h1')).to_have_text('Öffentliche Lobby')
    code = host.locator('.room-code').inner_text()
    act(racer, 'mode-online')
    racer.locator(f'[data-room="{code}"]').click()
    expect(racer.locator('.room-code')).to_have_text(code)
    racer.locator('[data-suggest]').select_option(choice)
    act(host, 'choose-' + choice)
    expect(racer.locator('.lobby-course b')).to_have_text(name)
    expect(racer.locator('[data-course] option:checked')).to_contain_text('Community')
    report(racer, racer.locator('.lobby-course [data-report]'), 'layout')
    report(racer, racer.get_by_role('button', name='Melden · Nora', exact=True), 'driver')
    act(host, 'startmatch')
    for page in [host, racer]:
        expect(page.locator('.br-gauge')).to_be_visible(timeout=60000)
        expect(page.locator('.br-route strong')).to_have_text(name)
    assert not errors, errors
    print('PASS: private draft, background/undo, publication, cross-profile votes, ranked finish, reports, public lobby wish and shared race')


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
                  '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        try:
            run(browser)
        finally:
            browser.close()
