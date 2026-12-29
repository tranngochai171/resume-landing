"""What flies over the city: the cars of the sky traffic and the airships, built in Blender.

blender --background --factory-startup --python craft.py -- <folder> [<file.blend>]
car.json, airship.json and their pictures go into the folder. The nose of a car looks to z, that of an airship to -z.
"""
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'blender')]
import kit  # noqa: E402
from kit import at, both, box, curve, group, lathe, loft, outline, pipe, plate, put, rod, stuff, text, toward  # noqa: E402

# The city gives every car a colour of its own, which this one is multiplied with.
stuff('paint', (.92, .92, .95), .3, .35, 1, vary=.04)
stuff('dark', (.06, .058, .072), .5, .3, 0, wear=(.3, .3, .34))
stuff('glass', (.02, .026, .04), .05, .2, 1, vary=0)
stuff('steel', (.42, .42, .47), .34, .9, 0)
stuff('hull', (.2, .175, .3), .42, .45, .5, vary=.1)
stuff('trim', (.1, .09, .14), .46, .5, .2, wear=(.4, .4, .46))
stuff('white', (.78, .78, .86), .5)
CAR = ('glow', 'head', 'red')
SHIP = ('cyan light', 'pink light', 'window', 'white light')


def smooth(at_, values):
    """A smooth line through values at given places."""
    p = curve([(z, v, 0) for z, v in zip(at_, values)], 200)
    return lambda z: float(np.interp(z, [q.x for q in p], [q.y for q in p]))


def oval(a, b, n, power=2.6, start=0):
    """A ring between an ellipse and a box, from the right side upwards."""
    t = np.linspace(0, 2 * math.pi, n, endpoint=False) + start
    f = lambda v: np.sign(v) * np.abs(v) ** (2 / power)
    return list(zip(a * f(np.cos(t)), b * f(np.sin(t))))


# ---- The car, 4.6 m wide and 6.6 m long ----
Z = [-3.12, -2.5, -1.2, 0, 1.2, 2.2, 2.9, 3.22, 3.32]
WIDE = smooth(Z, [.74, .96, 1.1, 1.14, 1.1, .98, .76, .5, .3])
TOP = smooth(Z, [.4, .52, .54, .48, .36, .2, .04, -.05, -.1])
BELT = smooth(Z, [.1, .12, .11, .06, 0, -.07, -.13, -.16, -.17])
FLOOR = smooth(Z, [-.22, -.4, -.48, -.5, -.48, -.42, -.34, -.28, -.25])
C = [-2.35, -1.6, -.85, -.1, .6, 1.3, 1.9, 2.3]
CABIN = smooth(C, [.34, .56, .7, .78, .78, .68, .44, .06])
ROOF = smooth(C, [.56, .78, .96, 1.04, .98, .78, .45, .2])


def cut(places, seams, w=.013):
    """Where the rings of a skin go: `seams` are sunk lines between its panels. Gives (z, how deep)."""
    rows = [(z, 0) for z in places if all(abs(z - s) > .06 for s in seams)]
    for s in seams:
        rows += [(s - w * 1.6, 0), (s - w, .014), (s + w, .014), (s + w * 1.6, 0)]
    return sorted(rows)


def hull(fine):
    n, m = (5, 8) if fine else (2, 3)
    rings = []
    for z, deep in cut(np.linspace(-3.12, 3.32, 22) if fine else [-3.12, -2.2, 0, 1.8, 2.9, 3.32], [-2.05, -.45, .95, 1.95] if fine else []):
        w, t, b, f = WIDE(z) - deep, TOP(z) - deep, BELT(z), FLOOR(z) + deep
        low = curve([(0, f, 0), (.62 * w, f, 0), (.9 * w, f + .35 * (b - f), 0), (w, b, 0)], n)
        high = curve([(w, b, 0), (.965 * w, b + .3 * (t - b), 0), (.76 * w, b + .86 * (t - b), 0), (.36 * w, t - .008, 0), (0, t, 0)], m)
        half = [(p.x, p.y) for p in low] + [(p.x, p.y) for p in high[1:]]
        rings.append([(-x, y, z) for x, y in half[:0:-1]] + [(x, y, z) for x, y in half])
    # Lacquer above the widest line, a dark pan below it.
    k = len(rings[0]) // 2
    loft([r[k - n:k + n + 1] for r in rings], 'dark', facing=(0, -1, 0), sharp=34)
    loft([r[k + n:] + r[:k - n + 1] for r in rings], 'paint', facing=(0, 1, 0), sharp=34)
    for r, way in ((rings[0], -1), (rings[-1], 1)):
        loft([r, [(0, sum(p[1] for p in r) / len(r), r[0][2])] * len(r)], 'paint' if way > 0 else 'dark', closed=True, facing=(0, 0, way))


def bow(z, grow=0, n=14):
    """The roof over the cabin at z, from its left foot to its right one."""
    w, low, high = CABIN(z) + grow, TOP(z) - .1, ROOF(z) + grow
    half = curve([(w, low, z), (.965 * w, low + .38 * (high - low), z), (.8 * w, low + .76 * (high - low), z), (.42 * w, high - .025, z), (0, high, z)], n // 2)
    return [Vector((-p.x, p.y, z)) for p in half] + half[-2::-1]


def cabin(fine):
    n = 16 if fine else 6
    loft([bow(z, 0, n) for z in (np.linspace(2.29, -.5, 13) if fine else (2.29, 1.4, .4, -.5))], 'glass', sharp=60, facing=(0, 1, 0))
    loft([bow(z, .004, n) for z in (np.linspace(-.5, -2.35, 9) if fine else (-.5, -1.4, -2.35))], 'paint', sharp=60, facing=(0, 1, 0))
    if not fine:
        return
    band = [(-.045, 0), (-.035, .018), (.035, .018), (.045, 0)]
    for z in (-.5, .92):
        loft([bow(z + dz, up, 16) for dz, up in band], 'dark', sharp=30, facing=(0, 1, 0))
    # A frame along the foot of the glass, and slats over the engine.
    both(lambda s: pipe([(CABIN(z) + .012, TOP(z) + .012 - .05 * (CABIN(z) / WIDE(z)) ** 2, z) for z in np.linspace(2.25, -2.2, 12)], .02, 'dark', 20, 6))
    for z in np.linspace(-1, -1.95, 6):
        slat = bow(z, .02, 16)
        with put(Matrix()):
            loft([slat[4:13], [p + Vector((0, .03, -.05)) for p in slat[4:13]], [p + Vector((0, .012, -.07)) for p in slat[4:13]], [p + Vector((0, -.03, -.05)) for p in slat[4:13]]], 'dark', sharp=30, facing=(0, 1, 0))


def pod(x, y, stations, fine, seams=()):
    """A long shell with a hole in its front: stations are (z, half its width, half its height)."""
    zs, a, h = zip(*stations)
    a, h = smooth(zs, a), smooth(zs, h)
    n = 20 if fine else 6
    ring = lambda z, k=1, deep=0: [(x + u, y + v, z) for u, v in oval(a(z) * k - deep, h(z) * k - deep, n, 2.7)]
    loft([ring(z, 1, d) for z, d in cut(np.linspace(min(zs), max(zs), 11 if fine else 4), seams if fine else [])], 'paint', closed=True, caps=not fine, sharp=40)
    return ring


def engine(x, y, z, r):
    """Looks down: a ring, blades and the light between them."""
    with put(at((x, y, z), (math.pi, 0, 0))):
        lathe([(r, -.12), (r * 1.12, -.02), (r * 1.12, .05), (r * 1.02, .085), (r * .9, .05), (r * .86, -.06), (r, -.12)], 'steel', 24, sharp=35)
        lathe([(r * .88, .012), (0, .012)], 'glow', 24)
        lathe([(r * .24, 0), (r * .22, .06), (0, .075)], 'dark', 12)
        for k in range(5):
            with put(at((0, .045, 0), (0, k / 5 * math.tau, 0)) @ at((r * .55, 0, 0), (.5, 0, 0))):
                box((r * .7, .012, r * .2), 'dark', 0)


def fin(fine):
    with put(at((1.62, .2, 0), (0, 0, -.3)) @ at((0, 0, 0), (0, -math.pi / 2, 0))):
        shape = [(-1.55, -.06), (-2.62, .92), (-3.3, .98), (-3.12, -.06)]
        if not fine:
            plate(shape, .05, 'paint', bevel=0, steps=1)
            return
        plate(outline(shape, [.02, .12, .05, .02], 3), .07, 'paint', bevel=.02)
        with put(at((-3.2, .5, 0), (0, 0, .13))):
            box((.05, .7, .045), 'red', 0)
        with put(at((-2.94, .5, 0))):
            box((.26, .5, .085), 'dark', .01, steps=1)


def side(fine):
    front = pod(1.66, -.13, [(.28, .24, .2), (.9, .36, .3), (1.5, .4, .33), (2.1, .34, .28), (2.55, .2, .17)], fine, [.62])
    rear = pod(1.6, -.02, [(-3.02, .33, .29), (-2.3, .42, .38), (-1.3, .46, .42), (-.4, .43, .39), (.06, .38, .34)], fine, [-2.55, -.62])
    fin(fine)
    if not fine:
        with put(at((1.1, -.12, -.4))):
            box((.8, .12, 3.6), 'paint', 0)
        with put(at((1.6, -.02, -3.03))):
            box((.44, .4, .03), 'glow', 0)
        with put(at((1.66, -.13, 2.56))):
            box((.32, .1, .04), 'head', 0)
        for y, z, w in ((-.47, 1.4, .5), (-.45, -1.8, .56)):
            with put(at((1.63, y, z))):
                box((w, .03, w), 'glow', 0)
        return
    # What carries them.
    with put(at((0, -.13, 0), (math.pi / 2, 0, 0))):
        plate(outline([(.7, 1.62), (1.5, 1.34), (1.45, -2.5), (.7, -2.75)], .08, 3), .15, 'paint', bevel=.04)
    # The front one ends in a lamp, the rear one breathes in at the front and out at the back.
    loft([front(2.55), front(2.6, .82), front(2.56, .72)], 'dark', closed=True, sharp=30)
    loft([front(2.56, .72), [(1.66, -.13, 2.565)] * 20], 'head', closed=True, facing=(0, 0, 1))
    loft([front(.28), front(.24, .7), front(.3, .5)], 'dark', closed=True, caps=True, sharp=30)
    loft([rear(.06), rear(.1, .93), rear(.06, .84), rear(-.02, .8), rear(-.02, .8)], 'steel', closed=True, sharp=30)
    loft([[(u, v, -.3) for u, v, _ in rear(-.02, .8)], [(1.6, -.02, -.28)] * 20], 'dark', closed=True, facing=(0, 0, 1))
    loft([rear(-.02, .8), [(u, v, -.3) for u, v, _ in rear(-.02, .8)]], 'dark', closed=True, sharp=30)
    for k in range(-2, 3):
        with put(at((1.6, -.02 + k * .11, .01), (.35, 0, 0))):
            box((.56 - .05 * k * k, .016, .1), 'paint', 0)
    with put(toward((1.6, -.02, -2.96), (0, 0, -1))):
        lathe([(.31, -.04), (.33, .1), (.29, .24), (.25, .25), (.245, .05)], 'steel', 28, sharp=35)
        lathe([(.246, .1), (0, .1)], 'glow', 28)
        lathe([(.09, .1), (.075, .2), (0, .27)], 'dark', 14)
    engine(1.66, -.468, 1.42, .27)
    engine(1.6, -.445, -1.75, .31)
    # Lines of light along their outsides.
    pipe([(1.66 + w, -.13, z) for z, w in ((2.3, .285), (1.95, .37), (1.5, .403), (1.05, .383), (.7, .325))], .016, 'glow', 10, 6)
    pipe([(1.6 + w, -.02, z) for z, w in ((-.7, .447), (-1.3, .463), (-1.9, .45), (-2.45, .407))], .016, 'glow', 10, 6)


def car(fine):
    hull(fine)
    cabin(fine)
    both(lambda s: side(fine))
    if not fine:
        with put(at((0, .17, -3.13))):
            box((1.3, .07, .04), 'red', 0)
        with put(at((0, -.13, 3.3))):
            box((.8, .06, .06), 'head', 0)
        return
    # A bar of light round the nose and one across the tail.
    nose = [(s * WIDE(z) * 1.004, BELT(z) + .012, z) for s, zs in ((-1, (2.7, 2.85, 3, 3.12, 3.22, 3.31)), (1, (3.31, 3.22, 3.12, 3, 2.85, 2.7))) for z in zs]
    pipe(nose[:6] + [(0, BELT(3.32) + .012, 3.33)] + nose[6:], .022, 'head', 30, 6)
    with put(at((0, .19, -3.12))):
        box((1.36, .16, .05), 'dark', .015)
        with put(at((0, .02, -.02))):
            box((1.24, .05, .03), 'red', 0)
    for x in (-.32, .32):
        with put(toward((x, -.06, -3.1), (0, 0, -1))):
            lathe([(.14, 0), (.16, .07), (.135, .15), (.115, .15), (.11, .04)], 'steel', 20, sharp=35)
            lathe([(.112, .06), (0, .06)], 'glow', 20)
    # Its belly: a keel with a long light in it.
    for z in (-1.1, .9):
        with put(at((0, FLOOR(z) - .02, z), (math.pi / 2, 0, 0))):
            plate(outline([(-.42, -.72), (.42, -.72), (.3, .72), (-.3, .72)], .08, 3), .07, 'dark', bevel=.02)
        with put(at((0, FLOOR(z) - .06, z))):
            box((.16, .02, 1.1), 'glow', 0)
    # Small things that make it a machine.
    with put(at((0, ROOF(-.5) + .02, -.5))):
        lathe([(.11, 0), (.1, .05), (.05, .075), (0, .08)], 'dark', 16)
    rod((.5, .5, -2.3), (.56, 1.1, -2.75), .012, 'dark', .004, 6, 0)
    for x in (-1, 1):
        with put(at((x * .55, TOP(2.35) - .012, 2.42), (.24, 0, 0))):
            box((.3, .02, .34), 'dark', .006, steps=1)


def around(far, n=5):
    """Eyes all round something, near and far."""
    return [(math.cos(a) * math.cos(b) * far, math.sin(b) * far, math.sin(a) * math.cos(b) * far) for b in np.linspace(-1.35, 1.35, n) for a in np.linspace(0, math.tau, 10, endpoint=False) + b]


def cars(out):
    kit.parts.clear()
    with group('near'):
        car(True)
    kit.unseen(around(26), reach=.02, slope=0)
    skin, names, lamp = kit.machine('car', CAR)
    room = kit.lay(skin, 1024)
    kit.bake(out, 'car', skin, names, 1024, {'size': 14, 'far': .5})
    near = kit.parts[:]
    kit.parts.clear()
    with group('far'):
        car(False)
    for q in kit.parts:
        # No pictures: a place of its own on the sheet for every stuff keeps their corners apart.
        q['set'], q['uv'] = q['stuff'], np.full((len(q['tri']), 3, 2), len(q['stuff']) / 16)
    kit.parts[:0] = near
    kit.write(os.path.join(out, 'car.json'), {}, room)
    return skin, lamp


# ---- The airship, 128 m long; its screens are 64 x 12 m and stand 15.3 m to its left and right (airships.ts) ----
R = smooth([-62, -60.5, -56, -47, -33, -14, 8, 26, 42, 54, 62, 66], [.05, .2, .46, .73, .91, .965, .965, .92, .77, .53, .29, .1])


def skin_at(a, z, up=0, gores=24):
    """On its hull: `a` round it from its right side upwards, bulging a little between the seams."""
    r = R(z) * (1 - .016 * (1 - abs(math.sin(a * gores / 2)) ** .5))
    return Vector((math.cos(a) * (15 * r + up), math.sin(a) * (13 * r + up), z))


def ring_round(z, shape, stuff_, n=72, gores=0):
    """A band round the hull: (dz, height) pairs."""
    loft([[skin_at(a, z + dz, up, gores) if gores else Vector((math.cos(a) * (15 * R(z + dz) + up), math.sin(a) * (13 * R(z + dz) + up), z + dz)) for a in np.linspace(0, math.tau, n, endpoint=False)] for dz, up in shape], stuff_, closed=True, sharp=30)


def nacelle(z):
    c = Vector((17.6, -9.6, z))
    for dz in (-1.6, 1.6):
        pipe([(11.4, -7.2, z + dz), (14, -8.7, z + dz), (16.6, -9.6, z + dz * .6)], (.5, .16), 'trim', 8, 10)
    with put(toward(c + Vector((0, 0, -3.6)), (0, 0, 1))):
        lathe([(0, -.9), (.55, -.6), (.95, .2), (1.2, 1.6), (1.15, 4), (.8, 6), (.35, 7.4), (0, 7.8)], 'hull', 20, sharp=60)
        lathe([(2.5, 4.6), (2.75, 4.9), (2.8, 6), (2.6, 7), (2.45, 7), (2.4, 4.9), (2.5, 4.6)], 'trim', 32, sharp=35)
        lathe([(2.79, 5.3), (2.86, 5.34), (2.86, 5.56), (2.79, 5.6), (2.79, 5.3)], 'cyan light', 32)
        for k in range(6):
            with put(at((0, 5.6, 0), (0, k / 6 * math.tau, 0)) @ at((1.5, 0, 0), (.6, 0, 0))):
                box((2, .06, .5), 'steel', 0)
        for k in range(3):
            with put(at((0, 5, 0), (0, k / 3 * math.tau + .3, 0)) @ at((1.7, 0, 0))):
                box((1.6, .7, .16), 'trim', .04, steps=1)


def tail(a, tall):
    """A fin with its rudder, standing out of the hull at the angle a."""
    with put(at((0, 0, 0), (0, 0, a - math.pi / 2)) @ at((0, 0, 0), (0, -math.pi / 2, 0))):
        plate(outline([(39, 8.2), (50.5, tall), (56, tall), (56, 5), (47, 5)], [.5, 2.2, .3, .3, .3], 5), .9, 'hull', bevel=.25)
        plate(outline([(56.5, 5.2), (56.5, tall - .1), (61.5, tall - 1.2), (62.5, 5.2)], [.2, .3, 1.2, .6], 4), .7, 'trim', bevel=.2)
        for h in (.35, .62, .85):
            with put(at((56.25, 5 + (tall - 5) * h, 0))):
                box((1.5, .5, 1.1), 'trim', .1, steps=1)
        x, y = (39 + 50.5) / 2 - .1, (8.2 + tall) / 2 + .1
        with put(at((x, y, 0), (0, 0, math.atan2(tall - 8.2, 11.5)))):
            box((math.hypot(tall - 8.2, 11.5) - 4.4, .16, .3), 'pink light', 0)


def gondola():
    zs, half, low = [-23, -22, -19, -13, 6, 13, 17], [1, 1.9, 2.6, 2.9, 2.9, 2.5, 1.5], [-13.9, -15.2, -16.2, -16.7, -16.7, -16, -14.4]
    w, b = smooth(zs, half), smooth(zs, low)
    shape = lambda z, k=1: [(x * w(z), y, z) for x, y in ((-.86, -11.6), (-1, -13), (-1, b(z) + 1), (-.8, b(z) + .25), (-.45, b(z)), (.45, b(z)), (.8, b(z) + .25), (1, b(z) + 1), (1, -13), (.86, -11.6))]
    loft([shape(z) for z in np.linspace(-23, 17, 21)], 'trim', caps=False, closed=True, sharp=35)
    loft([shape(-23), [(0, -12.6, -23.2)] * 10], 'trim', closed=True, sharp=35)
    loft([shape(17), [(0, -12.6, 17.4)] * 10], 'trim', closed=True, sharp=35)

    def windows(s):
        for k, z in enumerate(np.arange(-17.2, 12, 2.05)):
            if k % 5 == 4:
                continue
            with put(at((w(z) + .01, -14.1, z), (0, math.atan2(w(z - .5) - w(z + .5), 1), 0))):
                box((.12, 1.15, 1.5), 'window', 0)
                for y in (-.66, .66):
                    with put(at((.03, y, 0))):
                        box((.2, .14, 1.75), 'trim', .03, steps=1)
        pipe([(w(z) + .05, b(z) + 1.05, z) for z in (-20, -13, 0, 9, 15)], .11, 'pink light', 16, 6)
        pipe([(2.2, -16.9, -12), (2.2, -17.5, -11.4), (2.2, -17.5, 3.4), (2.2, -16.9, 4)], .12, 'steel', 14, 6)
        for z in (-9, -4, 1):
            rod((2.2, -17.5, z), (2.1, -16.4, z), .09, 'steel', sides=6, bevel=0)

    both(windows)
    # The bridge looks ahead through a row of tall panes.
    for t in np.linspace(-1.25, 1.25, 7):
        with put(at((2.3 * math.sin(t), -13.1, -20.75 - 2.45 * math.cos(t)), (0, -t, 0))):
            box((.78, 1.05, .3), 'window', 0)
            for y in (-.62, .62):
                with put(at((0, y, -.05))):
                    box((.98, .2, .5), 'trim', .04, steps=1)
    for z in (-14, 3):
        with put(at((0, -17, z))):
            lathe([(.9, .3), (.9, -.3), (.55, -.75), (0, -.9)][::-1], 'trim', 16, sharp=40)
    with put(at((0, -17.05, -6))):
        lathe([(0, -.45), (1.25, -.45), (1.5, -.1), (1.5, .4)], 'white light', 20)


def airship():
    around_ = np.linspace(0, math.tau, 96, endpoint=False)
    loft([[skin_at(a, z) for a in around_] for z in (-62, -61.4, -60.2, -58, -55, -51, -46, -40, -33, -26, -18, -9, 0, 9, 17, 25, 32, 38, 44, 49, 54, 58, 62, 65, 66)], 'hull', closed=True, caps=True, sharp=24)
    for z in (-51, -27, 0, 27, 47):
        ring_round(z, [(-.36, -.4), (-.32, .12), (.32, .12), (.36, -.4)], 'trim')
    for z in (-40, -14, 14, 40):
        ring_round(z, [(-.8, -.4), (-.72, .24), (.72, .24), (.8, -.4)], 'trim')
        ring_round(z, [(-.17, .22), (-.13, .4), (.13, .4), (.17, .22)], 'cyan light')
    # The nose: a cap, the battens that hold it and the spindle it is moored with.
    ring_round(-59.6, [(-1.9, .1), (-1.7, .22), (.9, .22), (1.1, 0)], 'trim', 48)
    for a in np.linspace(0, math.tau, 24, endpoint=False):
        pipe([skin_at(a, z, .06, 24) for z in (-59, -56, -52, -48.5)], lambda t: .2 - .12 * t, 'trim', 8, 5)
    with put(toward((0, 0, -61.4), (0, 0, -1))):
        lathe([(1.6, 0), (1.5, .8), (.7, 1.3), (.5, 2.6), (.75, 2.9), (.6, 3.4), (0, 3.6)], 'steel', 20, sharp=35)
    for a, tall in ((math.pi / 2, 19), (0, 18.4), (math.pi, 18.4), (-math.pi / 2, 15)):
        tail(a, tall)
    gondola()
    both(lambda s: [nacelle(z) for z in (-27, 25)])

    def frame(s):
        """What the screen hangs in. The city puts the picture itself there."""
        with put(at((15.32, 1, 0), (0, math.pi / 2, 0))):
            with put(at((0, 0, -.5))):
                box((66.6, 14.2, .9), 'trim', .12)
            plate(outline([(-33.6, -7.4), (33.6, -7.4), (33.6, 7.4), (-33.6, 7.4)], 1, 4), .9, 'trim', [outline([(-32, -6), (32, -6), (32, 6), (-32, 6)], 0)], bevel=.14)
            plate([(-32, -6), (32, -6), (32, 6), (-32, 6)], .02, 'cover', bevel=0, steps=1)
            for x in np.linspace(-29, 29, 9):
                for y in (-7.5, 7.5):
                    with put(at((x, y, -.1))):
                        box((1.1, .7, 1.3), 'steel', .08, steps=1)
        for z in np.linspace(-26, 26, 7):
            rod((14.7, 7.8, z), (11.2 * R(z) ** 2, 9.2 * R(z), z), .22, 'steel', sides=8, bevel=0)
            rod((14.7, -5.8, z), (12.4 * R(z), -7.4 * R(z), z), .22, 'steel', sides=8, bevel=0)

    both(frame)
    # On its back a walk between domes.
    top = lambda z: 13 * R(z)
    for z in np.arange(-36, 37, 6):
        with put(at((0, top(z) + .12, z))):
            box((1.3, .3, 5.2), 'trim', .05, steps=1)
    for z, r in ((-30, 1.7), (-6, 1.2), (20, 1.7)):
        with put(at((0, top(z) + .1, z))):
            lathe([(r * 1.15, 0), (r * 1.1, .5), (r, .55), (r * .9, 1.1), (r * .6, 1.6), (0, 1.8)], 'white', 20, sharp=40)
    for x in (-1, 1):
        with put(at((x * .47, 12.2, 51.5), (0, x * math.pi / 2, 0)) @ at((0, 0, 0))):
            text('TP-01', 2.3, .08, 'white')


def ships(out):
    kit.parts.clear()
    with group('ship'):
        airship()
    kit.unseen([v for far in (90, 300) for v in around(far)], reach=.1, slope=0)
    skin, names, lamp = kit.machine('airship', SHIP)
    room = kit.lay(skin, 2048)
    kit.bake(out, 'airship', skin, names, 2048, {'size': 160, 'far': 5}, lamps=(lamp,))
    kit.write(os.path.join(out, 'airship.json'), {}, room)
    return skin, lamp


def main(out, keep=None):
    kit.empty()
    made = cars(out)
    for o in made:
        o.hide_render = True
    made += ships(out)
    if keep:
        for o in made[:2]:
            o.matrix_world = Matrix.Translation((30, -14, 0))
        kit.save(keep)


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
