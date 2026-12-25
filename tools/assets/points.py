"""Liest glTF-Quellen und tastet ihre Oberfläche als farbige Punkte ab. Karten und Fernbilder entstehen daraus ohne Renderer."""
import json
from pathlib import Path
import numpy as np
from numba import njit
from PIL import Image

RAW = Path(__file__).resolve().parents[2] / 'assets-src/raw'
KINDS = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def linear(c):
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


class Source:
    def __init__(self, name):
        self.folder = RAW / name
        self.doc = json.loads((self.folder / 'model.gltf').read_text())
        self.data = [np.fromfile(self.folder / b['uri'], np.uint8) for b in self.doc['buffers']]
        self.images = {}

    def read(self, index):
        a = self.doc['accessors'][index]
        v = self.doc['bufferViews'][a['bufferView']]
        kind, w = np.dtype(KINDS[a['componentType']]), WIDTH[a['type']]
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = self.data[v['buffer']]
        stride = v.get('byteStride', kind.itemsize * w)
        if stride == kind.itemsize * w:
            return raw[start:start + a['count'] * stride].view(kind).reshape(a['count'], w)
        rows = np.lib.stride_tricks.as_strided(raw[start:], (a['count'], kind.itemsize * w), (stride, 1))
        return np.ascontiguousarray(rows).view(kind).reshape(a['count'], w)

    def image(self, index):
        if index not in self.images:
            uri = self.doc['images'][self.doc['textures'][index]['source']]['uri']
            self.images[index] = linear(np.asarray(Image.open(self.folder / uri).convert('RGB'), np.float32) / 255).astype(np.float32)
        return self.images[index]

    def meshes(self):
        """name, Liste aus (Material, Punkte, UV, Dreiecke, Farbtextur). Y zeigt nach oben."""
        for node in self.doc['nodes']:
            if 'mesh' not in node:
                continue
            parts = []
            for prim in self.doc['meshes'][node['mesh']]['primitives']:
                m = self.doc['materials'][prim['material']]
                p = self.read(prim['attributes']['POSITION']).astype(np.float32)
                uv = next((self.read(i) for k, i in sorted(prim['attributes'].items()) if k.startswith('TEXCOORD')), np.zeros((len(p), 2))).astype(np.float32)
                f = self.read(prim['indices']).reshape(-1, 3).astype(np.int64)
                parts.append((m['name'], p, uv, f, self.image(m['pbrMetallicRoughness']['baseColorTexture']['index'])))
            yield node['name'], parts


def scatter(parts, count, seed=1, weight=lambda name: 1.):
    """Gleichmässig nach Fläche verteilte Punkte: Ort, Normale, Farbe, Materialnummer."""
    rng = np.random.default_rng(seed)
    faces = []
    for name, p, uv, f, image in parts:
        a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]
        n = np.cross(b - a, c - a)
        faces.append((n, np.linalg.norm(n, axis=1) * weight(name)))
    total = sum(area.sum() for _, area in faces)
    out = [[], [], [], []]
    for k, ((name, p, uv, f, image), (n, area)) in enumerate(zip(parts, faces)):
        share = int(count * area.sum() / total)
        if not share:
            continue
        cdf = np.cumsum(area); cdf /= cdf[-1]
        pick = np.searchsorted(cdf, (np.arange(share) + rng.random(share)) / share).clip(0, len(f) - 1)
        u, v = rng.random(share, np.float32), rng.random(share, np.float32)
        flip = u + v > 1; u[flip] = 1 - u[flip]; v[flip] = 1 - v[flip]
        t = f[pick]
        def mix(x):
            return x[t[:, 0]] * (1 - u - v)[:, None] + x[t[:, 1]] * u[:, None] + x[t[:, 2]] * v[:, None]
        at = mix(uv) % 1
        h, w = image.shape[:2]
        colour = image[(at[:, 1] * h).astype(int) % h, (at[:, 0] * w).astype(int) % w]
        normal = n[pick] / np.maximum(np.linalg.norm(n[pick], axis=1, keepdims=True), 1e-12)
        for store, value in zip(out, (mix(p), normal.astype(np.float32), colour, np.full(share, k, np.uint8))):
            store.append(value)
    return [np.concatenate(o) for o in out]


@njit(cache=True)
def splat(x, y, depth, colour, w, h, near):
    """Punktwolke in ein Bild: vorderste Schicht je Bildpunkt gemittelt. Liefert Farbe, Treffer, Tiefe."""
    z = np.full((h, w), 1e9, np.float32)
    for i in range(len(x)):
        a, b = int(np.floor(x[i])), int(np.floor(y[i]))
        if 0 <= a < w and 0 <= b < h and depth[i] < z[b, a]:
            z[b, a] = depth[i]
    total = np.zeros((h, w, colour.shape[1]), np.float32)
    hits = np.zeros((h, w), np.float32)
    for i in range(len(x)):
        a, b = int(np.floor(x[i])), int(np.floor(y[i]))
        if 0 <= a < w and 0 <= b < h and depth[i] <= z[b, a] + near:
            total[b, a] += colour[i]
            hits[b, a] += 1
    return total, hits, z


def picture(x, y, depth, colour, w, h, near, sharp=2):
    """Farbe und Deckung mit Kantenglättung aus einem mehrfach grösseren Bild."""
    total, hits, _ = splat((x * sharp).astype(np.float32), (y * sharp).astype(np.float32), depth.astype(np.float32),
                           colour.astype(np.float32), w * sharp, h * sharp, near)
    filled = hits > 0
    c = np.where(filled[..., None], total / np.maximum(hits, 1)[..., None], 0)
    def shrink(a):
        return a.reshape(h, sharp, w, sharp, -1).mean((1, 3))
    cover = shrink(filled.astype(np.float32))
    return shrink(c) / np.maximum(cover, 1e-6), cover[..., 0]


def bleed(colour, cover, rounds=24):
    """Farbe über den Rand hinausziehen, damit kleinere Mipstufen keinen Saum zeigen."""
    c = colour * cover[..., None]; a = cover.copy()
    levels = [(c, a)]
    while min(levels[-1][1].shape) > 1:
        c, a = levels[-1]
        h, w = a.shape
        c = np.pad(c, ((0, h % 2), (0, w % 2), (0, 0))); a = np.pad(a, ((0, h % 2), (0, w % 2)))
        c = c.reshape(c.shape[0] // 2, 2, c.shape[1] // 2, 2, -1).mean((1, 3))
        a = a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2).mean((1, 3))
        levels.append((c, a))
    fill = levels[-1][0] / np.maximum(levels[-1][1], 1e-6)[..., None]
    for c, a in levels[-2::-1]:
        up = np.repeat(np.repeat(fill, 2, 0), 2, 1)[:a.shape[0], :a.shape[1]]
        fill = c + up * (1 - np.minimum(a, 1))[..., None]
        fill = np.where(a[..., None] > .999, c / np.maximum(a, 1e-6)[..., None], fill)
    return fill
