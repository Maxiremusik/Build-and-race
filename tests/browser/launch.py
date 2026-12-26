"""Gas held before the start must launch exactly like gas held through a restart.
Drives the shipped build in solo, time trial and online. Requires Chromium and Playwright.
"""
import os
import shutil

from playwright.sync_api import expect, sync_playwright

from community import act
from multiplayer_solo import allow_publication, import_track, visit
from storage_access import server
from ui_wait import wait_until

MOVING = "Number(document.querySelector('.br-gauge strong')?.textContent) > 25"
# The latest attempt on the server has lasted longer than a second.
DRIVEN = "Math.max(...Object.keys(Object.values(window.driven).at(-1) || [0])) > 60"
# Keep the own car of every race snapshot: distance driven per tick of the attempt.
# The positions of x, z and runStartTick follow packCar in shared/wire.js.
# A software renderer can block the page for longer than the half second after
# which the server drops a silent driver's pedals, so this race draws nothing.
PROBE = """() => {
  for (const call of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'])
    WebGL2RenderingContext.prototype[call] = () => {};
  window.driven = {};
  window.WebSocket = class extends WebSocket {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', event => {
        const message = JSON.parse(event.data);
        // The silent peer joins from the same page later on.
        if (message.type === 'joined') window.driver ??= message.id;
        if (message.type !== 'frame' || message.phase !== 'race') return;
        const { 0: x, 2: z, 29: start } = message.cars[driver];
        window.grid ??= [x, z];
        (driven[start] ??= {})[message.tick - start] = Math.hypot(x - grid[0], z - grid[1]) / 1000;
      });
    }
  };
}"""


def restart_twice(page, condition):
    wait_until(page, condition, timeout=60000)
    page.keyboard.press('r')
    page.keyboard.press('r')


def finish_time(page, game):
    game.locator('.br-result-dialog').wait_for(timeout=90000)
    page.keyboard.up('w')
    return game.locator('.br-finish-time').inner_text()


def local(browser):
    with server('solo') as (origin, _):
        page, game, _, _, errors = visit(browser, origin)
        import_track(game)
        act(game, 'drive')
        page.set_viewport_size({'width': 560, 'height': 380})

        def compare(mode, waiting):
            times = []
            for restart in (False, True):
                game.locator(waiting).wait_for(timeout=60000)
                page.keyboard.down('w')
                if restart:
                    restart_twice(page, MOVING)
                times.append(finish_time(page, game))
                if not restart:
                    game.get_by_role('button', name='Schlag deinen Ghost').click()
            print(mode, 'held before the start', times[0], '/ after two resets', times[1], flush=True)
            return times

        solo = compare('solo', '.br-countdown')
        game.get_by_role('button', name='Hauptmenü', exact=True).click()
        page.set_viewport_size({'width': 860, 'height': 570})
        act(game, 'mode-time')
        game.locator('.track-card').filter(has_text='Kuppen-Testgerade').click()
        page.set_viewport_size({'width': 560, 'height': 380})
        # The time trial has no countdown. Hold the gas while the world still loads.
        trial = compare('time trial', '.br-dash')
        assert not errors, errors
        page.close()
        return solo + trial


def online(browser):
    with server() as (origin, _):
        page, game, _, _, errors = visit(browser, origin)
        game.evaluate(PROBE)
        import_track(game)
        act(game, 'host-here')
        act(game, 'create')
        allow_publication(game)
        game.locator('.room-code').wait_for()
        rules = game.evaluate('window.serverRules')
        game.evaluate("""async ruleset => {
          window.peer = new WebSocket('ws://' + location.host + '/ws');
          await new Promise(resolve => peer.onopen = resolve);
          peer.send(JSON.stringify({type:'join', ruleset, publication:1, name:'Gast',
            code: document.querySelector('.room-code').textContent}));
        }""", rules)
        expect(game.locator('.person')).to_have_count(2)
        act(game, 'startmatch')
        page.set_viewport_size({'width': 420, 'height': 300})
        game.locator('.br-countdown').wait_for(timeout=60000)
        page.keyboard.down('w')
        restart_twice(page, DRIVEN)
        wait_until(page, 'Object.keys(driven).length > 2 && ' + DRIVEN)
        page.keyboard.up('w')
        attempts = [{int(k): v for k, v in run.items()} for run in game.evaluate('Object.values(driven)')]
        assert not errors, errors
        page.close()

    def distance(run, tick):
        before, after = max(t for t in run if t <= tick), min(t for t in run if t >= tick)
        share = (tick - before) / (after - before or 1)
        return run[before] + share * (run[after] - run[before])

    held, restarted = (distance(run, 60) for run in (attempts[0], attempts[-1]))
    print(f'online after one second: held before the start {held:.2f} m / after two resets {restarted:.2f} m', flush=True)
    return held, restarted


if __name__ == '__main__':
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        try:
            solo, solo_restart, trial, trial_restart = local(browser)
            held, restarted = online(browser)
        finally:
            browser.close()
    assert solo == solo_restart == trial == trial_restart, (solo, solo_restart, trial, trial_restart)
    assert abs(held - restarted) < .05, (held, restarted)
    print('PASS gas held before the start launches like a restart in solo, time trial and online')
