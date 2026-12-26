"""Erzeugt die Fernlandschaften: Hebung und Flusserosion auf einem Raster, danach Schutthalden und Verwitterung.

  python tools/assets/terrain.py [alps|desert|volcano|coast ...]

assets-src/models/land-<name>.glb      vereinfachtes Netz, Teile "near" (Desktop), "lean" (mobil, VR), "forest" (Baumstandorte)
assets-src/atlas/land-<name>.d.png     Normale x/z, Abfluss, Himmelssicht (RGBA)

Der Bereich um die Strecke bleibt flach auf der Höhe, mit der die Physik rechnet.
"""
from pathlib import Path
import sys
import numpy as np
from numba import njit
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, uniform_filter
import fast_simplification
import glb

ROOT = Path(__file__).resolve().parents[2]
EXTENT = 3200.
N, FINE = 640, 1600


def noise(n, cells, seed, octaves=5, gain=.5, ridged=False):
    """Kachelfreies Gradientenrauschen in [-1, 1], cells = Zellen über die Kantenlänge."""
    total, amp, norm = np.zeros((n, n)), 1., 0.
    for o in range(octaves):
        rng = np.random.default_rng(seed * 101 + o)
        c = cells * 2 ** o
        angle = rng.uniform(0, 2 * np.pi, (int(c) + 2, int(c) + 2))
        g = np.dstack((np.cos(angle), np.sin(angle)))
        t = np.linspace(0, c, n, endpoint=False)
        i = t.astype(int); f = t - i
        u = f * f * f * (f * (f * 6 - 15) + 10)
        def corner(a, b):
            gg = g[np.ix_(i + a, i + b)]
            return gg[..., 0] * (f[None, :] - b) + gg[..., 1] * (f[:, None] - a)
        x0 = corner(0, 0) * (1 - u[None]) + corner(0, 1) * u[None]
        x1 = corner(1, 0) * (1 - u[None]) + corner(1, 1) * u[None]
        v = (x0 * (1 - u[:, None]) + x1 * u[:, None]) * 1.5
        if ridged:
            v = 1 - 2 * np.abs(v)
        total += v * amp
        norm += amp
        amp *= gain
    return total / norm


@njit(cache=True)
def carve(h, uplift, fixed, dx, steps, dt, k, m):
    """Hebung gegen Flusserosion (implizit nach Braun und Willett, Exponent n = 1)."""
    n = h.shape[0]
    size = n * n
    z = h.copy().ravel(); up = uplift.ravel(); base = fixed.ravel()
    recv = np.empty(size, np.int64); length = np.empty(size)
    area = np.empty(size)
    for step in range(steps):
        for p in range(size):
            recv[p] = p; length[p] = dx
            if base[p]:
                continue
            i, j = p // n, p % n
            best = 0.
            for di in (-1, 0, 1):
                for dj in (-1, 0, 1):
                    a, b = i + di, j + dj
                    if (di or dj) and 0 <= a < n and 0 <= b < n:
                        l = dx * (1.41421356 if di and dj else 1.)
                        s = (z[p] - z[a * n + b]) / l
                        if s > best:
                            best = s; recv[p] = a * n + b; length[p] = l
        order = np.argsort(z)
        area[:] = dx * dx
        for q in range(size - 1, -1, -1):
            p = order[q]
            if recv[p] != p:
                area[recv[p]] += area[p]
        for q in range(size):
            p = order[q]
            if base[p]:
                continue
            if recv[p] == p:
                z[p] += up[p] * dt  # Senken füllen sich mit der Hebung
                continue
            f = k * area[p] ** m * dt / length[p]
            z[p] = (z[p] + up[p] * dt + f * z[recv[p]]) / (1 + f)
    return z.reshape(n, n), area.reshape(n, n)


@njit(cache=True)
def talus(h, dx, limit, rounds, rate):
    """Zu steile Hänge rutschen nach, unten sammelt sich Schutt."""
    n = h.shape[0]
    for _ in range(rounds):
        d = np.zeros_like(h)
        for i in range(1, n - 1):
            for j in range(1, n - 1):
                for a, b in ((1, 0), (0, 1), (1, 1), (1, -1)):
                    l = dx * (1.4142 if a and b else 1.)
                    s = h[i, j] - h[i + a, j + b]
                    over = abs(s) - limit[i, j] * l
                    if over > 0:
                        move = rate * over * (1. if s > 0 else -1.)
                        d[i, j] -= move; d[i + a, j + b] += move
        h += d
    return h


def drains(core):
    """Feste Höhe im flachen Kern und am Aussenrand, damit Flüsse nach beiden Seiten abfliessen."""
    out = core.copy()
    out[[0, -1]] = out[:, [0, -1]] = True
    return out


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def frame(n):
    t = np.linspace(-EXTENT / 2, EXTENT / 2, n)
    return np.meshgrid(t, t)  # x nach rechts, z nach unten


def open_ground(n, inner, wobble, seed):
    """0 im flachen Kern, 1 im freien Gelände, mit ausgefranstem Rand."""
    x, z = frame(n)
    edge = np.maximum(np.abs(x), np.abs(z)) * .55 + np.hypot(x, z) * .45
    return smooth(inner, inner + 190, edge + wobble * noise(n, 9, seed, 4) - wobble * .5), edge


def detail(h, dx, seed, amount, slope_at=.5):
    """Rippen und Bänder im Fels, die für das Erosionsraster zu fein sind."""
    n = h.shape[0]
    gz, gx = np.gradient(h, dx)
    steep = smooth(slope_at * .5, slope_at * 1.6, np.hypot(gx, gz))
    ribs = noise(n, 46, seed, 4, .55, ridged=True)
    return h + amount * steep * (ribs - .3)


def alps():
    mask, r = open_ground(N, 372, 70, 5)
    x, z = frame(N)
    up = .07 + .93 * smooth(520, 1080, r)
    up *= 1 + .55 * noise(N, 5, 11, 3)
    # Einzelne Gipfel, die von der Strecke aus als Silhouette stehen.
    for px, pz, w, s in [(-820, -620, 210, 1.3), (180, -980, 240, 1.7), (900, -430, 210, 1.2), (850, 640, 250, 1.6),
                         (-930, 420, 240, 1.5), (-190, 1000, 220, 1.4), (330, 1130, 180, 1.0), (-1150, -90, 200, 1.1)]:
        up += s * np.exp(-((x - px) ** 2 + (z - pz) ** 2) / (2 * w * w))
    up *= mask * (1 - .6 * smooth(1250, 1600, np.maximum(np.abs(x), np.abs(z))))
    start = 10 * noise(N, 24, 3, 4) * mask + 30 * mask
    h, area = carve(start, up, drains(mask < .004), EXTENT / (N - 1), 70, 1., .0125 * 5.0, .42)
    h *= 520 / np.percentile(h, 99.9)
    f = zoom(gaussian_filter(h, .6), FINE / N, order=3)
    area = zoom(np.log(area), FINE / N, order=1)
    d = EXTENT / (FINE - 1)
    f = detail(f, d, 21, 17, .8)
    f = talus(f, d, np.full(f.shape, 1.2) + .45 * noise(FINE, 30, 8, 3), 34, .16)
    m2 = zoom(mask, FINE / N, order=1)
    f = np.maximum(f, 0) + 1.2 * m2 * (noise(FINE, 70, 17, 4) + .4)
    return np.where(m2 < .004, 0, np.maximum(f, 0)) - 15, area, 34000, 9000


def desert():
    mask, r = open_ground(N, 372, 60, 15)
    x, z = frame(N)
    high = noise(N, 6, 31, 4) + .35 * noise(N, 14, 32, 3) + .5 * smooth(650, 1300, r) - .12
    plateau = smooth(-.08, .16, high)
    start = (18 + 150 * plateau + 60 * smooth(.2, .8, high)) * mask
    up = .06 * plateau * mask
    h, area = carve(start, up, drains(mask < .004), EXTENT / (N - 1), 26, 1., .0036, .5)
    f = zoom(h, FINE / N, order=1)
    f = gaussian_filter(f, 1.2)
    area = zoom(np.log(area), FINE / N, order=1)
    # Harte Bänke bilden Wände, weiche Lagen dazwischen Schutthänge.
    f += (7 * noise(FINE, 40, 33, 4) + 4 * noise(FINE, 120, 37, 3)) * smooth(4, 30, f)
    beds = np.array([0, 12, 22, 46, 58, 88, 96, 128, 150, 190, 260.])
    tops = np.array([0, 5, 9, 38, 43, 80, 86, 124, 129, 182, 250.])
    f = np.interp(f, beds, tops)
    d = EXTENT / (FINE - 1)
    f = talus(f, d, np.full(f.shape, 2.6), 14, .16)
    m2 = zoom(mask, FINE / N, order=1)
    f += 1.6 * m2 * (noise(FINE, 60, 38, 4) + .4)
    return np.where(m2 < .004, 0, np.maximum(f, 0)) - 15, area, 34000, 9000


def volcano():
    mask, r = open_ground(N, 385, 60, 25)
    x, z = frame(N)
    up = .45 * smooth(430, 1100, r) * (1 + .7 * noise(N, 6, 41, 4))
    crater = np.ones((N, N))
    for px, pz, w, s in [(-560, 270, 210, 2.6), (240, -760, 250, 2.9), (60, 800, 230, 2.4), (850, 120, 190, 1.6)]:
        q = np.hypot(x - px, z - pz)
        up += s * np.exp(-q / (w * .62))
        crater = np.minimum(crater, smooth(38, 74, q + 8 * noise(N, 20, 43, 2)))
    up *= mask
    h, area = carve(8 * noise(N, 26, 44, 4) * mask + 14 * mask, up, drains(mask < .004), EXTENT / (N - 1), 46, 1., .055, .40)
    h *= 330 / np.percentile(h, 99.95)
    # Krater brechen oben ab und sind innen flacher.
    h = np.where(crater < 1, np.minimum(h, 60 + (h - 60) * (.55 + .45 * crater)), h)
    f = zoom(gaussian_filter(h, .7), FINE / N, order=3)
    area = zoom(np.log(area), FINE / N, order=1)
    d = EXTENT / (FINE - 1)
    f = detail(f, d, 45, 13, .7)
    f = talus(f, d, np.full(f.shape, 1.5), 24, .16)
    m2 = zoom(mask, FINE / N, order=1)
    f += 2.4 * m2 * (noise(FINE, 90, 46, 4, .6, ridged=True) + .2)
    return np.where(m2 < .004, 0, np.maximum(f, 0)) - 15.6, area, 32000, 9000


def coast():
    """Eine Bucht: Strandebenen und Kaps, dahinter Bergland, zwei Öffnungen zum Horizont und Kuppeninseln."""
    x, z = frame(N)
    r, th = np.hypot(x, z), np.arctan2(z, x)
    def sector(centre, width):
        away = np.angle(np.exp(1j * (th - centre)))
        return np.exp(-(away / width) ** 2)
    shore = 640 + 60 * np.sin(2 * th + .7) + 1500 * sector(.62, .36) + 1300 * sector(-2.52, .26)
    inland = r + 210 * noise(N, 7, 50, 3) + 95 * noise(N, 23, 57, 4, .55) - shore
    inland = np.minimum(inland, (r - 505) * 1.5)
    range_ = smooth(-.18, .42, noise(N, 5, 53, 3) + .25 * smooth(300, 900, inland))
    up = .03 + smooth(60, 420, inland) * range_ * (1.1 + .8 * noise(N, 11, 58, 3))
    land = inland > 0
    up *= 1 - .5 * smooth(1300, 1600, np.maximum(np.abs(x), np.abs(z)))
    h, area = carve(3 * noise(N, 26, 54, 4) * land + 4 * land, up * land, ~land, EXTENT / (N - 1), 40, 1., .042, .40)
    h *= 235 / np.percentile(h, 99.9)
    # Kuppen aus hartem Granit, frei im Wasser und als Köpfe an der Küste: steile Flanken, bewachsene Rücken.
    ragged = .34 * noise(N, 15, 55, 4) + .16 * noise(N, 40, 59, 3, ridged=True)
    dome = np.zeros((N, N))
    for px, pz, wx, wz, top in [(650, 330, 92, 70, 74), (930, 590, 190, 120, 128), (545, 655, 58, 84, 44), (-700, -470, 110, 84, 96), (-545, -720, 60, 74, 52),
                                (-1050, -650, 210, 150, 150), (640, -440, 104, 130, 118), (-655, 350, 96, 118, 108), (170, 730, 140, 84, 88), (60, -715, 128, 92, 104),
                                (-590, -40, 60, 92, 46), (455, -640, 70, 52, 58)]:
        q = np.maximum(0, np.hypot((x - px) / wx, (z - pz) / wz) + ragged)
        dome = np.maximum(dome, top * np.clip(1.18 - q ** 2.2, 0, 1) ** .52)
    h = np.maximum(h, dome) + .18 * np.minimum(h, dome)
    land |= dome > 1
    f = zoom(gaussian_filter(h, .9), FINE / N, order=3)
    area = zoom(np.log(area), FINE / N, order=1)
    d = EXTENT / (FINE - 1)
    f = detail(f, d, 55, 11, .7)
    f = talus(f, d, np.full(f.shape, 1.7) + .5 * noise(FINE, 40, 60, 3), 14, .16)
    dry = zoom(gaussian_filter(land.astype(float), 1.4), FINE / N, order=1)
    f += 3.4 * smooth(.45, .95, dry) - 9 * (1 - smooth(.18, .55, dry))
    f += 1.6 * smooth(1, 8, f) * noise(FINE, 90, 56, 4)
    return f - 11.2, area, 44000, 12000


def sky_view(h, d, n=16, reach=90):
    """Anteil des sichtbaren Himmels, aus Horizontwinkeln in mehreren Richtungen."""
    small = h[::2, ::2]; d2 = d * 2
    out = np.zeros_like(small)
    for a in np.arange(n) * 2 * np.pi / n:
        horizon = np.zeros_like(small)
        for t in (2, 5, 9, 16, 28, 46, reach):
            i, j = int(round(np.sin(a) * t)), int(round(np.cos(a) * t))
            shifted = np.roll(small, (i, j), (0, 1))
            horizon = np.maximum(horizon, (shifted - small) / (np.hypot(i, j) * d2 + 1e-6))
        out += 1 / (1 + horizon ** 2)
    return zoom(out / n, 2, order=1)[:h.shape[0], :h.shape[1]]


def forest(h, d, count, low, high, steepest, seed, keep):
    """Baumstandorte ausserhalb des befahrbaren Kerns: Ort und Höhe des Baums."""
    gz, gx = np.gradient(h, d)
    x, z = frame(len(h))
    slope = np.hypot(gx, gz)
    chance = smooth(steepest, steepest * .7, slope) * smooth(low - 1, low + 3, h) * smooth(high, high * .72, h + 28 * noise(len(h), 26, seed, 3))
    chance *= smooth(-.12, .22, noise(len(h), 16, seed + 1, 4)) + .05
    r = np.hypot(x, z)
    chance *= keep(x, z) * smooth(1350, 700, r)  # hinten verdecken sich die Bäume ohnehin
    rng = np.random.default_rng(seed)
    cells = rng.choice(chance.size, count, replace=False, p=(chance / chance.sum()).ravel())
    j, i = np.unravel_index(cells, h.shape)
    order = np.argsort(r[j, i] + rng.uniform(0, 260, count))
    j, i = j[order], i[order]
    pos = np.column_stack([x[j, i], h[j, i] - .3, z[j, i]])
    n = count - count % 3
    return dict(name='forest', position=pos[:n], size=rng.uniform(8, 17, n), index=np.arange(n))


FORESTS = {
    'alps': lambda h, d: forest(h, d, 6000, -14, 190, 1.35, 61, lambda x, z: (x < -336) | (x > 300) | (z < -328) | (z > 340)),
    'coast': lambda h, d: forest(h, d, 3600, -9, 175, 1.0, 62, lambda x, z: np.ones_like(x)),
}


def build(name):
    h, area, near, lean = globals()[name]()
    n, d = FINE, EXTENT / (FINE - 1)
    gz, gx = np.gradient(h, d)
    up = 1 / np.sqrt(1 + gx ** 2 + gz ** 2)
    nx, nz = -gx * up, -gz * up
    flow = np.clip((area - np.percentile(area, 40)) / (np.percentile(area, 99.6) - np.percentile(area, 40)), 0, 1)
    sky = np.clip(sky_view(h, d), 0, 1)
    rgba = np.dstack([128 + 127 * nx, 128 + 127 * nz, 255 * flow, 255 * sky])
    size = 1024
    planes = [Image.fromarray(np.clip(rgba[..., c], 0, 255).astype(np.uint8)).resize((size, size), Image.LANCZOS) for c in range(4)]
    Image.merge('RGBA', planes).save(ROOT / f'assets-src/atlas/land-{name}.d.png')
    # Netz: aus jedem zweiten Höhenpunkt, dann auf das Dreiecksziel vereinfacht.
    s = h[::2, ::2]; m = s.shape[0]
    t = np.linspace(-EXTENT / 2, EXTENT / 2, n)[::2]
    X, Z = np.meshgrid(t, t)
    points = np.column_stack([X.ravel(), s.ravel(), Z.ravel()])
    i = np.arange(m * m).reshape(m, m)
    a, b, c, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
    faces = np.concatenate([np.column_stack([a, c, b]), np.column_stack([c, e, b])])
    parts = []
    for part, target in (('near', near), ('lean', lean)):
        # Die Fehlerschwelle der Bibliothek ist absolut, darum rechnet sie in kleinen Einheiten.
        p, f = fast_simplification.simplify(points / 4000, faces, target_count=target, agg=5)
        p *= 4000
        flat = h.min() if name != 'coast' else -14.
        keep = ~(p[f][:, :, 1].max(1) < (flat + .05 if name != 'coast' else -14.5))
        # Eine geschlossene Grundfläche trägt den flachen Kern, dort bleiben nur wenige grosse Dreiecke.
        f = f[keep] if name == 'coast' else f
        used, index = np.unique(f, return_inverse=True)
        p, f = p[used], index.reshape(-1, 3)
        u = np.clip((p[:, [0, 2]] / EXTENT + .5) * (n - 1), 0, n - 1).astype(int)
        normal = np.column_stack([nx[u[:, 1], u[:, 0]], up[u[:, 1], u[:, 0]], nz[u[:, 1], u[:, 0]]])
        parts.append(dict(name=part, position=p, normal=normal, index=f))
        print(name, part, len(p), 'Punkte', len(f), 'Dreiecke, Höhe', p[:, 1].min().round(1), p[:, 1].max().round(1))
    if name in FORESTS:
        parts.append(FORESTS[name](h, d))
    glb.write(ROOT / f'assets-src/models/land-{name}.glb', parts)


if __name__ == '__main__':
    for name in sys.argv[1:] or ['alps', 'desert', 'volcano', 'coast']:
        build(name)
