"""Formt die fünf Autos und schreibt assets-src/models/car-<name>.glb.

    python tools/assets/cars.py [sport rally muscle buggy kart]

Teile je Datei: body/lean (Aufbau), glass, tail/tail-lean (Bremslicht), wheel/wheel-lean,
brake, steer (Lenkrad), driver, cockpit (nur Fahrersicht), far (ein Netz für die Ferne).
"""
import sys
import numpy as np
from carkit import *
from coupes import Sport, Rally, Muscle
from opencars import Buggy, Kart


def distant(car):
    """Ein Netz für die Ferne: Haut, aufgelegte Scheiben und Farbfelder, einfache Räder, Leuchten. 'tail' färbt das Spiel beim Bremsen."""
    def f(x, y, z):
        return smax(car.shell(x, y, z), -car.arches(x, y, z), .01)
    s = solid(f, (0, .1, -2.3), (1.25, 1.8, 2.3), .04, 1200)
    car.colours(s, 0)
    s.finish[(car.arches(*s.centres().T) < .02) & ~car.outer(s)] = 'dark'
    P = [s.part({k: car.shell for k in ('paint', 'gloss', 'plastic', 'carbon', 'ivory')})]
    for sx in (-1, 1):
        for z in (-car.wheel, car.wheel):
            P.append(move(lathe([(car.radius * .72, .085), (car.radius, .06), (car.radius, -.15), (0, -.15)], 'rubber', 12), (sx * (car.track - .012), car.radius, z), turn(0, 0 if sx > 0 else np.pi)))
            P.append(move(lathe([(0, .055), (car.radius * .64, .073), (car.radius * .72, .085)], car.rim, 12, hollow=True), (sx * (car.track - .012), car.radius, z), turn(0, 0 if sx > 0 else np.pi)))
    return P + car.patches() + car.beacons()


def steering(car, radius=.182):
    """Lenkrad je Auto, Achse z, Blick nach -z."""
    kind, P = getattr(car, 'helm', 'racing'), []
    a = np.linspace(0, 2 * np.pi, 33)[:-1]
    ring = lambda y, r, finish: P.append(tube(np.stack([radius * np.cos(a), y, 0 * a], 1), r, finish, 10, closed=True))
    if kind == 'racing':
        # Abgeflacht, mit Tasten und Schaltwippen.
        ring(np.maximum(radius * np.sin(a), -radius * .80), .0168, 'leather')
        def hub(x, y, z):
            f = smax(np.hypot(x, y + .006) - .062, np.abs(z + .006) - .020, .012)
            f = smin(f, smax(smax(np.abs(y - .004 + .06 * np.abs(x)) - .021, np.abs(x) - radius + .006, .004), np.abs(z - .004) - .008, .006), .02)
            return smin(f, smax(smax(np.abs(np.abs(x) - .028) - .012, np.abs(y + .08) - .066, .004), np.abs(z - .004) - .007, .006), .012)
        P.append(solid(hub, (0, -.17, -.05), (.2, .1, .04), .004, 900, 'gloss').part())
        for sx in (-1, 1):
            for i, c in enumerate(('red', 'steel', 'amber')):
                P.append(lathe([(0, .004), (.006, .004), (.0065, -.004)], c, 10, (sx * (.082 + .02 * (i % 2)), .016 - .019 * (i // 2) - .009 * (i % 2), -.006), turn(0, np.pi / 2)))
            P.append(block((.030, .085, .006), 'alloy', (sx * .105, .045, .035), turn(0, 0, -.18 * sx), .002))
        P.append(block((.03, .005, .002), 'suit trim', (0, -.006, -.027)))
    else:
        # Rund mit drei Speichen: Holz und Chrom oder Wildleder und Stahl.
        classic = kind == 'classic'
        ring(radius * np.sin(a), .0138 if classic else .0165, 'wood' if classic else 'leather')
        if classic:
            P.append(tube(np.stack([(radius - .012) * np.cos(a), (radius - .012) * np.sin(a), 0 * a], 1), .0055, 'chrome', 6, closed=True))
        for t in (0, np.pi, -np.pi / 2):
            u = np.array([np.cos(t), np.sin(t), 0]); w = np.array([-u[1], u[0], 0])
            rows = []
            for r, half, z in ((.030, .024, .022), (.075, .017, .016), (.130, .014, .006), (radius - .006, .019, .0)):
                rows.append([u * r + w * half * k + [0, 0, z + d] for k, d in ((-1, -.003), (1, -.003), (1, .003), (-1, .003))])
            P.append(loft(rows, 'chrome' if classic else 'black alloy', sharp=.6))
            for r in (.070, .098, .126):
                P.append(lathe([(0, .0036), (.0075, .0036)], 'dark', 12, tuple(u * r + [0, 0, .0165 - (r - .07) * .19]), turn(0, np.pi / 2)))
        P.append(lathe([(0, .030), (.018, .028), (.034, .018), (.040, .0), (.040, -.045)], ['ivory' if classic else 'red', 'chrome' if classic else 'gloss', 'chrome' if classic else 'gloss', 'black alloy'], 24, (0, 0, .012), turn(0, np.pi / 2)))
        for t in np.linspace(0, 2 * np.pi, 7)[:-1]:
            P.append(lathe([(0, .004), (.0035, .003), (.004, 0)], 'steel', 6, (.030 * np.cos(t), .030 * np.sin(t), -.010), turn(0, np.pi / 2)))
    if kind != 'classic':
        P.append(tube([(-.018, radius + .001, 0), (.018, radius + .001, 0)], .0182, 'orange' if kind == 'round' else 'red', 10))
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
        P.append(lathe([(0, -.012), (.030, -.012), (.031, .006)], 'dark', 16, at, turn(0, np.pi / 2), hollow=True))
        for k in (-1, 0, 1):
            P.append(block((.054 - .008 * abs(k), .003, .012), 'plastic', (x, at[1] + .014 * k, at[2] - .002), turn(.3), .001))
    P.append(block((.215, .125, .016), 'gloss', (-.13, level - .06, front - .062), turn(-.16), .006))
    P.append(block((.195, .105, .002), 'screen', (-.13, level - .0605, front - .0715), turn(-.16), .0005))
    for i, w in enumerate((.12, .15, .09, .135)):
        P.append(block((w, .005, .001), 'glow', (-.215 + w / 2 + .0, level - .030 - .021 * i, front - .0800 + .0035 * i), turn(-.16), .0002))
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
    top, back = car.mirror
    def mirror(x, y, z):
        return box(x, y, z, (.0, top, back), (.095, .026, .014), .012)
    m = solid(mirror, (-.11, top - .05, back - .04), (.11, top + .05, back + .04), .006, 260, 'gloss', mirror=False)
    m.cut(lambda x, y, z: smax(box(x, y, z, (0, top, back - .02), (.089, .020, .010), .009), z - back + .0125, .001), 'chrome', size=0)
    P.append(m.part())
    # Der Arm kommt von der Dachkante und endet hinter dem Gehäuse, das Glas bleibt frei.
    root = car.header() - [0, .032, 0]
    P.append(tube([root, (root * 2 + [0, top + .03, back]) / 3 + [0, -.006, 0], (0, top + .016, back + .004)], .005, 'plastic', 8, smooth=4))
    P.append(block((.060, .014, .040), 'plastic', root + [0, -.003, 0], turn(.35), .005))
    for i, x in enumerate((-.10, 0, .09)):
        P.append(block((.055, .085, .012), look['metal'], (e[0] + x, car.feet + .05, e[2] + .99), turn(-.5), .004))
    P.append(block((1.5, .015, 1.5), 'cloth', (0, .312, .0)))
    return P


def build(name):
    car = CARS[name]()
    e, q = car.eye, .24
    man = lambda q: driver((e[0], e[1] + car.sit, e[2]), (e[0], e[1] - .345, e[2] + .51), car.seat, (e[0], car.feet, e[2] + .95), q=q, **car.crew)
    made = together(
        body=lambda: [car.bodywork(1)], trim=lambda: [*car.trim(1), *car.lamps(1)], inside=lambda: car.interior(.9), man=lambda: man(1),
        lean=lambda: [car.bodywork(q)], leantrim=lambda: [*car.trim(q), *car.lamps(q)], leaninside=lambda: car.interior(.25), leanman=lambda: man(.3),
        far=getattr(car, 'far', lambda: distant(car)), cabin=getattr(car, 'cockpit', lambda: cabin(car)),
        glass=lambda: [g for g in (car.glazing(1), car.cover()) if g is not None], leanglass=lambda: [g for g in (car.glazing(.3),) if g is not None], tails=lambda: car.tails(1), leantails=lambda: car.tails(q),
        wheels=car.wheels, brakes=car.brakes, steer=lambda: steering(car))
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
    panes = [output(n, made[key], shade=False) for n, key in (('glass', 'glass'), ('glass-lean', 'leanglass')) if made[key]]
    save(name, [*parts.values(), *panes, output('tail', made['tails'], shade=False), output('tail-lean', made['leantails'], shade=False)])


FINISH['glass'] = ('0c1216', .04, 0, 0)
FINISH['lens'] = ('ffffff', .03, 0, 0)
CODE['lens'] = 1

CARS = {'sport': Sport, 'rally': Rally, 'muscle': Muscle, 'buggy': Buggy, 'kart': Kart}

if __name__ == '__main__':
    for name in sys.argv[1:] or CARS:
        build(name)
