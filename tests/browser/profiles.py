"""Choose a private start or set up a returning driver for browser tests."""


def returning_driver(page_or_context):
    page_or_context.add_init_script("""if (!localStorage.getItem('buildrace.profile')) {
        localStorage.setItem('buildrace.profile', JSON.stringify({name: 'Testfahrer'}));
        localStorage.setItem('buildrace.publication.v1', 'true');
        for (const purpose of ['hints', 'sync', 'autoShare'])
            localStorage.setItem('buildrace.allow.v1.' + purpose, '0');
    }""")


def start_private(game):
    # The embedded dialog can shift as fonts and the intro finish loading.
    popup = game.locator('.storage-popup')
    reject = popup.locator('[data-reject]')
    reject.wait_for()
    reject.press('Enter')
    reject.wait_for(state='detached')
    if popup.count():  # Offline games and returning players may skip sharing.
        popup.locator('[data-share=false]').press('Enter')
    popup.wait_for(state='detached')
