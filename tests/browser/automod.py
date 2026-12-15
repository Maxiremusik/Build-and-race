"""Two independent guests on a disposable local game server, with the real filter."""
import json
import os
import shutil
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from community import act, driver, url
from leaderboard import COURSE


def run(browser):
    owner = driver(browser, 'Pilot A')
    peer = driver(browser, 'Pilot B')
    title = 'IdiOt Sprint ' + uuid4().hex[:6]
    act(owner, 'tracks')
    owner.locator('#file').set_input_files({
        'name': 'track.json', 'mimeType': 'application/json',
        'buffer': json.dumps({**COURSE, 'name': title}).encode(),
    })
    owner.locator('.track-card').filter(has_text=title).click()
    act(owner, 'publish')
    with owner.expect_response(lambda r: r.url.endswith('/api/community/tracks')
                               and r.request.method == 'POST') as published:
        owner.locator('[data-decision=allow]').click()
    assert published.value.ok
    entry = published.value.json()
    assert entry['hidden'] and entry['name'] == title
    expect(owner.locator('dialog[open]')).to_contain_text('Nur für dich sichtbar')
    expect(owner.locator('[data-act=host-here]')).to_have_count(0)
    expect(owner.locator('[data-act=drive]')).to_be_enabled()
    act(owner, 'close')
    owner.reload()
    act(owner, 'tracks')
    card = owner.locator('[data-community-grid] .track-card').filter(has_text=title)
    expect(card).to_contain_text('Nur für dich sichtbar')
    card.click()
    expect(owner.locator('dialog[open]')).to_contain_text('Nur für dich sichtbar')
    expect(owner.locator('[data-rating]')).to_have_count(0)
    with peer.expect_response(lambda r: '/api/community/tracks?' in r.url) as page:
        act(peer, 'tracks')
    assert page.value.ok and title not in page.value.text()
    expect(peer.locator('[data-community-grid]')).not_to_contain_text(title)
    assert peer.request.get(url + '/api/community/tracks/' + str(entry['id'])).status == 404
    print('PASS hidden track accepted, owner-only library and details, private driving available')


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        try:
            run(browser)
        finally:
            browser.close()
