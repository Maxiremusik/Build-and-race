"""Offene Autos: Strandbuggy mit Rohrrahmen und Kart. Rahmen, Mechanik und Fahrer liegen frei."""
import numpy as np
from carkit import *


def flip(points, s):
    return [(s * p[0], *p[1:]) for p in points]


def arrow(a, b, width, thick, finish):
    """Flacher Lenker zwischen zwei Punkten."""
    a, b = np.array(a, float), np.array(b, float)
    w = b - a; l = np.linalg.norm(w); w /= l
    up = np.array([0, 1., 0]); side = np.cross(up, w); side /= np.linalg.norm(side); up = np.cross(w, side)
    return block((width, thick, l), finish, (a + b) / 2, np.stack([side, up, w], 1), min(width, thick) * .3)


def sheet(rows, thick, finish='paint', sharp=.4):
    """Dünnes Blech über Querschnitten (Ecken, Richtung nach innen): Enden laufen spitz aus, innen mattschwarz."""
    rings = [np.vstack([p, (p + np.array(way) * (thick if 0 < i < len(rows) - 1 else .001))[::-1]]) for i, (p, way) in enumerate(rows)]
    part, inner = loft(rings, finish, caps=False, sharp=sharp), np.array([np.broadcast_to(way, p.shape) for p, way in rows]).reshape(-1, 3)
    near = [np.abs(np.concatenate([p for p, _ in rows]) - v).sum(1).argmin() for v in part['v']]
    part['finish'][(part['n'] * inner[near]).sum(1) > .3] = 'plastic'
    return part


# Staubiger Reifen für die Ferne, dort fehlt der Strassenschmutz des nahen Materials.
FINISH['tread'] = ('2a2724', .85, 0, 0)


class Open:
    """Gemeinsamer Aufbau: Schale aus einer Formel, alles andere aus Rohren und Drehteilen.

    grid und faces: Rasterweite und Dreiecke der Schale für nah, leicht und fern. band: Reifen von aussen bis innen."""
    sit, crew, panels = 0, {}, ('paint',)

    def glazing(self, q): return None
    def cover(self): return None

    def bodywork(self, q):
        fine = q > .5
        s = solid(self.paint, *self.span, self.grid[not fine], self.faces[not fine], 'paint')
        self.colours(s, int(not fine))
        return s.part({k: self.shell for k in ('paint', 'gap', 'gloss', 'ivory')})

    def paint(self, x, y, z):
        s = self.shell(x, y, z)
        for region, depth in self.pockets:
            s = smax(s, -smax(region(x, y, z), -(self.shell(x, y, z) + depth), .005), .003)
        return smax(s, -self.hollow(x, y, z), .008)

    def screw(self, at, way):
        """Schraubenkopf auf der Aussenhaut: von `at` aus in Richtung `way` gesucht."""
        at, way = np.array(at, float), np.array(way, float)
        far = np.linspace(0, .6, 1201)
        at = at + way * far[np.argmax(self.shell(*(at[:, None] + way[:, None] * far)) > 0)]
        return lathe([(0, .0035), (.007, .003), (.011, 0), (.013, -.004)], ['steel', 'steel', 'dark'], 12, at, axis(way))

    def mark(self, s, g, finish, only, level, line=None, size=.075):
        """Fläche g < 0 färben. line: Mittellinie eines Streifens, der schmaler ist als die Dreiecke des Netzes."""
        if line:
            s.cut(lambda x, y, z: np.where((self.shell(x, y, z) > -.035) & (g(x, y, z) < .1), line(x, y, z), 1), size=0)
        s.cut(g, finish, only, size=0 if level else size)

    def ahead(self, x, y, back=False):
        z = np.linspace(-2.2, 0, 2201) if back else np.linspace(2.2, 0, 2201)
        return float(z[np.argmax(self.shell(np.full_like(z, x), np.full_like(z, y), z) < 0)])

    def far(self):
        """Ein Netz für die Ferne: Schale mit denselben Farben, Fahrer, Technik und Räder als einfache Körper."""
        s = solid(lambda x, y, z: smax(self.shell(x, y, z), -self.hollow(x, y, z), .008), *self.span, self.grid[2], self.faces[2], 'paint')
        self.colours(s, 2)
        e, r, (out, back) = np.array(self.eye), self.radius, self.band
        P = [s.part({k: self.shell for k in ('paint', 'gloss', 'ivory')}), *self.simple()]
        # In Fahrt verschwimmen die Speichen zu Ringen. Hinten ist das Rad geschlossen.
        wheel = [lathe([(r * .60, out - .012), (r * .92, out), (r, out - .05), (r, back + .05), (r * .92, back), (0, back)], 'tread', 12),
                 lathe([(0, out - .05), (r * .15, out - .05), (r * .49, out - .035), (r * .60, out - .012)], self.hub, 12, hollow=True)]
        for sx in (-1, 1):
            for z in (-self.wheel, self.wheel):
                P += [move(w, (sx * self.track, r, z), turn(0, 0 if sx > 0 else np.pi)) for w in wheel]
        ring = lambda angles, k=1: [(.140 * k * np.cos(a), .150 * k * np.sin(a)) for a in angles]
        head = lathe(ring((-1.57, -1, -.5, 0, .5, 1, 1.57)), self.crew['helmet'], 10, rot=turn(0, 0, np.pi / 2))
        visor = lathe(ring((-.27, .08, .42), 1.05), 'visor', 10, rot=turn(0, 0, np.pi / 2))
        visor['faces'] = visor['faces'][(visor['v'][visor['faces'], 2] > .02).all(1)]
        P += driver(e + [0, self.sit, 0], e + [0, -.345, .51], self.seat, (0, self.feet, e[2] + .95), q=.2, **self.crew)[:1]
        return P + [move(k, e + [0, self.sit + .02, -.105]) for k in (head, visor)]

    def star(self, bead, width, offset, spokes, finish, lip, dish, detail):
        """Felge: gedrehtes Bett, Innenring, Nabe und gegossene Speichen. spokes: [(Radius, halbe Breite)] einer Speiche, dazu die Anzahl."""
        b, w, n, (shape, count) = bead * self.radius, width / 2, 40 if detail else 20, spokes
        face = lambda r: w * .74 - dish * (1 - r / b)
        P = [lathe([(b + .006, w * .86), (b + .006, w * .90), (b - .012, w * .905), (b - .016, w * .80), (b - .040, w * .45), (b - .036, -w * .6), (b - .018, -w * .80), (b - .010, -w * .90), (b + .006, -w * .90)],
                   [lip] * 3 + ['bed'] * 3 + [lip] * 2, n, hollow=True),
             lathe([(b - .012, w * .80), (b - .032, face(b - .032) + .004), (b - .036, face(b - .036) - .004), (b - .036, face(b - .036) - .034)], finish, n, sharp=.7, hollow=True),
             lathe([(0, face(0) + .002), (.030, face(0) + .002), (.040, face(.04) + .010), (.052, face(.05) + .008), (.058, face(.058) - .004), (.058, face(.058) - .045), (0, face(.058) - .045)], finish, 24 if detail else 10, sharp=.7),
             lathe([(0, face(0) + .012), (.014, face(0) + .012), (.018, face(0) + .008), (.024, face(0))], 'steel', 6 if detail else 5, sharp=2)]
        for i in range(count):
            a, rows = 2 * np.pi * i / count, []
            out, side = np.array([0, np.cos(a), np.sin(a)]), np.array([0, -np.sin(a), np.cos(a)])
            for r, h in shape if detail else (shape[0], shape[len(shape) // 2], shape[-1]):
                f, e = face(r), .006 if detail else .001
                rows.append([out * r + side * u + [x, 0, 0] for u, x in ((-h, f - e), (e - h, f), (h - e, f), (h, f - e), (h * .75, f - .030), (-h * .75, f - .030))])
            P.append(loft(rows, finish, sharp=.75))
            if detail and i < 5:
                t = 2 * np.pi * (i + .5) / 5
                P.append(lathe([(0, .005), (.005, .005), (.006, -.004)], 'steel', 6, (face(.046) + .008, .046 * np.cos(t), .046 * np.sin(t))))
        return [move(p, (offset, 0, 0)) for p in P]

    def lens(self, at, r, glass, back=False):
        """Leuchte für die Ferne: Gehäuse und Glas."""
        R = turn(0, np.pi / 2 if back else -np.pi / 2)
        return [lathe([(0, -.09), (r, -.02), (r * 1.08, .01)], 'black alloy', 8, at, R), lathe([(0, .03), (r * 1.08, .01)], glass, 8, at, R)]


class Buggy(Open):
    """Einsitziger Dünenbuggy: gelber Bug, Käfig, offener Heckmotor, grosse Stollenräder."""
    name = 'buggy'
    helm = 'round'
    wheel, track, radius, hub = 1.20, 1.08, .48, ['silver', 'steel', 'orange']
    eye, seat, feet = (0, 1.32, -.30), .60, .42
    crew = dict(helmet='orange', trim='ivory')
    height, band = 1.86, (.07, -.29)
    grid, faces = (.009, .012, .018), (7000, 2600, 1500)
    span = (0, .22, -1.05), (.75, 1.15, 1.80)
    bridge = [(-.28, .64, 1.12), (-.35, .80, 1.14), (-.37, .91, 1.14), (-.30, .945, 1.14), (.30, .945, 1.14), (.37, .91, 1.14), (.35, .80, 1.14), (.28, .64, 1.12)]
    top = staticmethod(curve((1.75, .60), (1.55, .665), (1.2, .765), (.85, .885), (.58, .985), (.42, 1.02), (.30, 1.0)))
    plan = staticmethod(curve((1.75, .23), (1.5, .30), (1.1, .365), (.7, .435), (.3, .50), (-.3, .535), (-.8, .52), (-1.0, .49)))
    bottom = staticmethod(curve((1.75, .43), (1.45, .34), (1.0, .285), (-.8, .285), (-1.0, .33)))

    def skin(self, ax, y, z):
        """Abstand zur Seitenwand und zur gewölbten Haube."""
        w = self.plan(z) - .05 * step(.45, .28, y) - .16 * np.maximum(y - .62, 0) + .014 * bump(y, .60, .11)
        return ax - w, y - self.top(z) + .22 * ax ** 2

    def shell(self, x, y, z):
        side, hood = self.skin(np.abs(x), y, z)
        nose = smax(hood, smax(z - 1.70 + .35 * x ** 2, .30 - z, .03), .035)
        # Die Wanne läuft hinter dem Sitz hoch und teilt sich Seitenwand und Boden mit dem Bug.
        rim = .74 + .16 * step(-.35, -.85, z) + .20 * step(.10, .42, z)
        tub = smax(y - rim, smax(z - .55, -.98 - z, .03), .035)
        return smax(smax(smin(nose, tub, .02), side - .02 * bump(z, -.35, .4), .045), self.bottom(z) - y, .04)

    def hollow(self, x, y, z):
        # Innen folgt die Wanne der Aussenhaut: Die Wand ist überall gleich dick.
        side, hood = self.skin(np.abs(x), y, z)
        room = smax(smax(side + .045, .335 - y, .04), smax(z - 1.15, -.93 - z, .03), .04)
        # Vorn bleibt die Haube geschlossen, ab dem Lenkrad ist die Wanne offen.
        return np.minimum(smax(room, hood + .040, .05), smax(room, z - .385, .02))

    def __init__(self):
        P = poly
        self.pockets = [
            (lambda x, y, z: smax(np.min([P(z, y, [(-.70 + k, .50), (-.645 + k, .50), (-.695 + k, .68), (-.75 + k, .68)], .01) for k in (0, .10, .20)], 0), .3 - np.abs(x), .01), .03),
            (lambda x, y, z: smax(P(np.abs(x), y, [(-1, .47), (.15, .47), (.17, .555), (-1, .555)], .02), 1.4 - z, .01), .07),
        ]

    def colours(self, s, level):
        # Zehnfach, damit nur der Rand der Wanne feiner geteilt wird und nicht die ganze Haut.
        s.cut(lambda x, y, z: 10 * self.shell(x, y, z) + .10, 'dark', size=0 if level else .035)
        s.cut(lambda x, y, z: self.hollow(x, y, z) - .016, 'cabin', ['dark'], size=0)
        self.mark(s, lambda x, y, z: smax(np.abs(np.abs(x) - .115) - .030, .62 - y, .001), 'gloss', ['paint'], level, lambda x, y, z: np.abs(x) - .115)
        if level < 2:
            self.mark(s, lambda x, y, z: smax(np.abs(y - .455 - .06 * z) - .018 * step(1.45, .8, z), .28 - np.abs(x), .001), 'gloss', ['paint'], level, lambda x, y, z: y - .455 - .06 * z)
        self.mark(s, lambda x, y, z: y - .345, 'gloss', ['paint'], level)
        if not level:
            # Am Fuss der Säulen genug Ecken für einen weichen Schatten.
            s.refine(lambda x, y, z: np.minimum(rod(np.abs(x), y, z, (.42, .66, .64), (.475, .96, .50), .05), rod(np.abs(x), y, z, (.50, .60, -.64), (.50, 1.05, -.64), .05)), .035)
            s.seam(lambda x, y, z: z - .62, lambda x, y, z: .40 - y)
            s.seam(lambda x, y, z: P2(z, np.abs(x)), lambda x, y, z: .66 - y, .004)

    def cage(self, q):
        """Hauptbügel, A-Säulen, Dachholme, Heckstreben und Verstrebungen."""
        n, k, P = 12 if q > .5 else 5, 4 if q > .5 else 0, []
        r, bars = .026, 'black alloy'
        P.append(tube([(-.50, .60, -.64), (-.50, 1.05, -.64), (-.47, 1.52, -.66), (-.40, 1.74, -.67), (-.28, 1.80, -.67), (.28, 1.80, -.67), (.40, 1.74, -.67), (.47, 1.52, -.66), (.50, 1.05, -.64), (.50, .60, -.64)], r, bars, n, smooth=k))
        P.append(tube([(-.42, 1.70, .02), (-.28, 1.755, .03), (.28, 1.755, .03), (.42, 1.70, .02)], r * .85, bars, n, smooth=k))
        for s in (-1, 1):
            P.append(tube(flip([(.42, .66, .64), (.475, .96, .50), (.45, 1.38, .20), (.42, 1.70, .02), (.40, 1.77, -.20), (.40, 1.775, -.66)], s), r, bars, n, smooth=k))
            P.append(tube(flip([(.41, 1.74, -.68), (.40, 1.35, -1.10), (.39, .84, -1.42), (.38, .58, -1.47)], s), r * .9, bars, n, smooth=k))
            P.append(tube(flip([(.505, .93, .50), (.525, .965, .1), (.52, 1.00, -.64)], s), r * .85, bars, n, smooth=k))
            P.append(tube(flip([(.44, .80, -.66), (.39, .66, -1.45)], s), r * .8, bars, n))
            P.append(tube(flip([(.47, 1.18, -.65), (.39, .88, -1.40)], s), r * .7, bars, n))
        P.append(tube([(-.40, 1.70, -.68), (.42, .95, -.66)], r * .7, bars, n))
        P.append(tube([(-.39, .84, -1.42), (.39, .84, -1.42)], r * .8, bars, n))
        return P

    def legs(self, q):
        """Querlenker, Federbeine mit Dämpferbrücke, Antriebswellen, Spurstangen."""
        fine, P = q > .5, []
        P.append(tube(self.bridge, .021, 'black alloy', 12 if fine else 5, smooth=4 if fine else 0))
        for s in (-1, 1):
            for z, w in ((self.wheel, .16), (-self.wheel, .15)):
                x0 = .32 if z > 0 else .36
                hub = np.array([s * .90, .48, z])
                for dy, up in ((-.09, .40), (.09, .58)):
                    for dz in (-w, w):
                        P.append(tube([(s * x0, up, z + dz), hub + [-.02 * s, dy, 0]], .017, 'orange', 8 if fine else 4))
                P.append(block((.09, .24, .10), 'steel', hub + [-.01 * s, 0, 0], None, .02))
                a, b = np.array([s * .76, .47, z]), np.array([s * (.36 if z > 0 else .40), .90 if z > 0 else .98, z - .06 * np.sign(z)])
                P.append(tube([a, a + (b - a) * .55], .030, 'steel', 12 if fine else 5))
                P.append(tube([a + (b - a) * .5, b], .019, 'chrome', 8 if fine else 4))
                if fine:
                    P.append(spring(a + (b - a) * .10, a + (b - a) * .92, .050, .0085, 7, 'red', 6, 11))
                else:
                    P.append(tube([a + (b - a) * .1, a + (b - a) * .92], .048, 'red', 6))
                P.append(lathe([(0, -.02), (.055, -.02), (.055, .0), (0, .0)], 'steel', 14 if fine else 6, a + (b - a) * .10, turn(0, 0, 0) @ axis(b - a)))
            P.append(tube([(s * .30, .47, self.wheel - .12), (s * .88, .47, self.wheel - .12)], .012, 'steel', 8 if fine else 4))
            P.append(tube([(s * .20, .48, -self.wheel), (s * .92, .48, -self.wheel)], .026, 'steel', 10 if fine else 5))
            P.append(lathe([(.034, -.05), (.052, -.025), (.050, .0), (.056, .025), (.034, .05)], 'plastic', 12 if fine else 6, (s * .28, .48, -self.wheel)))
        return P

    def engine(self, q):
        """Luftgekühlter Boxer hinter dem Sitz: Gebläse, Zylinder, Krümmer, Filter."""
        fine, P, n = q > .5, [], 20 if q > .5 else 8
        P.append(block((.36, .26, .50), 'steel', (0, .55, -1.20), None, .03))
        P.append(block((.26, .20, .30), 'alloy', (0, .50, -.96), None, .03))
        for s in (-1, 1):
            for z in (-1.09, -1.30):
                for i in range(7 if fine else 3):
                    P.append(block((.012, .19, .17), 'alloy', (s * (.20 + (.021 if fine else .05) * i), .55, z), None, .003))
                P.append(block((.05, .17, .16), 'black alloy', (s * .365, .55, z), None, .02))
                P.append(tube(flip([(.33, .47, z), (.36, .36, z - .06), (.27, .315, -1.45), (.16, .33, -1.60)], s), .020, 'bronze', 10 if fine else 5, smooth=5 if fine else 0))
        P.append(lathe([(0, .0), (.09, .004), (.135, .02), (.14, .10), (.12, .12), (0, .13)], 'yellow', n, (0, .78, -1.28), turn(0, np.pi / 2)))
        for i in range(8 if fine else 0):
            a = i * np.pi / 4
            P.append(block((.018, .075, .006), 'dark', (.075 * np.cos(a), .78 + .075 * np.sin(a), -1.42), turn(0, 0, a + np.pi / 2), .001))
        for s in (-1, 1):
            P.append(lathe([(0, .115), (.055, .11), (.062, .10), (.062, .0), (.05, -.01), (.03, -.05)], ['chrome', 'chrome', 'red', 'chrome', 'steel'], n, (s * .17, .80, -1.12), turn(0, 0, np.pi / 2)))
            if fine:
                P += [lathe([(.0635, y), (.0635, y + .006)], 'dark', n, (s * .17, .80, -1.12), turn(0, 0, np.pi / 2)) for y in (.02, .04, .06, .08)]
        P.append(lathe([(0, -.24), (.075, -.24), (.085, -.21), (.085, .21), (.075, .24), (0, .24)], 'steel', n, (0, .36, -1.62)))
        P.append(tube([(.17, .36, -1.63), (.17, .46, -1.72), (.17, .52, -1.80)], [.034, .032, .034], 'chrome', 14 if fine else 6, smooth=4 if fine else 0))
        P.append(lathe([(.026, 0), (.027, .02), (.036, .02)], ['dark', 'chrome'], 14 if fine else 6, (.17, .52, -1.795), turn(0, np.pi / 2), hollow=True))
        return P

    def roof(self, n):
        """Dachblech mit Kante, leicht gewölbt, mit zwei Streifen."""
        rows = []
        for z, y, w in ((.09, 1.782, .37), (.06, 1.805, .41), (-.10, 1.832, .425), (-.40, 1.842, .425), (-.68, 1.840, .42), (-.72, 1.817, .40)):
            x = np.linspace(-w, w, n)
            up = np.stack([x, y - .035 * (x / w) ** 4, np.full_like(x, z)], 1)
            rows.append((up, (0, -1, 0)))
        return [sheet(rows, .012), *(block((.10, .002, .60), 'gloss', (x, 1.8435, -.38), None, .0005) for x in (-.115, .115))]

    def fender(self, s, n, m):
        """Kotflügel über dem Hinterrad: n Schritte auf dem Bogen, m Punkte quer."""
        x, rows = np.linspace(.90, 1.22, m), []
        bow = .575 - .025 * ((x - 1.06) / .16) ** 4
        for t in np.linspace(.62, 2.55, n):
            rows.append((np.stack([s * x, .48 + bow * np.sin(t), bow * np.cos(t) - self.wheel], 1), (0, -np.sin(t), -np.cos(t))))
        return sheet(rows, .010, sharp=.35)

    def trim(self, q):
        fine, P, k = q > .5, [], 5 if q > .5 else 0
        n = 12 if fine else 5
        P += self.cage(q) + self.legs(q) + self.engine(q)
        P += self.roof(11 if fine else 5)
        # Rammrohr vorn und hinten, Unterfahrschutz.
        P.append(tube([(-.30, .50, 1.55), (-.36, .52, 1.78), (-.30, .54, 1.88), (.30, .54, 1.88), (.36, .52, 1.78), (.30, .50, 1.55)], .024, 'black alloy', n, smooth=k))
        P.append(tube([(-.24, .60, 1.60), (-.27, .72, 1.80), (-.18, .75, 1.845), (.18, .75, 1.845), (.27, .72, 1.80), (.24, .60, 1.60)], .020, 'black alloy', n, smooth=k))
        for x in (-.18, .18):
            P.append(tube([(x, .54, 1.88), (x, .75, 1.845)], .016, 'black alloy', n))
        P.append(block((.58, .012, .52), 'steel', (0, .385, 1.60), turn(-.38), .004))
        P.append(tube([(-.40, .58, -1.47), (-.62, .58, -1.56), (-.60, .60, -1.72), (.60, .60, -1.72), (.62, .58, -1.56), (.40, .58, -1.47)], .024, 'black alloy', n, smooth=k))
        P.append(tube([(-.60, .60, -1.72), (-.56, .80, -1.66), (.56, .80, -1.66), (.60, .60, -1.72)], .017, 'black alloy', n, smooth=k))
        # Kotflügel über den Hinterrädern, Trittrohre.
        for s in (-1, 1):
            P.append(self.fender(s, 11 if fine else 5, 6 if fine else 3))
            for t in (1.05, 1.9):
                P.append(tube([(s * .42, .72, -1.2 + .2 * np.cos(t)), (s * .98, .48 + .535 * np.sin(t), -1.2 + .535 * np.cos(t))], .012, 'black alloy', 8 if fine else 4))
            P.append(tube(flip([(.50, .36, .55), (.66, .34, .45), (.68, .34, -.45), (.52, .36, -.62)], s), .024, 'black alloy', n, smooth=k))
        if fine:
            P += [self.screw((s * .3, y, z), (s, 0, 0)) for s in (-1, 1) for z, y in ((.44, .56), (.44, .82), (.04, .66), (-.44, .66), (-.87, .55), (-.87, .80))]
            P.append(tube([(-.44, 1.70, -.70), (-.45, 2.2, -.82), (-.46, 2.62, -1.02)], [.006, .004, .003], 'ivory', 5, smooth=3))
            P.append(plate([(-1.02, 2.62), (-.985, 2.46), (-1.24, 2.50)], -.46, .003, 'orange', .001))
        return P

    def lamps(self, q):
        fine, P = q > .5, []
        def lamp(at, r, glass='lamp'):
            R = turn(0, -np.pi / 2)
            P.append(lathe([(0, -.10), (r * .55, -.092), (r * .92, -.05), (r, 0), (r * 1.06, .010), (r * 1.0, .024), (r * .90, .020)], ['black alloy'] * 4 + ['chrome'] * 2, 24 if fine else 8, at, R))
            P.append(lathe([(0, .034), (r * .5, .030), (r * .90, .018)], glass, 20 if fine else 8, at, R, sharp=.2))
        for s in (-1, 1):
            lamp((s * .46, .63, 1.56), .105)
            P.append(tube([(s * .46, .63, 1.50), (s * .33, .55, 1.42)], .016, 'black alloy', 8 if fine else 4))
            for x in (.13, .34):
                lamp((s * x, 1.885, .02), .062, 'yellow' if x > .2 else 'lamp')
                P.append(tube([(s * x, 1.83, -.02), (s * x, 1.78, -.01)], .011, 'black alloy', 6 if fine else 4))
        P.append(tube([(-.40, 1.822, -.01), (.40, 1.822, -.01)], .013, 'black alloy', 8 if fine else 4))
        return P

    def tails(self, q):
        P = []
        for s in (-1, 1):
            at = (s * .46, .70, -1.70)
            P.append(lathe([(0, .030), (.040, .028), (.066, .016), (.072, .0)], 'tail', 20 if q > .5 else 8, at, turn(0, np.pi / 2), sharp=.2))
        P.append(block((.34, .022, .014), 'tail', (0, .815, -1.678), None, .003))
        return P

    def simple(self):
        P = [*self.cage(0), *self.roof(4), tube(self.bridge, .021, 'black alloy', 4), block((.46, .66, .12), 'plastic', (0, .92, -.66), turn(-.20)), block((.76, .14, .30), 'plastic', (0, .97, .52), turn(.22), .03)]
        P += [block((.36, .26, .50), 'steel', (0, .55, -1.20)), block((.84, .19, .40), 'black alloy', (0, .55, -1.20)), lathe([(0, 0), (.14, .02), (.13, .12), (0, .13)], 'yellow', 8, (0, .78, -1.28), turn(0, np.pi / 2)),
              lathe([(0, -.24), (.085, -.21), (.085, .21), (0, .24)], 'steel', 8, (0, .36, -1.62)), tube([(-.62, .59, -1.56), (-.60, .60, -1.72), (.60, .60, -1.72), (.62, .59, -1.56)], .026, 'black alloy', 4),
              tube([(-.60, .60, -1.72), (-.56, .80, -1.66), (.56, .80, -1.66), (.60, .60, -1.72)], .020, 'black alloy', 4), block((.34, .035, .02), 'tail', (0, .815, -1.685))]
        P += [tube([(-.30, y, 1.56), (-.33, y + .02, z), (.33, y + .02, z), (.30, y, 1.56)], .024, 'black alloy', 4) for y, z in ((.52, 1.86), (.71, 1.84))] + [tube([(-.42, 1.815, -.01), (.42, 1.815, -.01)], .030, 'black alloy', 4)]
        for s in (-1, 1):
            P += [self.fender(s, 6, 4), *self.lens((s * .46, .63, 1.56), .105, 'drl'), *self.lens((s * .46, .70, -1.69), .078, 'tail', True), *(p for x in (.13, .34) for p in self.lens((s * x, 1.885, .02), .062, 'yellow' if x > .2 else 'drl')),
                  lathe([(0, .11), (.062, .10), (.06, -.02), (0, -.03)], 'red', 6, (s * .17, .80, -1.12), turn(0, 0, np.pi / 2)),
                  tube([(s * .46, .63, 1.50), (s * .33, .55, 1.42)], .020, 'black alloy', 4), tube([(s * .30, .52, -1.22), (s * .33, .37, -1.40), (s * .20, .36, -1.60)], .024, 'bronze', 4)]
            for z, y in ((self.wheel, .90), (-self.wheel, .98)):
                P += [tube([(s * .76, .47, z), (s * .38, y, z - .06 * np.sign(z))], .042, 'red', 5), *(tube([(s * .34, .49, z + d), (s * .92, .48, z)], .024, 'orange', 4) for d in (-.15, .15))]
        return P

    def wheels(self):
        spokes = [(.045, .026), (.09, .024), (.14, .021), (.19, .022), (.225, .028), (.25, .038)], 6
        return tuple(tyre(self.radius, .58, .36, -.11, 2 * q, q, 20 * q) + self.star(.58, .36, -.11, spokes, 'silver', 'orange', .05, q) for q in (1, 0))

    def brakes(self):
        return brake(self.radius, .58, -.11, .36, 'yellow')

    def interior(self, q):
        e = self.eye
        P = [bucket(0, .55, 1.20, -.62, 'plastic', 'cloth', q=q, width=.27)]
        def dash(x, y, z):
            # Läuft nach vorn flach und schmaler auf die Haube aus.
            f = smax(y - 1.075 + .10 * np.maximum(z - .42, 0) + .9 * np.maximum(z - .42, 0) ** 2 + .12 * x ** 2, .36 - z, .05)
            f = smax(smax(f, np.abs(x) - .43 + .30 * np.maximum(z - .40, 0), .05), .84 + .4 * (z - .4) - y, .04)
            return smax(f, z - .68, .02)
        s = solid(dash, (0, .7, .3), (.5, 1.12, .74), .010, int(max(900 * q, 560)), 'plastic')
        P.append(s.cut(lambda x, y, z: z - .385, 'cabin', size=0).part())
        P.append(tube([(0, e[1] - .36, e[2] + .56), (0, .84, .62)], .020, 'steel', 10 if q > .5 else 5))
        P.append(block((.86, .012, 1.9), 'steel', (0, .335, .10), None, .003))
        return P

    def cockpit(self):
        e, P = np.array(self.eye), []
        level, front = e[1] - .33, e[2] + .66
        for i, x in enumerate((-.32, -.24, .24, .32)):
            P.append(lathe([(0, .030), (.0055, .028), (.0055, .012), (.013, .010), (.015, 0)], ['red', 'steel', 'black alloy', 'black alloy'] if i == 0 else ['steel', 'steel', 'black alloy', 'black alloy'], 12, (x, level + .02, front - .01), turn(0, np.pi / 2)))
            P.append(block((.034, .009, .001), 'glow' if i in (1, 2) else 'amber', (x, level - .012, front - .012), None, .0003))
        for s in (-1, 1):
            P.append(lathe([(.030, .004), (.034, .010), (.040, .008), (.043, -.01)], 'orange', 20, (s * .28, level - .075, front - .015), turn(0, np.pi / 2)))
            P.append(lathe([(0, -.006), (.030, -.004), (.031, .006)], 'dark', 16, (s * .28, level - .075, front - .015), turn(0, np.pi / 2), hollow=True))
        # Schalthebel, Handbremse, Pedale.
        P.append(tube([(.25, .40, .10), (.27, .70, .12), (.25, .86, .06)], [.012, .010, .009], 'chrome', 10, smooth=4))
        P.append(lathe([(0, .026), (.016, .022), (.022, .004), (.014, -.016), (0, -.02)], 'ivory', 14, (.25, .88, .055), turn(0, 0, np.pi / 2)))
        P.append(tube([(-.26, .38, .22), (-.27, .72, .04)], [.012, .015], 'orange', 10))
        for x in (-.11, 0, .10):
            P.append(block((.06, .09, .012), 'steel', (x, self.feet + .05, e[2] + .99), turn(-.5), .004))
        return P


class Kart(Open):
    """Flaches Rennkart: Seitenkästen, Frontspoiler, offener Motor, sichtbare Lenkung."""
    name = 'kart'
    wheel, track, radius, hub = 1.00, .97, .31, ['yellow', 'bronze', 'yellow']
    eye, seat, feet = (0, 1.035, .025), .30, .22
    crew = dict(helmet='helmet', trim='red', lean=-.32)
    sit = -.03
    height, band = .95, (.07, -.27)
    grid, faces = (.007, .012, .012), (13000, 3000, 1100)
    span = (0, .06, -1.62), (1.02, .86, 1.78)

    def shell(self, x, y, z):
        ax = np.abs(x)
        # Seitenkästen, vorn angeschrägt, mit Keilform nach oben hinten.
        top = .335 + .085 * step(.45, -.45, z) - .06 * step(.70, .95, ax)
        w = .925 + .025 * step(.5, -.2, z) - .06 * step(.24, .12, y)
        pod = smax(smax(y - top, ax - w, .05), smax(z - .58 + .30 * np.maximum(ax - .62, 0), -.60 - z, .05), .045)
        pod = smax(smax(pod, .125 - y, .03), .475 - ax, .035)
        # Frontspoiler mit hochgezogener Mitte.
        face = 1.68 - .30 * (ax / .9) ** 2.2
        lift = .315 + .10 * step(.42, .16, ax) * step(1.62, 1.28, z) - .05 * step(.6, .9, ax)
        nose = smax(smax(y - lift, .115 - y, .04), smax(z - face + .25 * np.maximum(y - .24, 0), 1.36 - .16 * step(.36, .22, ax) - z, .04), .045)
        nose = smax(nose, ax - .90, .06)
        nose = smax(nose, -smax(np.hypot(y - .31, z - 1.0) - .375, .60 - ax, .03), .03)
        # Nummernschild vor dem Lenkrad.
        u = (z - 1.12) + .72 * (y - .40)
        board = smax(smax(np.abs(u + .10 * (ax / .25) ** 2) - .020, ax - .235 + .13 * step(.45, .80, y), .02), np.maximum(y - .775, .33 - y), .035)
        # Heckstossfänger.
        tail = smax(smax(np.abs(y - .285) - .115 + .03 * step(.6, .9, ax), np.abs(z + 1.455 - .10 * (ax / .9) ** 2) - .062, .045), ax - .93, .06)
        return np.minimum(np.minimum(pod, nose), np.minimum(board, tail))

    def hollow(self, x, y, z):
        ax = np.abs(x)
        # Seitenkästen sind innen offen, der Spoiler ist unten hohl.
        return smax(smax(.52 - ax, ax - .56, .01), smax(np.abs(y - .22) - .055, np.abs(z) - .45, .02), .01)

    def __init__(self):
        P = poly
        self.pockets = [
            (lambda x, y, z: smax(smax(P(np.abs(x), y, [(.545, .185), (.83, .185), (.785, .272), (.555, .288)], .02), .40 - z, .01), z - .8, .01), .10),
            (lambda x, y, z: smax(P(np.abs(x), y, [(-1, .165), (.42, .165), (.46, .245), (-1, .250)], .02), 1.38 - z, .01), .06),
            (lambda x, y, z: smax(np.min([P(z, y, [(-.44 + k, .20), (-.385 + k, .20), (-.425 + k, .315), (-.48 + k, .315)], .01) for k in (0, .085, .17)], 0), .8 - np.abs(x), .01), .025),
            (lambda x, y, z: smax(P(np.abs(x), y, [(.42, .225), (.68, .225), (.68, .345), (.42, .345)], .02), z + 1.4, .01), .025),
        ]

    def colours(self, s, level):
        s.cut(lambda x, y, z: 10 * self.shell(x, y, z) + .10, 'dark', size=0 if level else .035)
        ax = np.abs
        self.mark(s, lambda x, y, z: smax(np.abs(y - .205 - .10 * (z + .1)) - .022, smax(.70 - ax(x), np.abs(z) - .7, .001), .001), 'ivory', ['paint'], level, lambda x, y, z: y - .205 - .10 * (z + .1))
        self.mark(s, lambda x, y, z: smax(np.abs(ax(x) - .30 - .35 * (1.7 - z)) - .035, 1.30 - z, .001), 'ivory', ['paint'], level, lambda x, y, z: ax(x) - .30 - .35 * (1.7 - z))
        front = lambda y, z: 1.12 - .72 * (y - .40) - z   # < 0 auf der Vorderseite des Schilds
        self.mark(s, lambda x, y, z: smax(poly(ax(x), y, [(-1, .47), (.185, .47), (.125, .745), (-1, .745)], .02), np.maximum(front(y, z), z - 1.24), .001), 'ivory', ['paint'], level, size=.03)
        self.mark(s, lambda x, y, z: y - .150, 'gloss', ['paint', 'ivory'], level)
        if not level:
            five = [((.045, .715), (-.045, .715)), ((-.045, .715), (-.05, .62)), ((-.05, .62), (.02, .625)), ((.02, .625), (.05, .585)), ((.05, .585), (.03, .53)), ((.03, .53), (-.05, .525))]
            s.cut(lambda x, y, z: smax(strokes(x, y, five, .016), front(y, z), .001), 'gloss', ['ivory'], size=.02)
            s.seam(lambda x, y, z: z - .06, lambda x, y, z: smax(.6 - ax(x), np.abs(z) - .5, .01), .004)

    def chassis(self, q):
        """Rohrrahmen, Bodenblech, Achsen, Spurstangen und Lenksäule."""
        fine, P, n = q > .5, [], 12 if q > .5 else 5
        k = 4 if fine else 0
        P.append(block((.78, .010, 1.45), 'alloy', (0, .125, .62), None, .003))
        for s in (-1, 1):
            P.append(tube(flip([(.30, .165, 1.42), (.36, .165, 1.05), (.42, .165, .45), (.40, .165, -.45), (.34, .175, -1.36)], s), .021, 'silver', n, smooth=k))
            P.append(tube(flip([(.42, .165, .38), (.60, .20, .36), (.62, .20, -.36), (.42, .165, -.40)], s), .016, 'silver', n, smooth=k))
            # Achsschenkel, Spurstange, Radnabe.
            P.append(block((.10, .15, .07), 'steel', (s * .60, .27, self.wheel), None, .015))
            P.append(tube([(s * .36, .17, 1.10), (s * .56, .21, 1.02)], .021, 'silver', n))
            P.append(tube([(s * .36, .17, .88), (s * .56, .21, .98)], .021, 'silver', n))
            P.append(tube([(s * .58, .30, self.wheel), (s * .92, .31, self.wheel)], .017, 'steel', n))
            P.append(tube([(s * .055, .26, .80), (s * .57, .27, .875)], .009, 'red', 8 if fine else 4))
            P.append(tube([(s * .57, .27, .875), (s * .60, .27, .97)], .012, 'steel', 8 if fine else 4))
            # Pedale.
            P.append(tube([(s * .15, .15, 1.18), (s * .15, .30, 1.10)], .009, 'steel', 8 if fine else 4))
            P.append(block((.075, .055, .010), 'alloy', (s * .15, .315, 1.095), turn(.5), .003))
        P.append(tube([(-.92, .31, -self.wheel), (.92, .31, -self.wheel)], .021, 'silver', n))
        P.append(tube([(-.34, .17, .40), (.34, .17, .40)], .017, 'silver', n)); P.append(tube([(-.40, .17, -.45), (.40, .17, -.45)], .017, 'silver', n))
        P.append(tube([(0, .205, .84), (0, .665, .555)], .013, 'steel', n))
        P.append(tube([(-.14, .17, .42), (0, .52, .62), (.14, .17, .42)], .010, 'silver', 8 if fine else 4, smooth=k))
        # Bremsscheibe und Kettenrad auf der Hinterachse.
        R = lambda x: (x, .31, -self.wheel)
        P.append(lathe([(.05, -.004), (.115, -.004), (.115, .004), (.05, .004)], 'disc', 28 if fine else 10, R(-.20)))
        P.append(block((.05, .07, .10), 'caliper', (-.20, .41, -self.wheel + .04), turn(.3), .012))
        P.append(lathe([(.05, -.003), (.105, -.003), (.105, .003), (.05, .003)], 'orange', 28 if fine else 10, R(.31)))
        return P

    def engine(self, q):
        """Einzylinder rechts neben dem Sitz, Luftfilterkasten, Kühler links, Auspuffbirne."""
        fine, P, n = q > .5, [], 20 if q > .5 else 8
        x, z = .52, -.70
        P.append(block((.20, .20, .28), 'steel', (x, .33, z), None, .035))
        for i in range(8 if fine else 3):
            P.append(block((.20, .009, .21), 'alloy', (x, .45 + (.021 if fine else .05) * i, z + .02), None, .003))
        P.append(block((.13, .035, .13), 'black alloy', (x, .625, z + .02), None, .01))
        P.append(tube([(x, .64, z + .02), (x + .02, .70, z), (x + .02, .66, z - .10)], .010, 'red', 8 if fine else 4, smooth=4 if fine else 0))
        P.append(lathe([(0, -.03), (.055, -.03), (.055, .03), (0, .03)], 'yellow', n, (x - .115, .33, z)))
        # Kette.
        loop = [(.31, .31 + .105 * np.cos(t), -1.0 + .105 * np.sin(t)) for t in np.linspace(-np.pi, 0, 7)] + [(.31, .33 + .04 * np.cos(t), z + .04 * np.sin(t)) for t in np.linspace(0, np.pi, 5)]
        P.append(tube(loop, .008, 'steel', 5 if fine else 3, closed=True))
        # Ansaugkasten mit Rüsseln.
        P.append(block((.16, .16, .30), 'plastic', (x - .02, .50, z + .33), None, .04))
        for s in (-1, 1):
            P.append(tube([(x - .02 + s * .045, .56, z + .40), (x - .02 + s * .045, .63, z + .47), (x - .02 + s * .045, .64, z + .56)], .028, 'plastic', 12 if fine else 5, smooth=3 if fine else 0))
        # Auspuffbirne quer über das Heck.
        P.append(tube([(x + .02, .42, z - .10), (x + .02, .44, z - .28), (.40, .47, -1.18), (.16, .475, -1.235), (-.12, .47, -1.24), (-.36, .455, -1.22), (-.50, .44, -1.20)],
                      [.024, .030, .050, .066, .064, .034, .020], 'bronze', 16 if fine else 6, smooth=5 if fine else 0))
        P.append(tube([(-.48, .44, -1.20), (-.60, .43, -1.19), (-.70, .43, -1.22), (-.72, .43, -1.40)], [.036, .038, .036, .030], 'steel', 14 if fine else 6, smooth=4 if fine else 0))
        # Kühler links.
        P.append(block((.24, .36, .045), 'dark', (-.54, .53, -.50), turn(-.30), .006))
        for i in range(9 if fine else 0):
            P.append(block((.225, .006, .050), 'alloy', (-.54, .385 + .035 * i, -.455 - .0105 * i), turn(-.30), .001))
        for s in (-1, 1):
            P.append(block((.022, .39, .060), 'silver', (-.54 + s * .125, .53, -.50), turn(-.30), .008))
        P.append(tube([(-.45, .69, -.56), (-.30, .66, -.74), (.10, .60, -.82), (.42, .60, -.74)], .014, 'red', 8 if fine else 4, smooth=4 if fine else 0))
        P.append(lathe([(0, .05), (.075, .045), (.075, -.10), (0, -.10)], 'ivory', n, (0, .24, .30), turn(0, 0, np.pi / 2)))
        P.append(lathe([(0, .075), (.026, .072), (.028, .045)], 'red', n, (0, .24, .30), turn(0, 0, np.pi / 2)))
        return P

    def trim(self, q):
        P, fine = self.chassis(q) + self.engine(q), q > .5
        n, k = 12 if fine else 5, 4 if fine else 0
        for s in (-1, 1):
            P.append(tube(flip([(.40, .19, 1.30), (.42, .26, 1.44), (.30, .28, 1.52)], s), .014, 'silver', n, smooth=k))
            P.append(tube(flip([(.34, .175, -1.34), (.40, .28, -1.42)], s), .017, 'silver', n))
            P += [self.screw((s * .82, .2, z), (0, 1, 0)) for z in (.34, -.52)] if fine else []
            # Seitlicher Prallbügel über dem Kasten.
            P.append(tube(flip([(.58, .33, .50), (.70, .40, .46), (.72, .465, -.30), (.62, .40, -.50)], s), .013, 'silver', n, smooth=k))
        return P

    def lamps(self, q):
        fine, P = q > .5, []
        for s in (-1, 1):
            # Zwei Leuchten auf dem Frontspoiler.
            at, r, R = (s * .55, .43, 1.50), .072, turn(0, -np.pi / 2)
            P.append(lathe([(0, -.09), (r * .6, -.08), (r * .95, -.03), (r, .0), (r * 1.06, .010), (r * .98, .022), (r * .9, .018)], ['black alloy'] * 4 + ['chrome'] * 2, 22 if fine else 8, at, R))
            P.append(lathe([(0, .030), (r * .5, .026), (r * .9, .016)], 'lamp', 18 if fine else 8, at, R, sharp=.2))
            P.append(tube([(at[0], .37, 1.47), (at[0], .28, 1.43)], .012, 'black alloy', 8 if fine else 4))
        return P

    def tails(self, q):
        P = []
        for s in (-1, 1):
            for i in range(3):
                x = .475 + .075 * i
                P.append(block((.058, .070, .016), 'tail', (s * x, .285, self.ahead(x, .285, True) + .010), turn(0, -s * .12), .010 if q > .5 else .002))
        return P

    def simple(self):
        P = [block((.78, .010, 1.45), 'steel', (0, .125, .62)), block((.46, .62, .11), 'plastic', (0, .54, -.36), turn(-.34)), block((.46, .10, .46), 'plastic', (0, .27, -.10)), block((.38, .07, .10), 'cabin', (0, .785, .775))]
        P += [block((.20, .20, .28), 'steel', (.52, .33, -.70)), block((.20, .19, .21), 'alloy', (.52, .53, -.68)), block((.16, .17, .36), 'plastic', (.50, .52, -.34)), tube([(0, .205, .84), (0, .665, .555)], .016, 'steel', 4),
              block((.27, .39, .055), 'silver', (-.54, .53, -.50), turn(-.30)), block((.225, .33, .065), 'dark', (-.54, .53, -.50), turn(-.30)), tube([(-.45, .69, -.56), (-.30, .66, -.74), (.10, .60, -.82), (.42, .60, -.74)], .017, 'red', 4),
              tube([(.54, .44, -.98), (.40, .47, -1.18), (.16, .475, -1.235), (-.12, .47, -1.24), (-.50, .44, -1.20)], [.032, .050, .066, .064, .024], 'bronze', 6), tube([(-.48, .44, -1.20), (-.70, .43, -1.22), (-.72, .43, -1.40)], .036, 'steel', 5)]
        P += [tube([(-.92, .31, z), (.92, .31, z)], .022, 'silver', 4) for z in (-self.wheel, self.wheel)]
        for s in (-1, 1):
            P += [tube([(s * .30, .165, 1.42), (s * .42, .165, .45), (s * .34, .175, -1.36)], .024, 'silver', 4), tube([(s * .70, .37, .46), (s * .72, .465, -.30), (s * .62, .40, -.50)], .015, 'silver', 4), *self.lens((s * .55, .43, 1.50), .076, 'drl'),
                  tube([(s * .55, .38, 1.47), (s * .55, .28, 1.43)], .014, 'black alloy', 4), block((.23, .080, .03), 'tail', (s * .55, .285, self.ahead(.55, .285, True) + .003), turn(0, -s * .12))]
        return P

    def wheels(self):
        spokes = [(.045, .030), (.07, .022), (.10, .020), (.125, .026), (.142, .040)], 3
        return tuple(tyre(self.radius, .56, .34, -.10, 0, q) + self.star(.56, .34, -.10, spokes, 'yellow', 'yellow', .03, q) for q in (1, 0))

    def brakes(self):
        return brake(self.radius, .56, -.10, .34, 'red')

    def interior(self, q):
        e = self.eye
        P = [bucket(0, .24, .84, -.31, 'gloss', 'cloth', q=q, width=.25, tilt=.36)]
        # Kleines Instrumentenbrett am Lenkbock.
        def dash(x, y, z):
            f = smax(np.abs(y - .785 - .25 * (z - .77)) - .040, np.abs(z - .775) - .055, .02)
            return smax(f, np.abs(x) - .20, .03)
        P.append(solid(dash, (0, .70, .68), (.24, .87, .86), .008, int(max(300 * q, 260)), 'cabin').part())
        P.append(tube([(0, .52, .62), (0, .76, .78)], .012, 'steel', 10 if q > .5 else 5))
        return P

    def cockpit(self):
        e, P = np.array(self.eye), []
        for i, x in enumerate((-.165, -.135, .150)):
            P.append(lathe([(0, .012), (.008, .011), (.010, 0)], ('red', 'steel', 'orange')[i], 12, (x, .795, .715), turn(0, np.pi / 2)))
        for i in range(5):
            P.append(block((.016, .006, .002), 'glow' if i < 3 else 'amber', (-.05 + .025 * i, .755, .7165), None, .0004))
        return P


def P2(z, ax):
    return poly(z, ax, [(.70, -1), (1.50, -1), (1.48, .21), (.72, .30)], .04)


def axis(way):
    """Drehung, die x auf `way` legt."""
    w = np.array(way, float); w /= np.linalg.norm(w)
    u = np.cross(w, [0, 1, 0] if abs(w[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u)
    return np.stack([w, u, np.cross(w, u)], 1)
