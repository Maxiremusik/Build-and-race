"""Draws the pictures of the documentation that show the running game.

Needs a running Vite server (npm run dev), Playwright with Chromium and Pillow.

  python3 tools/media/scenes.py [rain sun day crest grid] [--to FOLDER]
"""
import base64
import io
import os
import shutil
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/')
TITLES = ['Palm Sprint', 'Tidal Viaduct', 'Neon Switchback', 'Midnight Express', 'Redrock Rally', 'Summit Run', 'Skyport Rush', 'Caldera Rift']


def font(size):
    for name in ('DejaVuSans-Bold.ttf', 'Arial Bold.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default(size)


def decode(data):
    return Image.open(io.BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGB')


def main():
    words = sys.argv[1:]
    folder = ROOT / 'docs'
    if '--to' in words:
        at = words.index('--to')
        folder = Path(words[at + 1])
        del words[at:at + 2]
    wanted = words or ['rain', 'sun', 'day', 'crest', 'grid']
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
                                     args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])

        def page(width, height):
            tab = browser.new_page(viewport=dict(width=width, height=height))
            tab.set_default_timeout(300000)
            tab.on('pageerror', lambda e: sys.exit(str(e)))
            tab.route('**/__scenes.html', lambda route: route.fulfill(content_type='text/html',
                body='<body style="margin:0"><main style="position:fixed;inset:0"></main>'))
            tab.goto(BASE + '/__scenes.html')
            tab.add_script_tag(path=ROOT / 'tests/browser/course_worlds.js')
            tab.add_script_tag(path=ROOT / 'tools/media/scenes.js')
            return tab

        def race(size, **options):
            tab = page(*size)
            image = decode(tab.evaluate('options => race(options)', options)).resize(size, Image.LANCZOS)
            tab.close()
            return image

        if 'rain' in wanted:
            race((1440, 810), course='neon-switchback', metres=62, time=20, weather='rain',
                 orbit=dict(angle=.42, elevation=.24, radius=6.4)).save(folder / 'Neon-Switchback-Regen.webp', quality=84, method=6)
        if 'sun' in wanted:
            race((1440, 810), course='palm-sprint', metres=60, time=8, weather='clear',
                 orbit=dict(angle=-.45, elevation=.24, radius=6.4)).save(folder / 'Palm-Sprint-Sonne.webp', quality=84, method=6)
        if 'day' in wanted:
            sheet = Image.new('RGB', (1920, 540))
            for i, time in enumerate((8, 70)):
                sheet.paste(race((960, 540), course='tidal-viaduct', metres=270, time=time, weather='clear', gaps=[0]), (i * 960, 0))
            sheet.save(folder / 'Tag-und-Nacht.webp', quality=84, method=6)
        if 'crest' in wanted:
            tab = page(840, 340)
            frames = []
            for frame in tab.evaluate('crest(28)'):
                image = decode(frame['image']).resize((840, 340), Image.LANCZOS)
                draw, face = ImageDraw.Draw(image), font(14)
                draw.rectangle((18, 15, 40 + draw.textlength(frame['label'], face), 46), '#252b30')
                draw.rectangle((18, 15, 20, 46), '#e2673a')
                draw.text((32, 22), frame['label'], '#ffffff', face)
                frames.append(image)
            frames[0].save(folder / 'Gefaelle-Sprung.webp', save_all=True, append_images=frames[1:], duration=90, loop=0, quality=72, method=6)
        if 'grid' in wanted:
            sheet = Image.new('RGB', (4 * 456 + 10, 2 * 300 + 10), '#141a21')
            draw = ImageDraw.Draw(sheet)
            for i, title in enumerate(TITLES):
                image = Image.open(ROOT / 'public/assets/previews' / (title.lower().replace(' ', '-') + '.webp')).convert('RGB')
                x, y = 10 + i % 4 * 456, 10 + i // 4 * 300
                sheet.paste(image.resize((446, round(446 * image.height / image.width)), Image.LANCZOS).crop((0, 0, 446, 251)), (x, y))
                draw.text((x + 10, y + 260), title, '#ffffff', font(18))
            sheet.save(folder / 'Streckenvorschau.webp', quality=84, method=6)
        browser.close()


if __name__ == '__main__':
    main()
