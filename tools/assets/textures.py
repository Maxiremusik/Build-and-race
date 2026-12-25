"""Macht aus den CC0-Originalen einheitliche, kachelbare Vorlagen in assets-src/textures/.

<schicht>.color.webp    RGB = Albedo (sRGB) auf Zielfarbe normiert, A = Höhe
<schicht>.surface.webp  Graustufen, 2x2 Felder: Normale x, Normale y / Rauheit, Verdeckung
roadwear.surface.webp   Risse, Teernähte / Flicken, Senken (selbst erzeugt, 24 m Kachel)
"""
import concurrent.futures, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2]
RAW, OUT = ROOT / 'assets-src/raw', ROOT / 'assets-src/textures'
SIZE = 1024

# Zielfarbe der Schicht (sRGB), Anteil grossflächiger Flecken, Stärke der Normale.
# Weniger grossflächige Flecken heisst: Die Kachel fällt aus der Ferne nicht auf.
LOOK = {
    'grass': ((86, 99, 47), .35, 1.0), 'moss': ((92, 97, 46), .55, 1.0), 'drygrass': ((158, 134, 88), .5, 1.0),
    'forest': ((88, 73, 54), .4, 1.0), 'gravel': ((132, 126, 115), .3, 1.0), 'granite': ((118, 116, 104), .8, 1.0),
    'cliff': ((142, 122, 102), .7, 1.0), 'strata': ((158, 88, 54), .85, 1.0), 'basalt': ((50, 46, 47), .7, 1.0),
    'snow': ((226, 233, 241), .3, 1.0), 'sand': ((203, 178, 136), .3, 1.3), 'redearth': ((166, 98, 60), .4, 1.0),
    'ash': ((64, 58, 58), .5, 1.0), 'concrete': ((152, 149, 142), .5, 1.2), 'screed': ((116, 116, 115), .5, 1.2),
    'brick': (None, .7, 1.0), 'plaster': ((205, 200, 190), .5, 1.4), 'planks': ((126, 96, 72), .7, 1.0),
    'corrugated': ((160, 162, 162), .7, 1.0), 'tiles': (None, .8, 1.0), 'slate': ((116, 116, 120), .8, 1.0),
    'paving': ((134, 131, 125), .7, 1.0), 'asphalt': ((74, 74, 76), .2, 1.0), 'cracked': ((80, 81, 83), .4, 1.0),
}


def linear(v):
    v = np.asarray(v, np.float32) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


def srgb(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)


def load(name, map, mode):
    path = RAW / name / (map + '.jpg')
    if not path.exists():
        return None
    return np.asarray(Image.open(path).convert(mode).resize((SIZE, SIZE), Image.LANCZOS))


def normalise(v, low=1, high=99):
    a, b = np.percentile(v, [low, high])
    return np.clip((v - a) / max(b - a, 1e-5), 0, 1)


def save(layer, color, height, nx, ny, rough, ao):
    if color is not None:
        rgba = np.dstack([srgb(color), height])
        Image.fromarray(np.round(rgba * 255).astype(np.uint8), 'RGBA').save(OUT / f'{layer}.color.webp', quality=84, alpha_quality=80, method=6)
    sheet = np.block([[nx, ny], [rough, ao]])
    Image.fromarray(np.round(np.clip(sheet, 0, 1) * 255).astype(np.uint8), 'L').save(OUT / f'{layer}.surface.webp', quality=84, method=6)


def material(name, layer):
    target, macro, strength = LOOK[layer]
    color = linear(load(name, 'color', 'RGB'))
    base = color.mean((0, 1))
    blur = np.dstack([gaussian_filter(color[..., i], 70, mode='wrap') for i in range(3)])
    color = color * (base / np.maximum(blur, 1e-4)) ** (1 - macro)
    if target is not None:
        goal = linear(target)
        # Farbton teilweise angleichen, damit natürliche Farbstreuung bleibt.
        color = color * goal / color.mean((0, 1))
    height = load(name, 'height', 'L')
    luma = color @ np.array([.21, .72, .07])
    height = normalise(height.astype(np.float32)) if height is not None else normalise(gaussian_filter(luma, 2, mode='wrap'))
    normal = load(name, 'normal', 'RGB').astype(np.float32) / 127.5 - 1
    slope = normal[..., :2] / np.maximum(normal[..., 2:], .2) * strength
    slope -= slope.mean((0, 1))
    n = slope / np.sqrt(1 + (slope ** 2).sum(-1, keepdims=True))
    rough = load(name, 'rough', 'L').astype(np.float32) / 255
    ao = load(name, 'ao', 'L')
    ao = np.ones_like(rough) if ao is None else ao.astype(np.float32) / 255
    save(layer, color, height, n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, rough, ao)
    return [round(float(v), 4) for v in color.mean((0, 1))]


def tiled_noise(rng, cells, octaves=5, gain=.5):
    """Periodisches Wertrauschen."""
    out, amp, total = np.zeros((SIZE, SIZE), np.float32), 1, 0
    for o in range(octaves):
        n = cells * 2 ** o
        if n > SIZE:
            break
        grid = rng.random((n, n))
        t = np.arange(SIZE) * n / SIZE
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        a, b = grid[i % n], grid[(i + 1) % n]
        row = a * (1 - f[:, None]) + b * f[:, None]
        out += amp * (row[:, i % n] * (1 - f) + row[:, (i + 1) % n] * f)
        total += amp
        amp *= gain
    return out / total


def cracks(rng, points, warp, width):
    """Abstand zur Zellkante eines gestörten, periodischen Voronoi-Netzes."""
    p = rng.random((points, 2))
    tree = cKDTree(p, boxsize=1)
    y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE
    x = x + warp * (tiled_noise(rng, 9, 5) - .5)
    y = y + warp * (tiled_noise(rng, 9, 5) - .5)
    q = np.stack([x % 1, y % 1], -1).reshape(-1, 2)
    d, idx = tree.query(q, k=2)
    # Senkrechter Abstand zur Mittelebene der beiden nächsten Punkte.
    gap = np.abs(p[idx[:, 0]] - p[idx[:, 1]])
    gap = np.linalg.norm(np.minimum(gap, 1 - gap), axis=1)
    edge = ((d[:, 1] ** 2 - d[:, 0] ** 2) / np.maximum(2 * gap, 1e-6)).reshape(SIZE, SIZE)
    # Jede Kante hat ihre eigene Stärke, viele fehlen ganz.
    pair = np.sort(idx, 1)
    seed = np.sin(pair[:, 0] * 12.9898 + pair[:, 1] * 78.233) * 43758.5453
    alive = (seed - np.floor(seed)).reshape(SIZE, SIZE)
    return np.clip(1 - edge / width, 0, 1), alive


def roadwear():
    rng = np.random.default_rng(411)
    px = 1 / SIZE
    region = tiled_noise(rng, 4, 3)
    long, alive = cracks(rng, 26, .10, 1.5 * px)
    crack = long * (alive > .52) * np.clip((tiled_noise(rng, 6, 3) - .36) * 6, 0, 1)
    fine, alive2 = cracks(rng, 900, .035, 1.15 * px)
    crack = np.maximum(crack, fine * (alive2 > .3) * np.clip((region - .60) * 9, 0, 1) * .9)
    hair, alive3 = cracks(rng, 230, .06, .9 * px)
    crack = np.maximum(crack, hair * (alive3 > .62) * .6 * np.clip((tiled_noise(rng, 5, 3) - .42) * 6, 0, 1))
    seam, alive4 = cracks(rng, 17, .13, 3.6 * px)
    tar = np.clip(seam * 2.2, 0, 1) * (alive4 > .67) * np.clip((tiled_noise(rng, 24, 3) - .22) * 6, 0, 1)
    crack = crack * (1 - np.clip(gaussian_filter(tar, 2, mode='wrap') * 3, 0, 1))
    patch = np.full((SIZE, SIZE), .5, np.float32)
    y, x = np.mgrid[0:SIZE, 0:SIZE] * px
    for i in range(7):
        cx, cy = rng.random(2)
        w, h = rng.uniform(.025, .075), rng.uniform(.03, .13)
        a = rng.choice([0, 1]) * np.pi / 2 + rng.normal(0, .03)
        dx, dy = (x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5
        u, v = np.abs(dx * np.cos(a) + dy * np.sin(a)) / w, np.abs(dy * np.cos(a) - dx * np.sin(a)) / h
        d = np.minimum((1 - u) * w, (1 - v) * h) / px + (tiled_noise(rng, 64, 2) - .5) * 2.4
        inside = np.clip(d / 1.5 + .5, 0, 1)
        value = .5 + rng.choice([-1, 1], p=[.7, .3]) * rng.uniform(.18, .42)
        patch = patch * (1 - inside) + value * inside
        rim = np.clip(1 - np.abs(d) / 2.6, 0, 1)
        tar = np.maximum(tar * (1 - inside), rim * .85)
        crack *= 1 - inside
    dips = normalise(tiled_noise(rng, 5, 5, .52), .5, 99.5)
    save('roadwear', None, None, gaussian_filter(crack, .5, mode='wrap') * 1.15, tar, patch, dips)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sources = json.loads((Path(__file__).parent / 'sources.json').read_text())['assets']
    chosen = lambda layer: len(sys.argv) < 2 or layer in sys.argv[1:]
    with concurrent.futures.ProcessPoolExecutor() as pool:
        jobs = {spec['layer']: pool.submit(material, name, spec['layer'])
                for name, spec in sources.items() if 'layer' in spec and chosen(spec['layer'])}
        if chosen('roadwear'):
            jobs['roadwear'] = pool.submit(roadwear)
        for layer, job in jobs.items():
            print(layer, job.result() or '')


if __name__ == '__main__':
    main()
