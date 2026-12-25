"""Crust of the lava flows of Caldera Rift: assets-src/atlas/lava.d.png, a repeating field of drifting plates.

R, G  tilt of the surface (normal x and z)
B     distance to the open seams between the plates, 0 in the seam
A     distance to the hairline cracks inside a plate, 0 in the crack

Large plates come from a warped cell pattern. Pressure lifts their rims, and ropes fold across them.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2]
N = 512


def noise(cells, seed, octaves=4, gain=.5):
    """Periodic value noise in about [-1, 1]."""
    total, amp, norm = np.zeros((N, N)), 1., 0.
    for o in range(octaves):
        c = cells * 2 ** o
        grid = np.random.default_rng(seed * 31 + o).uniform(-1, 1, (c, c))
        t = np.arange(N) * c / N
        i = t.astype(int); f = t - i; u = f * f * (3 - 2 * f)
        a, b = i % c, (i + 1) % c
        rows = grid[:, a] * (1 - u) + grid[:, b] * u
        total += amp * (rows[a] * (1 - u[:, None]) + rows[b] * u[:, None])
        norm += amp; amp *= gain
    return total / norm


def seams(cells, jitter, warp, seed):
    """Distance to the nearest cell border in cell widths, and a random number per cell."""
    rng = np.random.default_rng(seed)
    gx, gy = np.meshgrid(np.arange(cells), np.arange(cells))
    p = np.stack([gx + .5 + (gy % 2) * .5, gy + .5], -1).reshape(-1, 2) + rng.uniform(-jitter, jitter, (cells * cells, 2))
    tone = rng.uniform(0, 1, len(p))
    shifts = np.array([[i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]) * cells
    seeds = (p[None] + shifts[:, None]).reshape(-1, 2)
    y, x = np.meshgrid(np.arange(N) * cells / N, np.arange(N) * cells / N, indexing='ij')
    at = np.stack([x + warp * noise(cells, seed + 1, 5), y + warp * noise(cells, seed + 2, 5)], -1).reshape(-1, 2)
    d, k = cKDTree(seeds).query(at, k=4)
    near = seeds[k[:, 0]]
    border = np.full(len(at), 9.)
    for n in range(1, 4):
        other = seeds[k[:, n]]
        way = other - near
        border = np.minimum(border, ((near + other) / 2 - at) @ np.array([1., 0]) * way[:, 0] / np.linalg.norm(way, axis=1)
                            + ((near + other) / 2 - at) @ np.array([0, 1.]) * way[:, 1] / np.linalg.norm(way, axis=1))
    return border.reshape(N, N), tone[k[:, 0] % len(p)].reshape(N, N)


smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
wide, tone = seams(6, .42, .34, 5)
fine, _ = seams(19, .42, .45, 9)
hair = np.minimum(fine * 2.6, 1) + .55 * smooth(-.1, .5, noise(5, 21, 3))
# Ropes fold across the way the plate moved, a little different on each.
y, x = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij')
bend = 1.1 * noise(4, 33, 3) + .35 * tone
ropes = np.sin(2 * np.pi * (9 * y + bend * 2.2)) * smooth(.45, .75, tone)
height = 3.2 * smooth(0, .16, wide) - 1.5 * smooth(.10, .42, wide) + .55 * ropes * smooth(.08, .2, wide) + 1.5 * tone \
    + 1.3 * noise(16, 41, 5, .62) - .9 * (1 - smooth(0, .22, hair))
height = gaussian_filter(height, .7, mode='wrap')
dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 1.15
dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 1.15
size = np.sqrt(dx * dx + dy * dy + 1)
pack = lambda v: np.clip(np.round(v), 0, 255).astype(np.uint8)
image = np.dstack([pack(128 - 127 * dx / size), pack(128 - 127 * dy / size), pack(255 * np.clip(wide / .5, 0, 1) ** .8), pack(255 * np.clip(hair, 0, 1))])
Image.fromarray(image, 'RGBA').save(ROOT / 'assets-src/atlas/lava.d.png')
if len(sys.argv) > 1:
    Image.fromarray(np.vstack([np.hstack([image[..., c] for c in (0, 1)]), np.hstack([image[..., c] for c in (2, 3)])])).save(sys.argv[1])
