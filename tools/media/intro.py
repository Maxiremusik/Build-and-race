"""Records the intro and its stills with the renderer of the game.

Needs a running Vite server (npm run dev), Playwright with Chromium and ffmpeg.
The soundtrack of the existing video is kept.

  python3 tools/media/intro.py FRAMES            draws all frames, then writes client/media
  python3 tools/media/intro.py FRAMES neon 0 20  draws single frames of one scene only
"""
import base64
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import sync_playwright

SCENES = ['neon', 'editor', 'jump', 'grid']
ROOT = Path(__file__).resolve().parents[2]
MEDIA = ROOT / 'client/media'
BASE = os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/')


def draw(folder, scene, wanted):
    """Existing frames stay, so an interrupted recording continues."""
    start = SCENES.index(scene) * 60
    todo = [i for i in wanted if not (folder / f'{start + i:04}.jpg').exists()]
    if not todo:
        return
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
                                     args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
        page = browser.new_page(viewport=dict(width=1024, height=576))
        page.set_default_timeout(300000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/__intro.html', lambda route: route.fulfill(content_type='text/html',
            body='<body style="margin:0"><main style="position:fixed;inset:0"></main>'))
        page.goto(BASE + '/__intro.html')
        page.add_script_tag(path=ROOT / 'tools/media/intro.js')
        page.evaluate('name => open_(name)', scene)
        for i in todo:
            data = page.evaluate('i => take(i)', i)
            (folder / f'{start + i:04}.jpg').write_bytes(base64.b64decode(data.split(',')[1]))
        assert not errors, errors
        browser.close()
    print(scene, len(todo), flush=True)


def main():
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 2:
        return draw(folder, sys.argv[2], [int(i) for i in sys.argv[3:]] or range(60))
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda scene: draw(folder, scene, range(60)), SCENES))
    old, new = MEDIA / 'first-lap.mp4', folder / 'first-lap.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-i', folder / '%04d.jpg', '-i', old,
        '-map', '0:v', '-map', '1:a', '-c:a', 'copy', '-c:v', 'libx264', '-preset', 'veryslow', '-profile:v', 'high',
        '-pix_fmt', 'yuv420p', '-b:v', '1700k', '-maxrate', '3400k', '-bufsize', '3400k', '-g', '30',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709',
        '-t', '8', '-movflags', '+faststart', new], check=True)
    shutil.copyfile(new, old)
    for frame, name in ((110, 'track-editor'), (239, 'palm-grid')):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', folder / f'{frame:04}.jpg', '-vf', 'scale=1280:720:flags=lanczos',
            '-quality', '84', MEDIA / f'{name}.webp'], check=True)


if __name__ == '__main__':
    main()
