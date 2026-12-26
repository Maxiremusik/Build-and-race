"""Formen als Distanzfelder: Netz bilden, verfeinern, entlang von Linien schneiden.

Ein Körper ist eine Funktion f(x, y, z), negativ innen, ungefähr in Metern.
Alle Kanten entstehen aus weichen Schnitten und haben darum echte Rundungen.
"""
import numpy as np
from numba import njit
from scipy.interpolate import Akima1DInterpolator
import fast_simplification


def smax(a, b, r):
    h = np.maximum(r - np.abs(a - b), 0) / r
    return np.maximum(a, b) + h * h * r * .25


def smin(a, b, r):
    return -smax(-a, -b, r)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, at, width):
    return np.exp(-((x - at) / width) ** 2)


def curve(*points):
    """Glatte Kurve durch Stützpunkte, aussen konstant."""
    x, y = np.array(sorted(points), float).T
    fit = Akima1DInterpolator(x, y, method='makima')
    grid = np.linspace(x[0], x[-1], 800)
    table = fit(grid)
    return lambda v: np.interp(v, grid, table)


def box(x, y, z, centre, half, r=.01, turn=None):
    p = np.stack([x - centre[0], y - centre[1], z - centre[2]])
    if turn is not None:
        p = np.tensordot(turn.T, p, 1)
    q = np.abs(p) - (np.array(half).reshape(3, *[1] * (p.ndim - 1)) - r)
    return np.sqrt((np.maximum(q, 0) ** 2).sum(0)) + np.minimum(q.max(0), 0) - r


def ball(x, y, z, centre, half):
    k = np.sqrt(((x - centre[0]) / half[0]) ** 2 + ((y - centre[1]) / half[1]) ** 2 + ((z - centre[2]) / half[2]) ** 2)
    return (k - 1) * min(half)


def rod(x, y, z, a, b, r0, r1=None):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
    r = r0 if r1 is None else r0 + (r1 - r0) * t
    return np.sqrt((x - a[0] - d[0] * t) ** 2 + (y - a[1] - d[1] * t) ** 2 + (z - a[2] - d[2] * t) ** 2) - r


def turn(ax=0, ay=0, az=0):
    c, s = np.cos, np.sin
    X = np.array([[1, 0, 0], [0, c(ax), -s(ax)], [0, s(ax), c(ax)]])
    Y = np.array([[c(ay), 0, s(ay)], [0, 1, 0], [-s(ay), 0, c(ay)]])
    Z = np.array([[c(az), -s(az), 0], [s(az), c(az), 0], [0, 0, 1]])
    return Y @ X @ Z


def poly(u, v, points, r=.02):
    """Abstand zu einem konvexen Vieleck mit runden Ecken (gegen den Uhrzeigersinn)."""
    points = np.array(points, float)
    d = None
    for a, b in zip(points, np.roll(points, -1, 0)):
        n = np.array([b[1] - a[1], a[0] - b[0]])
        n /= np.hypot(*n)
        e = (u - a[0]) * n[0] + (v - a[1]) * n[1]
        d = e if d is None else smax(d, e, r)
    return d


@njit(cache=True)
def _nets(f):
    nx, ny, nz = f.shape
    index = np.full((nx - 1, ny - 1, nz - 1), -1, np.int32)
    points = []
    for i in range(nx - 1):
        for j in range(ny - 1):
            for k in range(nz - 1):
                n = 0; sx = 0.; sy = 0.; sz = 0.
                for axis in range(3):
                    for a in range(2):
                        for b in range(2):
                            if axis == 0: p = (0, a, b); q = (1, a, b)
                            elif axis == 1: p = (a, 0, b); q = (a, 1, b)
                            else: p = (a, b, 0); q = (a, b, 1)
                            u = f[i + p[0], j + p[1], k + p[2]]; v = f[i + q[0], j + q[1], k + q[2]]
                            if (u < 0) != (v < 0):
                                t = u / (u - v); n += 1
                                sx += p[0] + t * (q[0] - p[0]); sy += p[1] + t * (q[1] - p[1]); sz += p[2] + t * (q[2] - p[2])
                if n:
                    index[i, j, k] = len(points)
                    points.append((i + sx / n, j + sy / n, k + sz / n))
    faces = []
    for i in range(nx - 1):
        for j in range(ny - 1):
            for k in range(nz - 1):
                u = f[i, j, k] < 0
                if j and k and u != (f[i + 1, j, k] < 0):
                    a, b, c, d = index[i, j - 1, k - 1], index[i, j, k - 1], index[i, j, k], index[i, j - 1, k]
                    faces.append((a, b, c) if u else (a, c, b)); faces.append((a, c, d) if u else (a, d, c))
                if i and k and u != (f[i, j + 1, k] < 0):
                    a, b, c, d = index[i - 1, j, k - 1], index[i - 1, j, k], index[i, j, k], index[i, j, k - 1]
                    faces.append((a, b, c) if u else (a, c, b)); faces.append((a, c, d) if u else (a, d, c))
                if i and j and u != (f[i, j, k + 1] < 0):
                    a, b, c, d = index[i - 1, j - 1, k], index[i, j - 1, k], index[i, j, k], index[i - 1, j, k]
                    faces.append((a, b, c) if u else (a, c, b)); faces.append((a, c, d) if u else (a, d, c))
    return np.array(points), np.array(faces)


def gradient(f, v, e=2e-4):
    x, y, z = v.T
    return np.stack([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], 1) / (2 * e)


def settle(f, v, rounds=4, limit=.02):
    """Punkte genau auf die Fläche f = 0 schieben."""
    v = v.copy()
    start = v.copy()
    for _ in range(rounds):
        g = gradient(f, v)
        d = f(*v.T)
        v -= np.clip(d / np.maximum((g * g).sum(1), .05), -limit, limit)[:, None] * g
    far = np.linalg.norm(v - start, axis=1) > limit * 1.6
    v[far] = start[far]
    return v


class Skin:
    """Netz mit einem Material je Dreieck und dem Feld, aus dem es kommt."""

    def __init__(self, f, v, faces, finish='paint'):
        self.f, self.v, self.faces = f, v, faces
        self.finish = np.full(len(faces), finish, dtype=object)

    def copy(self):
        s = Skin(self.f, self.v.copy(), self.faces.copy())
        s.finish = self.finish.copy()
        return s

    def centres(self):
        return self.v[self.faces].mean(1)

    def _split(self, marked, place):
        """Markierte Kanten teilen. `marked` und `place` arbeiten auf Punktpaaren."""
        F = self.faces
        e = np.sort(np.stack([F, np.roll(F, -1, 1)], 2).reshape(-1, 2), 1)
        unique, back = np.unique(e, axis=0, return_inverse=True)
        back = back.reshape(-1, 3)
        hit = marked(unique)
        if not hit.any():
            return
        new = np.full(len(unique), -1)
        new[hit] = len(self.v) + np.arange(hit.sum())
        self.v = np.vstack([self.v, place(unique[hit])])
        m = new[back]
        count = (m >= 0).sum(1)
        faces, finish = [F[count == 0]], [self.finish[count == 0]]
        def out(rows, *tris):
            for t in tris:
                faces.append(np.stack(t, 1)); finish.append(self.finish[rows])
        for s in range(3):
            i, j, k = s, (s + 1) % 3, (s + 2) % 3
            one = (count == 1) & (m[:, i] >= 0)
            a, b, c, p = F[one, i], F[one, j], F[one, k], m[one, i]
            out(one, (a, p, c), (p, b, c))
            two = (count == 2) & (m[:, i] < 0)          # Kanten jk und ki geteilt, Ecke c allein
            a, b, c, q, r = F[two, i], F[two, j], F[two, k], m[two, j], m[two, k]
            out(two, (c, r, q), (a, b, q), (a, q, r))
        three = count == 3
        a, b, c = F[three].T
        p, q, r = m[three].T
        out(three, (a, p, r), (p, b, q), (r, q, c), (p, q, r))
        self.faces = np.vstack(faces)
        self.finish = np.concatenate(finish)

    def refine(self, g, size, reach=.0):
        """Kanten in der Nähe von g = 0 kürzer als `size` machen."""
        for _ in range(6):
            s = g(*self.v.T)
            length = lambda e: np.linalg.norm(self.v[e[:, 0]] - self.v[e[:, 1]], axis=1)
            def marked(e):
                l = length(e)
                near = (s[e[:, 0]] * s[e[:, 1]] <= 0) | (np.minimum(np.abs(s[e[:, 0]]), np.abs(s[e[:, 1]])) < reach + .35 * l)
                return near & (l > size)
            before = len(self.v)
            self._split(marked, lambda e: settle(self.f, self.v[e].mean(1), 3))
            if len(self.v) == before:
                break
        return self

    def cut(self, g, finish=None, only=None, size=.05, drop=False):
        """Dreiecke entlang g = 0 teilen. Innen (g < 0) bekommt `finish`, `drop` entfernt aussen."""
        if size:
            self.refine(g, size)
        s = g(*self.v.T)
        s[np.abs(s) < 4e-4] = 0
        def place(e):
            a, b = self.v[e[:, 0]], self.v[e[:, 1]]
            lo, hi = np.zeros(len(e)), np.ones(len(e))
            sa = s[e[:, 0]] < 0
            for _ in range(14):
                t = (lo + hi) / 2
                inside = g(*(a + (b - a) * t[:, None]).T) < 0
                same = inside == sa
                lo, hi = np.where(same, t, lo), np.where(same, hi, t)
            return a + (b - a) * ((lo + hi) / 2)[:, None]
        self._split(lambda e: s[e[:, 0]] * s[e[:, 1]] < 0, place)
        # Grosse Dreiecke schneiden Rundungen ab. Ihre Ecken liegen auf der Fläche, die Mitte nicht.
        inside = (g(*self.centres().T) if size else g(*self.v.T)[self.faces].mean(1)) < 0
        if drop:
            self.faces, self.finish = self.faces[inside], self.finish[inside]
        elif finish:
            self.finish[inside & (np.isin(self.finish, only) if only else True)] = finish
        return self

    def seam(self, g, within=None, width=.0046, finish='gap', only=('paint',), size=.09):
        """Fuge entlang g = 0, nur wo `within` negativ ist."""
        inside = lambda x, y, z: np.zeros_like(x) - 1 if within is None else within(x, y, z)
        def line(level):
            s = g(*self.v.T) - level
            s[np.abs(s) < 3e-4] = 0
            near = inside(*self.v.T) < 0
            def place(e):
                a, b = self.v[e[:, 0]], self.v[e[:, 1]]
                lo, hi, sa = np.zeros(len(e)), np.ones(len(e)), s[e[:, 0]] < 0
                for _ in range(14):
                    t = (lo + hi) / 2
                    same = (g(*(a + (b - a) * t[:, None]).T) - level < 0) == sa
                    lo, hi = np.where(same, t, lo), np.where(same, hi, t)
                return a + (b - a) * ((lo + hi) / 2)[:, None]
            self._split(lambda e: (s[e[:, 0]] * s[e[:, 1]] < 0) & (near[e[:, 0]] | near[e[:, 1]]), place)
        if size:
            for _ in range(5):
                s, near = g(*self.v.T), inside(*self.v.T) < 0
                before = len(self.v)
                self._split(lambda e: (s[e[:, 0]] * s[e[:, 1]] <= 0) & (near[e[:, 0]] | near[e[:, 1]])
                            & (np.linalg.norm(self.v[e[:, 0]] - self.v[e[:, 1]], axis=1) > size),
                            lambda e: settle(self.f, self.v[e].mean(1), 3))
                if len(self.v) == before:
                    break
        line(width / 2); line(-width / 2)
        c = self.centres().T
        self.finish[(np.abs(g(*c)) < width / 2) & (inside(*c) < 0) & np.isin(self.finish, only)] = finish
        return self

    def keep(self, mask):
        self.faces, self.finish = self.faces[mask], self.finish[mask]
        return self

    def part(self, fields=None):
        """Einzelne Ecken je Material, Normalen aus dem Feld (oder je Material aus `fields`)."""
        names, code = np.unique(self.finish.astype(str), return_inverse=True)
        key = self.faces * len(names) + code[:, None]
        used, index = np.unique(key, return_inverse=True)
        v = self.v[used // len(names)]
        n, finish = gradient(self.f, v), names[used % len(names)]
        for name, f in (fields or {}).items():
            at = finish == name
            if at.any():
                n[at] = gradient(f, v[at])
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
        return dict(v=v, n=n, faces=index.reshape(-1, 3), finish=finish.astype(object))


def solid(f, lo, hi, h, faces, finish='paint', mirror=True):
    """f = 0 vernetzen, auf `faces` Dreiecke vereinfachen. mirror: nur x > 0 rechnen."""
    lo, hi = np.array(lo, float) - 2 * h, np.array(hi, float) + 2 * h
    if mirror:
        lo[0] = -1.5 * h
    n = (np.ceil((hi - lo) / h / 4).astype(int) + 1) * 4 + 1
    grid = [lo[i] + h * np.arange(n[i]) for i in range(3)]
    # Grob abtasten und nur in der Nähe der Fläche fein rechnen.
    coarse = np.stack(np.meshgrid(*[g[::4] for g in grid], indexing='ij'), -1).reshape(-1, 3)
    rough = f(*coarse.T).reshape([len(g[::4]) for g in grid])
    values = np.repeat(np.repeat(np.repeat(rough, 4, 0), 4, 1), 4, 2)[:n[0], :n[1], :n[2]].astype(np.float32)
    near = np.zeros(rough.shape, bool)
    cell = np.abs(rough) < 4 * h * 2.6
    near |= cell
    for axis in range(3):
        shifted = np.roll(cell, -1, axis); near |= shifted
    mask = np.repeat(np.repeat(np.repeat(near, 4, 0), 4, 1), 4, 2)[:n[0], :n[1], :n[2]]
    i, j, k = np.nonzero(mask)
    for s in range(0, len(i), 400000):
        q = slice(s, s + 400000)
        values[i[q], j[q], k[q]] = f(grid[0][i[q]], grid[1][j[q]], grid[2][k[q]])
    values[values == 0] = 1e-6
    v, F = _nets(values)
    v = lo + v * h
    if mirror:
        middle = np.abs(v[:, 0]) < h * .5
        v[middle, 0] = 0
        keep = (v[F][:, :, 0] >= 0).all(1) & ~middle[F].all(1)
        F = F[keep]
        used, F = np.unique(F, return_inverse=True)
        v, F = v[used], F.reshape(-1, 3)
    v = settle(f, v)
    if mirror:
        v[np.abs(v[:, 0]) < h * .3, 0] = 0
    target = faces // 2 if mirror else faces
    if len(F) > target:
        # Der Vereinfacher rechnet mit festen Schwellen: im grössten Massstab, der das Ziel erreicht.
        for scale in (30, 10, 3, 1, .3, .1, .03):
            w, G = fast_simplification.simplify((v * scale).astype(np.float32), F.astype(np.int32), target_count=target, agg=5, preserve_border=mirror)
            if len(G) < target * 1.15:
                break
        v, F = w.astype(float) / scale, G
        v = settle(f, v)
    if mirror:
        edge = np.abs(v[:, 0]) < 2e-3
        v[edge, 0] = 0
        other = v * [-1, 1, 1]
        index = np.where(edge, np.arange(len(v)), np.arange(len(v)) + len(v))
        v, F = np.vstack([v, other]), np.vstack([F, index[F][:, ::-1]])
        used, F = np.unique(F, return_inverse=True)
        v, F = v[used], F.reshape(-1, 3)
    return Skin(f, v, F, finish)


# Kleine Teile ohne Feld ------------------------------------------------------

def _piece(v, n, faces, finish):
    v, n = np.asarray(v, float), np.asarray(n, float)
    n = n / np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
    return dict(v=v, n=n, faces=np.asarray(faces, int), finish=np.full(len(v), finish, dtype=object))


def move(part, at=(0, 0, 0), rot=None, scale=1):
    v, n = part['v'] * scale, part['n'] / np.asarray(scale, float)
    n = n / np.linalg.norm(n, axis=1)[:, None]
    if rot is not None:
        v, n = v @ rot.T, n @ rot.T
    return dict(part, v=v + np.array(at), n=n)


def mirrored(part):
    return dict(part, v=part['v'] * [-1, 1, 1], n=part['n'] * [-1, 1, 1], faces=part['faces'][:, ::-1])


def join(parts):
    v, n, faces, finish, base = [], [], [], [], 0
    for p in parts:
        v.append(p['v']); n.append(p['n']); faces.append(p['faces'] + base); finish.append(p['finish']); base += len(p['v'])
    return dict(v=np.vstack(v), n=np.vstack(n), faces=np.vstack(faces), finish=np.concatenate(finish))


def block(size, finish, at=(0, 0, 0), rot=None, bevel=.004):
    """Quader mit gefasten Kanten: 24 Ecken, Normalen leicht nach aussen gekippt."""
    v, n, F = [], [], []
    half = np.array(size, float) / 2
    b = min(bevel, half.min() * .8)
    for axis in range(3):
        for sign in (-1, 1):
            u, w = (axis + 1) % 3, (axis + 2) % 3
            k = len(v)
            for su, sw in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p, m = np.zeros(3), np.zeros(3)
                p[axis], p[u], p[w] = sign * half[axis], su * (half[u] - b), sw * (half[w] - b)
                m[axis] = sign
                v.append(p); n.append(m)
            F += [(k, k + 1, k + 2), (k, k + 2, k + 3)] if sign > 0 else [(k, k + 2, k + 1), (k, k + 3, k + 2)]
    # Fasen und Ecken schliessen.
    v, n = np.array(v), np.array(n)
    corner = {}
    for i, (p, m) in enumerate(zip(v, n)):
        corner.setdefault(tuple(np.sign(p).astype(int)), {})[int(np.abs(m).argmax())] = i
    for key, c in corner.items():
        t = (c[0], c[1], c[2])
        F.append(t if np.prod(key) > 0 else t[::-1])
        for axis in range(3):
            if key[axis] < 0:
                other = tuple(1 if i == axis else s for i, s in enumerate(key))
                p, q = (axis + 1) % 3, (axis + 2) % 3
                F += [(c[p], corner[other][p], corner[other][q]), (c[p], corner[other][q], c[q])]
    F = np.array(F)
    a, b, c = (v[F[:, i]] for i in range(3))
    wrong = (np.cross(b - a, c - a) * n[F].sum(1)).sum(1) < 0
    F[wrong] = F[wrong][:, ::-1]
    return move(_piece(v, n, F, finish), at, rot)


def lathe(profile, finish, segments=32, at=(0, 0, 0), rot=None, sharp=.6, hollow=False):
    """Profil [(Radius, x)] um die x-Achse drehen. finish: Name oder Liste je Abschnitt.

    Die Flächen zeigen nach aussen, egal in welcher Richtung das Profil läuft. hollow: nach innen,
    für Schalen, in die man hineinsieht."""
    P = np.array(profile, float)
    turned = np.sum((P[:-1, 0] ** 2 + P[:-1, 0] * P[1:, 0] + P[1:, 0] ** 2) * np.diff(P[:, 1])) <= 1e-12
    if turned != hollow:
        P = P[::-1]
        finish = finish if isinstance(finish, str) else finish[::-1]
    parts = []
    a = np.linspace(0, 2 * np.pi, segments + 1)
    d = np.diff(P, axis=0)
    normal = np.stack([d[:, 1], -d[:, 0]], 1)   # (radial, axial)
    normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-9)[:, None]
    for i in range(len(d)):
        n0 = normal[i] + (normal[i - 1] if i and normal[i] @ normal[i - 1] > sharp else 0)
        n1 = normal[i] + (normal[i + 1] if i + 1 < len(d) and normal[i] @ normal[i + 1] > sharp else 0)
        v, n = [], []
        for (r, x), m in ((P[i], n0), (P[i + 1], n1)):
            v.append(np.stack([np.full_like(a, x), r * np.cos(a), r * np.sin(a)], 1))
            n.append(np.stack([np.full_like(a, m[1]), m[0] * np.cos(a), m[0] * np.sin(a)], 1))
        k = np.arange(segments); s = segments + 1
        F = []
        if P[i, 0] > 1e-6: F.append(np.stack([k, k + 1, k + s], 1))
        if P[i + 1, 0] > 1e-6: F.append(np.stack([k + 1, k + s + 1, k + s], 1))
        parts.append(_piece(np.vstack(v), np.vstack(n), np.vstack(F), finish if isinstance(finish, str) else finish[i]))
    return move(join(parts), at, rot)


def tube(path, radius, finish, sides=8, smooth=0, closed=False):
    """Rohr entlang eines Wegs. smooth: Zwischenpunkte je Abschnitt (Catmull-Rom)."""
    P = np.array(path, float)
    if smooth:
        Q = np.vstack([P[-1], P, P[:2]]) if closed else np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
        out = []
        for i in range(1, len(Q) - 2):
            for t in np.arange(smooth) / smooth:
                out.append(.5 * (2 * Q[i] + (Q[i + 1] - Q[i - 1]) * t + (2 * Q[i - 1] - 5 * Q[i] + 4 * Q[i + 1] - Q[i + 2]) * t * t
                                 + (3 * Q[i] - Q[i - 1] - 3 * Q[i + 1] + Q[i + 2]) * t ** 3))
        P = np.array(out if closed else out + [Q[-2]])
    n = len(P)
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    side = np.cross(T[0], [0, 1, 0] if abs(T[0][1]) < .9 else [1, 0, 0])
    a = np.arange(sides) * 2 * np.pi / sides
    v, m = [], []
    r = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, max(np.size(radius), 2)), np.broadcast_to(radius, max(np.size(radius), 2)))
    for i in range(n):
        side = side - T[i] * (side @ T[i]); side /= np.linalg.norm(side)
        up = np.cross(T[i], side)
        ring = np.cos(a)[:, None] * side + np.sin(a)[:, None] * up
        v.append(P[i] + r[i] * ring); m.append(ring)
    F = []
    for i in range(n if closed else n - 1):
        for j in range(sides):
            p, q = i * sides + j, i * sides + (j + 1) % sides
            s = ((i + 1) % n) * sides
            F += [(p, q, s + (j + 1) % sides), (p, s + (j + 1) % sides, s + j)]
    v, m = np.vstack(v), np.vstack(m)
    if not closed:
        for i, sign in ((0, -1), (n - 1, 1)):
            k = len(v)
            v = np.vstack([v, v[i * sides:i * sides + sides]]); m = np.vstack([m, np.repeat(T[i:i + 1] * sign, sides, 0)])
            F += [(k, k + j, k + j + 1)[::sign] for j in range(1, sides - 1)]
    return _piece(v, m, F, finish)


def loft(rings, finish, caps=True, sharp=.5):
    """Haut über gleich lange, geschlossene Querschnitte (Ringe × Punkte × 3), Kanten ab `sharp` bleiben hart."""
    R = np.asarray(rings, float)
    n, m = R.shape[:2]
    along = np.gradient(R, axis=0)
    side = np.roll(R, -1, 1) - R
    mid = along + np.roll(along, -1, 1)
    face = np.cross(side, mid)
    face /= np.maximum(np.linalg.norm(face, axis=2), 1e-9)[..., None]
    centre = R.mean(1, keepdims=True)
    out = np.sign(((R + side / 2 - centre) * face).sum())
    face *= out
    v, N, F = [], [], []
    for j in range(m):
        k, before, after = (j + 1) % m, face[:, j - 1], face[:, (j + 1) % m]
        near = lambda other: np.where((face[:, j] * other).sum(1, keepdims=True) > sharp, other, 0)
        base = len(v) * n
        v += [R[:, j], R[:, k]]; N += [face[:, j] + near(before), face[:, j] + near(after)]
        i = np.arange(n - 1) + base
        F += [np.stack([i, i + n, i + 1], 1), np.stack([i + 1, i + n, i + n + 1], 1)]
    F = np.vstack(F)
    if out < 0: F = F[:, ::-1]
    part = _piece(np.vstack(v), np.vstack(N), F, finish)
    if not caps:
        return part
    ends = []
    for i, inner in ((0, 1), (n - 1, n - 2)):
        way = R[i].mean(0) - R[inner].mean(0)
        c = R[i].mean(0)
        tri = np.array([(m, a, (a + 1) % m) for a in range(m)])
        if np.cross(R[i][0] - c, R[i][1] - c) @ way < 0: tri = tri[:, ::-1]
        ends.append(_piece(np.vstack([R[i], c]), np.tile(way, (m + 1, 1)), tri, finish))
    return join([part, *ends])


def plate(points, x, thick, finish, bevel=.004):
    """Flache Scheibe: Umriss in (z, y), Dicke in x, mit gefaster Kante."""
    P = np.array(points, float)
    c = P.mean(0)
    small = c + (P - c) * (1 - bevel / np.maximum(np.linalg.norm(P - c, axis=1), 1e-6))[:, None]
    ring = lambda Q, d: np.stack([np.full(len(Q), x + d), Q[:, 1], Q[:, 0]], 1)
    return loft([ring(small, -thick / 2), ring(P, -thick / 2 + bevel), ring(P, thick / 2 - bevel), ring(small, thick / 2)], finish, sharp=.8)


def foil(chord, thick, spans, finish, camber=.10, sides=9):
    """Flügelblatt: spans = [(x, y, z, Tiefe, Neigung)], Profil mit runder Nase in +z."""
    t = np.linspace(0, 1, sides)
    half = thick * 1.6 * (np.sqrt(t) - t ** 1.6 * .98)
    bow = -camber * chord * 4 * t * (1 - t)
    U = np.concatenate([.5 - t, .5 - t[-2:0:-1]]) * chord
    Y = np.concatenate([bow + half, (bow - half)[-2:0:-1]])
    rings = []
    for x, y, z, scale, tilt in spans:
        u, w = U * scale, Y * scale
        rings.append(np.stack([np.full_like(u, x), y + w * np.cos(tilt) - u * np.sin(tilt), z + u * np.cos(tilt) + w * np.sin(tilt)], 1))
    return loft(rings, finish, sharp=.3)


def spring(a, b, radius, wire, turns, finish, sides=6, steps=12):
    """Schraubenfeder zwischen zwei Punkten."""
    a, b = np.array(a, float), np.array(b, float)
    w = (b - a) / np.linalg.norm(b - a)
    u = np.cross(w, [1, 0, 0] if abs(w[0]) < .8 else [0, 0, 1]); u /= np.linalg.norm(u)
    v = np.cross(w, u)
    t = np.linspace(0, 1, int(turns * steps) + 1)
    p = 2 * np.pi * turns * t
    return tube(a + (b - a) * t[:, None] + radius * (np.cos(p)[:, None] * u + np.sin(p)[:, None] * v), wire, finish, sides)
