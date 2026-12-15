"""No test uses the production SDK or ad network."""
SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'


def mock_sdk(page):
    page.route(SDK_URL, lambda route: route.fulfill(content_type='text/javascript', body="""
    (() => {
      const events = window.sdkEvents = [];
      const settings = new Set(), users = new Set();
      window.hostSettings = value => settings.forEach(fn => fn(value));
      window.hostUser = value => users.forEach(fn => fn(value));
      window.CrazyGames = {SDK: {
        async init() { events.push('init'); },
        game: {
          settings: {muteAudio: false},
          addSettingsChangeListener: fn => settings.add(fn),
          removeSettingsChangeListener: fn => settings.delete(fn),
          loadingStart: () => events.push('loadingStart'),
          loadingStop: () => events.push('loadingStop'),
          gameplayStart: () => events.push('start'),
          gameplayStop: () => events.push('stop')
        },
        user: {
          systemInfo: {device: {type: 'tablet'}, locale: window.testLocale || navigator.language},
          getUser: async () => null,
          addAuthListener: fn => users.add(fn),
          removeAuthListener: fn => users.delete(fn)
        },
        ad: {requestAd: () => events.push('ad')}
      }};
    })();
    """))
