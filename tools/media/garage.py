"""Draws docs/Fahrzeuggarage.webp: all five cars from outside and from the driver's seat.

Needs a running Vite server (npm run dev), Playwright with Chromium and Pillow.
"""
import base64
import io
import os
import shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = os.getenv('BASE_URL', 'http://127.0.0.1:5173').rstrip('/')
CARS = [('sport', 'Sportwagen', '#e2432a'), ('rally', 'Rallye-Auto', '#3f7fd6'), ('buggy', 'Buggy', '#efb32c'),
        ('muscle', 'Muscle-Car', '#2fa57c'), ('kart', 'Kart', '#b565d8')]
WIDTH, HEIGHT, GAP, HEAD = 640, 330, 6, 44


def font(size):
    for name in ('DejaVuSans-Bold.ttf', 'Arial Bold.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default(size)


sheet = Image.new('RGB', (2 * WIDTH + 3 * GAP, HEAD + len(CARS) * (HEIGHT + GAP)), '#141a21')
draw = ImageDraw.Draw(sheet)
for column, title in enumerate(['AUSSENANSICHT', 'COCKPIT']):
    draw.text((GAP * 2 + column * (WIDTH + GAP), 11), title, '#ffffff', font(19))
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('chromium'),
                                 args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page = browser.new_page(viewport=dict(width=WIDTH * 2, height=HEIGHT * 2))
    page.set_default_timeout(200000)
    page.route('**/__garage.html', lambda route: route.fulfill(content_type='text/html',
        body='<body style="margin:0"><main style="position:fixed;inset:0"></main>'))
    page.goto(BASE + '/__garage.html')
    page.evaluate("""async () => {
      const { WorldView } = await import('/client/render.js');
      const view = new WorldView(document.querySelector('main'), { quality: 'high', theme: 'coast' });
      window.shoot = async (model, colour, cockpit) => {
        view.setGarage(model, colour, cockpit);
        view.garageAngle = .66; view.garageRadius = 6;
        view.draw(1 / 60, 0);
        await view.ready();
        for (let i = 0; i < 3; i++) view.draw(1 / 60, 0);
        return view.renderer.domElement.toDataURL('image/png');
      };
    }""")
    for row, (model, name, colour) in enumerate(CARS):
        for column in range(2):
            data = page.evaluate('([m, c, k]) => shoot(m, c, k)', [model, colour, bool(column)])
            image = Image.open(io.BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGB').resize((WIDTH, HEIGHT), Image.LANCZOS)
            x, y = GAP + column * (WIDTH + GAP), HEAD + row * (HEIGHT + GAP)
            sheet.paste(image, (x, y))
            if not column:
                box = draw.textbbox((0, 0), name, font(18))
                draw.rounded_rectangle((x + 10, y + 10, x + 30 + box[2], y + 24 + box[3]), 6, '#141a21')
                draw.text((x + 20, y + 15), name, '#ffffff', font(18))
    browser.close()
sheet.save(ROOT / 'docs/Fahrzeuggarage.webp', quality=86, method=6)
