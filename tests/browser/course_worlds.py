"""Capture repeatable race-camera views or time one lap of WebGL samples against Vite.

BASE_URL can point at a different checkout without the test files added here.
Use --bench with IWER_BUNDLE for the optional Quest 3 stereo fixture.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright

# Distance driven in metres, presentation seconds, weather, optional far camera.
# Reset the boom on every shot. Both revisions use the unmodified saved pose.
VIEWS = {
    'skyport-rush': [(70, 7, 'clear', 1), (610, 25, 'clear', 1), (1420, 71, 'clear', 1), (1840, 90, 'clear', 1),
                     (2440, 116, 'clear', 1), (2870, 139, 'clear', 1)],
    'palm-sprint': [(85, 20, 'clear'), (585, 4, 'clear'), (1040, 12, 'clear'), (1580, 20, 'clear', 1)],
    'tidal-viaduct': [(270, 8, 'clear', 1), (795, 8, 'clear', 1), (1055, 8, 'clear', 1)],
    'neon-switchback': [(62, 5, 'rain'), (250, 5, 'rain')],
    'midnight-express': [(138, 4, 'clear'), (1072, 4, 'clear', 1), (1220, 4, 'clear', 1)],
    'redrock-rally': [(23, 0, 'clear', 1), (587, 0, 'clear'), (1480, 0, 'clear', 1)],
    'summit-run': [(115, 161, 'clear', 1), (629, 161, 'clear', 1), (1927, 161, 'clear')],
    'caldera-rift': [(202, 11, 'clear', 1), (1998, 11, 'clear', 1), (2170, 41, 'clear', 1)],
}
BRIEFINGS = {
    'skyport-rush': 70,
    'palm-sprint': 1580, 'tidal-viaduct': 795, 'neon-switchback': 62, 'midnight-express': 1072,
    'redrock-rally': 23, 'summit-run': 629, 'caldera-rift': 2170,
}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path)
parser.add_argument('courses', nargs='*')
parser.add_argument('--bench', choices=['desktop', 'desktop-high', 'mobile', 'quest'])
parser.add_argument('--frames', type=int, default=48)
parser.add_argument('--compare', type=Path, help='verify matched views and check camera clearance on the new build')
parser.add_argument('--briefings', type=Path, help='also write one named briefing WebP per course')
args = parser.parse_args()
if args.frames < 1 or args.bench and (args.compare or args.briefings):
    parser.error('choose a positive frame count and use --compare/--briefings only when capturing')
if args.bench == 'quest' and not os.getenv('IWER_BUNDLE'):
    parser.error('set IWER_BUNDLE to the path of iwer.min.js or the iwer package')
if any(course not in VIEWS for course in args.courses):
    parser.error('choose courses from ' + ', '.join(VIEWS))
if args.briefings:
    args.briefings.mkdir(parents=True, exist_ok=True)
args.output.mkdir(parents=True, exist_ok=True)
base = os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/')
profile = args.bench
width, height, quality = {
    None: (1280, 720, 'high'),
    'desktop': (640, 360, 'medium'),
    'desktop-high': (640, 360, 'high'),
    'mobile': (800, 360, 'low'),
    'quest': (640, 340, 'auto'),
}[profile]
setup = Path(__file__).with_suffix('.js')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
    for course in args.courses or VIEWS:
        page = browser.new_page(viewport=dict(width=width, height=height),
                                is_mobile=profile == 'mobile', has_touch=profile == 'mobile')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        if profile == 'quest':
            bundle = Path(os.environ['IWER_BUNDLE'])
            if bundle.is_dir():
                bundle = bundle / 'build' / 'iwer.min.js'
            page.add_init_script(script=bundle.read_text() + ';\n' +
                                 Path(__file__).with_name('quest_emulator.js').read_text())
        page.route('**/__worlds.html', lambda route: route.fulfill(content_type='text/html',
            body='<meta name="viewport" content="width=device-width"><body style="margin:0">'
                 '<button>Go</button><main style="position:fixed;inset:0;pointer-events:none"></main>'))
        page.goto(base + '/__worlds.html')
        page.add_script_tag(path=setup)
        info = page.evaluate('options => measureCourse(options)',
                             dict(course=course, quality=quality, profile=profile, frames=args.frames))
        info['browser'] = browser.version
        if profile:
            page.locator('button').click()
            page.wait_for_function('window.result || window.failure', timeout=300000)
            assert not page.evaluate('window.failure'), page.evaluate('window.failure')
            info.update(page.evaluate('window.result'))
        else:
            info['views'] = []
            for spec in VIEWS[course]:
                distance = spec[0]
                view = page.evaluate('args => window.capture(...args)', list(spec))
                encoded = view.pop('data').split(',')[1]
                (args.output / f'{course}-{distance}.webp').write_bytes(base64.b64decode(encoded))
                info['views'].append(view)
            if args.compare:
                before = json.loads((args.compare / f'{course}-views.json').read_text())
                for key in ('width', 'height', 'quality', 'course'):
                    assert before[key] == info[key], (course, key)
                assert len(before['views']) == len(info['views'])
                for a, b in zip(before['views'], info['views']):
                    for key in ('metres', 'time', 'weather', 'tick', 'camera', 'fov'):
                        assert a[key] == b[key], (course, b['metres'], key, a[key], b[key])
                info['cameraChecks'] = page.evaluate('() => window.verifyCameras()')
                assert info['cameraChecks'] > 0
        assert not errors, errors
        if args.briefings:
            shutil.copyfile(args.output / f'{course}-{BRIEFINGS[course]}.webp', args.briefings / f'{course}.webp')
        (args.output / f'{course}-{profile or "views"}.json').write_text(json.dumps(info, indent=2))
        print(course, profile or 'views', json.dumps(info), flush=True)
        page.close()
    browser.close()
