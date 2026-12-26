"""Backt Pflanzen: nahe Modelle aus Astkarten, Fernbilder aus acht Richtungen, alles in einem Atlas je Art.

  python tools/assets/plants.py [fir leaf bush quiver palm grass]

assets-src/models/plant-<art>.glb   Teile near0, near1, ... und far (Bildfelder in extras)
assets-src/atlas/plant-<art>.webp   Farbe mit Deckung
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy.cluster.vq import kmeans2
import fast_simplification
import glb
from points import Source, scatter, picture, bleed, srgb

ROOT = Path(__file__).resolve().parents[2]
UP = np.array([0., 1., 0.])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Atlas:
    """Regalpackung mit Rand. Gibt je Kachel den Bereich in Texturkoordinaten zurück."""
    def __init__(self, width, height):
        self.w, self.h, self.tiles = width, height, []

    def add(self, colour, cover):
        self.tiles.append((colour, cover))
        return len(self.tiles) - 1

    def layout(self, sizes, gap):
        spots, x, y, row = [None] * len(sizes), 0, 0, 0
        for i in sorted(range(len(sizes)), key=lambda i: -sizes[i][0]):
            h, w = sizes[i]
            if x + w + gap > self.w:
                x, y, row = 0, y + row, 0
            spots[i] = (x, y)
            x += w + gap
            row = max(row, h + gap)
        return spots, y + row

    def pack(self, gap=4):
        # Passt nicht alles hinein, schrumpfen alle Kacheln gemeinsam.
        for scale in np.arange(1, .5, -.01):
            sizes = [tuple(max(4, int(n * scale)) for n in cover.shape) for _, cover in self.tiles]
            spots, used = self.layout(sizes, gap)
            if used <= self.h:
                break
        image = np.zeros((self.h, self.w, 4), np.float32)
        rects = []
        for (colour, cover), (h, w), (x, y) in zip(self.tiles, sizes, spots):
            c, a = bleed(colour, cover), cover
            if (h, w) != a.shape:
                c, a = (np.dstack([np.asarray(Image.fromarray(q[..., i].astype(np.float32)).resize((w, h), Image.BOX)) for i in range(q.shape[2])])
                        for q in (c, a[..., None]))
                a = a[..., 0]
            # Rand: dieselbe Farbe, aber durchsichtig.
            image[y:y + h + gap, x:x + w + gap, :3] = np.pad(c, ((0, gap), (0, gap), (0, 0)), 'edge')
            image[y:y + h, x:x + w, 3] = a
            rects.append((x / self.w, y / self.h, w / self.w, h / self.h))
        print(f'  Atlas {self.w}x{self.h}, belegt bis {used}, Massstab {scale:.2f}')
        return image, rects

    def save(self, path, image):
        rgb = np.where(image[..., 3:] + image[..., :3].sum(-1, keepdims=True) > 0, image[..., :3], image[..., :3].max())
        out = np.dstack([srgb(rgb), image[..., 3]])
        Image.fromarray((out * 255 + .5).clip(0, 255).astype(np.uint8), 'RGBA').save(path, lossless=True, exact=True, method=4)


class Cards:
    def __init__(self, atlas):
        self.atlas, self.quads = atlas, []

    def add(self, p, colour, origin, u, v, n, scale, near, trim=.4, min_cover=.02):
        """Projiziert Punkte auf eine Karte und merkt sich ihre Ecken. trim: Prozent, die je Seite wegfallen dürfen."""
        q = p - origin
        x, y, d = q @ u, q @ v, -(q @ n)
        x0, x1, y0, y1 = (e for a in (x, y) for e in np.percentile(a, (trim, 100 - trim)))
        w, h = max(8, int((x1 - x0) * scale)), max(8, int((y1 - y0) * scale))
        c, a = picture((x - x0) / (x1 - x0) * w, (y1 - y) / (y1 - y0) * h, d, colour, w, h, near)
        if a.mean() < min_cover:
            return
        tile = self.atlas.add(c, a)
        self.quads.append((tile, origin, u, v, n, (x0, x1, y0, y1)))

    def mesh(self, rects, normal_at, centre=None):
        pos, nor, uv, index = [], [], [], []
        for tile, o, u, v, n, (x0, x1, y0, y1) in self.quads:
            r = rects[tile]
            k = len(pos)
            for a, b in ((0, 0), (1, 0), (0, 1), (1, 1)):
                p = o + u * (x0 + (x1 - x0) * a) + v * (y0 + (y1 - y0) * b)
                pos.append(p); nor.append(normal_at(p, n)); uv.append((r[0] + r[2] * a, r[1] + r[3] * (1 - b)))
            index += [(k, k + 1, k + 2), (k + 1, k + 3, k + 2)]
        return np.array(pos), np.array(nor), np.array(uv), np.array(index)


def far_frames(atlas, p, colour, half, height, px, near, frames=8, sharp=2):
    """Ansichten aus gleichmässig verteilten Richtungen, von leicht oben."""
    ids, w, h = [], int(2 * half * px), int(height * px)
    for k in range(frames):
        a = 2 * np.pi * k / frames
        view = np.array([np.sin(a), 0., np.cos(a)])        # zeigt zum Betrachter
        right = np.array([np.cos(a), 0., -np.sin(a)])
        c, cover = picture((p @ right + half) * px, (height - p[:, 1]) * px, -(p @ view), colour, w, h, near, sharp)
        ids.append(atlas.add(c, cover))
    return ids


def trunk_mesh(atlas, parts, wanted, points, colours, triangles, px=70, taper=None):
    """Vereinfachter Stamm mit abgewickelter Rinde."""
    pos, faces, base = [], [], 0
    for name, p, uv, f, image in parts:
        if not wanted(name):
            continue
        pos.append(p); faces.append(f + base); base += len(p)
    pos, faces = np.concatenate(pos), np.concatenate(faces)
    # Gleiche Punkte verschmelzen, sonst reisst die Vereinfachung an UV-Nähten auf.
    key, back = np.unique(np.round(pos / 1e-3).astype(np.int64), axis=0, return_inverse=True)
    merged = np.zeros((len(key), 3)); merged[back.ravel()] = pos
    f = back.ravel()[faces]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    v, f = fast_simplification.simplify(merged.astype(np.float32) / 100, f, target_count=triangles, agg=6)
    v = v * 100
    lo, hi = points[:, 1].min(), points[:, 1].max()
    bins = np.linspace(lo, hi, 14)
    mid = np.array([points[np.abs(points[:, 1] - b) < (hi - lo) / 13][:, [0, 2]].mean(0) for b in bins])
    def angle(q):
        c = np.column_stack([np.interp(q[:, 1], bins, mid[:, i]) for i in (0, 1)])
        d = q[:, [0, 2]] - c
        return (np.arctan2(d[:, 1], d[:, 0]) / (2 * np.pi)) % 1, np.linalg.norm(d, axis=1)
    a, r = angle(points)
    girth = 2 * np.pi * np.median(r)
    w, h = max(48, int(girth * 1.2 * px)), int((hi - lo) * px)
    x = np.concatenate([a, a + 1]); keep = x < 1.2
    c, cover = picture(x[keep] / 1.2 * w, (hi - np.concatenate([points[:, 1]] * 2)[keep]) / (hi - lo) * h,
                       -np.concatenate([r, r])[keep], np.concatenate([colours] * 2)[keep], w, h, 1.)
    tile = atlas.add(bleed(c, cover), np.ones_like(cover))
    va, _ = angle(v)
    P, N, U, F = [], [], [], []
    normal = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3):
        np.add.at(normal, f[:, i], fn)
    normal = unit(normal)
    for t in f:
        u = va[t].copy()
        if u.max() - u.min() > .5:
            u[u < .5] += 1
        u = np.minimum(u, 1.19)
        k = len(P)
        for j in range(3):
            P.append(v[t[j]]); N.append(normal[t[j]]); U.append((u[j] / 1.2, (hi - np.clip(v[t[j], 1], lo, hi)) / (hi - lo)))
        F.append((k, k + 1, k + 2))
    return tile, np.array(P), np.array(N), np.array(U), np.array(F)


def join(cards, trunk, rects):
    """Fasst Karten und Stamm zu einem Netz zusammen und entfernt doppelte Ecken."""
    p, n, uv, f = cards
    if trunk:
        tile, tp, tn, tu, tf = trunk
        r = rects[tile]
        tu = np.column_stack([r[0] + tu[:, 0] * r[2], r[1] + tu[:, 1] * r[3]])
        # Rinde ist fest: Länge der Normalen unter 1 markiert sie für Wind und Durchleuchtung.
        f = np.concatenate([f, tf + len(p)]); p = np.concatenate([p, tp]); n = np.concatenate([n, tn]); uv = np.concatenate([uv, tu])
        leaf = np.concatenate([np.ones(len(p) - len(tp)), np.zeros(len(tp))])
    else:
        leaf = np.ones(len(p))
    rows = np.round(np.column_stack([p, n, uv, leaf]), 4)
    _, first, back = np.unique(rows, axis=0, return_index=True, return_inverse=True)
    return dict(position=p[first], normal=n[first], uv=uv[first], leaf=leaf[first], index=back.ravel()[f])


def finish(species, atlas, near, far):
    image, rects = atlas.pack()
    atlas.save(ROOT / f'assets-src/atlas/plant-{species}.webp', image)
    parts = []
    for i, (cards, trunk, normal_at) in enumerate(near):
        part = dict(name=f'near{i}', **join(cards.mesh(rects, normal_at), trunk, rects))
        part['extras'] = dict(height=float(part['position'][:, 1].max()))
        print(f'  near{i}', len(part['index']), 'Dreiecke')
        parts.append(part)
    frames = [dict(half=half, height=height, width=rects[ids[0]][2], tall=rects[ids[0]][3],
                   at=[[rects[i][0], rects[i][1]] for i in ids]) for ids, half, height in far]
    quad = dict(position=np.array([[-.5, 0, 0], [.5, 0, 0], [-.5, 1, 0], [.5, 1, 0]]), normal=np.array([[0, 0, 1.]] * 4),
                uv=np.array([[0, 1.], [1, 1], [0, 0], [1, 0]]), index=np.array([[0, 1, 2], [1, 3, 2]]))
    parts.append(dict(name='far', **quad, extras=dict(variants=frames)))
    glb.write(ROOT / f'assets-src/models/plant-{species}.glb', parts)


def grounded(p):
    foot = p[p[:, 1] < p[:, 1].min() + .12]
    return p - np.array([foot[:, 0].mean(), p[:, 1].min() + .03, foot[:, 2].mean()])


def fir():
    atlas, near, far = Atlas(2048, 1024), [], []
    meshes = {}
    for name, parts in Source('fir_sapling_medium').meshes():
        meshes['s' + name[-6]] = parts
    for k, (key, bands, sectors) in enumerate((('sa', 6, 6), ('sb', 5, 6), ('sc', 0, 0))):
        p, _, c, m = scatter(meshes[key], 5_000_000, 3 + k)
        p = grounded(p)
        h, r = p[:, 1], np.hypot(p[:, 0], p[:, 2])
        top = h.max()
        # Aussenradius je Höhe, für die Verdeckung im Inneren.
        edges = np.linspace(0, top, 25)
        reach = np.array([np.percentile(r[(h >= a) & (h <= b)], 96) if ((h >= a) & (h <= b)).sum() > 50 else .1 for a, b in zip(edges, edges[1:])])
        R = np.interp(h, (edges[1:] + edges[:-1]) / 2, reach)
        shade = (.30 + .70 * smooth(.10, .95, r / R)) * (.72 + .28 * h / top)
        green = np.array([names != 'fir_sapling_medium_twigs' for names in [q[0] for q in meshes[key]]])[m]
        tint = np.where(green[:, None], [.75, .66, .60], [.62, .80, .66])
        c = c * tint * shade[:, None]
        if bands:
            cards = Cards(atlas)
            a = np.arctan2(p[:, 0], p[:, 2])
            for i in range(3):
                t = i * np.pi / 3 + .3
                n = np.array([np.sin(t), 0., np.cos(t)]); u = np.cross(UP, n)
                inside = np.abs(p @ n) < .42 * np.maximum(R, .5)
                # Ganzer Baum: Spitze und Stammfuss müssen mit aufs Bild.
                cards.add(p[inside], c[inside], np.zeros(3), u, UP, n, 50, .3, trim=0)
            for b in range(bands):
                y0, y1 = top * (.06 + .84 * b / bands), top * (.06 + .84 * (b + 1.35) / bands)
                for s in range(sectors):
                    t = (s + .5 * (b % 2)) * 2 * np.pi / sectors
                    out = np.array([np.sin(t), 0., np.cos(t)])
                    da = np.abs((a - t + np.pi) % (2 * np.pi) - np.pi)
                    inside = (h > y0) & (h < y1) & (da < np.pi / sectors * 1.25) & (r > .30 * R)
                    if inside.sum() < 4000:
                        continue
                    n = unit(out * .78 + UP * .62); u = np.cross(UP, out); v = np.cross(n, u)
                    o = p[inside].mean(0)
                    cards.add(p[inside], c[inside], o, u, v, n, 60, .25)
            near.append((cards, None, lambda q, n: unit(np.array([q[0], .55 * np.hypot(q[0], q[2]) + .35, q[2]]))))
        half = float(np.percentile(r, 99.8))
        far.append((far_frames(atlas, p, c, half, float(top), 200 / 8.8, .2), half, float(top)))
    finish('fir', atlas, near, far)


def crown(atlas, p, c, leafy, solid, clusters, px, seed, planes=3):
    """Schalige Laubkarten um den Kronenmittelpunkt, dazu Kreuzebenen für die Mitte."""
    cards = Cards(atlas)
    centre = p[leafy].mean(0)
    rng = np.random.default_rng(seed)
    some = p[leafy][rng.integers(0, leafy.sum(), 40000)]
    seeds, _ = kmeans2(some, clusters, minit='++', seed=seed)
    for i in range(planes):
        t = i * np.pi / planes + .2
        n = np.array([np.sin(t), 0., np.cos(t)]); u = np.cross(UP, n)
        cards.add(p, c, np.zeros(3), u, UP, n, px * .8, .25, trim=0)
    d = np.stack([np.linalg.norm(p - s, axis=1) for s in seeds])
    best = d.min(0)
    for i, s in enumerate(seeds):
        inside = ~solid & (d[i] < best * 1.25) & (d[i] < np.percentile(d[i][d[i] == best], 97) * 1.1)
        out = unit((s - centre) * [1, .8, 1] + [0, .12 * np.linalg.norm(s - centre), 0] + rng.normal(0, .05, 3))
        u = unit(np.cross(UP, out) + 1e-6); v = np.cross(out, u)
        cards.add(p[inside], c[inside], s, u, v, out, px, .3)
    return cards, centre


def crown_shade(p, leafy, low=.34):
    centre = p[leafy].mean(0)
    q = (p - centre) / np.percentile(np.abs(p[leafy] - centre), 95, axis=0)
    return (low + (1 - low) * smooth(.25, 1., np.linalg.norm(q, axis=1))) * (.70 + .30 * smooth(-1, .7, q[:, 1]))


def tree(atlas, near, far, parts, seed, wood, tint, clusters, px, trunk=220, scale=1., dark=0., make_near=True, count=4_000_000, planes=3, frame=150):
    p, _, c, m = scatter(parts, count, seed)
    names = [q[0] for q in parts]
    leafy = np.array([not wood(n) for n in names])[m]
    if dark:
        keep = ~leafy | (c.max(1) > dark)
        p, c, m, leafy = p[keep], c[keep], m[keep], leafy[keep]
    shift = grounded(p) - p
    offset = shift[0]
    p = (p + offset) * scale
    shade = crown_shade(p, leafy)
    c = c * np.where(leafy[:, None], tint, [.9, .88, .85]) * np.where(leafy, shade, .55 + .45 * shade)[:, None]
    if make_near:
        thick = lambda n: wood(n) and 'branch' not in n and 'twig' not in n
        pick = np.array([thick(n) for n in names])[m]
        cards, centre = crown(atlas, p, c, leafy, pick, clusters, px, seed, planes)
        bark = None
        if trunk:
            moved = [(n, (q + offset) * scale, uv, f, im) for n, q, uv, f, im in parts]
            bark = trunk_mesh(atlas, moved, thick, p[pick], c[pick], trunk)
        near.append((cards, bark, lambda q, n, centre=centre: unit(unit(q - centre) + UP * .25)))
    half = float(np.percentile(np.hypot(p[:, 0], p[:, 2]), 99.9)); height = float(p[:, 1].max())
    far.append((far_frames(atlas, p, c, half, height, frame / height, .3), half, height))


def leaf():
    atlas, near, far = Atlas(2048, 1536), [], []
    wood = lambda n: 'leaves' not in n
    (_, small), = Source('tree_small_02').meshes()
    (_, island), = Source('island_tree_01').meshes()
    tree(atlas, near, far, island, 5, wood, [.62, .80, .52], 26, 74, 300, 1.7, .012, frame=176)
    tree(atlas, near, far, small, 6, wood, [.80, .92, .62], 24, 74, 240, 1.9, .012, frame=184)
    finish('leaf', atlas, near, far)


def bush():
    atlas, near, far = Atlas(1024, 640), [], []
    wood = lambda n: 'leaves' not in n and 'twigs' not in n
    meshes = dict(Source('searsia_burchellii').meshes())
    tree(atlas, near, far, meshes['searsia_burchellii_large_LOD0'], 7, wood, [1.25, 1.42, .92], 13, 62, 0, .62, .010, count=2_000_000, planes=2, frame=84)
    tree(atlas, near, far, meshes['searsia_burchellii_medium_LOD0'], 8, wood, [1.35, 1.42, .85], 11, 62, 0, .62, .010, count=2_000_000, planes=2, frame=84)
    meshes = dict(Source('wild_rooibos_bush').meshes())
    tree(atlas, near, far, meshes['wild_rooibos_bush_a'], 9, lambda n: n == 'wild_rooibos_bush', [1.1, 1.05, .8], 9, 90, 0, 1.9, .006, count=1_500_000, planes=2, frame=84)
    meshes = dict(Source('fern_02').meshes())
    tree(atlas, near, far, meshes['fern_02_b'], 10, lambda n: False, [.62, .78, .45], 8, 110, 0, 1.3, 0, count=1_000_000, planes=2, frame=64)
    finish('bush', atlas, near, far)


def quiver():
    atlas, near, far = Atlas(1024, 640), [], []
    wood = lambda n: 'trunk' in n
    (_, one), = Source('quiver_tree_01').meshes()
    tree(atlas, near, far, one, 11, wood, [.80, .92, .72], 14, 105, 420, 1.9, 0, count=2_500_000, planes=2, frame=190)
    finish('quiver', atlas, near, far)


def palm():
    """Eigene Palme: Wedel aus Blättchen, Stamm mit Ringen. Keine Vorlage."""
    atlas, near, far = Atlas(1024, 1024), [], []
    rng = np.random.default_rng(12)
    # Ein Wedel in der Ebene: s entlang der Rippe (0..1), t quer (Meter).
    length, S, Tt, C, W = 4.2, [], [], [], []
    def strip(s, t, colour):
        S.append(s); Tt.append(t); C.append(colour)
    for side in (-1, 1):
        for i in range(62):
            s0 = .10 + .90 * (i + rng.uniform(-.2, .2)) / 62
            reach = 1.05 * np.sin(np.pi * (.12 + .80 * s0)) ** .8 * rng.uniform(.88, 1.05)
            k = 900
            a = rng.random(k)
            width = .030 * (1 - a) ** .6 * np.minimum(1, a * 9) + .003
            along = s0 * length + a * reach * .62 + rng.uniform(-1, 1, k) * width
            across = side * a * reach * .84
            tip = smooth(.72, 1., a) * rng.uniform(.2, 1)
            green = np.array([.052, .098, .022]) * rng.uniform(.75, 1.25) * (1 + .5 * s0)
            strip(np.clip(along / length, 0, 1.18), across, green * (1 - tip[:, None]) + np.array([.20, .13, .045]) * tip[:, None])
    k = 9000
    a = rng.random(k)
    strip(a, rng.uniform(-1, 1, k) * (.045 * (1 - a) + .008), np.array([.17, .17, .06]) * rng.uniform(.8, 1.1, (k, 1)))
    S, Tt, C = np.concatenate(S), np.concatenate(Tt), np.concatenate(C)
    span, wide = 1.12, 1.02
    w, h = 176, 640
    tile_c, tile_a = picture((Tt / wide + 1) / 2 * w, (span - S) / span * h, np.abs(Tt) * .01, C, w, h, .02)
    frond = atlas.add(tile_c, tile_a)

    def curve(s, lift, droop):
        """Rippe eines Wedels als Weg nach aussen und oben."""
        t = s * length
        angle = lift - droop * s ** 1.25
        steps = np.linspace(0, 1, 60)
        dx = np.cumsum(np.cos(lift - droop * steps ** 1.25)) / 60 * length
        dy = np.cumsum(np.sin(lift - droop * steps ** 1.25)) / 60 * length
        return np.interp(s, steps, dx) + np.maximum(s - 1, 0) * length * np.cos(angle), \
            np.interp(s, steps, dy) + np.maximum(s - 1, 0) * length * np.sin(angle), angle

    def place(s, t, spec):
        yaw, lift, droop, fold, scale = spec
        x, y, angle = curve(s, lift, droop)
        sag = np.abs(t) * np.sin(fold) + .35 * t * t * s
        out, side = np.array([np.sin(yaw), 0, np.cos(yaw)]), np.array([np.cos(yaw), 0, -np.sin(yaw)])
        return scale * (np.outer(x + sag * np.sin(angle), out) + np.outer(y - sag * np.cos(angle), UP) + np.outer(t * np.cos(fold), side))

    for variant, (tall, bend) in enumerate(((8.6, .9), (6.6, -1.4))):
        n = 19 if variant == 0 else 17
        specs = [(i * 2.39996, 1.25 - 1.55 * (i / n) + rng.uniform(-.08, .08), 1.35 + .5 * (i / n), .42, rng.uniform(.84, 1.04)) for i in range(n)]
        lean = lambda y: bend * (y / tall) ** 1.8
        crown_at = np.array([lean(tall), tall, 0])
        P, N, U, L, F = [], [], [], [], []
        rows = [0, .2, .42, .62, .80, .94, span]
        points, colours = [], []
        for spec in specs:
            base = len(P)
            for s in rows:
                for t in (-wide, 0, wide):
                    q = place(np.array([s]), np.array([t * 1.]), spec)[0] + crown_at
                    P.append(q)
                    N.append(unit(unit(q - crown_at - [0, -1.2, 0]) + UP * .5))
                    U.append(('frond', (t / wide + 1) / 2, (span - s) / span)); L.append(1)
            for r in range(len(rows) - 1):
                for c in range(2):
                    a = base + r * 3 + c
                    F += [(a, a + 1, a + 3), (a + 1, a + 4, a + 3)]
            pick = rng.integers(0, len(S), 70000)
            points.append(place(S[pick], Tt[pick], spec) + crown_at)
            age = spec[1] < -.15
            colours.append(C[pick] * (np.array([2.1, 1.35, 1.1]) if age else 1.) * rng.uniform(.85, 1.1))
        # Stamm: Ringe alter Blattnarben.
        sides, levels = 9, 9
        base = len(P)
        for j in range(levels + 1):
            y = tall * j / levels
            radius = .15 + .13 * np.exp(-y * 1.6) + (.05 if j == levels else 0)
            for i in range(sides + 1):
                a = 2 * np.pi * i / sides
                P.append(np.array([lean(y) + np.cos(a) * radius, y - .05, np.sin(a) * radius])); N.append(np.array([np.cos(a), 0, np.sin(a)]))
                U.append(('bark', i / sides, 1 - j / levels)); L.append(0)
        for j in range(levels):
            for i in range(sides):
                a = base + j * (sides + 1) + i
                F += [(a, a + sides + 1, a + 1), (a + 1, a + sides + 1, a + sides + 2)]
        k = 500000
        y, a = rng.random(k) * tall, rng.random(k) * 2 * np.pi
        ring = (y * 7.5 + .25 * np.sin(a * 2 + y * 3)) % 1
        bark = np.array([.145, .112, .080]) * (.45 + .75 * smooth(.0, .35, ring) * (1 - .35 * smooth(.6, 1, ring)))[:, None] * rng.uniform(.8, 1.15, (k, 1))
        radius = .15 + .13 * np.exp(-y * 1.6)
        points.append(np.column_stack([lean(y) + np.cos(a) * radius, y, np.sin(a) * radius])); colours.append(bark)
        if variant == 0:
            tile_c, tile_a = picture(a / (2 * np.pi) * 80, (1 - y / tall) * 460, a * 0, bark, 80, 460, 1)
            bark_tile = atlas.add(tile_c, np.ones_like(tile_a))
        points, colours = np.concatenate(points), np.concatenate(colours)
        away = np.linalg.norm(points - crown_at, axis=1)
        colours = colours * (.38 + .62 * smooth(.3, 2.6, away))[:, None]
        half = float(np.percentile(np.abs(points[:, [0, 2]]), 99.9)); height = float(points[:, 1].max())
        far.append((far_frames(atlas, points, colours, half, height, 178 / height, .3, sharp=5), half, height))
        near.append((P, N, U, L, F))
    image, rects = atlas.pack()
    atlas.save(ROOT / 'assets-src/atlas/plant-palm.webp', image)
    parts = []
    for i, (P, N, U, L, F) in enumerate(near):
        at = {'frond': rects[frond], 'bark': rects[bark_tile]}
        uv = np.array([(at[k][0] + a * at[k][2], at[k][1] + b * at[k][3]) for k, a, b in U])
        parts.append(dict(name=f'near{i}', position=np.array(P), normal=np.array(N), uv=uv, leaf=np.array(L, float), index=np.array(F),
                          extras=dict(height=float(np.array(P)[:, 1].max()))))
        print(f'  near{i}', len(F), 'Dreiecke')
    frames = [dict(half=half, height=height, width=rects[ids[0]][2], tall=rects[ids[0]][3], at=[[rects[i][0], rects[i][1]] for i in ids]) for ids, half, height in far]
    quad = dict(position=np.array([[-.5, 0, 0], [.5, 0, 0], [-.5, 1, 0], [.5, 1, 0]]), normal=np.array([[0, 0, 1.]] * 4),
                uv=np.array([[0, 1.], [1, 1], [0, 0], [1, 0]]), index=np.array([[0, 1, 2], [1, 3, 2]]))
    parts.append(dict(name='far', **quad, extras=dict(variants=frames)))
    glb.write(ROOT / 'assets-src/models/plant-palm.glb', parts)


def grass():
    """Vier Büschel nebeneinander, von der Seite gesehen. Für die Halme am Strassenrand."""
    one, two = dict(Source('grass_medium_01').meshes()), dict(Source('grass_medium_02').meshes())
    picks = [(one, 'grass_medium_01_mid_a_LOD0'), (two, 'grass_medium_02_d'), (one, 'grass_medium_01_large_b_LOD0'), (two, 'grass_medium_02_e')]
    W, H = 256, 256
    image = np.zeros((H, W * 4, 4), np.float32)
    for k, (source, name) in enumerate(picks):
        p, _, c, _ = scatter(source[name], 900000, 20 + k)
        keep = c.max(1) > .012
        p, c = p[keep], c[keep]
        p = p - [(p[:, 0].min() + p[:, 0].max()) / 2, p[:, 1].min(), 0]
        s = min((W - 8) / (p[:, 0].max() - p[:, 0].min()), (H - 6) / p[:, 1].max())
        # Unten dunkler: dort steht das Büschel im eigenen Schatten.
        c = c * (.42 + .58 * smooth(0, .55, p[:, 1] / p[:, 1].max()))[:, None]
        col, cov = picture(p[:, 0] * s + W / 2, H - p[:, 1] * s, -p[:, 2], c, W, H, .03)
        image[:, k * W:(k + 1) * W, :3], image[:, k * W:(k + 1) * W, 3] = bleed(col, cov), cov
    Atlas(W * 4, H).save(ROOT / 'assets-src/atlas/plant-grass.webp', image)


if __name__ == '__main__':
    for name in sys.argv[1:] or ['fir', 'leaf', 'bush', 'quiver', 'palm', 'grass']:
        print(name)
        globals()[name]()
