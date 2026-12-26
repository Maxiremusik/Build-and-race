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


class Open:
    """Gemeinsamer Aufbau: Schale aus einer Formel, alles andere aus Rohren und Drehteilen."""
    sit, crew, panels = 0, {}, ('paint',)

    def glazing(self, q): return None
    def cover(self): return None

    def bodywork(self, q):
        fine = q > .5
        s = solid(self.paint, *self.span, .009 if fine else .016, int(self.faces * q), 'paint')
        self.colours(s, fine)
        return s.part({k: self.shell for k in ('paint', 'gap', 'gloss', 'ivory')})

    def paint(self, x, y, z):
        s = self.shell(x, y, z)
        for region, depth in self.pockets:
            s = smax(s, -smax(region(x, y, z), -(self.shell(x, y, z) + depth), .005), .003)
        return smax(s, -self.hollow(x, y, z), .008)

    def ahead(self, x, y, back=False):
        z = np.linspace(-2.2, 0, 2201) if back else np.linspace(2.2, 0, 2201)
        return float(z[np.argmax(self.shell(np.full_like(z, x), np.full_like(z, y), z) < 0)])

    def far(self):
        s = solid(self.paint, *self.span, .024, 420, 'paint')
        c = s.centres().T
        s.finish[self.hollow(*c) < .025] = 'dark'
        P = [s.part({'paint': self.shell}), *self.simple()]
        for sx in (-1, 1):
            for z in (-self.wheel, self.wheel):
                P.append(move(lathe([(self.radius * .62, .10), (self.radius, .07), (self.radius, -.18)], 'rubber', 10), (sx * (self.track - .012), self.radius, z), turn(0, 0 if sx > 0 else np.pi)))
                P.append(move(lathe([(0, .06), (self.radius * .62, .10)], self.hub, 10, hollow=True), (sx * (self.track - .012), self.radius, z), turn(0, 0 if sx > 0 else np.pi)))
        e = np.array(self.eye)
        P += [block((.36, .48, .22), 'suit', e + [0, -.42, -.14], None, .03), block((.24, .26, .28), 'helmet', e + [0, .01, -.10], None, .07)]
        return P


class Buggy(Open):
    """Einsitziger Dünenbuggy: gelber Bug, Käfig, offener Heckmotor, grosse Stollenräder."""
    name = 'buggy'
    helm = 'round'
    wheel, track, radius, hub = 1.20, 1.08, .48, 'silver'
    eye, seat, feet = (0, 1.32, -.30), .60, .42
    crew = dict(helmet='orange', trim='ivory')
    height, faces = 1.86, 7000
    span = (0, .22, -1.05), (.75, 1.15, 1.80)
    top = staticmethod(curve((1.75, .60), (1.55, .665), (1.2, .765), (.85, .885), (.58, .985), (.42, 1.02), (.30, 1.0)))
    plan = staticmethod(curve((1.75, .23), (1.5, .30), (1.1, .365), (.7, .435), (.3, .50), (-.3, .535), (-.8, .52), (-1.0, .49)))
    bottom = staticmethod(curve((1.75, .43), (1.45, .34), (1.0, .285), (-.8, .285), (-1.0, .33)))

    def shell(self, x, y, z):
        ax = np.abs(x)
        w = self.plan(z) - .05 * step(.45, .28, y) - .16 * np.maximum(y - .62, 0) + .012 * bump(y, .60, .05)
        nose = smax(smax(y - self.top(z) + .10 * ax ** 2 / .16 * .35, ax - w, .06), smax(z - 1.70 + .35 * ax ** 2, .30 - z, .03), .035)
        nose = smax(nose, self.bottom(z) - y, .04)
        # Seitenwannen mit Kiemen laufen hinter dem Sitz hoch.
        rim = .74 + .16 * step(-.35, -.85, z) + .20 * step(.10, .42, z)
        tub = smax(smax(y - rim, ax - w - .02 * bump(z, -.35, .4), .035), smax(z - .55, -.98 - z, .03), .035)
        tub = smax(tub, self.bottom(z) - y, .04)
        return smin(nose, tub, .02)

    def hollow(self, x, y, z):
        ax = np.abs(x)
        room = smax(smax(ax - self.plan(z) + .045, .335 - y, .04), smax(z - 1.15, -.93 - z, .03), .04)
        # Vorn bleibt die Haube geschlossen, ab dem Lenkrad ist die Wanne offen.
        return np.minimum(smax(room, y - self.top(z) + .035, .02), smax(room, z - .385, .02))

    def __init__(self):
        P = poly
        self.pockets = [
            (lambda x, y, z: smax(np.min([P(z, y, [(-.70 + k, .50), (-.645 + k, .50), (-.695 + k, .68), (-.75 + k, .68)], .01) for k in (0, .10, .20)], 0), .3 - np.abs(x), .01), .03),
            (lambda x, y, z: smax(P(np.abs(x), y, [(-1, .47), (.15, .47), (.17, .555), (-1, .555)], .02), 1.4 - z, .01), .07),
        ]

    def colours(self, s, fine):
        deep = lambda x, y, z: self.shell(x, y, z) + .010
        s.cut(deep, 'dark', size=0)
        s.finish[(self.hollow(*s.centres().T) < .02) & (s.finish == 'dark')] = 'cabin'
        size = .08 if fine else 0
        s.cut(lambda x, y, z: smax(np.abs(np.abs(x) - .115) - .030, .62 - y, .001), 'gloss', ['paint'], size=size)
        s.cut(lambda x, y, z: smax(np.abs(y - .455 - .06 * z) - .018, .28 - np.abs(x), .001), 'gloss', ['paint'], size=size)
        s.cut(lambda x, y, z: y - .345, 'gloss', ['paint'], size=size)
        if fine:
            s.seam(lambda x, y, z: z - .62, lambda x, y, z: .40 - y)
            s.seam(lambda x, y, z: P2(z, np.abs(x)), lambda x, y, z: .66 - y, .004)
            for a in ((.42, .53), (.42, .72), (-.42, .72), (-.86, .55), (-.86, .80), (.05, .67)):
                s.seam(lambda x, y, z, a=a: np.hypot(z - a[0], y - a[1]) - .012, lambda x, y, z: .3 - np.abs(x), .0035, size=.015)

    def cage(self, q):
        """Hauptbügel, A-Säulen, Dachholme, Heckstreben und Verstrebungen."""
        n, k, P = 12 if q > .5 else 5, 4 if q > .5 else 0, []
        r, bars = .026, 'black alloy'
        P.append(tube([(-.50, .60, -.64), (-.50, 1.05, -.64), (-.47, 1.52, -.66), (-.40, 1.74, -.67), (-.28, 1.80, -.67), (.28, 1.80, -.67), (.40, 1.74, -.67), (.47, 1.52, -.66), (.50, 1.05, -.64), (.50, .60, -.64)], r, bars, n, smooth=k))
        P.append(tube([(-.42, 1.70, .02), (-.28, 1.755, .03), (.28, 1.755, .03), (.42, 1.70, .02)], r * .85, bars, n, smooth=k))
        for s in (-1, 1):
            P.append(tube(flip([(.46, .70, .62), (.475, .96, .50), (.45, 1.38, .20), (.42, 1.70, .02), (.40, 1.77, -.20), (.40, 1.775, -.66)], s), r, bars, n, smooth=k))
            P.append(tube(flip([(.41, 1.74, -.68), (.40, 1.35, -1.10), (.39, .84, -1.42), (.38, .58, -1.47)], s), r * .9, bars, n, smooth=k))
            P.append(tube(flip([(.505, .93, .50), (.525, .965, .1), (.52, 1.00, -.64)], s), r * .85, bars, n, smooth=k))
            P.append(tube(flip([(.44, .80, -.66), (.39, .66, -1.45)], s), r * .8, bars, n))
            P.append(tube(flip([(.47, 1.18, -.65), (.39, .88, -1.40)], s), r * .7, bars, n))
        P.append(tube([(-.40, 1.70, -.68), (.42, .95, -.66)], r * .7, bars, n))
        P.append(tube([(-.39, .84, -1.42), (.39, .84, -1.42)], r * .8, bars, n))
        return P

    def legs(self, q):
        """Querlenker, Federbeine, Antriebswellen, Spurstangen."""
        fine, P = q > .5, []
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

    def trim(self, q):
        fine, P, k = q > .5, [], 5 if q > .5 else 0
        n = 12 if fine else 5
        P += self.cage(q) + self.legs(q) + self.engine(q)
        # Dachblech mit Kante, leicht gewölbt.
        rows = []
        for z, y, w in ((.09, 1.772, .37), (.06, 1.795, .41), (-.10, 1.822, .425), (-.40, 1.832, .425), (-.68, 1.826, .42), (-.72, 1.805, .40)):
            x = np.linspace(-w, w, 11 if fine else 5)
            up = np.stack([x, y - .035 * (x / w) ** 4, np.full_like(x, z)], 1)
            rows.append(np.vstack([up, up[::-1] - [0, .012, 0]]))
        P.append(loft(rows, 'paint', sharp=.4))
        P.append(block((.10, .002, .60), 'gloss', (-.115, 1.8335, -.38), None, .0005)); P.append(block((.10, .002, .60), 'gloss', (.115, 1.8335, -.38), None, .0005))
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
            a = np.linspace(.62, 2.55, 11 if fine else 5)
            rows = []
            for t in a:
                rad, y0, z0 = .575, .48, -self.wheel
                x = np.linspace(.90, 1.22, 6 if fine else 3)
                bow = rad - .05 * ((x - 1.06) / .16) ** 4 * .5
                up = np.stack([s * x, y0 + bow * np.sin(t), z0 + bow * np.cos(t)], 1)
                lo = np.stack([s * x, y0 + (bow - .010) * np.sin(t), z0 + (bow - .010) * np.cos(t)], 1)
                rows.append(np.vstack([up, lo[::-1]]))
            P.append(loft(rows, 'paint', sharp=.35))
            for t in (1.05, 1.9):
                P.append(tube([(s * .42, .72, -1.2 + .2 * np.cos(t)), (s * .98, .48 + .56 * np.sin(t), -1.2 + .56 * np.cos(t))], .012, 'black alloy', 8 if fine else 4))
            P.append(tube(flip([(.50, .36, .55), (.66, .34, .45), (.68, .34, -.45), (.52, .36, -.62)], s), .024, 'black alloy', n, smooth=k))
        if fine:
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
        P = self.cage(.2)[:8] + [block((.85, .03, .78), 'paint', (0, 1.815, -.31)), block((.55, .42, .70), 'steel', (0, .60, -1.28))]
        P.append(tube([(-.6, .60, -1.72), (.6, .60, -1.72)], .03, 'black alloy', 4)); P.append(tube([(-.3, .54, 1.88), (.3, .54, 1.88)], .03, 'black alloy', 4))
        for s in (-1, 1):
            P += [block((.22, .20, .10), 'drl', (s * .46, .63, 1.56)), block((.16, .14, .05), 'tail', (s * .46, .70, -1.71)), block((.34, .02, .80), 'paint', (s * 1.06, 1.03, -1.2))]
            P += [block((.60, .05, .10), 'orange', (s * .62, .48, z)) for z in (-1.2, 1.2)]
        return P

    def wheels(self):
        spoke = lambda r, t, d: np.abs(t) - (.034 - .012 * r + .020 * np.clip(r - .72, 0, 1))
        return wheels(self, spoke, 6, .58, width=.36, offset=-.11, finish='silver', dish=.05, knobs=20, grooves=2, lip='orange')

    def brakes(self):
        return brake(self.radius, .58, -.11, .36, 'yellow')

    def interior(self, q):
        e = self.eye
        P = [bucket(0, .55, 1.20, -.62, 'plastic', 'cloth', q=q, width=.27)]
        def dash(x, y, z):
            f = smax(y - 1.075 + .5 * (z - .55) ** 2, .36 - z, .05)
            f = smax(smax(f, np.abs(x) - .43, .02), .84 + .4 * (z - .4) - y, .04)
            return smax(f, z - .62, .02)
        P.append(solid(dash, (0, .7, .3), (.5, 1.12, .7), .012, int(max(500 * q, 440)), 'cabin').part())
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
    wheel, track, radius, hub = 1.00, .97, .31, 'yellow'
    eye, seat, feet = (0, 1.035, .025), .30, .22
    crew = dict(helmet='helmet', trim='red', lean=-.32)
    sit = -.03
    height, faces = .95, 9000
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
            (lambda x, y, z: smax(smax(P(np.abs(x), y, [(.52, .20), (.84, .20), (.80, .325), (.54, .325)], .02), .40 - z, .01), z - .8, .01), .10),
            (lambda x, y, z: smax(P(np.abs(x), y, [(-1, .165), (.42, .165), (.46, .245), (-1, .250)], .02), 1.38 - z, .01), .06),
            (lambda x, y, z: smax(np.min([P(z, y, [(-.44 + k, .20), (-.385 + k, .20), (-.425 + k, .315), (-.48 + k, .315)], .01) for k in (0, .085, .17)], 0), .8 - np.abs(x), .01), .025),
            (lambda x, y, z: smax(P(np.abs(x), y, [(.42, .225), (.68, .225), (.68, .345), (.42, .345)], .02), z + 1.4, .01), .025),
        ]

    def colours(self, s, fine):
        s.cut(lambda x, y, z: self.shell(x, y, z) + .010, 'dark', size=0)
        size = .07 if fine else 0
        ax = np.abs
        s.cut(lambda x, y, z: smax(np.abs(y - .205 - .10 * (z + .1)) - .022, smax(.70 - ax(x), np.abs(z) - .7, .001), .001), 'ivory', ['paint'], size=size)
        s.cut(lambda x, y, z: smax(np.abs(ax(x) - .30 - .35 * (1.7 - z)) - .035, 1.30 - z, .001), 'ivory', ['paint'], size=size)
        front = lambda y, z: 1.12 - .72 * (y - .40) - z   # < 0 auf der Vorderseite des Schilds
        s.cut(lambda x, y, z: smax(poly(ax(x), y, [(-1, .47), (.185, .47), (.125, .745), (-1, .745)], .02), np.maximum(front(y, z), z - 1.24), .001), 'ivory', ['paint'], size=size)
        s.cut(lambda x, y, z: y - .150, 'gloss', ['paint', 'ivory'], size=size)
        if fine:
            five = [((.045, .715), (-.045, .715)), ((-.045, .715), (-.05, .62)), ((-.05, .62), (.02, .625)), ((.02, .625), (.05, .585)), ((.05, .585), (.03, .53)), ((.03, .53), (-.05, .525))]
            s.cut(lambda x, y, z: smax(strokes(x, y, five, .016), front(y, z), .001), 'gloss', ['ivory'], size=.02)
            s.seam(lambda x, y, z: z - .06, lambda x, y, z: smax(.6 - ax(x), np.abs(z) - .5, .01), .004)
            for p in ((.50, .37), (-.52, .40)):
                s.seam(lambda x, y, z, p=p: np.hypot(ax(x) - .82, z - p[0]) - .012, lambda x, y, z: .25 - y, .0035, size=.015)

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
        P = [tube([(s * .34, .17, -1.36), (s * .40, .17, 1.40)], .03, 'silver', 4) for s in (-1, 1)]
        P += [block((.70, .03, 2.4), 'alloy', (0, .14, .1)), block((.44, .56, .10), 'plastic', (0, .52, -.40), turn(-.24)), block((.26, .34, .50), 'steel', (.52, .46, -.60)), block((.24, .36, .06), 'dark', (-.54, .53, -.50)),
              tube([(-.92, .31, -1.0), (.92, .31, -1.0)], .025, 'silver', 4), tube([(.45, .46, -1.18), (-.55, .45, -1.22)], .06, 'bronze', 5)]
        for s in (-1, 1):
            P += [block((.14, .14, .10), 'drl', (s * .55, .43, 1.48)), block((.24, .09, .04), 'tail', (s * .55, .285, self.ahead(.55, .285, True) + .005))]
        return P

    def wheels(self):
        spoke = lambda r, t, d: np.abs(t) - (.022 + .010 * np.clip(r - .5, 0, 1))
        return wheels(self, spoke, 3, .56, width=.34, offset=-.10, finish='yellow', dish=.03, grooves=0, lip='yellow')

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
