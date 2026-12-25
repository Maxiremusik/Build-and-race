"""Zerlegt HDR-Himmel in Wolkendeckung und Schattierung. Farbe und Licht berechnet das Spiel selbst.

assets-src/atlas/clouds.webp   4096x1024, obere Halbkugel. RGB = Helligkeit, A = Deckung
Senkrecht zählt die Wurzel der Höhe über dem Horizont, die Sonne steht bei u = 0,5.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[2]


def read_hdr(path):
    data = path.read_bytes()
    end = data.index(b'\n\n') + 2
    line = data.index(b'\n', end)
    _, h, _, w = data[end:line].split()
    h, w, pos = int(h), int(w), line + 1
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        pos += 4
        for c in range(4):
            x = 0
            while x < w:
                n = data[pos]
                if n > 128:
                    out[y, x:x + n - 128, c] = data[pos + 1]
                    x += n - 128
                    pos += 2
                else:
                    out[y, x:x + n, c] = np.frombuffer(data, np.uint8, n, pos + 1)
                    x += n
                    pos += n + 1
    return out[..., :3] * np.ldexp(1., out[..., 3:].astype(int) - 136)


def clouds(name, target, width=4096, height=1024):
    sky = read_hdr(ROOT / 'assets-src/raw' / name / 'sky.hdr').astype(np.float32)
    h, w, _ = sky.shape
    luma = sky @ np.array([.21, .72, .07], np.float32)
    sun = np.unravel_index(gaussian_filter(luma[:h // 2], 6).argmax(), (h // 2, w))
    v, u = np.mgrid[0:height, 0:width].astype(np.float32)
    elevation = np.arcsin(((v + .5) / height) ** 2)
    row = (.5 - elevation / np.pi) * h - .5
    col = ((u + .5) / width - .5) * w + sun[1]
    near = np.dstack([map_coordinates(sky[..., c], [row, col % w], order=1, mode='grid-wrap') for c in range(3)])
    luma = near @ np.array([.21, .72, .07])
    ratio = near[..., 0] / np.maximum(near[..., 2], 1e-4)
    # Klarer Himmel ist je Höhe der blauste Teil, Wolken gehen gegen Weiss.
    clear = gaussian_filter(np.percentile(ratio, 6, axis=1), 12)[:, None]
    white = np.percentile(ratio[height // 3:], 97)
    cover = np.clip((ratio - clear * 1.12) / np.maximum(white * .92 - clear * 1.12, .05), 0, 1)
    distance = np.hypot((u / width - .5) * 2 * np.pi * np.cos(elevation), elevation - np.arcsin(np.sin((.5 - sun[0] / h) * np.pi)))
    # Der Lichthof der Sonne ist keine Wolke.
    cover *= np.clip((distance - .03) / .10, 0, 1) * .85 + .15
    cover = cover ** .8
    base = np.maximum(gaussian_filter(np.percentile(luma, 30, axis=1), 20)[:, None], 1e-3)
    shade = np.clip(luma / base / 3.2, 0, 1) ** .75
    rgb = np.repeat(shade[..., None], 3, 2)
    Image.fromarray((np.dstack([rgb, cover]) * 255).astype(np.uint8), 'RGBA').save(ROOT / 'assets-src/atlas' / (target + '.webp'), quality=88, alpha_quality=90, method=6, exact=True)
    print(name, 'Sonne', sun, 'Deckung', cover.mean().round(3))


if __name__ == '__main__':
    (ROOT / 'assets-src/atlas').mkdir(parents=True, exist_ok=True)
    clouds('kloofendal_48d_partly_cloudy_puresky', 'clouds')
