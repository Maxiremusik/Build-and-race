"""Sculpts the sandstone of Redrock Rally: buttes, a mesa, a needle, roadside ledges and an arch.

assets-src/models/canyon.glb        unit cubes "butte", "mesa", "needle", "ledge", "arch", each with a "-lean" version,
                                    and "block0", "block1", "saguaro0", "saguaro1", "yucca" with a baked vertex tone
assets-src/atlas/canyon.d.png       one row per shape: normal in the unit cube (RGB) and sky visibility (A)

Every rock starts as a smooth profile. Joints split its wall into pillars, hard and soft beds step in
and out, gullies cut the talus. The mesh keeps the outline, the atlas keeps everything smaller.
"""
from pathlib import Path
import sys
import numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import ConvexHull, Delaunay, cKDTree
import fast_simplification
import glb

ROOT = Path(__file__).resolve().parents[2]
WIDE = 1024
ROWS = {'butte': 240, 'mesa': 240, 'needle': 160, 'ledge': 160, 'arch': 224}
TRIANGLES = {'butte': (1700, 420), 'mesa': (1900, 460), 'needle': (900, 240), 'ledge': (460, 150), 'arch': (1100, 320)}


@njit(cache=True)
def grain(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return h ^ (h >> 16)


@njit(cache=True)
def ease(f):
    return f * f * f * (f * (f * 6 - 15) + 10)


@njit(cache=True)
def lattice(x, y, z, seed):
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    fx, fy, fz = x - i, y - j, z - k
    ux, uy, uz = ease(fx), ease(fy), ease(fz)
    total = 0.
    for c in range(8):
        a, b, d = c & 1, (c >> 1) & 1, c >> 2
        h = grain(i + a, j + b, k + d, seed)
        t, s = (h & 1023) / 1023 * 6.2831853, ((h >> 10) & 1023) / 511.5 - 1
        r = np.sqrt(max(0., 1 - s * s))
        dot = r * np.cos(t) * (fx - a) + s * (fy - b) + r * np.sin(t) * (fz - d)
        total += dot * (ux if a else 1 - ux) * (uy if b else 1 - uy) * (uz if d else 1 - uz)
    return total * 1.6


@njit(parallel=True, cache=True)
def noise(p, sx, sy, sz, seed, octaves=3, gain=.5):
    """Fractal noise in about [-1, 1]. sx, sy, sz are the sizes of the largest lumps in metres."""
    n = p.shape[0]
    out = np.empty(n)
    for q in prange(n):
        v, amp, f, norm = 0., 1., 1., 0.
        for o in range(octaves):
            v += amp * lattice(p[q, 0] / sx * f, p[q, 1] / sy * f, p[q, 2] / sz * f, seed + o * 17)
            norm += amp
            amp *= gain
            f *= 2.03
        out[q] = v / norm
    return out


@njit(parallel=True, cache=True)
def blocks(p, size, seed):
    """Height of rounded boulders scattered in cells of the given size."""
    n = p.shape[0]
    out = np.empty(n)
    for q in prange(n):
        x, y, z = p[q, 0] / size, p[q, 1] / size, p[q, 2] / size
        i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        best = 0.
        for a in range(i - 1, i + 2):
            for b in range(j - 1, j + 2):
                for c in range(k - 1, k + 2):
                    h = grain(a, b, c, seed)
                    r = .20 + .5 * ((h >> 24) & 255) / 255
                    d = max(abs(x - a - (h & 255) / 255), abs(y - b - ((h >> 8) & 255) / 255), abs(z - c - ((h >> 16) & 255) / 255))
                    best = max(best, min(1., (r - d) * 3.2 / r) * r)
        out[q] = max(0., best)
    return out


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def joints(length, mean, rng):
    """Borders of the pillars along a closed wall."""
    count = max(5, int(round(length / mean)))
    w = rng.uniform(.45, 1.7, count)
    return np.concatenate([[0], np.cumsum(w) / w.sum() * length])


def pillars(along, high, borders, rng, bulge, crack, uneven, bed):
    """Displacement of a jointed wall: rounded pillars, dark cracks and missing blocks."""
    length = borders[-1]
    q = np.mod(along, length)
    k = np.clip(np.searchsorted(borders, q, side='right') - 1, 0, len(borders) - 2)
    width = (borders[1:] - borders[:-1])[k]
    t = np.abs((q - borders[k]) / width * 2 - 1)
    edge = (1 - t) * width / 2
    n = len(borders) - 1
    row = np.clip((high / bed).astype(int), 0, 39)
    # Neighbouring rows of a pillar mostly share their depth. Some blocks are gone.
    depth = np.cumsum(rng.normal(0, .35, (n, 40)) * (rng.random((n, 40)) < .35), 1) + rng.normal(0, .75, (n, 1))
    gone = (rng.random((n, 40)) < .10) * rng.uniform(.6, 1.7, (n, 40))
    part = high / bed - row
    return (bulge * width * (1 - t ** 3) - crack * rng.uniform(.5, 1.5, n)[k] * np.exp(-(edge / (.25 + .035 * width)) ** 2)
            + uneven * np.clip(depth[k, row], -1.8, 1.8) - uneven * gone[k, row] * smooth(0, .06, part) * smooth(1, .94, part))


def benches(y, step, sharp=.75):
    """Stairs in a slope: how far it stays ahead of its smooth line before it steps back, in [0, .75]."""
    t = y / step
    f = t - np.floor(t)
    return f - smooth(sharp, 1, f)


def beds(y, low, high, mean, rng):
    """Hard beds stand out, soft ones lie back, in [-1, 1]. Thickness and depth differ from bed to bed."""
    edges = np.concatenate([[low - 9], low + np.cumsum(rng.uniform(.35, 1.9, 60) * mean)])
    depth = rng.uniform(-1, .75, len(edges)) * np.where(np.arange(len(edges)) % 2, 1, .35) + np.where(np.arange(len(edges)) % 2, 0, .3)
    k = np.clip(np.searchsorted(edges, y, side='right') - 1, 0, len(edges) - 2)
    soft = np.minimum(.45, .22 * (edges[1:] - edges[:-1]))[k]
    return depth[k] + (depth[k + 1] - depth[k]) * smooth(edges[k + 1] - soft, edges[k + 1], y)


def grid(shape):
    wide, high = WIDE * 2, ROWS[shape] * 2
    return np.arange(wide) / wide, np.linspace(0, 1, high)


def standing(shape, seed, a, b, power, foot, wall, top, toe, taper, wobble, mean, bed, cap, ragged=1., tiers=0., crumble=9.):
    """A rock on a skirt of talus, stored by its girth and the way up its flank."""
    rng = np.random.default_rng(seed)
    u, s = grid(shape)
    turn = np.linspace(0, 2 * np.pi, 8193)
    c, d = np.cos(turn), np.sin(turn)
    r = (np.abs(c / a) ** power + np.abs(d / b) ** power) ** (-1 / power)
    ring = np.column_stack([c * 2.2, np.full_like(c, seed), d * 2.2])
    r *= 1 + wobble * noise(ring, 1.3, 1, 1.3, seed, 3, .55) - wobble * .8 * smooth(.1, .5, noise(ring, .9, 1, .9, seed + 5, 2))
    x, z = r * c, r * d
    arc = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(z)))])
    length = arc[-1]
    angle = np.interp(u * length, arc, turn)
    radius = np.interp(angle, turn, r)
    # Profile per angle. The talus reaches higher in the bays.
    ring = np.column_stack([np.cos(angle) * 2, np.zeros_like(angle), np.sin(angle) * 2])
    fan = 1 + .30 * noise(ring, 1.1, 1, 1.1, seed + 9, 2)
    spread = 1 + .28 * noise(ring, .8, 1, .8, seed + 11, 2)
    line = np.array([  # share of the wall radius, metres outside, height
        [1, toe, -2.], [1, toe * .84, foot * .10], [1, toe * .50, foot * .40], [1, toe * .22, foot * .74], [1, toe * .05, foot],
        [1, 0, foot + (wall - foot) * .12], [1 - taper * .5, 0, foot + (wall - foot) * .55], [1 - taper, 0, wall],
        [1 - taper * 1.25 - cap * .5, 0, wall + (top - wall) * .45], [1 - taper * 1.3 - cap, 0, top], [.45 * (1 - taper), 0, top + .4], [0, 0, top + .5]])
    P, plateau = np.empty((len(s), len(u), 3)), 0
    rise = np.where((line[:, 2] > 0) & (line[:, 2] <= foot), 1, 0)
    for i, (t, rad) in enumerate(zip(angle, radius)):
        h = line[:, 2] * np.where(rise, fan[i], 1)
        g = line[:, 0] * rad + line[:, 1] * spread[i]
        run = np.concatenate([[0], np.cumsum(np.hypot(np.diff(g), np.diff(h)))])
        # The flat top needs little of the row.
        run[-1] = run[-2] + (run[-1] - run[-2]) * .25
        run[-2] = run[-3] + (run[-2] - run[-3]) * .5; run[-1] = run[-2] + 1.5
        plateau = max(plateau, (run[-3] + .4 * (run[-2] - run[-3])) / run[-1])
        way = s * run[-1]
        g, h = np.interp(way, run, g), np.interp(way, run, h)
        P[:, i, 0], P[:, i, 1], P[:, i, 2] = np.cos(t) * g, h, np.sin(t) * g
    P[..., 1] = gaussian_filter1d(P[..., 1], 2.5, axis=0, mode='nearest')
    flat = P.reshape(-1, 3)
    y = P[..., 1]
    along = np.broadcast_to(u * length, y.shape)
    N = lambda *args, **more: noise(flat, *args, **more).reshape(y.shape)
    lean = 1.9 * N(15, 26, 15, seed + 20, 2)
    is_wall = smooth(foot * .9, foot * 1.12, y) * smooth(top + .1, wall + (top - wall) * .7, y)
    is_talus = 1 - smooth(foot * .85, foot * 1.1, y)
    is_cap = smooth(wall - .5, wall + .5, y) * smooth(top + .3, top - .4, y)
    d = np.zeros_like(y)
    tall = pillars(along + lean, y + .6 * N(30, 60, 30, seed + 21, 2), joints(length, mean, rng), rng, .13, .16 * mean, .075 * mean, bed)
    slim = pillars(along + lean * 1.5 + 3, y, joints(length, mean * .31, rng), rng, .10, .055 * mean, .02 * mean, bed * .6)
    d += is_wall * (tall + slim * smooth(-.35, .3, N(26, 14, 26, seed + 22, 2)))
    # Soft partings between the beds, open here and closed there.
    for level in np.cumsum(rng.uniform(.6, 1.5, 24) * bed) + foot:
        if level > wall + 1:
            break
        where = y + .5 * N(40, 80, 40, seed + 23, 1) - level
        d -= is_wall * rng.uniform(.25, .9) * ragged * np.exp(-(where / rng.uniform(.18, .5)) ** 2) * smooth(-.3, .25, N(17, 9, 17, seed + int(level * 7), 1))
    fade = .55 + .45 * smooth(-.35, .2, N(21, 7, 21, seed + 26, 2))
    if tiers:
        d += np.maximum(is_wall, is_cap) * tiers * fade * beds(y + .7 * N(20, 60, 20, seed + 24, 2), foot, top, bed * .55, rng)
    else:
        d += is_cap * 1.3 * ragged * fade * beds(y + .5 * N(12, 40, 12, seed + 25, 2), wall, top, (top - wall) / 5, rng)
    # Gullies and hard ledges in the talus, boulders resting on it.
    gully = 1 - 2 * np.abs(N(11, 70, 11, seed + 30, 3))
    d -= is_talus * smooth(-1, foot * .35, y) * 2.6 * ragged * smooth(.35, 1, gully) * (.5 + .5 * smooth(foot, foot * .3, y))
    d += is_talus * 1.7 * ragged * benches(y + 1.5 * N(24, 80, 24, seed + 31, 2), max(3.4, foot / 4.2), .7) * smooth(-.25, .3, N(30, 14, 30, seed + 32, 1))
    lift = is_talus * (1.5 * blocks(flat, 4.6, seed + 33) + .8 * blocks(flat, 2.1, seed + 34)).reshape(y.shape) * smooth(-.3, .3, N(13, 13, 13, seed + 35, 2))
    d += ragged * (.95 * N(9, 6, 9, seed + 40, 3) + .28 * N(2.2, 1.1, 2.2, seed + 41, 3))
    d *= smooth(0, .03, s)[:, None] * smooth(1, .93, s)[:, None]
    out = np.stack([np.cos(angle), np.zeros_like(angle), np.sin(angle)], -1)
    P += out[None] * d[..., None]
    P[..., 1] += lift * .8
    P += out[None] * (lift * .5)[..., None]
    # Broken pillars leave an uneven rim. Towards the middle the top evens out.
    borders = joints(length, mean * 1.4, rng)
    loss = rng.uniform(.25, 1, len(borders) - 1) * (rng.random(len(borders) - 1) < .55) * crumble
    rim = loss[np.clip(np.searchsorted(borders, u * length, side='right') - 1, 0, len(loss) - 1)]
    rim = gaussian_filter1d(rim, .5 / length * len(u), mode='wrap')
    middle = smooth(plateau, 1, s)[:, None]
    P[..., 1] -= (rim * (1 - middle) + rim.mean() * middle) * smooth(foot + (wall - foot) * .55, top, y) ** 2
    P[..., 1] += smooth(wall, top, y) * (1.1 * ragged * noise(flat, 12, 40, 12, seed + 42, 3).reshape(y.shape))
    return P, plateau


def arch(seed=71):
    """Two feet and a thin span, swept along a bent spine."""
    rng = np.random.default_rng(seed)
    u, t = grid('arch')
    spine = np.array([[-23, -2.5], [-21.5, 6], [-18.5, 15], [-12.5, 23], [-3, 27.4], [6.5, 26.4], [14, 20.8], [18.6, 12], [20.5, 4], [21, -2.5]])
    k = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(spine, axis=0).T))])
    way = t * k[-1]
    C = np.column_stack([gaussian_filter1d(np.interp(way, k, spine[:, i]), 22, mode='nearest') for i in (0, 1)])
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    M = np.column_stack([-T[:, 1], T[:, 0]])
    share = way / k[-1]
    thick = np.interp(share, [0, .12, .3, .48, .62, .8, 1], [8.2, 6.2, 4.3, 3.3, 3.0, 4.2, 7.4])
    deep = np.interp(share, [0, .12, .3, .5, .7, .88, 1], [8.8, 6.6, 4.6, 3.9, 4.1, 5.6, 8.4])
    thick, deep = gaussian_filter1d(thick, 12, mode='nearest'), gaussian_filter1d(deep, 12, mode='nearest')
    c, d = np.cos(2 * np.pi * u), np.sin(2 * np.pi * u)
    round_ = (np.abs(c) ** 2.7 + np.abs(d) ** 2.7) ** (-1 / 2.7)
    c, d = c * round_, d * round_
    P = np.stack([C[:, :1] + M[:, :1] * thick[:, None] * c, C[:, 1:] + M[:, 1:] * thick[:, None] * c, deep[:, None] * d], -1)
    out = np.stack([M[:, :1] * c, M[:, 1:] * c, np.broadcast_to(d, P.shape[:2])], -1)
    out /= np.linalg.norm(out, axis=2, keepdims=True)
    flat, y = P.reshape(-1, 3).copy(), P[..., 1]
    N = lambda *args, **more: noise(flat, *args, **more).reshape(y.shape)
    side = 1 - out[..., 1] ** 2
    e = 1.15 * N(9, 6, 9, seed, 3) + .3 * N(2.2, 1.0, 2.2, seed + 1, 3)
    e += side * .95 * (.5 + .5 * smooth(-.3, .25, N(16, 6, 16, seed + 4, 2))) * beds(y + 1.1 * N(18, 60, 18, seed + 2, 2), 0, 30, 2.6, rng)
    for level in np.cumsum(rng.uniform(1.5, 4.5, 12)):
        e -= side * .55 * np.exp(-((y + .4 * N(20, 80, 20, seed + 3, 1) - level) / .28) ** 2) * smooth(-.3, .3, N(12, 7, 12, seed + int(level * 9), 1))
    crack = np.abs(N(7, 22, 7, seed + 5, 2))
    e -= 1.2 * np.exp(-(crack / .045) ** 2) * smooth(-.2, .3, N(16, 16, 16, seed + 6, 1))
    P += out * e[..., None]
    return P, None


SHAPES = {
    'butte': lambda: standing('butte', 11, 25, 17, 2.7, 31, 74, 82, 30, .10, .24, 9.5, 8, .05),
    'mesa': lambda: standing('mesa', 23, 66, 37, 2.9, 20, 47, 55, 24, .05, .26, 11, 7, .06),
    'needle': lambda: standing('needle', 37, 7.2, 5.2, 2.4, 22, 71, 76, 17, .30, .26, 5.2, 7.5, .16, .75, 0, 12),
    'ledge': lambda: standing('ledge', 45, 25, 7.5, 2.8, 4.5, 14, 17, 5.5, .10, .26, 5.5, 3.1, .10, .75, .9, 4.5),
    'arch': arch,
}


def shade(P):
    """Normals and a cheap sky visibility from hollows of several sizes."""
    du = np.roll(P, -1, 1) - np.roll(P, 1, 1)
    ds = np.gradient(P, axis=0)
    n = np.cross(ds, du)
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    if (n[..., [0, 2]] * (P - P.mean((0, 1)))[..., [0, 2]]).sum() < 0:
        n = -n
    sky = np.ones(P.shape[:2])
    step = np.linalg.norm(du, axis=2).mean() / 2
    for metres, weight in ((.5, .8), (1.6, .9), (4.5, .8)):
        sigma = metres / step
        soft = gaussian_filter1d(gaussian_filter1d(P, sigma, axis=1, mode='wrap'), metres / np.linalg.norm(ds, axis=2).mean(), axis=0, mode='nearest')
        hollow = ((soft - P) * n).sum(2) / metres
        sky *= np.exp(-weight * np.clip(hollow, -.05, 2) * 3.2)
    return n, np.clip(sky, 0, 1)


def within(ring, points):
    """Even-odd test against a closed outline."""
    a, b = ring[None], np.roll(ring, -1, 0)[None]
    x, y = points[:, :1], points[:, 1:]
    cross = (a[..., 1] > y) != (b[..., 1] > y)
    at = a[..., 0] + (y - a[..., 1]) * (b[..., 0] - a[..., 0]) / np.where(b[..., 1] == a[..., 1], 1e-9, b[..., 1] - a[..., 1])
    return (cross & (x < at)).sum(1) % 2 == 1


def mesh(P, n, plateau, target):
    """Simplified triangles with texture coordinates taken back from the fine surface."""
    fine = P[::2, ::4]
    if plateau:
        fine = fine[:int(plateau * len(fine))]
    rows, cols = fine.shape[:2]
    v = fine.reshape(-1, 3)
    i = np.arange(rows * cols).reshape(rows, cols)
    a, b, c, d = i[:-1], np.roll(i, -1, 1)[:-1], i[1:], np.roll(i, -1, 1)[1:]
    f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([b, d, c], -1).reshape(-1, 3)])
    if plateau:
        # The flat top is triangulated on its own. Rings of slivers around a pole resist simplification.
        rim = (rows - 1) * cols + np.arange(0, cols)
        inner = np.concatenate([P[int(q * len(P)), ::256] for q in (plateau * .7 + .3, plateau * .2 + .8)] + [P[-1, :1]])
        flat = Delaunay(np.concatenate([v[rim], inner])[:, [0, 2]])
        middle = flat.points[flat.simplices].mean(1)
        inside = within(v[rim][:, [0, 2]], middle)
        top = np.concatenate([rim, len(v) + np.arange(len(inner))])[flat.simplices[inside]]
        v = np.concatenate([v, inner])
        up = np.cross(v[top[:, 1]] - v[top[:, 0]], v[top[:, 2]] - v[top[:, 0]])[:, 1] > 0
        side = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        outward = (side[:, [0, 2]] * v[f[:, 0]][:, [0, 2]]).sum() > 0
        f = np.concatenate([f, np.where((up == outward)[:, None], top, top[:, ::-1])])
    size = np.ptp(v, axis=0).max()
    q, g = fast_simplification.simplify((v / size / 10).astype(np.float32), f, target_count=target, agg=5)
    q = q.astype(float) * size * 10
    face = np.cross(q[g[:, 1]] - q[g[:, 0]], q[g[:, 2]] - q[g[:, 0]])
    tree = cKDTree(P[:, :].reshape(-1, 3))
    at = tree.query(q)[1]
    row, col = np.divmod(at, P.shape[1])
    if (face * n.reshape(-1, 3)[at[g[:, 0]]]).sum() < 0:
        g = g[:, ::-1]
    u, s = col / P.shape[1], row / (P.shape[0] - 1)
    # Triangles across the seam get a second copy of their first corners.
    span = u[g]
    wrap = (span.max(1) - span.min(1) > .5)[:, None] & (span < .5)
    key = g * 2 + wrap
    used, index = np.unique(key, return_inverse=True)
    old, more = used // 2, used % 2
    soft = gaussian_filter1d(gaussian_filter1d(n, 6, axis=1, mode='wrap'), 6, axis=0, mode='nearest').reshape(-1, 3)[at]
    return q[old], soft[old], np.column_stack([(u[old] + more) / 2, s[old]]), index.reshape(-1, 3)


def fit(name, p, n, tone, index):
    """Fits a finished model into the unit cube. Its metres are printed for the scene that places it."""
    low, high = p.min(0), p.max(0)
    size = high - low
    m = n * size
    m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
    print(name, len(index), 'triangles, metres', size.round(2))
    return dict(name=name, position=(p - (low + high) / 2) / size, normal=m, shade=tone, index=index)


def block(name, seed, count):
    """A chipped slab. Its corners share a little of the neighbouring faces, so edges catch light."""
    rng = np.random.default_rng(seed)
    q = rng.uniform(-1, 1, (count, 3))
    q = np.sign(q) * np.abs(q) ** .45 * [1, .62, .8]
    hull = ConvexHull(q)
    f = hull.simplices.copy()
    inside = (np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]]) * hull.equations[:, :3]).sum(1) < 0
    f[inside] = f[inside][:, ::-1]
    soft = np.zeros_like(q)
    for k in range(3):
        np.add.at(soft, f[:, k], hull.equations[:, :3])
    soft /= np.linalg.norm(soft, axis=1, keepdims=True) + 1e-9
    n = np.repeat(hull.equations[:, :3], 3, 0) * .75 + soft[f.ravel()] * .35
    p = q[f.ravel()]
    return fit(name, p, n / np.linalg.norm(n, axis=1, keepdims=True), .55 + .45 * smooth(-.6, .1, p[:, 1]), np.arange(len(p)).reshape(-1, 3))


def stem(path, radius, ribs, sides, rings):
    """A ribbed, round-tipped stem along a bent path. The grooves are dark, the ridges carry pale spines."""
    path = np.array(path, float)
    k = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    # Rings gather at the round tip.
    t = np.concatenate([np.linspace(0, k[-1] - radius, rings), k[-1] - radius * (1 - np.sin(np.linspace(0, np.pi / 2, 5)[1:]))])
    c = np.column_stack([np.interp(t, k, path[:, i]) for i in range(3)])
    r = np.full(len(t), radius)
    r[rings:] = radius * np.cos(np.linspace(0, np.pi / 2, 5)[1:]) + .01
    r[:rings] *= .86 + .14 * np.sin(np.linspace(.3, np.pi * .8, rings))
    way = np.gradient(c, axis=0); way /= np.linalg.norm(way, axis=1, keepdims=True)
    a = np.cross(way, [0, 0, 1.]); a /= np.linalg.norm(a, axis=1, keepdims=True)
    b = np.cross(way, a)
    turn = np.arange(sides) / sides * 2 * np.pi
    wave = np.cos(turn * ribs) if ribs else np.zeros(sides)
    rr = r[:, None] * (1 + .10 * wave)
    p = c[:, None] + a[:, None] * (np.cos(turn) * rr)[..., None] + b[:, None] * (np.sin(turn) * rr)[..., None]
    slant = turn - .55 * np.sin(turn * ribs) * -1 if ribs else turn
    tip = np.zeros(len(t)); tip[rings:] = np.sin(np.linspace(0, np.pi / 2, 5)[1:])
    n = (a[:, None] * np.cos(slant)[None, :, None] + b[:, None] * np.sin(slant)[None, :, None]) * (1 - tip[:, None, None] ** 2) ** .5 + way[:, None] * tip[:, None, None]
    tone = np.broadcast_to(.66 + .34 * wave, p.shape[:2]) * np.interp(t, [0, 1.2], [.6, 1])[:, None]
    i = np.arange(p.shape[0] * sides).reshape(-1, sides)
    q, w, e, z = i[:-1], np.roll(i, -1, 1)[:-1], i[1:], np.roll(i, -1, 1)[1:]
    f = np.concatenate([np.stack([q, w, e], -1).reshape(-1, 3), np.stack([w, z, e], -1).reshape(-1, 3)])
    p, n = p.reshape(-1, 3), n.reshape(-1, 3)
    if (np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]) * n[f[:, 0]]).sum() < 0:
        f = f[:, ::-1]
    return p, n, tone.ravel(), f


def join(pieces):
    start = np.cumsum([0] + [len(p[0]) for p in pieces])
    return [np.concatenate([p[k] for p in pieces]) for k in range(3)] + [np.concatenate([p[3] + s for p, s in zip(pieces, start)])]


def saguaro(name, arms, lean):
    ribs, sides = (0, 7) if lean else (11, 22)
    pieces = [stem([[0, -.4, 0], [.03, 2.4, 0], [0, 5.8, 0]], .30, ribs, sides, 3 if lean else 5)]
    for turn, low, reach, high in arms:
        c, s = np.cos(turn), np.sin(turn)
        bend = [[c * x, y, s * x] for x, y in ((.1, low), (reach * .62, low + .10), (reach * .93, low + .34), (reach, low + .75), (reach * 1.02, high))]
        pieces.append(stem(bend, .20, 0 if lean else 8, 6 if lean else 16, 4 if lean else 7))
    return fit(name, *join(pieces))


def yucca(name, seed=5, count=17):
    """Stiff blades in a rosette, folded along the middle and visible from both sides."""
    rng = np.random.default_rng(seed)
    pieces = []
    for i in range(count):
        turn, rise, long = i * 2.4, .25 + 1.05 * (i / count) ** .8, rng.uniform(.75, 1.1)
        way = np.array([np.cos(turn) * np.cos(rise), np.sin(rise), np.sin(turn) * np.cos(rise)])
        side = np.array([-np.sin(turn), 0, np.cos(turn)]) * .055
        up = np.cross(side, way); up /= np.linalg.norm(up)
        up *= np.sign(up[1])
        p = np.array([way * .03 - side, way * .03 + side, way * long * .55 - side * .8 + up * .02, way * long * .55 + side * .8 + up * .02, way * long - up * .05 * long])
        f = np.array([[0, 1, 2], [1, 3, 2], [2, 3, 4]])
        if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), up) < 0:
            f = f[:, ::-1]
        n = np.tile(up * .7 + [0, .3, 0], (5, 1)); tone = np.array([.35, .35, .8, .8, 1])
        pieces += [(p, n, tone, f), (p, n, tone * .8, f[:, ::-1])]
    return fit(name, *join(pieces))


def preview(shots, path):
    """Side views of the fine surfaces, for a quick look without the game."""
    out = []
    for P, n, sky in shots:
        for turn in (.5, 2.2):
            c, s = np.cos(turn), np.sin(turn)
            x, z = P[..., 0] * c + P[..., 2] * s, P[..., 2] * c - P[..., 0] * s
            nx, nz = n[..., 0] * c + n[..., 2] * s, n[..., 2] * c - n[..., 0] * s
            light = (np.clip(nx * -.62 + n[..., 1] * .6 + nz * .5, 0, 1) * .85 + .25 * (.6 + .4 * n[..., 1])) * sky
            scale = 620 / max(np.ptp(x), np.ptp(P[..., 1]) * 1.3)
            i = ((P[..., 1].max() - P[..., 1]) * scale + 10).astype(int).ravel(); j = ((x - x.min()) * scale + 10).astype(int).ravel()
            order = np.argsort(z.ravel())
            im = np.full((520, 660), .55)
            ok = (i < 519) & (j < 659)
            keep = order[ok[order]]
            for di in (0, 1):
                for dj in (0, 1):
                    im[i[keep] + di, j[keep] + dj] = light.ravel()[keep]
            out.append(im)
    rows = [np.hstack(out[k:k + 4] + [np.zeros((520, 660))] * (4 - len(out[k:k + 4]))) for k in range(0, len(out), 4)]
    Image.fromarray((np.clip(np.vstack(rows), 0, 1) ** .5 * 255).astype(np.uint8)).save(path)


if __name__ == '__main__':
    atlas, parts, shots, start = [], [], [], 0
    total = sum(ROWS.values())
    for name, make in SHAPES.items():
        P, plateau = make()
        P -= [(P[..., 0].min() + P[..., 0].max()) / 2, P[..., 1].min(), (P[..., 2].min() + P[..., 2].max()) / 2]
        size = np.ptp(P.reshape(-1, 3), axis=0)
        n, sky = shade(P)
        shots.append((P, n, sky))
        unit = n * size
        unit /= np.linalg.norm(unit, axis=2, keepdims=True)
        picture = np.dstack([128 + 127 * unit, 255 * sky])
        picture = (picture[::2, ::2] + picture[1::2, ::2] + picture[::2, 1::2] + picture[1::2, 1::2]) / 4
        atlas.append(picture)
        for suffix, target in zip(('', '-lean'), TRIANGLES[name]):
            q, m, uv, f = mesh(P, n, plateau, target)
            q = np.clip(q / size - [0, .5, 0], -.5, .5)
            m = m * size
            m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
            uv[:, 1] = (start + 2.5 + uv[:, 1] * (ROWS[name] - 5)) / total
            parts.append(dict(name=name + suffix, position=q, normal=m, uv=uv, index=f))
            print(name + suffix, len(f), 'triangles', len(q), 'points, metres', size.round(1))
        start += ROWS[name]
    parts += [block('block0', 3, 15), block('block1', 8, 13)]
    for i, arms in enumerate(([(0, 2.0, .95, 4.3), (2.9, 2.7, .85, 4.9)], [(.4, 2.5, .9, 4.0)])):
        parts += [saguaro(f'saguaro{i}', arms, False), saguaro(f'saguaro{i}-lean', arms, True)]
    parts.append(yucca('yucca'))
    Image.fromarray(np.clip(np.vstack(atlas), 0, 255).astype(np.uint8), 'RGBA').save(ROOT / 'assets-src/atlas/canyon.d.png')
    glb.write(ROOT / 'assets-src/models/canyon.glb', parts)
    if len(sys.argv) > 1:
        preview(shots, sys.argv[1])
