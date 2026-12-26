"""Geschlossene Autos: Sportwagen, Rallye-Auto und Muscle-Car aus Kurven über der Länge."""
import numpy as np
from carkit import *


# Ebenen für Linien auf der Haut: Flanke (z, y) und Haube (z, |x|).
FLANK = lambda x, y, z: (z, np.where(np.abs(x) > .6, y, 9))
HOOD = lambda x, y, z: (z, np.where(y > .5, np.abs(x), 9))


class Coupe:
    """Geschlossene Karosserie aus Kurven über der Länge."""
    wheel, track, radius = 1.27, 1.01, .39
    arch, arch_in = .037, .66
    shoulder, end_round = .055, .05
    belt = .84
    crown = .035
    slits = []
    fender_at, fender_w = .82, .20
    cab_z, floor, sit = (-1.75, 1.35), .30, 0

    def side(self, y, z):
        return 0

    def base(self, x, y, z):
        """Karosserie ohne Kabine und Ausschnitte."""
        ax = np.abs(x)
        w = self.plan(z) + self.side(y, z)
        for sign, extra in ((1, 0), (-1, getattr(self, 'rear_arch', 0))):
            d = np.hypot(y - self.radius, z - sign * self.wheel) - self.radius - self.arch - extra
            w = w + self.lip * np.exp(-(np.maximum(d, 0) / .035) ** 2)
        top = self.top(z) - self.crown * (ax / .9) ** 2 + self.fender(z) * np.exp(-((ax - self.fender_at) / self.fender_w) ** 2 * np.where(ax > self.fender_at, .12, 1))
        f = smax(y - top, ax - w, self.shoulder)
        f = smax(f, self.bottom(z) - y, .03)
        f = smax(f, z - self.nose(ax, y), self.end_round)
        return smax(f, self.tail(ax, y) - z, self.end_round)

    def cabin(self, x, y, z, soft=None):
        ax = np.abs(x)
        roof = self.roof(z) - .045 * (ax / .6) ** 2
        t = np.clip((y - self.belt) / (self.height - self.belt), -.5, 1.2)
        w = self.cab(z) - self.lean * t - .03 * t * t
        return smax(smax(y - roof, ax - w, soft or self.roof_round), np.maximum(z - self.cab_z[1], self.cab_z[0] - z), .02)

    def tub(self, x, y, z):
        """Hohlraum innen, damit man durch die Scheiben wirklich hineinsieht."""
        ax = np.abs(x)
        lo, hi = self.inside
        room = smax(smax(ax - .80, self.floor - y, .06), smax(z - hi, lo - z, .05), .06)
        room = smax(room, y - self.belt - .05, .02)
        above = smax(self.cabin(x, y, z) + .035, self.belt - .03 - y, .02)
        return smin(room, above, .02)

    def shell(self, x, y, z):
        return smin(self.base(x, y, z), smax(self.cabin(x, y, z), self.belt - .25 - y, .02), .035)

    def arches(self, x, y, z):
        d = np.full_like(x, 9.)
        for sign, extra in ((1, 0), (-1, getattr(self, 'rear_arch', 0))):
            d = np.minimum(d, np.hypot(y - self.radius, z - sign * self.wheel) - self.radius - self.arch - extra)
        return smax(d, self.arch_in - np.abs(x), .03)

    def paint(self, x, y, z, fine=True):
        s = self.shell(x, y, z)
        f = s
        for region, depth, r in self.pockets + (self.slits if fine else []):
            f = smax(f, -smax(region(x, y, z), -(s + depth), .006), r)
        # Innen bleibt über dem Radhaus genug Blech stehen, sonst reisst das Netz dort auf.
        f = smax(f, -np.maximum(self.arches(x, y, z), s + .022 - 2 * step(.72, .82, np.abs(x))), .004)
        f = smax(f, -self.tub(x, y, z), .008)
        return smax(f, -smax(self.open(x, y, z), -(self.cabin(x, y, z) + .10), .01), .012)

    def open(self, x, y, z):
        """Alle Fensterausschnitte, nur an der Kabine selbst."""
        return np.maximum(np.min([w(x, y, z) for w in self.windows], 0), self.cabin(x, y, z) - .02)

    def finished(self, skin):
        # Kanten der Ausschnitte bleiben scharf: der Lack behält die Normalen der ungeschnittenen Haut.
        return skin.part({k: self.shell for k in ('paint', 'gap', 'carbon', 'gloss', 'black', 'ivory')})

    def dense(self, s, g, size):
        """Netz der Aussenhaut im Gebiet g < 0 verfeinern."""
        s.refine(lambda x, y, z: np.maximum(np.maximum(g(x, y, z), 0), 20 * (-.012 - self.shell(x, y, z))), size)

    def corners(self, s, plane, points, size=.03, r=.045):
        """Rund um die Ecken einer Linie verfeinern, damit sie nicht ausreissen."""
        def ring(x, y, z):
            u, v = plane(x, y, z)
            return np.min([np.hypot(u - a, v - b) for a, b in points], 0) - r
        self.dense(s, ring, size)

    def outer(self, s):
        """Dreiecke, die der Aussenhaut folgen, im Unterschied zu Taschen und Radhäusern."""
        a, b, c = (s.v[s.faces[:, i]] for i in range(3))
        face = np.cross(b - a, c - a)
        return (face * gradient(self.shell, s.centres())).sum(1) > .5 * np.linalg.norm(face, axis=1)

    def ahead(self, x, y, back=False, f=None):
        """z der Aussenhaut an (x, y), von vorn oder hinten gesehen."""
        f = f or self.shell
        z = np.linspace(-2.5, 0, 2501) if back else np.linspace(2.5, 0, 2501)
        inside = f(np.full_like(z, x), np.full_like(z, y), z) < 0
        return float(z[np.argmax(inside)])

    def beside(self, y, z):
        """x der Aussenhaut an (y, z), von der Seite gesehen."""
        x = np.linspace(1.3, 0, 1301)
        return float(x[np.argmax(self.shell(x, np.full_like(x, y), np.full_like(x, z)) < 0)])

    def above(self, x, z):
        """y der Aussenhaut an (x, z), von oben gesehen."""
        y = np.linspace(1.3, 0, 1301)
        return float(y[np.argmax(self.shell(np.full_like(y, x), y, np.full_like(y, z)) < 0)])

    def wipers(self, roots, low, arm):
        """Zwei Wischer: Das Blatt liegt auf der Scheibe, der Arm kommt von einer Achse vor der Scheibe."""
        P, glass = [], lambda x, y, z: self.cabin(x, y, z) + .004
        for x in roots:
            blade = np.array([(x + .06 - .50 * t, low + .030 * t, self.ahead(x + .06 - .50 * t, low + .030 * t, f=glass)) for t in np.linspace(0, 1, 9)])
            z = self.ahead(x, low - .012) + .050
            foot = np.array([x, self.above(x, z), z])
            P.append(tube(blade, .0055, 'rubber', 5))
            P.append(tube([foot + [0, .012, 0], foot + [-.045, .018, -.010], (foot + blade[4]) / 2 + [-.02, .013, .008], blade[4] + [.02, .006, .008], blade[4]], [.008, .006, .0045, .004], arm, 6, smooth=3))
            P.append(lathe([(0, .020), (.010, .019), (.014, .012), (.015, -.02)], arm, 12, foot, turn(0, 0, np.pi / 2)))
        return P

    def header(self):
        """Mitte der vorderen Dachkante auf der Aussenhaut, knapp hinter der Frontscheibe."""
        z = np.arange(-.2, .4, .002)
        roof = self.onto('top', 0 * z, z)[:, 1]
        i = np.argmax(self.windows[0](0 * z, roof, z) < 0) - 15
        return np.array([0, roof[i], z[i]])

    def onto(self, view, u, v):
        """Punkte der Aussenhaut, von vorn, hinten, von der Seite (z, y) oder von oben (x, z) gesehen."""
        o = 0 * u
        p, way = dict(front=((u, v, o + 2.6), (0, 0, -1)), back=((u, v, o - 2.6), (0, 0, 1)), side=((o + 1.4, v, u), (-1, 0, 0)), top=((u, o + 1.9, v), (0, -1, 0)))[view]
        p = np.stack(p, 1)
        for _ in range(90):
            p = p + .6 * np.clip(self.shell(*p.T), -.2, .2)[:, None] * np.array(way)
        return p

    def patch(self, region, view, finish='dark', cell=.2, proud=.025):
        """Farbfeld für grobe Netze auf beiden Seiten: ein Gitter über region < 0, knapp über der Aussenhaut."""
        u = np.arange(-1.9, 1.9, .01) if view == 'side' else np.arange(0, 1.1, .01)
        v = np.arange(-2.3, 2.3, .01) if view == 'top' else np.arange(.15, 1.7, .01)
        p = self.onto(view, *(a.ravel() for a in np.meshgrid(u, v, indexing='ij')))
        inside = ((region(*p.T) < 0) & (np.abs(self.shell(*p.T)) < .01)).reshape(len(u), len(v))
        rows = np.flatnonzero(inside.any(1))
        low, high = v[inside.argmax(1)], v[len(v) - 1 - inside[:, ::-1].argmax(1)]
        n, m = int(np.ceil((u[rows[-1]] - u[rows[0]]) / cell)), int(np.ceil((high - low)[rows].max() / cell / .6))
        at = np.linspace(rows[0], rows[-1], n + 1).round().astype(int)
        # Am Rand gilt die Höhe etwas weiter innen, sonst schrägt die Rundung der Ecken das ganze Feld ab.
        low, high = (a[np.clip(at, rows[0] + 3, max(rows[-1] - 3, rows[0] + 3))] for a in (low, high))
        t = np.linspace(0, 1, m + 1)
        p = self.onto(view, np.repeat(u[at], m + 1), (low[:, None] * (1 - t) + high[:, None] * t).ravel())
        normal = gradient(self.shell, p); normal /= np.linalg.norm(normal, axis=1, keepdims=True)
        i = (np.arange(n)[:, None] * (m + 1) + np.arange(m)).ravel()
        F = np.concatenate([np.stack([i, i + 1, i + m + 2], 1), np.stack([i, i + m + 2, i + m + 1], 1)])
        a, b, c = (p[F[:, k]] for k in range(3))
        if (np.cross(b - a, c - a) * normal[F[:, 0]]).sum() < 0:
            F = F[:, ::-1]
        half = dict(v=p + proud * normal, n=normal, faces=F, finish=np.full(len(p), finish, object))
        return join([half, mirrored(half)])

    def patches(self):
        """Scheiben und Taschen für die Ferne."""
        glass = [self.patch(lambda x, y, z, w=w: np.maximum(w(x, y, z), self.cabin(x, y, z) - .02), view, 'gloss', proud=.035) for w, view in zip(self.panes, ('front', 'side', 'back'))]
        return glass + [self.patch(getattr(self, name), *how) for name, how in self.fields.items()]

    def disc(self, x, y, r, finish, proud=.036):
        """Runde Leuchte für die Ferne: Topf mit heller Scheibe, sitzt auf der Aussenhaut."""
        return lathe([(0, 0), (r, 0), (r * 1.15, 0), (r * 1.15, -.10)], [finish, 'gloss', 'gloss'], 8, (x, y, self.ahead(abs(x), y) + proud), turn(0, -np.pi / 2))

    def panel(self, x, y, w, h, finish):
        """Rechteckige Rückleuchte auf beiden Seiten für die Ferne."""
        return self.patch(lambda X, Y, z: np.maximum(np.maximum(np.abs(np.abs(X) - x) - w / 2, np.abs(Y - y) - h / 2), z), 'back', finish, proud=.036)

    def ear(self, s, x, y, z, finish):
        """Aussenspiegel für die Ferne."""
        return move(lathe([(0, -.24), (.055, -.05), (.060, .07), (0, .10)], finish, 6), (s * x, y, z), turn(0, 0 if s > 0 else np.pi))

    def handles(self, y, z, finish, q):
        """Türgriffe: flache Leisten, die der Aussenhaut folgen."""
        def grip(x, u, v):
            flat = np.maximum(np.abs(v - z) - .080, 0)
            return smax(np.abs(self.shell(x, u, v) - .004) - .008, np.hypot(flat, u - y) - .0155, .004)
        return solid(grip, (.7, y - .03, z - .12), (1.2, y + .03, z + .12), .004, int(420 * q), finish).part()

    def bodywork(self, q):
        fine = q > .5
        s = solid(lambda x, y, z: self.paint(x, y, z, fine), (0, .12, -2.35), (1.25, self.height + .04, 2.35), .010 if fine else .014, int(12000 * q * (1 if fine else 1.75)), 'paint')
        # Taschen und Radhäuser zuerst: was tiefer als die Aussenhaut liegt, ist dunkel.
        deep = lambda x, y, z: self.shell(x, y, z) + .012
        s.cut(deep, 'dark', size=0)
        c = s.centres().T
        # Das vereinfachte Netz liegt in Kehlen etwas tiefer als die Haut, dort bleibt es lackiert.
        outer = self.outer(s)
        pocket = np.min([*(region(*c) for region, *_ in self.pockets + self.slits), self.arches(*c)], 0) < .012
        s.finish[outer & ~pocket & (self.shell(*c) > -.03) & (s.finish == 'dark')] = 'paint'
        s.finish[(self.tub(*c) < .02) & (s.finish == 'dark')] = 'cabin'
        for region in self.grilles:
            s.finish[(region(*c) < .02) & (s.finish == 'dark')] = 'mesh'
        # Schwarze Säulen und Dachkante hinter den Scheiben.
        s.cut(self.pillar, 'gloss', ['paint'], size=0)
        seal = lambda x, y, z: self.open(x, y, z) - .010
        if not fine:
            # Die schlanke Säule zwischen Front- und Seitenscheibe: dichter, und an der Mittellinie geteilt.
            front, side, _ = self.panes
            self.dense(s, lambda x, y, z: np.maximum(np.maximum(front(x, y, z), side(x, y, z)) - .04, self.cabin(x, y, z) - .02), .05)
            s.cut(lambda x, y, z: front(x, y, z) - side(x, y, z), size=0)
            s.v = settle(s.f, s.v)
        if fine:
            # Schnittpunkte liegen auf den Sehnen der Rundung: zurück auf die Haut, dann erst der Farbrand.
            for level in (.016, .004, .010):
                s.cut(lambda x, y, z: self.open(x, y, z) - level, size=.06 if level > .01 else 0)
                s.v = settle(s.f, s.v)
        s.cut(seal, 'gloss', ['paint'], size=0)
        if fine and hasattr(self, 'head'):
            # Ein glatter Rahmen verdeckt die im Netz leicht gezackte Kante der Lampentasche.
            s.cut(lambda x, y, z: self.head(x, y, z) - .007, 'gloss', ['paint'], size=.08)
        self.colours(s, q)
        if fine:
            self.lines(s)
        return self.finished(s)

    def glazing(self, q):
        """Scheiben als eigene Fläche, etwas tiefer als der Rahmen."""
        f = lambda x, y, z: self.cabin(x, y, z) + .009
        s = solid(f, (0, self.belt - .1, -2.0), (1.0, self.height + .05, 1.3), .012, int(2600 * q), 'glass')
        region = lambda x, y, z: np.min([w(x, y, z) for w in self.panes], 0) - .006
        # Das Spiegelbild folgt einer weicheren Rundung, sonst zeigt es am Rand die einzelnen Dreiecke.
        return s.cut(region, size=.08 if q > .5 else 0, drop=True).part(dict(glass=lambda x, y, z: self.cabin(x, y, z, .30)))

    def cover(self):
        """Klarglas über den Scheinwerfern, rotes Glas entfällt dank Tasche."""
        s = solid(lambda x, y, z: self.shell(x, y, z) + .003, (.35, self.radius + .1, self.wheel), (1.0, self.belt, 2.2), .010, 1200, 'lens')
        return s.cut(lambda x, y, z: self.head(x, y, z) - .002, size=.04, drop=True).part()


class Sport(Coupe):
    name = 'sport'
    rim = 'bed', 'steel'
    fields = dict(head=('front',), rear=('back',), mouth=('front', 'dark', .2, .045), gill=('front', 'dark', .2, .045), scoop=('side', 'dark', .1), deck=('top', 'dark', .1), vent=('top',), cave=('back',))
    crew = {}
    height, belt, lean, roof_round = 1.40, .82, .235, .075
    inside = (-.80, .72)
    console = 0
    cabin_look = dict(insert='cloth', accent='red', metal='steel', knob='alloy', cage='black alloy')
    lip = .012
    top = staticmethod(curve((2.2, .47), (2.10, .535), (1.95, .605), (1.7, .665), (1.35, .725), (1.0, .785), (.6, .82), (-.3, .83), (-.9, .845), (-1.3, .875), (-1.75, .925), (-2.0, .965), (-2.09, .985), (-2.2, .985)))
    fender = staticmethod(curve((2.2, 0), (2.0, .012), (1.75, .09), (1.30, .186), (.9, .09), (.45, .01), (.1, 0), (-.35, .01), (-.75, .055), (-1.22, .135), (-1.7, .075), (-2.05, .0), (-2.2, 0)))
    plan = staticmethod(curve((2.2, .84), (1.95, .97), (1.65, 1.065), (1.27, 1.108), (.85, 1.055), (.35, 1.0), (-.15, .992), (-.6, 1.035), (-1.0, 1.105), (-1.3, 1.128), (-1.7, 1.095), (-2.0, 1.02), (-2.2, .95)))
    bottom = staticmethod(curve((2.2, .20), (1.9, .165), (1.6, .15), (-1.5, .15), (-1.8, .20), (-2.2, .34)))
    roof = staticmethod(curve((1.5, .45), (1.05, .765), (.75, .985), (.45, 1.185), (.18, 1.325), (-.08, 1.392), (-.35, 1.40), (-.62, 1.365), (-.95, 1.25), (-1.3, 1.085), (-1.65, .935), (-1.9, .80), (-2.2, .6)))
    cab = staticmethod(curve((1.4, .70), (1.0, .80), (.5, .855), (-.2, .865), (-.8, .845), (-1.3, .80), (-1.8, .72)))

    def side(self, y, z):
        waist = step(1.0, .55, z) * step(-1.05, -.35, z)
        s = -.060 * bump(y, .52, .125) * waist + .022 * bump(y, .27, .055) * waist
        s = s - .16 * np.maximum(y - .66, 0) ** 1.35 * (1 - .4 * step(-.6, -1.2, z))
        return s - .05 * step(.30, .16, y)

    def nose(self, ax, y):
        return 2.13 - .33 * ax ** 2.5 - .55 * np.maximum(y - .50, 0) ** 1.5 - .10 * step(.34, .22, y)

    def tail(self, ax, y):
        return -(2.115 - .13 * ax ** 3 - .16 * step(.52, .28, y) - .035 * step(.80, .94, y))

    def __init__(self):
        P = poly
        self.panes = front, side, back = [
            lambda x, y, z: smax(P(np.abs(x), y, [(-1, .835), (.585, .835), (.762, .887), (.697, 1.09), (.600, 1.34), (.55, 1.45), (-1, 1.45)], .05), .07 - .10 * x * x - z, .05),
            lambda x, y, z: smax(P(z, y, [(-1.02, .935), (-.62, .882), (.71, .862), (.54, 1.02), (.30, 1.18), (.075, 1.285), (-.22, 1.325), (-.56, 1.305), (-.86, 1.18)], .05), .4 - np.abs(x), .01),
            lambda x, y, z: smax(P(np.abs(x), y, [(-1, 1.075), (.44, 1.075), (.50, 1.315), (-1, 1.325)], .035), z + .60, .01),
        ]
        self.windows = [front, lambda x, y, z: smax(side(x, y, z), .022 - np.abs(z + .50 + .15 * (y - 1)), .008), back]
        self.head = lambda x, y, z: smax(P(np.abs(x), y, [(.46, .545), (.80, .575), (.955, .645), (.90, .735), (.80, .725), (.50, .60)], .02), 1.45 - z, .02)
        self.rear = lambda x, y, z: smax(np.abs(y - .705 - .02 * np.abs(x)) - .125, np.abs(x) - .915, .05) + 9 * step(-1.7, -1.6, z)
        self.mouth = lambda x, y, z: smax(P(np.abs(x), y, [(-1, .245), (.36, .245), (.45, .395), (-1, .425)], .03), 1.6 - z, .02)
        self.gill = lambda x, y, z: smax(P(np.abs(x), y, [(.52, .245), (.90, .27), (.93, .455), (.60, .425)], .025), 1.5 - z, .02)
        self.scoop = lambda x, y, z: smax(P(z, y, [(-.90, .47), (-.60, .40), (-.50, .66), (-.70, .80), (-.86, .77)], .035), .8 - np.abs(x), .02)
        self.deck = lambda x, y, z: smax(P(z, np.abs(x), [(-1.66, -1), (-1.02, -1), (-1.08, .43), (-1.60, .50)], .04), .75 - y, .02)
        self.vent = lambda x, y, z: smax(P(z, np.abs(x), [(1.30, .30), (1.52, .20), (1.62, .47), (1.40, .56)], .03), .55 - y, .02)
        self.cave = lambda x, y, z: smax(smax(y - .405, np.abs(x) - .80, .03), z + 1.6, .02)
        self.pockets = [(self.head, .065, .003), (self.rear, .045, .004), (self.mouth, .17, .004), (self.gill, .12, .004), (self.scoop, .13, .004),
                        (self.deck, .05, .003), (self.vent, .05, .003), (self.cave, .22, .006)]
        self.grilles = [self.mouth, self.gill]

    def pillar(self, x, y, z):
        return smax(smax(np.abs(z + .50 + .15 * (y - 1)) - .03, .87 - y, .004), smax(y - 1.30, .4 - np.abs(x), .01), .004)

    def colours(self, s, q):
        s.cut(lambda x, y, z: y - .235 - .02 * step(.6, -.8, z) - .16 * step(-1.72, -2.0, z), 'carbon', ['paint'], size=.16 if q > .5 else 0)

    def lines(self, s):
        door = lambda x, y, z: poly(z, y, [(-.40, .285), (.52, .275), (.66, .52), (.665, 1.2), (-.60, 1.2), (-.52, .52)], .05)
        self.corners(s, FLANK, [(-.40, .285), (.52, .275), (.66, .52), (-.52, .52)])
        s.seam(door, lambda x, y, z: np.maximum(y - .862, .6 - np.abs(x)))
        hood = lambda x, y, z: poly(z, np.abs(x), [(1.02, -1), (1.80, -1), (1.72, .50), (1.35, .62), (1.02, .69)], .06)
        self.corners(s, HOOD, [(1.02, .69), (1.72, .50), (-.67, .545), (-1.90, .66)], .02)
        s.seam(hood, lambda x, y, z: .55 - y)
        lid = lambda x, y, z: poly(z, np.abs(x), [(-1.97, -1), (-.67, -1), (-.67, .545), (-1.90, .66)], .04)
        s.seam(lid, lambda x, y, z: .80 - y)
        s.seam(lambda x, y, z: y - .555 - .10 * (np.abs(x) - .96), lambda x, y, z: np.maximum(1.2 - z, .93 - np.abs(x)))
        s.seam(lambda x, y, z: y - .56, lambda x, y, z: np.maximum(z + 1.25, .9 - np.abs(x)))
        self.corners(s, lambda x, y, z: (z, x), [(-1.30, .86)], .02, .07)
        s.seam(lambda x, y, z: np.hypot(z + 1.30, x - .86) - .058, lambda x, y, z: .9 - y, .004, size=.03)

    def trim(self, q):
        fine = q > .5
        P = [self.handles(.741, -.385, 'gloss', q)]
        # Frontlippe folgt der Nase, dazu Seitenschweller-Klinge und Heckdiffusor.
        def lip(x, y, z):
            ax = np.abs(x)
            f = smax(np.abs(y - .170 - .02 * step(.75, 1.0, ax)) - .011, z - (2.185 - .33 * ax ** 2.5), .008)
            return smax(smax(f, 1.55 - z, .02), ax - 1.06, .02)
        P.append(solid(lip, (0, .12, 1.5), (1.1, .24, 2.25), .008, int(700 * q), 'carbon').part())
        def blade(x, y, z):
            ax = np.abs(x)
            f = smax(np.abs(y - .165) - .010, ax - self.plan(z) - .022, .006)
            f = smin(f, smax(np.abs(ax - self.plan(z) - .012) - .007, np.abs(y - .19) - .035, .006), .006)
            return smax(smax(f, .88 - ax, .02), np.abs(z - .02) - .80, .03)
        P.append(solid(blade, (.8, .12, -.9), (1.15, .26, .9), .008, int(500 * q), 'carbon').part())
        # Flügel: flaches Profil auf zwei Schwanenhälsen.
        def wing(x, y, z):
            ax = np.abs(x)
            u = z + 1.965 + .05 * (ax / .95) ** 2
            camber = 1.135 + .10 * (u + .0) ** 2 * 4 - .06 * u - .015 * (ax / .95) ** 2
            f = smax(np.abs(y - camber) - .016 * np.sqrt(np.clip(1 - (u / .15) ** 2, .02, 1)), np.abs(u) - .145, .012)
            f = smax(f, ax - .955, .01)
            end = smax(np.abs(ax - .958) - .007, smax(np.abs(u + .01) - .16, np.abs(y - 1.115) - .062, .05), .006)
            return smin(f, end, .01)
        P.append(solid(wing, (0, 1.0, -2.2), (1.0, 1.22, -1.7), .008, int(900 * q), 'carbon').part())
        for x in (-.47, .47):
            P.append(tube([(x, .90, -1.80), (x, 1.02, -1.80), (x, 1.115, -1.86), (x, 1.130, -1.93)], [.013, .012, .011, .009], 'black alloy', 6 if fine else 4, smooth=3 if fine else 0))
        for x in (-.62, -.37, -.13, .13, .37, .62):
            P.append(block((.012, .13, .36), 'carbon', (x, .275, -1.87), turn(.38), .003))
        # Endrohre mittig.
        for x in (-.115, .115):
            P.append(lathe([(.034, -.06), (.036, .045), (.046, .050), (.052, .044), (.052, -.08)], ['dark', 'steel', 'black alloy', 'black alloy'], 20 if fine else 8, (x, .47, -2.095), turn(0, np.pi / 2)))
            P.append(lathe([(0, .026), (.034, .026), (.036, .045)], 'dark', 20 if fine else 8, (x, .47, -2.095), turn(0, np.pi / 2), hollow=True))
        # Motorabdeckung, Lufteinlass-Lamellen und Hauben-Lamellen.
        for i in range(5):
            z = -1.13 - i * .105
            P.append(block((.80 + .02 * i, .010, .070), 'gloss', (0, self.roof(z) - .012 if i < 0 else float(np.maximum(self.top(z), self.roof(z))) - .020, z), turn(-.42), .003))
        for s in (-1, 1):
            for i in range(3):
                P.append(block((.24, .006, .035), 'gloss', (s * .385, float(self.top(1.37 + .075 * i)) - .024, 1.37 + .075 * i), turn(.42, s * -.35), .002))
            # Einlass hinter der Tür: eine Finne in Wagenfarbe, dahinter dunkle Leitbleche.
            P.append(block((.085, .32, .016), 'paint', (s * (self.plan(-.70) - .075), .595, -.695), turn(.16, s * .30), .005))
            for z in (-.79, -.61):
                P.append(block((.05, .25, .010), 'black alloy', (s * (self.plan(z) - .095), .60, z), turn(.16, s * .30), .003))
            P.append(block((.30, .010, .05), 'gloss', (s * .73, .35, self.ahead(.73, .35) - .05), turn(.1, s * .42, s * .08), .003))
        P.append(block((.74, .009, .05), 'gloss', (0, .315, 2.045), turn(.1), .003))
        P.append(block((.74, .009, .05), 'gloss', (0, .365, 2.045), turn(.1), .003))
        # Abschlepphaken, Wischer.
        P.append(block((.022, .05, .05), 'red', (-.52, .30, 2.02), None, .006))
        if fine:
            P += self.wipers((.46, -.12), .868, 'plastic')
        # Spiegel.
        def mirror(x, y, z):
            ax = np.abs(x)
            f = ball(ax, y, z, (1.035, 1.005, .475), (.108, .060, .062))
            f = smax(f, -(z - .432 + .10 * (ax - 1.03)), .012)
            return smin(f, rod(ax, y, z, (.885, .812, .565), (.97, .985, .50), .016, .012), .02)
        m = solid(mirror, (.78, .80, .38), (1.18, 1.10, .62), .007, int(560 * q), 'paint')
        m.cut(lambda x, y, z: smax(y - .972, 0 * x - 1, .01), 'gloss', size=0)
        c = m.centres()
        back = gradient(mirror, c)[:, 2] < -.9
        m.finish[back & (np.abs(c[:, 0]) > .9) & (c[:, 1] > .955)] = 'chrome'
        P.append(m.part())
        # Boden schliesst den Wagen nach unten ab.
        P.append(block((1.36, .02, 3.3), 'plastic', (0, .150, 0), None, .005))
        P.append(block((1.30, .30, .02), 'dark', (0, .62, -.80)))
        return P

    def lamps(self, q):
        fine, P = q > .5, []
        for s in (-1, 1):
            for x, r in ((.615, .036), (.725, .036)):
                y = .588 + (x - .6) * .28
                z = self.ahead(x, y) - .050
                R = turn(0, -np.pi / 2)
                P.append(lathe([(r * .30, -.02), (r * .95, .018), (r * 1.12, .022), (r * 1.18, .0), (r * 1.18, -.03)], ['reflector', 'chrome', 'gloss', 'gloss'], 20 if fine else 8, (s * x, y, z), R))
                P.append(lathe([(0, .016), (r * .45, .013), (r * .78, .004), (r * .80, -.01)], 'lamp', 16 if fine else 7, (s * x, y, z), R, sharp=.2))
            path = [(.50, .578), (.62, .640), (.76, .698), (.865, .716), (.925, .655)]
            P.append(tube([(s * x, y - .004, self.ahead(x, y - .004) - .022) for x, y in path], .0085, 'drl', 6 if fine else 4, smooth=4 if fine else 0))
        return P

    def tails(self, q):
        """Durchgehendes Band mit Haken aussen und drittem Bremslicht."""
        fine, P = q > .5, []
        z = lambda x: self.ahead(abs(x), .70, True) + .020
        xs = np.linspace(-.86, .86, 15 if fine else 5)
        P.append(tube([(x, .768 + .014 * abs(x), z(x)) for x in xs], .0105, 'tail', 6 if fine else 4))
        for s in (-1, 1):
            P.append(tube([(s * .86, .780, z(.86)), (s * .875, .70, z(.875)), (s * .80, .640, z(.80)), (s * .52, .628, z(.52))], .0095, 'tail', 6 if fine else 4, smooth=4 if fine else 0))
        return P

    mirror = 1.278, .145  # Höhe und Lage des Innenspiegels, knapp hinter der Scheibe
    eye, seat, feet = (.28, 1.20, -.15), .52, .34

    def beacons(self):
        # Etwas kräftiger als aus der Nähe, sonst wird das Band schmaler als ein Bildpunkt.
        band = lambda points, r: tube([(x, y, self.ahead(abs(x), y, True) - .026) for x, y in points], r, 'tail', 4)
        P = [band([(x, .775) for x in np.linspace(-.87, .87, 8)], .026), block((1.86, .02, .26), 'carbon', (0, 1.135, -1.965))]
        for s in (-1, 1):
            P += [band([(s * .875, .775), (s * .88, .68), (s * .80, .635), (s * .52, .628)], .019), block((.03, .12, .28), 'carbon', (s * .96, 1.12, -1.97))]
            P.append(tube([(s * x, y, self.ahead(x, y) + .045) for x, y in ((.50, .582), (.62, .644), (.76, .700), (.90, .690))], .018, 'drl', 4))
            P += [self.disc(s * .67, .604, .055, 'lamp', .055), self.ear(s, 1.035, 1.005, .475, 'paint')]
        return P

    def wheels(self):
        spoke = lambda r, t, d: np.abs(t - .042 * r - .006) - (.0125 - .004 * r)
        return wheels(self, spoke, 5, .76, finish='gunmetal', dish=.045)

    def brakes(self):
        return brake(self.radius, .76, -.072, .27)

    def interior(self, q):
        e = self.eye
        P = [bucket(e[0], .47, 1.16, -.56, q=q), bucket(-e[0], .47, 1.16, -.56, q=q)]
        def dash(x, y, z):
            f = smax(y - .885 + .10 * (z - .6) ** 2 * 4, e[2] + .628 - z, .05)
            f = smax(f, z - .98, .02)
            f = smax(smax(f, np.abs(x) - .80, .02), .52 + .5 * (z - .4) - y, .05)
            f = smax(f, self.shell(x, y, z) + .035, .01)
            return smin(f, smax(smax(np.abs(x) - .085, y - .60 - .25 * z, .03), smax(.32 - y, np.abs(z + .02) - .60, .03), .03), .05)
        P.append(solid(dash, (0, .30, -.7), (.85, .95, 1.0), .013, int(max(900 * q, 760)), 'cabin').part())
        return P


class Rally(Coupe):
    """Kurzes, kantiges Schrägheck mit breiten Backen, weissem Dach und Zusatzlampen."""
    name = 'rally'
    rim = 'cabin', 'alloy'
    fields = dict(head=('front',), grille=('front',), mouth=('front',), fog=('front',), rear=('back',), plate=('back',), vent=('top',), board=('side', 'ivory'))
    helm = 'round'
    wheel, track, radius = 1.17, .98, .41
    arch, arch_in = .036, .62
    height, belt, lean, roof_round = 1.655, .985, .165, .085
    cab_z, floor, inside, console = (-1.80, 1.25), .36, (-1.36, .70), .13
    shoulder, end_round, crown, lip = .050, .045, .03, .006
    cabin_look = dict(insert='cloth', accent='amber', metal='steel', knob='alloy', cage='ivory')
    crew = dict(trim='orange')
    mirror = 1.490, .21  # Höhe und Lage des Innenspiegels, knapp hinter der Scheibe
    eye, seat, feet = (.29, 1.38, -.13), .66, .46
    top = staticmethod(curve((1.95, .79), (1.80, .845), (1.55, .895), (1.2, .945), (.9, .985), (.4, .99), (-.5, .995), (-1.2, 1.005), (-1.7, 1.005), (-1.95, .99)))
    fender = staticmethod(curve((2, 0), (1.17, .012), (.5, 0), (-2, 0)))
    plan = staticmethod(curve((1.95, .865), (1.75, .925), (1.45, .955), (1.0, .955), (.4, .945), (-.4, .945), (-1.0, .955), (-1.5, .95), (-1.8, .915), (-1.95, .875)))
    bottom = staticmethod(curve((1.95, .33), (1.65, .25), (-1.35, .25), (-1.65, .32), (-1.95, .43)))
    roof = staticmethod(curve((1.3, .72), (1.02, .955), (.66, 1.27), (.36, 1.505), (.12, 1.615), (-.25, 1.655), (-.85, 1.645), (-1.22, 1.585), (-1.40, 1.44), (-1.58, 1.20), (-1.76, .94), (-2, .7)))
    cab = staticmethod(curve((1.3, .74), (.95, .82), (.4, .865), (-.4, .875), (-1.0, .865), (-1.45, .83), (-1.8, .78)))

    def side(self, y, z):
        s = -.016 * bump(y, .66, .10) - .05 * step(.40, .27, y) - .045 * np.maximum(y - .84, 0) ** .9
        for w in (self.wheel, -self.wheel):
            # Eckige Backen wie angesetzt, mit flacher Oberkante.
            k = smax(np.abs(z - w) / (.60 + .06 * step(.8, .3, y)), (y - .41) / .55, .05)
            s = s + .105 * step(1.03, .92, k)
        return s

    def nose(self, ax, y):
        return 1.875 - .17 * ax ** 4 - .20 * np.maximum(y - .62, 0) ** 1.2 + .075 * step(.655, .625, y) - .10 * step(.44, .30, y)

    def tail(self, ax, y):
        return -(1.845 - .10 * ax ** 4 + .070 * step(.655, .625, y) - .06 * step(.80, 1.02, y) - .08 * step(.46, .32, y))

    def __init__(self):
        P = poly
        self.panes = front, side, back = [
            lambda x, y, z: smax(P(np.abs(x), y, [(-1, 1.005), (.784, 1.005), (.764, 1.145), (.72, 1.36), (.672, 1.545), (.645, 1.64), (-1, 1.64)], .05), .19 - .10 * x * x - z, .05),
            lambda x, y, z: smax(P(z, y, [(-1.44, 1.045), (.755, 1.018), (.475, 1.305), (.323, 1.425), (.17, 1.505), (-.06, 1.547), (-1.16, 1.52), (-1.27, 1.47)], .05), .4 - np.abs(x), .01),
            lambda x, y, z: smax(P(np.abs(x), y, [(-1, 1.115), (.645, 1.115), (.565, 1.475), (-1, 1.49)], .05), z + 1.16, .01),
        ]
        self.windows = [front, lambda x, y, z: smax(side(x, y, z), .030 - np.abs(z + .47 + .06 * (y - 1)), .008), back]
        self.head = lambda x, y, z: smax(P(np.abs(x), y, [(.425, .690), (.835, .690), (.845, .838), (.425, .850)], .025), 1.35 - z, .02)
        self.grille = lambda x, y, z: smax(P(np.abs(x), y, [(-1, .690), (.385, .690), (.385, .850), (-1, .855)], .015), 1.4 - z, .02)
        self.mouth = lambda x, y, z: smax(P(np.abs(x), y, [(-1, .385), (.50, .385), (.56, .575), (-1, .580)], .03), 1.5 - z, .02)
        self.fog = lambda x, y, z: smax(np.hypot(np.abs(x) - .735, y - .505) - .078, 1.4 - z, .02)
        self.rear = lambda x, y, z: smax(P(np.abs(x), y, [(.625, .700), (.865, .700), (.865, .955), (.655, .955)], .02), z + 1.6, .02)
        self.plate = lambda x, y, z: smax(P(np.abs(x), y, [(-1, .700), (.585, .700), (.585, .845), (-1, .845)], .015), z + 1.6, .02)
        self.vent = lambda x, y, z: smax(P(z, np.abs(x), [(1.02, .24), (1.30, .19), (1.30, .50), (1.02, .53)], .02), .7 - y, .02)
        self.board = lambda x, y, z: smax(P(z, y, [(-.33, .525), (.40, .525), (.40, .868), (-.33, .868)], .03), .7 - np.abs(x), .01)
        self.pockets = [(self.head, .070, .003), (self.grille, .055, .003), (self.mouth, .16, .004), (self.fog, .06, .003), (self.rear, .030, .003),
                        (self.plate, .018, .003), (self.vent, .045, .003)]
        self.grilles = [self.mouth, self.grille]

    def pillar(self, x, y, z):
        return smax(smax(np.abs(z + .47 + .06 * (y - 1)) - .038, 1.03 - y, .004), smax(y - 1.53, .4 - np.abs(x), .01), .004)

    def colours(self, s, q):
        fine, size = q > .5, .20 if q > .5 else 0
        s.cut(lambda x, y, z: smax(1.566 - y, self.open(x, y, z) * -1 - .05, .001), 'ivory', ['paint'], size=size)
        s.cut(lambda x, y, z: y - .385 - .02 * np.cos(z * 2), 'plastic', ['paint'], size=size)
        # Startnummer auf den Türen, auf beiden Seiten lesbar.
        if fine:
            self.corners(s, FLANK, [(z, y) for z in (-.33, .40) for y in (.525, .868)])
            s.cut(self.board, 'ivory', ['paint'], size=.16)
            seven = [((-.02, .82), (.20, .82)), ((.20, .82), (.075, .58))]
            one = [((-.20, .775), (-.14, .82)), ((-.14, .82), (-.14, .58))]
            face = lambda x, y, z: (-(z - .035) * np.sign(x), np.where(np.abs(x) > .7, y, 9))
            self.corners(s, face, [p for line in one + seven for p in line], .015, .055)
            s.cut(lambda x, y, z: smax(strokes(*face(x, y, z), one + seven, .022), .7 - np.abs(x), .001), 'gloss', ['ivory'], size=.03)

    def lines(self, s):
        door = lambda x, y, z: poly(z, y, [(-.46, .42), (.60, .42), (.73, .66), (.72, 1.3), (-.47, 1.3)], .05)
        self.corners(s, FLANK, [(-.46, .42), (.60, .42)])
        self.corners(s, HOOD, [(.98, .755)], .02)
        # Unter der Heckkante liegt weicher Schatten, der feine Dreiecke braucht.
        self.dense(s, lambda x, y, z: np.maximum(np.abs(y - .57) - .08, z + 1.65), .06)
        s.cut(lambda x, y, z: np.maximum(np.abs(y - .605) - .018, z + 1.65), size=.03)
        s.seam(door, lambda x, y, z: np.maximum(y - 1.02, .6 - np.abs(x)), only=('paint', 'ivory'))
        s.seam(lambda x, y, z: poly(z, np.abs(x), [(.98, -1), (2.0, -1), (2.0, .735), (.98, .755)], .05), lambda x, y, z: .80 - y)
        s.seam(lambda x, y, z: y - .655, lambda x, y, z: 1.55 - np.abs(z))
        s.refine(lambda x, y, z: np.where(np.abs(z) > 1.55, y - .54, 9), .12, .13)
        s.seam(lambda x, y, z: np.abs(x) - .60 - .10 * step(1.0, .7, y), lambda x, y, z: np.maximum(z + 1.52, .67 - y))

    def trim(self, q):
        fine, P = q > .5, [self.handles(.940, -.310, 'plastic', q)]
        if not fine:
            P.append(self.patch(self.board, 'side', 'ivory', .15, .010))
        # Unterfahrschutz und Stossfänger-Ecken.
        P.append(block((1.02, .014, .46), 'steel', (0, .315, 1.70), turn(-.42), .004))
        P.append(block((1.55, .018, 2.9), 'plastic', (0, .252, .15), None, .005))
        P.append(block((1.30, .30, .02), 'dark', (0, .72, -1.36)))
        # Lampenbaum: vier Zusatzscheinwerfer auf einem Rohr.
        for i, x in enumerate((-.50, -.175, .175, .50)):
            at, r, R = (x, .928, 1.850), .083, turn(0, -np.pi / 2)
            P.append(lathe([(0, -.085), (r * .55, -.080), (r * .92, -.045), (r, 0), (r * 1.05, .010), (r * 1.0, .022), (r * .92, .020)], ['black alloy'] * 4 + ['chrome'] * 2, 24 if fine else 9, at, R))
            P.append(lathe([(0, .030), (r * .5, .027), (r * .92, .018)], 'lamp' if i in (1, 2) else 'yellow', 20 if fine else 8, at, R, sharp=.2))
            P.append(block((.05, .085, .030), 'black alloy', (x, .862, 1.825), turn(-.25), .006))
        P.append(tube([(-.62, .835, 1.79), (-.52, .845, 1.842), (.52, .845, 1.842), (.62, .835, 1.79)], .013, 'black alloy', 8 if fine else 4))
        # Dachhutze.
        def scoop(x, y, z):
            ax = np.abs(x)
            f = smax(ax - .21 + .07 * step(.0, -.42, z), y - 1.742 + .13 * step(.02, -.46, z) + .6 * ax ** 3, .025)
            f = smax(f, np.abs(z + .16) - .32 + .03 * np.maximum(y - 1.66, 0), .012)
            f = smax(f, 1.60 - y, .01)
            return smax(f, -smax(smax(ax - .175, np.abs(y - 1.696) - .024, .012), .03 - z, .01), .003)
        s = solid(scoop, (0, 1.58, -.52), (.24, 1.76, .2), .006, int(1000 * q), 'ivory')
        s.cut(lambda x, y, z: smax(smax(np.abs(x) - .177, np.abs(y - 1.696) - .026, .002), np.maximum(.0 - z, z - .148), .001), 'dark', size=0)
        P.append(s.part())
        # Hoher Heckflügel mit zwei Blättern, Endplatten bis an die Heckklappe.
        along = np.linspace(-.78, .78, 13 if fine else 5)
        n = 9 if fine else 5
        P.append(foil(.33, .026, [(x, 1.735 - .03 * (x / .78) ** 2, -1.60, 1, .16) for x in along], 'paint', .09, n))
        P.append(foil(.17, .018, [(x, 1.600, -1.62, 1, .10) for x in along[::2]], 'gloss', .10, n))
        for s in (-1, 1):
            P.append(plate([(-1.80, 1.565), (-1.60, 1.475), (-1.40, 1.500), (-1.37, 1.60), (-1.42, 1.755), (-1.50, 1.785), (-1.82, 1.800)], s * .79, .018, 'paint', .005))
            P.append(plate([(-1.68, 1.61), (-1.43, 1.42), (-1.37, 1.46), (-1.50, 1.735), (-1.66, 1.725)], s * .30, .016, 'black alloy', .004))
        # Schmutzfänger, Schweller, Abschlepphaken, Auspuff, Antenne.
        for s in (-1, 1):
            for z in (self.wheel - .55, -self.wheel - .53):
                P.append(block((.27, .30, .012), 'red', (s * .915, .29, z), turn(-.12), .003))
            P.append(block((.045, .07, 1.22), 'plastic', (s * .945, .33, .02), None, .012))
            for i in range(3):
                P.append(block((.28, .007, .045), 'gloss', (s * .365, float(self.top(1.07 + .085 * i)) - .026, 1.07 + .085 * i), turn(.45), .002))
        P.append(tube([(-.30, .47, 1.90), (-.30, .47, 1.975), (-.30, .415, 1.98), (-.30, .41, 1.92)], .011, 'red', 8 if fine else 4, smooth=2 if fine else 0))
        P.append(lathe([(.044, -.10), (.046, .045), (.054, .052), (.058, .045), (.058, -.12)], ['dark', 'steel', 'steel', 'steel'], 20 if fine else 8, (.46, .335, -1.86), turn(0, np.pi / 2)))
        P.append(lathe([(0, -.03), (.044, -.03), (.046, .045)], 'dark', 20 if fine else 8, (.46, .335, -1.86), turn(0, np.pi / 2), hollow=True))
        for i in range(4):
            P.append(block((.76, .008, .03), 'gloss', (0, .712 + .036 * i, self.ahead(0, .75) - .035), None, .002))
        P.append(block((1.02, .010, .05), 'gloss', (0, .48, self.ahead(0, .48) - .06), None, .003))
        if fine:
            P.append(tube([(.0, 1.63, -.95), (.0, 1.78, -1.05), (.0, 1.98, -1.20)], [.006, .003, .0018], 'plastic', 5))
            P += self.wipers((.50, -.08), 1.035, 'plastic')
            # Haubenhalter und Tankverschluss.
            for x in (-.52, .52):
                P.append(lathe([(0, .010), (.007, .009), (.009, .004), (.022, .003), (.024, -.004)], ['steel', 'steel', 'black alloy', 'black alloy'], 16, (x, self.above(x, 1.62), 1.62), turn(.2) @ turn(0, 0, np.pi / 2)))
            P.append(lathe([(0, .006), (.026, .006), (.030, .010), (.040, .010), (.046, .004), (.047, -.012)], ['gloss', 'gloss', 'steel', 'steel', 'steel'], 24, (self.beside(.80, -.745), .80, -.745)))
        # Kennzeichenfeld mit Karostreifen, ohne Text. Die dunklen Felder sind der Grund dahinter.
        for i in range(14):
            y = .738 if i % 2 else .769
            P.append(block((.036, .030, .003), 'ivory', (-.247 + .038 * i, y, self.ahead(0, y, True) + .012), None, .0005 if fine else 0))
        def mirror(x, y, z):
            ax = np.abs(x)
            f = smax(smax(np.abs(ax - 1.015) - .105, np.abs(y - 1.115) - .062, .035), np.abs(z - .55) - .050, .03)
            return smin(f, rod(ax, y, z, (.885, .962, .60), (.95, 1.09, .57), .022, .018), .02)
        m = solid(mirror, (.78, .92, .46), (1.16, 1.21, .66), .007, int(520 * q), 'paint')
        c = m.centres()
        m.finish[(gradient(mirror, c)[:, 2] < -.9) & (c[:, 1] > 1.055)] = 'chrome'
        P.append(m.part())
        return P

    def lamps(self, q):
        fine, P = q > .5, []
        for s in (-1, 1):
            R = turn(0, -np.pi / 2)
            for x, r in ((.535, .060), (.735, .060)):
                at = (s * x, .768, self.ahead(x, .768) - .052)
                P.append(lathe([(r * .25, -.03), (r * .92, .016), (r * 1.02, .020), (r * 1.06, .0), (r * 1.06, -.04)], ['reflector', 'chrome', 'gloss', 'gloss'], 22 if fine else 8, at, R))
                P.append(lathe([(0, .012), (r * .40, .009), (r * .52, -.004)], 'lamp', 16 if fine else 7, at, R, sharp=.2))
                P.append(tube([(at[0] + r * .80 * np.cos(a), at[1] + r * .80 * np.sin(a), at[2] + .010) for a in np.linspace(0, 2 * np.pi, 17 if fine else 7)[:-1]], .0045, 'drl', 5 if fine else 3, closed=True))
            at = (s * .735, .505, self.ahead(.735, .505) - .040)
            P.append(lathe([(0, .010), (.045, .004), (.060, -.004), (.070, -.004), (.072, -.03)], ['yellow', 'yellow', 'chrome', 'gloss'], 18 if fine else 7, at, R))
        return P

    def tails(self, q):
        fine, P = q > .5, []
        for s in (-1, 1):
            for y, w in ((.735, .185), (.790, .182), (.845, .176), (.900, .170)):
                x = .752 - .02 * (y - .73) / .2
                P.append(block((w, .034, .016), 'tail', (s * x, y, self.ahead(x, y, True) + .018), turn(0, -s * .10), .003 if fine else 0.001))
        P.append(block((.42, .020, .012), 'tail', (0, 1.075, self.ahead(0, 1.075, True) - .004), None, .002))
        return P

    def beacons(self):
        P = [block((1.58, .03, .30), 'paint', (0, 1.715, -1.62)), block((.42, .13, .60), 'ivory', (0, 1.655, -.16))]
        P += [self.panel(.752, y, .18, .085, 'tail') for y in (.768, .876)]
        for s in (-1, 1):
            P += [block((.02, .28, .38), 'paint', (s * .79, 1.64, -1.60)), self.ear(s, 1.015, 1.115, .55, 'paint')]
            P += [self.disc(s * x, .768, .062, 'drl') for x in (.535, .735)] + [self.disc(s * .735, .505, .062, 'yellow')]
            for x, finish in ((.175, 'lamp'), (.50, 'yellow')):
                P.append(lathe([(0, .02), (.083, .012), (.083, -.02), (.03, -.08)], [finish, 'black alloy', 'black alloy'], 8, (s * x, .928, 1.850), turn(0, -np.pi / 2)))
        return P

    def wheels(self):
        spoke = lambda r, t, d: np.abs(t) - (.0185 - .007 * r)
        return wheels(self, spoke, 8, .66, finish='ivory', dish=.055, knobs=26, grooves=2, lip='ivory')

    def brakes(self):
        return brake(self.radius, .66, -.072, .27)

    def interior(self, q):
        e = self.eye
        P = [bucket(e[0], .60, 1.36, -.55, insert='cloth', q=q), bucket(-e[0], .60, 1.36, -.55, insert='cloth', q=q)]
        def dash(x, y, z):
            f = smax(y - 1.055 + .36 * (z - .60) ** 2, e[2] + .620 - z, .05)
            f = smax(smax(f, np.abs(x) - .80, .02), .66 + .5 * (z - .4) - y, .05)
            f = smax(f, self.shell(x, y, z) + .035, .01)
            return smin(f, smax(smax(np.abs(x) - .085, y - .73 - .25 * z, .03), smax(.38 - y, np.abs(z + .02) - .60, .03), .03), .05)
        P.append(solid(dash, (0, .36, -.7), (.85, 1.12, 1.0), .013, int(max(900 * q, 760)), 'cabin').part())
        # Reserverad liegt im Laderaum.
        P += [move(t, (0, .56, -1.05), turn(0, 0, np.pi / 2)) for t in tyre(.37, .62, .22, 0, 0, 0)]
        return P


class Muscle(Coupe):
    """Lange Haube, Fliessheck, vier Rundscheinwerfer und viel Chrom."""
    name = 'muscle'
    rim = 'cabin', 'steel'
    fields = dict(grille=('front',), mouth=('front',), rear=('back',), stripe=('top', 'gloss', .3))
    helm = 'classic'
    wheel, track, radius = 1.38, .98, .41
    arch, arch_in, rear_arch = .040, .62, .008
    height, belt, lean, roof_round = 1.515, .925, .225, .075
    cab_z, floor, inside, console, sit = (-2.0, 1.25), .33, (-.86, .72), .06, -.055
    shoulder, end_round, crown, lip = .075, .045, .045, .010
    fender_at, fender_w = .84, .17
    cabin_look = dict(insert='tan', accent='ivory', metal='chrome', knob='ivory', cage=None)
    crew = dict(helmet='red', trim='ivory')
    mirror = 1.395, .29  # Höhe und Lage des Innenspiegels, knapp hinter der Scheibe
    eye, seat, feet = (.32, 1.32, -.09), .58, .40
    top = staticmethod(curve((2.25, .888), (2.10, .900), (1.8, .912), (1.38, .922), (.9, .936), (.3, .934), (-.5, .932), (-1.0, .945), (-1.4, .970), (-1.75, .985), (-2.05, .985), (-2.25, .965)))
    fender = staticmethod(curve((2.25, .012), (1.9, .026), (1.38, .042), (.7, .012), (0, .004), (-.5, .018), (-1.0, .070), (-1.4, .080), (-1.8, .042), (-2.25, .015)))
    plan = staticmethod(curve((2.25, .90), (2.0, .965), (1.7, .995), (1.38, 1.022), (.9, .990), (.2, .962), (-.3, .966), (-.8, 1.010), (-1.38, 1.055), (-1.8, 1.030), (-2.1, .980), (-2.25, .94)))
    bottom = staticmethod(curve((2.25, .40), (2.0, .27), (1.6, .215), (-1.35, .215), (-1.7, .30), (-2.25, .47)))
    roof = staticmethod(curve((1.3, .70), (1.05, .905), (.78, 1.135), (.52, 1.345), (.30, 1.465), (.0, 1.515), (-.36, 1.505), (-.75, 1.43), (-1.15, 1.285), (-1.55, 1.125), (-1.85, 1.01), (-2.05, .90)))
    cab = staticmethod(curve((1.3, .74), (.95, .815), (.4, .865), (-.3, .875), (-.8, .855), (-1.3, .80), (-1.7, .74), (-2.0, .68)))

    def side(self, y, z):
        s = -.030 * bump(y, .56, .13) * step(1.25, .8, z) * step(-1.3, -.8, z) + .016 * bump(y, .335, .06) - .05 * step(.34, .20, y)
        s = s - .22 * np.maximum(y - .74, 0) ** 1.4
        # Scharfe Schulterlinie wie aus Blech gefaltet.
        return s + .018 * step(.735, .765, y) * step(.86, .775, y)

    def nose(self, ax, y):
        return 2.135 - .15 * ax ** 4 + .085 * step(.60, .82, y) - .05 * step(.52, .36, y) - .10 * step(.90, 1.0, y)

    def tail(self, ax, y):
        return -(2.155 - .10 * ax ** 4 + .045 * step(.80, .92, y) - .06 * step(.56, .38, y))

    def __init__(self):
        P = poly
        self.panes = front, side, back = [
            lambda x, y, z: smax(P(np.abs(x), y, [(-1, .945), (.772, .945), (.737, 1.125), (.672, 1.33), (.615, 1.47), (.545, 1.6), (-1, 1.6)], .05), .17 - .10 * x * x - z, .05),
            lambda x, y, z: smax(P(z, y, [(-.98, .985), (.79, .962), (.45, 1.285), (.255, 1.395), (-.06, 1.437), (-.55, 1.405), (-.86, 1.18)], .045), .4 - np.abs(x), .01),
            lambda x, y, z: smax(P(np.abs(x), y, [(-1, 1.115), (.53, 1.115), (.50, 1.405), (-1, 1.415)], .04), z + .62, .01),
        ]
        self.windows = [front, lambda x, y, z: smax(side(x, y, z), .020 - np.abs(z + .52 + .10 * (y - 1)), .008), back]
        self.grille = lambda x, y, z: smax(P(np.abs(x), y, [(-1, .665), (.875, .670), (.880, .848), (-1, .852)], .03), 1.6 - z, .02)
        self.mouth = lambda x, y, z: smax(P(np.abs(x), y, [(-1, .335), (.56, .335), (.62, .475), (-1, .480)], .03), 1.6 - z, .02)
        self.rear = lambda x, y, z: smax(P(np.abs(x), y, [(-1, .665), (.865, .665), (.875, .855), (-1, .860)], .03), z + 1.8, .02)
        self.gills = [lambda x, y, z, k=k: smax(P(z, y, [(-.76 + k, .600), (-.715 + k, .600), (-.755 + k, .745), (-.80 + k, .745)], .012), .8 - np.abs(x), .01) for k in (0, .085, .17)]
        self.slits = [(gill, .030, .002) for gill in self.gills]
        self.stripe = lambda x, y, z: smax(np.abs(np.abs(x) - .225) - .115, np.maximum(.81 - y, np.abs(z) - 2.07), .001)
        self.pockets = [(self.grille, .085, .004), (self.mouth, .14, .004), (self.rear, .038, .004)]
        self.grilles = [self.mouth, self.grille]

    def pillar(self, x, y, z):
        return smax(smax(np.abs(z + .52 + .10 * (y - 1)) - .028, .975 - y, .004), smax(y - 1.42, .4 - np.abs(x), .01), .004)

    def colours(self, s, q):
        size = .20 if q > .5 else 0
        # Zwei Rallyestreifen über Haube, Dach und Heck, schwarzer Schweller.
        if q:
            # Enden und Längskanten je als volle Linie über die Oberseite teilen, dann stimmen auch die Ecken.
            for line in (lambda x, z: np.abs(z) - 2.07, lambda x, z: np.abs(x) - .34, lambda x, z: np.abs(x) - .11):
                s.cut(lambda x, y, z: line(x, z) * (y > .81), size=0)
            s.finish[(self.stripe(*s.centres().T) < 0) & (s.finish == 'paint')] = 'gloss'
        s.cut(lambda x, y, z: y - .300, 'gloss', ['paint'], size=size)

    def lines(self, s):
        door = lambda x, y, z: poly(z, y, [(-.52, .335), (.70, .335), (.76, .55), (.72, 1.2), (-.54, 1.2)], .05)
        self.corners(s, FLANK, [(-.52, .335), (.70, .335), (.76, .55)])
        self.corners(s, HOOD, [(1.0, .755), (2.05, .70), (-1.72, .60), (-2.14, .68)], .02)
        s.seam(door, lambda x, y, z: np.maximum(y - .966, .6 - np.abs(x)))
        both = ('paint', 'gloss')
        s.seam(lambda x, y, z: poly(z, np.abs(x), [(1.0, -1), (2.07, -1), (2.05, .70), (1.0, .755)], .05), lambda x, y, z: .82 - y, only=both)
        s.seam(lambda x, y, z: poly(z, np.abs(x), [(-2.14, -1), (-1.72, -1), (-1.72, .60), (-2.14, .68)], .04), lambda x, y, z: .90 - y, only=both)
        self.corners(s, lambda x, y, z: (z, np.where(x > .8, y, 9)), [(-1.62, .885)], .02, .08)
        s.seam(lambda x, y, z: np.hypot(z + 1.62, y - .885 + .1 * (x - 1)) - .060, lambda x, y, z: .8 - x, .004, size=.03)

    def ducktail(self, wide, long, proud=0):
        """Bürzel: steigt weich aus dem Heckdeckel zur Abrisskante und läuft zu den Ecken hin aus."""
        t = np.linspace(0, 1, long)
        def ring(x):
            rise = 1 - (x / .93) ** 6
            rear = self.ahead(x, .935, True) + .030 - .040 * rise
            z = -1.90 + (rear + 1.90) * t
            y = np.array([self.above(x, max(a, rear + .05)) for a in z]) - .040 + (.022 + proud) * rise + .066 * rise * t ** 1.5
            z = np.append(z, [rear - .005, rear - .004, rear + .035, -1.90])
            y = np.append(y, [y[-1] - .006, y[-1] - .016, .895, .90])
            return np.stack([np.full_like(z, x), y, z], 1)
        P = []
        for a, b, finish in ((0, .11, 'paint'), (.11, .34, 'gloss'), (.34, .93, 'paint')):
            half = loft([ring(x) for x in np.linspace(a, b, max(2, int(wide * (b - a) / .59)) + 1 if a > .3 else 2)], finish, caps=False)
            P += [half, mirrored(half)]
        return P

    def trim(self, q):
        fine, P = q > .5, [self.handles(.858, -.370, 'chrome', q)]
        if not fine:
            P += [self.patch(gill, 'side', 'dark', .03, .010) for gill in self.gills]
        # Stossstangen als ein Zug um die Ecken, mit Wulst in der Mitte.
        section = np.array([(-.052, 0), (-.046, .012), (-.022, .017), (-.012, .026), (.012, .026), (.022, .017), (.046, .012), (.052, 0), (.046, -.016), (-.046, -.016)])
        for sign in (1, -1):
            xs = np.linspace(0, .985, 13 if fine else 5)
            face = [abs(self.nose(x, .56) if sign > 0 else self.tail(x, .56)) + .050 for x in xs]
            way = [(x, z) for x, z in zip(xs, face)]
            a = np.linspace(0, np.pi / 2, 6 if fine else 3)[1:]
            x0, z0 = way[-1]
            way += [(x0 + .040 * np.sin(t), z0 - .045 * (1 - np.cos(t))) for t in a] + [(x0 + .046, z0 - .20), (x0 + .040, z0 - .34)]
            way = np.array([(-x, z) for x, z in way[:0:-1]] + way)
            d = np.gradient(way, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
            rings = [np.stack([x - out * dz, np.full_like(out, 0) + .565 + up, sign * (z + out * dx)], 1) for (x, z), (dx, dz) in zip(way, d) for up, out in [(section[:, 0], -section[:, 1] * -1)]]
            P.append(loft(rings, 'chrome', sharp=.72))
        for s in (-1, 1):
            for z in (2.165, -2.18):
                P.append(block((.045, .14, .05), 'rubber', (s * .36, .565, z + (.045 if z > 0 else -.045)), None, .012))
        # Lufthutze auf der Haube.
        def scoop(x, y, z):
            ax, t = np.abs(x), (z - .92) / .62
            h = .095 * step(-.05, .55, t)
            f = smax(y - .925 - h + .10 * (ax / .3) ** 2 * h * 3, ax - .245 + .05 * step(1, 0, t), .03)
            f = smax(smax(f, z - 1.50, .012), .92 - z, .02)
            f = smax(f, .84 - y, .01)
            return smax(f, -smax(smax(ax - .185, np.abs(y - .967) - .026, .012), 1.36 - z, .01), .004)
        s = solid(scoop, (0, .82, .88), (.28, 1.06, 1.54), .008, int(620 * q), 'gloss')
        s.cut(lambda x, y, z: smax(smax(np.abs(x) - .188, np.abs(y - .967) - .029, .002), np.maximum(1.35 - z, z - 1.492), .001), 'dark', size=0)
        P.append(s.part())
        # Bürzel mit den Streifen der Haube.
        P += self.ducktail(8, 9) if fine else self.ducktail(4, 5)
        # Jalousie auf der Heckscheibe.
        for i in range(6):
            z = -.80 - i * .125
            P.append(block((1.02 - .02 * i, .010, .135), 'gloss', (0, float(self.roof(z)) + .022, z), turn(-.16), .003))
        for s in (-1, 1):
            P.append(tube([(s * .50, float(self.roof(z)) + .004, z) for z in (-.74, -1.0, -1.25, -1.48)], .008, 'gloss', 5 if fine else 4))
            # Zierleisten, Seitenauspuff, Radlauf-Chrom.
            P.append(tube([(s * (float(self.plan(z)) - .032), .300, z) for z in np.linspace(.92, -.92, 9)], .010, 'chrome', 6 if fine else 4))
            P.append(tube([(s * .86, .235, .80), (s * .985, .235, .62), (s * 1.0, .235, -.55), (s * 1.02, .235, -.74)], .036, 'steel', 12 if fine else 6, smooth=2 if fine else 0))
            P.append(lathe([(.026, -.03), (.028, .008), (.036, .010), (.038, 0)], ['dark', 'steel', 'steel'], 14 if fine else 7, (s * 1.024, .235, -.755), turn(0, np.pi / 2 + s * .12), hollow=True))
            P.append(lathe([(.034, -.06), (.036, .045), (.044, .050), (.048, .044), (.048, -.10)], ['dark', 'chrome', 'chrome', 'chrome'], 18 if fine else 8, (s * .56, .335, -2.12), turn(0, np.pi / 2)))
            P.append(lathe([(0, -.03), (.034, -.03), (.036, .045)], 'dark', 18 if fine else 8, (s * .56, .335, -2.12), turn(0, np.pi / 2), hollow=True))
        for i in range(5):
            P.append(block((.92, .006, .022), 'chrome', (0, .690 + .033 * i, self.ahead(0, .75) - .050), None, .002))
        P.append(block((.012, .15, .03), 'chrome', (0, .757, self.ahead(0, .757) - .045), None, .002))
        P.append(tube([(.0, .705, 2.10), (.0, .705, 2.10 + .012)], .001, 'chrome', 4))
        P.append(lathe([(0, .012), (.055, .010), (.062, .004), (.066, -.01)], ['steel', 'chrome', 'chrome'], 22 if fine else 8, (0, .765, self.ahead(0, .765, True) + .030), turn(0, np.pi / 2)))
        P.append(block((1.55, .018, 3.2), 'plastic', (0, .218, .15), None, .005))
        P.append(block((1.36, .30, .02), 'dark', (0, .72, -.86)))
        if fine:
            P += self.wipers((.46, -.28), .978, 'chrome')
        def mirror(x, y, z):
            ax = np.abs(x)
            f = smax(ball(ax, y, z, (.995, 1.075, .52), (.090, .060, .075)), .485 - z, .008)
            return smin(f, rod(ax, y, z, (.888, .900, .56), (.965, 1.05, .53), .013, .011), .012)
        m = solid(mirror, (.80, .87, .44), (1.10, 1.15, .63), .006, int(420 * q), 'chrome')
        P.append(m.part())
        return P

    def lamps(self, q):
        fine, P = q > .5, []
        for s in (-1, 1):
            R = turn(0, -np.pi / 2)
            for x, r in ((.585, .074), (.765, .074)):
                at = (s * x, .760, self.ahead(x, .760) - .030)
                P.append(lathe([(r * .2, -.035), (r * .90, .004), (r * .98, .022), (r * 1.10, .020), (r * 1.13, -.02)], ['reflector', 'chrome', 'chrome', 'chrome'], 26 if fine else 9, at, R))
                P.append(lathe([(0, .018), (r * .45, .014), (r * .88, .002)], 'lamp', 20 if fine else 8, at, R, sharp=.2))
                P.append(tube([(at[0] + r * .92 * np.cos(a), at[1] + r * .92 * np.sin(a), at[2] + .014) for a in np.linspace(0, 2 * np.pi, 19 if fine else 7)[:-1]], .0040, 'drl', 5 if fine else 3, closed=True))
            P.append(block((.16, .045, .02), 'amber', (s * .74, .405, self.ahead(.74, .405) - .004), turn(0, s * .3), .006))
        return P

    def cover(self):
        s = solid(lambda x, y, z: self.shell(x, y, z) + .012, (.4, .6, 1.8), (1.0, .95, 2.3), .012, 500, 'lens')
        return s.cut(lambda x, y, z: smax(self.grille(x, y, z) - .002, .48 - np.abs(x), .001), size=.05, drop=True).part()

    def tails(self, q):
        fine, P = q > .5, []
        for s in (-1, 1):
            for x in (.40, .575, .75):
                P.append(block((.135, .125, .022), 'tail', (s * x, .762, self.ahead(x, .762, True) + .024), turn(0, -s * .06 * (x > .7)), .012 if fine else .002))
        return P

    def beacons(self):
        P = [block((1.9, .10, .06), 'alloy', (0, .565, z)) for z in (2.19, -2.20)] + self.ducktail(3, 4, .02)
        P.append(block((.46, .11, .56), 'gloss', (0, .955, 1.21), turn(-.06)))
        P += [self.panel(x, .762, .135, .125, 'tail') for x in (.40, .575, .75)]
        for s in (-1, 1):
            P += [self.disc(s * x, .760, .078, 'drl') for x in (.585, .765)] + [self.ear(s, .995, 1.075, .52, 'alloy')]
        return P

    def wheels(self):
        spoke = lambda r, t, d: np.abs(t) - (.040 - .020 * r + .016 * np.clip(r - .7, 0, 1))
        return wheels(self, spoke, 5, .70, finish='silver', dish=.060, lip='chrome', nut='chrome', grooves=3)

    def brakes(self):
        return brake(self.radius, .70, -.072, .27, 'yellow')

    def interior(self, q):
        e = self.eye
        P = [bucket(e[0], .53, 1.20, -.52, 'tan', 'tan', q=q, width=.28), bucket(-e[0], .53, 1.20, -.52, 'tan', 'tan', q=q, width=.28)]
        def dash(x, y, z):
            f = smax(y - .995 + .36 * (z - .60) ** 2, e[2] + .632 - z, .06)
            f = smax(smax(f, np.abs(x) - .80, .02), .62 + .5 * (z - .4) - y, .05)
            f = smax(f, self.shell(x, y, z) + .035, .01)
            return smin(f, smax(smax(np.abs(x) - .10, y - .64 - .22 * z, .03), smax(.34 - y, np.abs(z + .02) - .62, .03), .03), .05)
        P.append(solid(dash, (0, .33, -.7), (.85, 1.06, 1.0), .013, int(max(900 * q, 760)), 'tan').part())
        return P
