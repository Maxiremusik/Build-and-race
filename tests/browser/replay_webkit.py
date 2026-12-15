"""Compare WebKit racing inputs on the catalog courses with the production Node time verifier.

Requires Python Playwright and its Linux WebKit browser. Run from any directory.
An isolated loopback server and temporary SQLite database are removed on exit.
"""
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[2]


def local_module(route):
    path = urlparse(route.request.url).path.removeprefix('/__simulation/')
    if path == 'index.html':
        route.fulfill(content_type='text/html', body='<!doctype html><title>WebKit racing replay</title>')
        return
    allowed = path.startswith('shared/') or path in {
        'tests/support/course-driver.js', 'client/run-recording.js', 'client/leaderboard.js',
        'client/sector-times.js', 'client/guest-api.js', 'client/publication.js',
        'client/driver.js', 'client/local-saves.js', 'client/backend.js',
    }
    if not allowed or '..' in path.split('/') or not path.endswith('.js'):
        route.abort()
        return
    route.fulfill(content_type='text/javascript', body=(ROOT / path).read_bytes())


def verify():
    with tempfile.TemporaryDirectory(prefix='br-webkit-replay-') as tmp:
        launcher = Path(tmp) / 'test-server.mjs'
        launcher.write_text('''
import { createRaceServer } from %r;
const server = createRaceServer({ dataDir: process.argv[2] });
const address = await server.listen(0, '127.0.0.1');
console.log(address.port);
''' % (ROOT / 'server/index.js').as_uri())
        with subprocess.Popen(['node', launcher, tmp], stdout=subprocess.PIPE, text=True) as server:
            try:
                port = int(server.stdout.readline())
                with sync_playwright() as api:
                    browser = api.webkit.launch()
                    page = browser.new_page()
                    page.route('**/__simulation/**', local_module)
                    page.goto(f'http://127.0.0.1:{port}/__simulation/index.html')
                    results = page.evaluate("""async () => {
                      const { COURSES, getCourse, getCourseLine } = await import('./shared/courses.js');
                      const { createWorld, spawnCar, stepCar, STEP } = await import('./shared/physics.js');
                      const { newRecording, recordControls } = await import('./client/run-recording.js');
                      const { choosePublication, recordingOwner } = await import('./client/publication.js');
                      choosePublication(true);
                      const { submitRun } = await import('./client/leaderboard.js');
                      const { makeCourseDriver } = await import('./tests/support/course-driver.js');
                      const rows = [];
                      for (const {id} of COURSES) {
                        const track = getCourse(id), world = createWorld(track), car = spawnCar(world);
                        const drive = makeCourseDriver(getCourseLine(id)), recording = newRecording();
                        for (let tick = 1; tick <= 14400 && !car.finished; ++tick)
                          stepCar(world, car, recordControls(recording, drive(car)), tick);
                        if (!car.finished) throw Error('WebKit-Fahrt ohne Ziel: ' + id);
                        const expected = Math.round(car.finishTick * STEP * 1000);
                        const board = await submitRun(track, 'WebKit', recording.inputs, undefined, { marker: recordingOwner() });
                        rows.push({ id, expected, actual: Math.round(board.personal.time * 1000) });
                      }
                      return rows;
                    }""")
                    for row in results:
                        assert row['expected'] == row['actual'], row
                    print('Linux WebKit', browser.version, results, flush=True)
                    browser.close()
            finally:
                server.terminate()


if __name__ == '__main__':
    verify()
