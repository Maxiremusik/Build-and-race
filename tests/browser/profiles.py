"""Choose a private start or set up a returning driver for browser tests."""


def returning_driver(page_or_context):
    page_or_context.add_init_script("""if (!localStorage.getItem('buildrace.profile')) {
        localStorage.setItem('buildrace.profile', JSON.stringify({name: 'Testfahrer'}));
        localStorage.setItem('buildrace.publication.v1', 'true');
        for (const purpose of ['hints', 'sync', 'autoShare'])
            localStorage.setItem('buildrace.allow.v1.' + purpose, '0');
    }""")


def start_private(game):
    game.locator('.storage-popup [data-reject]').click()
    private = game.locator('.storage-popup [data-share=false]')
    if private.count():  # Offline games and returning players may skip this question.
        private.click()
