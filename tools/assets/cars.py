"""Formt die fünf Autos und schreibt assets-src/models/car-<name>.glb.

    python tools/assets/cars.py [sport rally muscle buggy kart]

Teile je Datei: body/lean (Aufbau), glass, tail/tail-lean (Bremslicht), wheel/wheel-lean,
brake, steer (Lenkrad), driver, cockpit (nur Fahrersicht), far (ein Netz für die Ferne).
"""
import sys
import numpy as np
from carkit import *


class Coupe:
    """Geschlossene Karosserie aus Kurven über der Länge."""
    wheel, track, radius = 1.27, 1.01, .39
    arch, arch_in = .037, .66
    shoulder, end_round = .055, .05
    belt = .84
    crown = .035
    fender_at, fender_w = .82, .20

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

    def cabin(self, x, y, z):
        ax = np.abs(x)
        roof = self.roof(z) - .045 * (ax / .6) ** 2
        t = np.clip((y - self.belt) / (self.height - self.belt), -.5, 1.2)
        w = self.cab(z) - self.lean * t - .03 * t * t
        return smax(smax(y - roof, ax - w, self.roof_round), np.maximum(z - 1.35, -1.75 - z), .02)

    def tub(self, x, y, z):
        """Hohlraum innen, damit man durch die Scheiben wirklich hineinsieht."""
        ax = np.abs(x)
        lo, hi = self.inside
        room = smax(smax(ax - .80, .30 - y, .06), smax(z - hi, lo - z, .05), .06)
        room = smax(room, y - self.belt - .05, .02)
        above = smax(self.cabin(x, y, z) + .035, self.belt - .03 - y, .02)
        return smin(room, above, .02)

    def shell(self, x, y, z):
        return smin(self.base(x, y, z), self.cabin(x, y, z), .035)

    def arches(self, x, y, z):
        d = np.full_like(x, 9.)
        for sign, extra in ((1, 0), (-1, getattr(self, 'rear_arch', 0))):
            d = np.minimum(d, np.hypot(y - self.radius, z - sign * self.wheel) - self.radius - self.arch - extra)
        return smax(d, self.arch_in - np.abs(x), .03)

    def paint(self, x, y, z):
        s = self.shell(x, y, z)
        f = s
        for region, depth, r in self.pockets:
            f = smax(f, -smax(region(x, y, z), -(s + depth), .006), r)
        f = smax(f, -self.arches(x, y, z), .004)
        f = smax(f, -self.tub(x, y, z), .008)
        return smax(f, -smax(self.open(x, y, z), -(self.cabin(x, y, z) + .10), .01), .003)

    def open(self, x, y, z):
        """Alle Fensterausschnitte, nur an der Kabine selbst."""
        return np.maximum(np.min([w(x, y, z) for w in self.windows], 0), self.cabin(x, y, z) - .02)

    def finished(self, skin):
        # Kanten der Ausschnitte bleiben scharf: der Lack behält die Normalen der ungeschnittenen Haut.
        return skin.part({k: self.shell for k in ('paint', 'gap', 'carbon', 'gloss', 'black', 'ivory')})

    def ahead(self, x, y, back=False, f=None):
        """z der Aussenhaut an (x, y), von vorn oder hinten gesehen."""
        f = f or self.shell
        z = np.linspace(-2.5, 0, 2501) if back else np.linspace(2.5, 0, 2501)
        inside = f(np.full_like(z, x), np.full_like(z, y), z) < 0
        return float(z[np.argmax(inside)])

    def glazing(self, q):
        """Scheiben als eigene Fläche, etwas tiefer als der Rahmen."""
        f = lambda x, y, z: self.cabin(x, y, z) + .009
        s = solid(f, (0, self.belt - .1, -2.0), (1.0, self.height + .05, 1.3), .012, int(1500 * q), 'glass')
        region = lambda x, y, z: np.min([w(x, y, z) for w in self.windows], 0) - .006
        return s.cut(region, size=.14 if q > .5 else 0, drop=True).part()


class Sport(Coupe):
    name = 'sport'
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
        self.windows = [
            lambda x, y, z: smax(P(np.abs(x), y, [(-1, .835), (.735, .835), (.565, 1.325), (-1, 1.345)], .05), .12 - z, .01),
            lambda x, y, z: smax(smax(P(z, y, [(-1.02, .885), (.60, .865), (.05, 1.285), (-.22, 1.325), (-.56, 1.305), (-.86, 1.18)], .06), .4 - np.abs(x), .01),
                                 .022 - np.abs(z + .50 + .15 * (y - 1)), .008),
            lambda x, y, z: smax(P(np.abs(x), y, [(-1, 1.075), (.44, 1.075), (.50, 1.315), (-1, 1.325)], .035), z + .60, .01),
        ]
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

    def bodywork(self, q):
        fine = q > .5
        f = self.paint
        s = solid(f, (0, .12, -2.2), (1.2, 1.44, 2.2), .010 if fine else .016, int(12000 * q), 'paint')
        # Taschen und Radhäuser zuerst: was tiefer als die Aussenhaut liegt, ist dunkel.
        deep = lambda x, y, z: self.shell(x, y, z) + .012
        s.cut(deep, 'dark', size=0)
        c = s.centres().T
        s.finish[(self.tub(*c) < .02) & (s.finish == 'dark')] = 'cabin'
        for region in (self.mouth, self.gill):
            s.finish[(region(*c) < .02) & (s.finish == 'dark')] = 'mesh'
        size = .09 if fine else 0
        # Schwarze Säulen und Dachkante hinter den Scheiben, Sichtcarbon unten.
        pillar = lambda x, y, z: smax(smax(np.abs(z + .50 + .15 * (y - 1)) - .03, .87 - y, .004), smax(y - 1.30, .4 - np.abs(x), .01), .004)
        s.cut(pillar, 'gloss', ['paint'], size=0)
        seal = lambda x, y, z: self.open(x, y, z) - .008
        s.cut(seal, 'gloss', ['paint'], size=0)
        s.cut(lambda x, y, z: y - .235 - .02 * step(.6, -.8, z) - .16 * step(-1.72, -2.0, z), 'carbon', ['paint'], size=.16 if fine else 0)
        if fine:
            door = lambda x, y, z: poly(z, y, [(-.40, .285), (.52, .275), (.66, .52), (.665, 1.2), (-.60, 1.2), (-.52, .52)], .05)
            s.seam(door, lambda x, y, z: np.maximum(y - .862, .6 - np.abs(x)))
            hood = lambda x, y, z: poly(z, np.abs(x), [(1.02, -1), (1.80, -1), (1.72, .50), (1.35, .62), (1.02, .69)], .06)
            s.seam(hood, lambda x, y, z: .55 - y)
            lid = lambda x, y, z: poly(z, np.abs(x), [(-1.97, -1), (-1.0, -1), (-1.0, .56), (-1.90, .66)], .05)
            s.seam(lid, lambda x, y, z: .80 - y)
            s.seam(lambda x, y, z: y - .555 - .10 * (np.abs(x) - .96), lambda x, y, z: np.maximum(1.2 - z, .93 - np.abs(x)))
            s.seam(lambda x, y, z: y - .56, lambda x, y, z: np.maximum(z + 1.25, .9 - np.abs(x)))
            s.seam(lambda x, y, z: np.hypot(z + 1.30, y - .955 + .1 * (x - 1)) - .062, lambda x, y, z: .8 - x, .004, size=.03)
            s.seam(lambda x, y, z: poly(z, y, [(-.47, .725), (-.30, .725), (-.30, .757), (-.47, .757)], .01), lambda x, y, z: .8 - np.abs(x), .0034, size=.04)
        return self.finished(s)

    def trim(self, q):
        fine = q > .5
        P = []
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
            P.append(tube([(x, .90, -1.80), (x, 1.02, -1.80), (x, 1.13, -1.86), (x, 1.155, -1.93)], [.013, .012, .011, .009], 'black alloy', 6 if fine else 4, smooth=3 if fine else 0))
        for x in (-.62, -.37, -.13, .13, .37, .62):
            P.append(block((.012, .13, .36), 'carbon', (x, .275, -1.87), turn(.38), .003))
        # Endrohre mittig.
        for x in (-.115, .115):
            P.append(lathe([(.034, -.06), (.036, .045), (.046, .050), (.052, .044), (.052, -.08)], ['dark', 'steel', 'black alloy', 'black alloy'], 20 if fine else 8, (x, .47, -2.075), turn(0, np.pi / 2)))
        # Motorabdeckung, Lufteinlass-Lamellen und Hauben-Lamellen.
        for i in range(5):
            z = -1.13 - i * .105
            P.append(block((.80 + .02 * i, .010, .070), 'gloss', (0, self.roof(z) - .012 if i < 0 else float(np.maximum(self.top(z), self.roof(z))) - .020, z), turn(-.42), .003))
        for s in (-1, 1):
            for i in range(3):
                P.append(block((.24, .006, .035), 'gloss', (s * .385, float(self.top(1.37 + .075 * i)) - .024, 1.37 + .075 * i), turn(.42, s * -.35), .002))
            P.append(block((.010, .30, .035), 'carbon', (s * .985, .60, -.70), turn(.18), .004))
            P.append(block((.30, .010, .05), 'gloss', (s * .73, .35, self.ahead(.73, .35) - .05), turn(.1, s * .42, s * .08), .003))
        P.append(block((.74, .009, .05), 'gloss', (0, .315, 2.045), turn(.1), .003))
        P.append(block((.74, .009, .05), 'gloss', (0, .365, 2.045), turn(.1), .003))
        # Abschlepphaken, Wischer.
        P.append(block((.022, .05, .05), 'red', (-.52, .30, 2.02), None, .006))
        if fine:
            for x, a in ((.28, .16), (-.34, .12)):
                P.append(tube([(x, .80, 1.05), (x - .20, .845, .985), (x - .46, .87, .93)], [.007, .006, .004], 'plastic', 5, smooth=3))
        # Spiegel.
        def mirror(x, y, z):
            ax = np.abs(x)
            f = ball(ax, y, z, (1.035, 1.005, .475), (.108, .060, .062))
            f = smax(f, -(z - .432 + .10 * (ax - 1.03)), .012)
            return smin(f, rod(ax, y, z, (.80, .885, .56), (.97, .985, .50), .016, .012), .02)
        m = solid(mirror, (.75, .84, .38), (1.18, 1.10, .62), .007, int(560 * q), 'paint')
        m.cut(lambda x, y, z: smax(y - .972, 0 * x - 1, .01), 'gloss', size=0)
        c = m.centres()
        back = gradient(mirror, c)[:, 2] < -.9
        m.finish[back & (np.abs(c[:, 0]) > .9)] = 'chrome'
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

    def cover(self):
        """Klarglas über den Scheinwerfern, rotes Glas entfällt dank Tasche."""
        s = solid(lambda x, y, z: self.shell(x, y, z) + .003, (.4, .5, 1.4), (1.0, .8, 2.2), .010, 1200, 'lens')
        return s.cut(lambda x, y, z: self.head(x, y, z) - .002, size=.04, drop=True).part()

    eye, seat, feet = (.28, 1.20, -.15), .52, .34

    def beacons(self):
        P = [block((1.72, .035, .05), 'tail', (0, .775, -2.06)), block((1.86, .02, .26), 'carbon', (0, 1.135, -1.965))]
        for s in (-1, 1):
            P += [block((.34, .05, .06), 'drl', (s * .70, .64, self.ahead(.70, .64) - .02), turn(0, s * .3, s * .3)), block((.03, .12, .28), 'carbon', (s * .96, 1.12, -1.97))]
        return P

    def wheels(self):
        spoke = lambda r, t, d: np.abs(t - .042 * r - .006) - (.0125 - .004 * r)
        return wheels(self, spoke, 5, .76, finish='black alloy', dish=.045)

    def brakes(self):
        return brake(self.radius, .76, -.072, .27)

    def interior(self, q):
        e = self.eye
        P = [bucket(e[0], .47, 1.16, -.56, q=q), bucket(-e[0], .47, 1.16, -.56, q=q)]
        def dash(x, y, z):
            f = smax(y - .885 + .10 * (z - .6) ** 2 * 4, .36 - z, .05)
            f = smax(f, z - .98, .02)
            f = smax(smax(f, np.abs(x) - .80, .02), .52 + .5 * (z - .4) - y, .05)
            return smin(f, smax(smax(np.abs(x) - .085, y - .60 - .25 * z, .03), smax(.32 - y, np.abs(z + .02) - .60, .03), .03), .05)
        P.append(solid(dash, (0, .30, -.7), (.85, .95, 1.0), .013, int(900 * q), 'cabin').part())
        return P


def distant(car):
    """Ein Netz für die Ferne: Haut, dunkle Scheiben, einfache Räder, Leuchten. 'tail' färbt das Spiel beim Bremsen."""
    def f(x, y, z):
        return smax(car.shell(x, y, z), -car.arches(x, y, z), .01)
    s = solid(f, (0, .1, -2.3), (1.25, 1.8, 2.3), .022, 760)
    s.cut(lambda x, y, z: car.open(x, y, z) - .01, 'gloss', size=0)
    s.cut(lambda x, y, z: y - .24, 'plastic', size=0)
    s.finish[car.arches(*s.centres().T) < .02] = 'dark'
    P = [s.part({k: car.shell for k in ('paint', 'gloss', 'plastic')})]
    for sx in (-1, 1):
        for z in (-car.wheel, car.wheel):
            P.append(move(lathe([(car.radius * .72, .085), (car.radius, .06), (car.radius, -.15)], 'rubber', 10), (sx * (car.track - .012), car.radius, z), turn(0, 0 if sx > 0 else np.pi)))
            P.append(move(lathe([(0, .05), (car.radius * .72, .085)], 'steel', 10), (sx * (car.track - .012), car.radius, z), turn(0, 0 if sx > 0 else np.pi)))
    return P + car.beacons()


def wheels(car, spoke, count, bead, width=.27, offset=-.072, finish='silver', knobs=0, grooves=3, **more):
    R = car.radius
    near = tyre(R, bead, width, offset, grooves, 1, knobs) + rim(R, bead, width, offset, spoke, count, finish, **more)
    lean = tyre(R, bead, width, offset, 0, 0) + rim(R, bead, width, offset, spoke, count, finish, detail=0, **{k: v for k, v in more.items() if k != 'faces'})
    return near, lean


def steering(radius, q=1):
    """Lederlenkrad mit abgeflachtem Kranz, Speichen und Tasten. Achse z, Blick nach -z."""
    P = []
    a = np.linspace(0, 2 * np.pi, 33)[:-1]
    y = np.maximum(radius * np.sin(a), -radius * .80)
    P.append(tube(np.stack([radius * np.cos(a), y, 0 * a], 1), .0165 + .003 * (np.abs(np.sin(a)) < .55), 'leather', 10 if q > .5 else 6, closed=True))
    P.append(tube([(-.018, radius + .001, 0), (.018, radius + .001, 0)], .0182, 'red', 10))
    def hub(x, y, z):
        f = smax(np.hypot(x, y + .006) - .062, np.abs(z + .006) - .020, .012)
        f = smin(f, smax(smax(np.abs(y - .004 + .06 * np.abs(x)) - .021, np.abs(x) - radius + .006, .004), np.abs(z - .004) - .008, .006), .02)
        return smin(f, smax(smax(np.abs(np.abs(x) - .028) - .012, np.abs(y + .08) - .066, .004), np.abs(z - .004) - .007, .006), .012)
    s = solid(hub, (0, -.17, -.05), (.2, .1, .04), .004, int(900 * q), 'gloss')
    P.append(s.part())
    if q > .5:
        for sx in (-1, 1):
            for i, c in enumerate(('red', 'steel', 'amber')):
                P.append(lathe([(0, .004), (.006, .004), (.0065, -.004)], c, 10, (sx * (.082 + .02 * (i % 2)), .016 - .019 * (i // 2) - .009 * (i % 2), -.006), turn(0, np.pi / 2)))
            P.append(block((.030, .085, .006), 'alloy', (sx * .105, .045, .035), turn(0, 0, -.18 * sx), .002))
        P.append(block((.03, .005, .002), 'suit trim', (0, -.006, -.027)))
    return P


def cabin(car):
    """Was nur der Fahrer sieht: Türen, Konsole, Lüfter, Bildschirm, Bügel, Pedale, Innenspiegel."""
    e, P = np.array(car.eye), []
    level, front, look = e[1] - .33, e[2] + .66, car.cabin_look
    for s in (-1, 1):
        def door(x, y, z):
            f = smax(np.abs(x - .775 + .03 * step(level - .25, level, y)) - .03, smax(np.abs(y - level + .20) - .21, np.abs(z + .02) - .60, .10), .03)
            f = smin(f, smax(smax(np.abs(x - .725) - .055, np.abs(y - level + .16 - .10 * (z - .1)) - .030, .03), np.abs(z - .06) - .36, .05), .04)
            return smax(f, -smax(ball(x, y, z, (.745, level - .33, .18), (.05, .07, .28)), -9, .01), .02)
        d = solid(door, (.6, level - .5, -.72), (.86, level + .08, .72), .009, 1100, 'cabin', mirror=False)
        d.cut(lambda x, y, z: smax(np.abs(y - level + .075 - .06 * (z - .1)) - .045, np.abs(z - .02) - .46, .03), look['insert'], size=.06)
        d.seam(lambda x, y, z: y - level + .125 - .06 * (z - .1), lambda x, y, z: np.abs(z) - .5, .003, look['accent'], (look['insert'], 'cabin'))
        d = d.part()
        P.append(d if s > 0 else mirrored(d))
        P.append(tube([(s * .715, level - .06, .30), (s * .69, level - .055, .27), (s * .69, level - .055, .13), (s * .715, level - .06, .10)], .009, look['metal'], 8, smooth=3))
    # Runde Lüfter mit Lamellen, Bildschirm und Schalterreihe.
    for x in (-.66, -.30, .02 if abs(e[0]) > .1 else .30, .66):
        at = (x, level - .045, front - .045)
        P.append(lathe([(.030, .004), (.034, .010), (.041, .008), (.044, -.01)], look['metal'], 20, at, turn(0, np.pi / 2)))
        P.append(lathe([(0, -.012), (.030, -.012), (.031, .006)], 'dark', 16, at, turn(0, np.pi / 2)))
        for k in (-1, 0, 1):
            P.append(block((.054 - .008 * abs(k), .003, .012), 'plastic', (x, at[1] + .014 * k, at[2] - .002), turn(.3), .001))
    P.append(block((.215, .125, .016), 'gloss', (-.13, level - .06, front - .062), turn(-.16), .006))
    P.append(block((.195, .105, .002), 'screen', (-.13, level - .0605, front - .0715), turn(-.16), .0005))
    for i, w in enumerate((.12, .15, .09, .135)):
        P.append(block((w, .005, .001), 'glow', (-.215 + w / 2 + .0, level - .030 - .021 * i, front - .0755 + .0035 * i), turn(-.16), .0002))
    for i in range(6):
        P.append(lathe([(0, .012), (.006, .011), (.0075, 0)], 'red' if i == 0 else look['metal'], 10, (-.205 + .030 * i, level - .145, front - .045), turn(0, np.pi / 2)))
    # Mittelkonsole mit Wählhebel und Handbremse.
    base = .60 + car.console
    P.append(lathe([(0, .055), (.018, .050), (.024, .030), (.018, .008), (.009, 0), (.008, -.10)], look['knob'], 14, (0, base + .11, .13), turn(0, 0, np.pi / 2)))
    P.append(lathe([(.055, 0), (.040, .018), (.012, .055)], 'leather', 14, (0, base - .02, .13), turn(0, 0, np.pi / 2)))
    P.append(tube([(.045, base - .04, -.22), (.045, base + .02, -.08), (.045, base + .055, .02)], [.012, .013, .015], 'leather', 8, smooth=3))
    P.append(block((.11, .012, .40), look['insert'], (0, base - .035, .04), None, .004))
    # Überrollbügel hinter den Sitzen, Querstrebe, Innenspiegel, Sonnenblende.
    if look['cage']:
        r = car.height
        hoop = [(s * (.70 - .16 * t), .42 + (r - .52) * u, -.70 + .0 * u) for s, t, u in ((-1, 0, 0), (-1, .2, .6), (-1, 1, .97), (1, 1, .97), (1, .2, .6), (1, 0, 0))]
        P.append(tube(hoop, .021, look['cage'], 10, smooth=5))
        P.append(tube([(-.68, .84, -.70), (.68, .84, -.70)], .019, look['cage'], 10))
        P.append(tube([(-.66, .50, -.70), (.50, r - .14, -.70)], .017, look['cage'], 8))
    top = car.height - .115
    def mirror(x, y, z):
        return box(x, y, z, (.0, top, e[2] + .42), (.115, .030, .016), .014)
    m = solid(mirror, (-.13, top - .05, e[2] + .38), (.13, top + .05, e[2] + .46), .006, 260, 'gloss', mirror=False)
    m.cut(lambda x, y, z: smax(box(x, y, z, (0, top, e[2] + .40), (.108, .023, .012), .010), z - e[2] - .4075, .001), 'chrome', size=0)
    P.append(m.part())
    for i, x in enumerate((-.10, 0, .09)):
        P.append(block((.055, .085, .012), look['metal'], (e[0] + x, car.feet + .05, e[2] + .99), turn(-.5), .004))
    P.append(block((1.5, .015, 1.5), 'cloth', (0, .312, .0)))
    return P


def build(name):
    car = CARS[name]()
    e, q = car.eye, .24
    man = lambda q: driver(e, (e[0], e[1] - .345, e[2] + .51), car.seat, (e[0], car.feet, e[2] + .95), q=q)
    made = together(
        body=lambda: [car.bodywork(1)], trim=lambda: [*car.trim(1), *car.lamps(1)], inside=lambda: car.interior(.9), man=lambda: man(1),
        lean=lambda: [car.bodywork(q)], leantrim=lambda: [*car.trim(q), *car.lamps(q)], leaninside=lambda: car.interior(.25), leanman=lambda: man(.3),
        far=lambda: distant(car), cabin=lambda: cabin(car),
        glass=lambda: [car.glazing(1), car.cover()], leanglass=lambda: car.glazing(.3), tails=lambda: car.tails(1), leantails=lambda: car.tails(q),
        wheels=car.wheels, brakes=car.brakes, steer=lambda: steering(.182))
    # Räder werfen im Radhaus Schatten, gehören aber nicht zum Aufbau.
    dummies = [move(lathe([(0, -.12), (car.radius, -.12), (car.radius, .12), (0, .12)], 'dark', 16), (s * (car.track - .06), car.radius, z)) for s in (-1, 1) for z in (-car.wheel, car.wheel)]
    near = [*made['body'], *made['trim'], *made['inside']]
    small = [*made['lean'], *made['leantrim'], *made['leaninside']]
    shade = [join(near), *dummies, join(made['man'])]
    parts = together(
        body=lambda: output('body', near, shade), lean=lambda: output('lean', small, shade),
        man=lambda: output('driver', made['man'], shade), leanman=lambda: output('driver-lean', made['leanman'], shade),
        wheel=lambda: output('wheel', made['wheels'][0]), leanwheel=lambda: output('wheel-lean', made['wheels'][1]),
        far=lambda: output('far', made['far']), cockpit=lambda: output('cockpit', made['cabin'], [*shade[:1], join(made['cabin'])]),
        brake=lambda: output('brake', made['brakes']), steer=lambda: output('steer', made['steer']))
    save(name, [*parts.values(), output('glass', made['glass'], shade=False), output('glass-lean', made['leanglass'], shade=False),
                output('tail', made['tails'], shade=False), output('tail-lean', made['leantails'], shade=False)])


FINISH['glass'] = ('0c1216', .04, 0, 0)
FINISH['lens'] = ('ffffff', .03, 0, 0)
CODE['lens'] = 1

CARS = {'sport': Sport}

if __name__ == '__main__':
    for name in sys.argv[1:] or CARS:
        build(name)
