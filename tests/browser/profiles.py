"""Profile fixture for browser scenarios that start with a returning driver."""


def returning_driver(page_or_context):
    page_or_context.add_init_script("""if (!localStorage.getItem('buildrace.profile')) {
        localStorage.setItem('buildrace.profile', JSON.stringify({name: 'Testfahrer'}));
        localStorage.setItem('buildrace.publication.v1', 'true');
        for (const purpose of ['hints', 'sync', 'autoShare'])
            localStorage.setItem('buildrace.allow.v1.' + purpose, '0');
    }""")
