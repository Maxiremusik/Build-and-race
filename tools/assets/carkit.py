"""Gemeinsame Teile der fünf Autos: Materialien, Räder, Fahrer, Verdeckung, Ausgabe.

Meter, Nase in +z, links in +x. Radlage, Augpunkt und Hüllmasse entsprechen
client/graphics/cars.js und dürfen sich nicht verschieben.
"""
from multiprocessing import get_context
from pathlib import Path
from traceback import format_exc
import numpy as np
import bpy  # stellt mathutils bereit
from mathutils.bvhtree import BVHTree
from mathutils import Vector
import glb
from sculpt import *

ROOT = Path(__file__).resolve().parents[2]

# Farbe (sRGB), Rauheit, Metall, Klarlack. Der Lack selbst wird im Spiel gefärbt.
FINISH = {
    'paint': ('ffffff', .34, .0, 1), 'gap': ('020203', .9, 0, 0), 'dark': ('08090a', .85, 0, 0), 'gloss': ('0b0c0e', .16, 0, .6),
    'plastic': ('1a1c1f', .62, 0, 0), 'carbon': ('15171a', .34, .1, .7), 'mesh': ('0c0d0f', .55, .3, 0), 'alloy': ('a9adb0', .32, .9, 0),
    'silver': ('c9ccce', .24, .95, .3), 'chrome': ('e4e6e8', .07, 1, 0), 'steel': ('6f757a', .38, .9, 0), 'black alloy': ('24262a', .3, .7, .5), 'gunmetal': ('9da1a6', .34, .55, .4),
    'bronze': ('8a6a43', .32, .85, .3), 'rubber': ('141516', .82, 0, 0), 'wall': ('1b1c1e', .72, 0, 0), 'letter': ('b9b9b4', .7, 0, 0),
    'disc': ('8b8f92', .28, .9, 0), 'bed': ('33363a', .42, .8, 0), 'caliper': ('c22a1c', .35, .1, .6), 'cabin': ('4a4e55', .8, 0, 0), 'leather': ('23262a', .55, 0, 0),
    'cloth': ('343941', .92, 0, 0), 'tan': ('7a5436', .55, 0, 0), 'wood': ('6b3516', .22, 0, .9), 'red': ('a3221c', .6, 0, 0), 'ivory': ('ece2c8', .4, 0, .8),
    'suit': ('262b33', .85, 0, 0), 'suit trim': ('d8dadb', .8, 0, 0), 'helmet': ('eceae4', .22, 0, 1), 'visor': ('0a0d12', .08, .3, 1),
    'glove': ('15171a', .8, 0, 0), 'belt': ('b3261e', .75, 0, 0), 'reflector': ('d9dde0', .16, 1, 0), 'orange': ('d9822b', .4, 0, 0),
    'red glass': ('5a0a0c', .12, 0, .6), 'amber': ('c46a12', .2, 0, .5), 'screen': ('0d1a22', .2, 0, .4), 'yellow': ('d8b12c', .45, 0, .3),
    # Leuchtende Teile: der Code im Farbkanal A schaltet sie.
    'lamp': ('fff4e0', .1, 0, 0), 'drl': ('e9f4ff', .1, 0, 0), 'tail': ('ff2418', .2, 0, 0), 'glow': ('9fd8ff', .3, 0, 0),
}
INSIDE = ('cabin', 'leather', 'cloth', 'tan', 'wood', 'screen')
CODE = {'paint': 1, 'lamp': .5, 'drl': .5, 'tail': .25, 'glow': .75}


def linear(hexa):
    c = np.array([int(hexa[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def occlusion(part, blockers, reach=.7, rays=40):
    """Verdeckung je Ecke gegen alle Teile und den Boden."""
    base = 0
    verts, faces = [], []
    for b in blockers:
        verts += b['v'].tolist(); faces += (b['faces'] + base).tolist(); base += len(b['v'])
    tree = BVHTree.FromPolygons(verts, faces)
    i = np.arange(rays) + .5
    r, a = np.sqrt(i / rays), i * 2.39996
    d = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - i / rays)], 1)
    out = np.empty(len(part['v']))
    for k, (v, n) in enumerate(zip(part['v'], part['n'])):
        t = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); t /= np.linalg.norm(t)
        world = d @ np.stack([t, np.cross(n, t), n])
        o = Vector(v + n * .006)
        hidden = 0
        for w in world:
            hit = tree.ray_cast(o, Vector(w), reach)[3]
            floor = o.y / -w[1] if w[1] < -1e-3 else 9
            hidden += max(1 - (hit / reach) ** 1.5 if hit is not None else 0, .75 * max(0, 1 - floor / 1.2))
        out[k] = 1 - hidden / rays
    return np.clip(out, 0, 1)


def output(name, parts, blockers=None, shade=True, extras=None):
    p = join(parts) if isinstance(parts, list) else parts
    ao = occlusion(p, blockers or [p]) if shade else np.ones(len(p['v']))
    color, tone = np.zeros((len(p['v']), 4)), np.zeros((len(p['v']), 4))
    for finish in np.unique(p['finish'].astype(str)):
        at = p['finish'] == finish
        hexa, rough, metal, coat = FINISH[finish]
        color[at] = [*linear(hexa), CODE.get(finish, 0)]
        tone[at, :3] = rough, metal, coat
    # Durch die Scheiben fällt von allen Seiten Licht: Innen bleibt es nie ganz dunkel.
    inside = np.isin(p['finish'].astype(str), INSIDE)
    tone[:, 3] = np.where(inside, .55 + .45 * ao, ao)
    return dict(name=name, index=p['faces'], position=p['v'], normal=p['n'], color=color, tone=tone, extras=extras)


def strokes(u, v, lines, width):
    """Ziffern aus geraden Strichen."""
    d = np.full_like(u, 9.)
    for (a, b), (c, e) in lines:
        t = np.clip(((u - a) * (c - a) + (v - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2), 0, 1)
        d = np.minimum(d, np.maximum(np.abs(u - a - t * (c - a)), np.abs(v - b - t * (e - b))) - width)
    return d


def tyre(radius, bead, width, offset, grooves=3, detail=1, knobs=0):
    """Reifen mit runder Schulter, Rillen und beschrifteter Flanke. x zeigt nach aussen."""
    R, w, b = radius, width / 2, bead * radius
    side = lambda s: [(b - .012, s * w * .80), (b + .004, s * w * .93), (b + (R - b) * .28, s * w * 1.0), (b + (R - b) * .62, s * w * .985),
                      (R - .022, s * w * .90), (R - .007, s * w * .80)]
    crown = [(R, w * .70)]
    if detail and grooves:
        for i in range(grooves):
            c = w * .62 * (1 - 2 * i / (grooves - 1)) if grooves > 1 else 0
            g = .006
            crown += [(R, c + g), (R - .009, c + g * .8), (R - .009, c - g * .8), (R, c - g)]
    crown += [(R, -w * .70)]
    profile = [*side(1), *crown, *side(-1)[::-1]]
    names = ['wall'] * 5 + ['rubber'] * (len(crown) + 1) + ['wall'] * 5
    seg = 48 if detail else 20
    parts = [lathe(profile, names, seg, sharp=.5)]
    if detail:
        # Erhabene Schriftbögen auf der Flanke, ohne lesbare Marke.
        y = b + (R - b) * .45
        for k in range(2):
            for i in range(7):
                a = k * np.pi + (i - 3) * .115
                parts.append(block((.0016, .017, .011 + .010 * ((i * 5) % 3 == 0)), 'letter', (w * 1.0, y * np.cos(a), y * np.sin(a)), turn(a), .0005))
    for i in range(knobs):
        a = 2 * np.pi * i / knobs
        for s in (-1, 1):
            t = a + (s > 0) * np.pi / knobs
            parts.append(block((w * .52, .020, R * 2.6 / knobs), 'rubber', (s * w * .66, (R - .008) * np.cos(t), (R - .008) * np.sin(t)), turn(t) @ turn(0, s * .25), .003))
    return [move(p, (offset, 0, 0)) for p in parts]


def rim(radius, bead, width, offset, spoke, count, finish='silver', detail=1, dish=.03, lip='alloy', nut='steel', faces=2600):
    """Felge: gedrehtes Bett und eine als Feld geformte Speichenkrone. spoke(r, t) = halbe Breite über dem Radius."""
    b, w = bead * radius, width / 2
    # Von vorn sieht man zwischen den Speichen auf die Innenseite des Betts, von hinten auf das hintere Horn.
    barrel = [(b + .006, w * .86), (b + .006, w * .90), (b - .012, w * .905), (b - .016, w * .80), (b - .040, w * .45), (b - .036, -w * .6), (b - .018, -w * .80), (b - .010, -w * .90), (b + .006, -w * .90)]
    parts = [lathe(barrel, [lip] * 3 + ['bed'] * 3 + [lip] * 2, 40 if detail else 20, hollow=True)]
    face = w * .80
    period = 2 * np.pi / count
    def crown(x, y, z):
        r = np.hypot(y, z)
        a = np.arctan2(z, y)
        t = (a + period / 2) % period - period / 2
        t = np.abs(t) * r
        depth = face - dish * (1 - r / b) - .012 * step(.4, 1, r / b)
        thick = .013 + .016 * (1 - r / b)
        arms = spoke(r / b, t, r)
        f = smax(arms, r - (b - .010), .006)
        f = smin(f, r - .062, .02)                     # Nabe
        f = smin(f, np.abs(r - (b - .010)) - .007, .012)     # Anschluss am Horn
        f = smax(f, np.abs(x - depth + thick) - thick, .008)
        f = smax(f, -smax(r - .026, depth - .012 - x, .003), .004)   # Vertiefung der Zentralmutter
        return f
    h = .0045 if detail else .009
    s = solid(crown, (-w, -b, -b), (w, b, b), h, faces if detail else 420, finish, mirror=False)
    parts.append(s.part())
    parts.append(lathe([(0, face - dish + .004), (.012, face - dish + .004), (.016, face - dish), (.024, face - dish - .004), (.024, face - dish - .02)], nut, 6 if detail else 5, sharp=2))
    if detail:
        for i in range(5):
            a = 2 * np.pi * (i + .5) / 5
            parts.append(lathe([(0, .004), (.006, .004), (.007, -.004)], 'steel', 6, (face - dish - .004, .042 * np.cos(a), .042 * np.sin(a))))
    return [move(p, (offset, 0, 0)) for p in parts]


def brake(radius, bead, offset, width, caliper='caliper', detail=1):
    """Belüftete Scheibe und Sattel. Drehen sich im Spiel nicht mit, nur mit der Lenkung."""
    d, x = bead * radius * .82, offset - width * .02
    parts = [lathe([(.05, x + .035), (.075, x + .034), (.078, x + .013), (d, x + .013), (d + .002, x + .006), (d + .002, x - .010), (d, x - .016), (.07, x - .016)],
                   ['steel', 'steel', 'disc', 'steel', 'dark', 'steel', 'disc'], 36 if detail else 14)]
    if detail:
        for i in range(30):
            a, r = 2 * np.pi * i / 30, d * (.62 + .1 * (i % 3))
            parts.append(lathe([(0, .0006), (.0035, .0006)], 'dark', 6, (x + .013, r * np.cos(a), r * np.sin(a))))
    lo, hi = .52, 1.32
    def body(X, y, z):
        r, a = np.hypot(y, z), np.arctan2(z, y) - np.pi / 2 - .5
        f = smax(np.abs(r - d * .84) - d * .24, np.abs(a) * r - d * .50, .02)
        f = smax(f, np.abs(X - x) - .046, .014)
        return smax(f, -smax(smax(np.abs(r - d * .9) - d * .06, np.abs(a) * r - d * .3, .008), x + .038 - X, .004), .005)
    parts.append(solid(body, (x - .06, -d * 1.2, -d * .2), (x + .06, d * 1.1, d * 1.2), .005 if detail else .01, 420 if detail else 90, caliper, mirror=False).part())
    return parts


def wheels(car, spoke, count, bead, width=.27, offset=-.072, finish='silver', knobs=0, grooves=3, **more):
    R = car.radius
    near = tyre(R, bead, width, offset, grooves, 1, knobs) + rim(R, bead, width, offset, spoke, count, finish, **more)
    lean = tyre(R, bead, width, offset, 0, 0) + rim(R, bead, width, offset, spoke, count, finish, detail=0, **{k: v for k, v in more.items() if k != 'faces'})
    return near, lean


def driver(eye, wheel, seat, feet, q=1, lean=-.32, helmet='helmet', trim='red', part=None):
    """Fahrer in Rennoverall. eye/wheel/feet in Fahrzeugkoordinaten."""
    e, w, f = np.array(eye, float), np.array(wheel, float), np.array(feet, float)
    head = e + [0, .02, -.105]
    hip = np.array([e[0], seat, e[2] - .02])
    chest = head + [0, -.40, .02]
    pieces = []
    def torso(x, y, z):
        X = np.abs(x - e[0])
        t = rod(x, y, z, hip, chest, .150, .155)
        g = smin(t, ball(x, y, z, chest + [0, .06, 0], (.205, .15, .125)), .08)
        g = smin(g, rod(x, y, z, chest + [0, .1, 0], head + [0, -.10, 0], .065), .05)
        sh, el, ha = [.185, chest[1] + .085, chest[2] + .01], [.265, chest[1] - .13, chest[2] + .20], [.145, w[1] + .01, w[2] - .035]
        g = smin(g, rod(X, y, z, sh, el, .064, .052), .05)
        g = smin(g, rod(X, y, z, el, ha, .050, .038), .03)
        kn, an = [.15, max(hip[1], f[1]) + .24, (hip[2] * .42 + f[2] * .58)], [.12, f[1] + .06, f[2] - .04]
        g = smin(g, rod(X, y, z, [.09, hip[1], hip[2]], kn, .092, .070), .05)
        g = smin(g, rod(X, y, z, kn, an, .066, .050), .04)
        return smin(g, rod(X, y, z, an, [.12, f[1] + .03, f[2] + .12], .042, .035), .03)
    lo = np.minimum(np.minimum(hip, f), chest) - .42
    s = solid(torso, lo, np.maximum(head, f) + .32, .012, int(1500 * q), 'suit', mirror=False)
    if q > .5:
        s.cut(lambda x, y, z: smax(np.abs(np.abs(x - e[0]) - .085) - .024, chest[1] - .22 - y, .01), 'belt', size=0)
        s.cut(lambda x, y, z: np.sqrt((np.abs(x - e[0]) - .145) ** 2 + (y - w[1] - .01) ** 2 + (z - w[2] + .035) ** 2) - .085, 'glove', size=0)
    pieces.append(s.part())
    def lid(x, y, z):
        y, z = y - head[1], z - head[2]
        x = x - e[0]
        g = ball(x, y - .005, z + .01, (0, 0, 0), (.125, .145, .155))
        g = smin(g, ball(x, y + .075, z - .075, (0, 0, 0), (.088, .062, .085)), .05)      # Kinnteil
        g = smax(g, -.128 - y, .02)
        slot = smax(np.abs(y - .012) - .046, .02 - z, .01)
        g = smax(g, -smax(slot, -(g + .012), .004), .006)
        return smin(g, ball(x, y - .125, z + .05, (0, 0, 0), (.03, .022, .09)), .03)
    s = solid(lid, head - .2, head + .22, .006, int(1300 * q), helmet, mirror=False)
    s.cut(lambda x, y, z: smax(np.abs(y - head[1] - .012) - .047, head[2] + .012 - z, .004), 'visor', size=.03)
    if q > .5:
        s.cut(lambda x, y, z: smax(np.abs(np.abs(x - e[0]) - .055) - .012, head[1] + .03 - y, .003), trim, [helmet], size=.03)
    pieces.append(s.part())
    return pieces


def bucket(x, base, back, z, finish='leather', insert='cloth', q=1, width=.27, tilt=.24):
    """Sportsitz mit Wangen und Kopfstütze: x Mitte, base Sitzhöhe, back Höhe der Lehne, z Lendenpunkt."""
    def f(X, y, Z):
        X = X - x
        u, v = Z - z, y - base
        lean = u + np.clip(v, 0, 9) * tilt
        w = width - .05 * step(.25, .55, v) - .10 * step(back - base - .28, back - base - .08, v)
        shell = smax(np.abs(lean + .03 - .05 * (X / width) ** 2) - .035, np.abs(X) - w, .03)
        shell = smax(shell, v - (back - base), .06)
        cushion = smax(np.abs(v - .02 - .05 * (X / width) ** 2 - .06 * u) - .055, smax(np.abs(X) - width, np.abs(u - .24) - .27, .05), .04)
        wings = smax(np.abs(np.abs(X) - w + .02) - .035, smax(smax(-lean, lean - .13, .02), smax(v - .52, -v - .02, .03), .04), .03)
        rolls = smax(np.abs(np.abs(X) - width + .01) - .035, smax(smax(-u, u - .47, .04), smax(v - .13, -v - .05, .03), .03), .03)
        return smin(smin(shell, cushion, .03), smin(wings, rolls, .03), .025)
    s = solid(f, (x - .36, base - .12, z - .36), (x + .36, back + .04, z + .58), .011, int(1300 * q), finish, mirror=False)
    if q > .5 or insert != 'cloth':
        s.cut(lambda X, y, Z: smax(np.abs(X - x) - width * .52, base - .03 - y, .02), insert, size=0)
    return s.part()


def together(**jobs):
    """Unabhängige Schritte auf vier Prozesse verteilen, Ergebnis je Name."""
    fork, slots = get_context('fork'), get_context('fork').Semaphore(4)
    def run(job, end):
        with slots:
            try:
                result = True, job()
            except BaseException:
                result = False, format_exc()
        end.send(result)   # erst nach der Freigabe: Der Empfänger liest der Reihe nach.
    running = []
    for name, job in jobs.items():
        mine, theirs = fork.Pipe(False)
        worker = fork.Process(target=run, args=(job, theirs), daemon=True)
        worker.start(); theirs.close()
        running.append((name, mine, worker))
    out = {}
    for name, mine, worker in running:
        done, out[name] = mine.recv()
        if not done:
            raise SystemExit(f'{name}: {out[name]}')
        worker.join()
    return out


def save(name, parts):
    path = ROOT / f'assets-src/models/car-{name}.glb'
    path.parent.mkdir(parents=True, exist_ok=True)
    glb.write(path, parts)
    print(name, ', '.join(f"{p['name']} {np.asarray(p['index']).size // 3}" for p in parts), flush=True)
