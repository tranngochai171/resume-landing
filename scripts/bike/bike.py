"""The bike as its rider sees it, and the gloves on its grips, built in Blender for the city.

blender --background --factory-startup --python bike.py -- <folder> [<file.blend>]
hand.json (hand.mjs) has to be in the folder; bike.json, glove.json and their pictures go there.
Metres, in the space of the rider's head: x to the right, y up, z back. What turns with the handlebar is the group `bars`.
The grips and levers are where the hands hold them (glove.py), the screens where cockpit.ts draws them.
"""
import json
import math
import os
import sys

sys.dont_write_bytecode = True
here = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [here, os.path.join(here, '..', 'blender')]
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import glove  # noqa: E402
import kit  # noqa: E402
from kit import at, bolt, both, box, curve, faces, group, lathe, loft, outline, pipe, plate, put, rod, sheet, stuff, text, toward  # noqa: E402

line = np.linspace

# What it is made of: colour, roughness, metal, clear coat.
stuff('paint', (.105, .08, .16), .34, .55, 1, vary=.05)
stuff('carbon', (.15, .15, .17), .42, .1, .7, weave=True)
stuff('satin', (.075, .07, .088), .46, .35, 0, wear=(.42, .42, .46), grain=(-900, .00012))
stuff('gloss', (.028, .026, .036), .16, 0, 1, vary=.05)
stuff('rubber', (.05, .048, .055), .78, 0, 0, grain=(420, .0006))
stuff('plastic', (.062, .06, .07), .56, 0, 0, grain=(-1300, .00016))
stuff('alu', (.62, .64, .7), .3, 1, 0, wear=(.85, .86, .9))
stuff('steel', (.5, .5, .53), .28, 1, 0)
# Half lacquer: bare gold is red in the purple light of the city.
stuff('gold', (.86, .56, .17), .3, .35, .8, wear=(1, .85, .5))
stuff('lever', (.36, .37, .42), .46, .8, 0, wear=(.7, .7, .75))
stuff('cyan', (.07, .5, .66), .25, 1, 0, wear=(.6, .75, .8))
stuff('pink', (.72, .1, .4), .25, 1, 0, wear=(.85, .7, .75))
stuff('red', (.62, .035, .04), .4, 0, .4)
stuff('amber', (.62, .33, .07), .2, 0, 1)
stuff('braid', (.3, .3, .34), .4, .8, 0, grain=(700, .0008))
stuff('print', (.72, .72, .78), .5)
GLOW = ('glass', 'chevrons', 'pink light', 'cyan light', 'pink dim', 'cyan dim', 'white light')


def lights(s):
    """The neon of that side, bright and dim, and its metal."""
    return ('cyan light', 'cyan dim', 'cyan') if s > 0 else ('pink light', 'pink dim', 'pink')


# ---- The body ----
# v runs from the rider (0) to the nose (1).
wide = lambda v: .5 * max(0, 1 - max(v, 0) ** 2.6) ** .6 + .025
edge = lambda v: -.64 - .2 * max(v, 0) ** 1.3
back = lambda v: -.6 - 1.5 * v


def top(u, v):
    """The ridge down the middle and the skin of the nose."""
    a = math.sqrt(u * u + .0004)
    return -.6 - .2 * v ** 1.3 + .075 * (1 - a) * (1 - .5 * v) - .04 * u * u


def inside(x, v):
    """The panels left and right of the ridge, sunk between it and the rim."""
    t = min(1, max(0, (x - .1) / (wide(v) - .15)))
    return edge(v) - .085 + .05 * t * t * (3 - 2 * t)


def on_panel(x, v):
    """A place on those panels, y pointing out of them."""
    e = .01
    p = Vector((x, inside(x, v), back(v)))
    du, dv = Vector((x + e, inside(x + e, v), back(v))) - p, Vector((x, inside(x, v + e), back(v + e))) - p
    return toward(p, du.cross(dv))


def body():
    def side(s):
        bright, dim, _ = lights(s)
        rim = []
        for v in np.r_[-.2, line(0, .985, 54)]:
            w, e, z = wide(v), edge(v), back(v)
            in_ = max(w - .045, .002)
            rim.append([(x, y, z) for x, y in outline([(in_, e - .07), (max(w - .038, .004), e + .011), (w - .011, e + .013), (w - .009, e + .003), (w + .007, e + .003), (w + .009, e + .013), (w + .022, e + .008), (w * .97 + .035, e - .1), (w * .9, e - .3)], [0, .008, .003, 0, 0, .003, .012, .05, 0], 4, closed=False)])
        loft(rim, 'paint', facing=(.3, 1, 0), sharp=50)
        # The line of light lies in a groove of the rim.
        pipe([(wide(v), edge(v) + .007, back(v)) for v in line(-.18, .985, 44)], .0065, bright, 80, 8)
        # Carbon panels, a gap away from the rim and the ridge.
        panel = lambda a, b, x0: [[(x, inside(x, v) - (.012 if i in (0, 15) else 0), back(v)) for i, x in enumerate(np.r_[x0, line(x0 + .001, wide(v) - .053, 14), wide(v) - .052])] for v in np.r_[a, line(a + .001, b - .001, 14), b]]
        for a, b in ((-.2, .285), (.29, .62)):
            loft(panel(a, b, .096), 'carbon', facing=(0, 1, 0), sharp=50)
        loft([[(x, inside(x, v) - .011, back(v)) for x in (.085, .2, .3, wide(v) - .04)] for v in line(-.2, .62, 12)], 'gloss', facing=(0, 1, 0))
        for v in (.12, .24, .33, .46, .58):
            p = on_panel(wide(v) - .068, v)
            bolt(p.translation, p.col[1][:3], .0062, 'steel')
        # Louvres that let the heat of the engine out, lit from inside.
        with put(on_panel(.268, .44) @ at((0, 0, 0), (0, -.12, 0))):
            with put(at((0, .003, 0), (math.pi / 2, 0, 0))):
                hole = outline([(-.076, -.062), (.076, -.05), (.07, .056), (-.07, .062)], .009)
                plate(outline([(-.09, -.076), (.09, -.062), (.084, .068), (-.084, .076)], .016), .01, 'satin', [hole], .002)
            box((.15, .004, .125), 'gloss', 0)
            for k in range(3):
                z = -.037 + k * .037
                with put(at((0, .009, z), (.55, 0, 0))):
                    box((.146, .0035, .024), 'satin', .0012)
                with put(at((0, .0075, z + .0165))):
                    box((.128, .004, .0045), bright, .001)
        pipe([(.118 + .04 * t, inside(.118 + .04 * t, .32 + .29 * t) + .001, back(.32 + .29 * t)) for t in line(0, 1, 8)], .0032, dim, 16, 6)

    both(side)
    # The ridge: a cover over the frame, painted like the rim.
    ridge = []
    for v in line(.12, .62, 26):
        y, low, z = top(0, v), edge(v) - .095, back(v)
        half = outline([(.026, y - .001), (.052, y - .014), (.074, low + .03), (.094, low)], [.004, .016, .02, 0], 4, closed=False)
        ridge.append([(-a, b, z) for a, b in half[::-1]] + [(a, b, z) for a, b in half])
    loft(ridge, 'paint', facing=(0, 1, 0), sharp=50)
    # The nose, from below the screen forward.
    nose = [[(u * (wide(.6) - .05), top(u, .6) - .14, back(.6) + .002) for u in line(-1, 1, 25)]]
    for v in line(.6, .985, 26):
        nose.append([(u * max(wide(v) - .05, .003), top(u, v), back(v)) for u in line(-1, 1, 25)])
    loft(nose, 'paint', facing=(0, 1, 0), sharp=50)
    pipe([(q * wide(v), top(q, v) + .006, back(v)) for q, v in ((-.8, .86), (-.4, .905), (0, .95), (.4, .905), (.8, .86))], .007, 'white light', 30, 6)
    sheet([[(u * wide(v), top(u, v) + .004, back(v)) for u in (-.05, 0, .05)] for v in line(.13, .96, 60)], 'chevrons')

    # The tank between the knees, with its filler cap: only seen when the view widens at speed.
    tank = []
    for z in line(-.2, -.7, 20):
        t = (z + .2) / -.5
        w, y = .15 + .05 * math.sin(math.pi * min(1, t * 1.1)), -.53 - .05 * t ** 2
        c = [(abs(math.cos(a)) ** .75 * math.copysign(1, math.cos(a)), math.sin(a) ** .75) for a in line(0, math.pi, 33)]
        tank.append([(w * a, y - .2 + .2 * b, z) for a, b in c])
    end = tank[-1]
    tank += [[(x * k, -.75 + (y + .75) * (.6 + .4 * k), -.7 - d) for x, y, _ in end] for k, d in ((.97, .02), (.88, .035), (.6, .045))]
    loft(tank, 'paint', facing=(0, 1, 0), sharp=60)
    with put(at((0, -.572, -.6), (-.1, 0, 0))):
        lathe([(.062, -.02), (.062, .004), (.056, .008), (.047, .0085), (.045, .004), (.043, .004), (.041, .0095), (0, .011)], 'satin', 48, .0008)
        for k in range(7):
            a = k / 7 * math.tau
            bolt((.0515 * math.cos(a), .008, .0515 * math.sin(a)), (0, 1, 0), .0038, 'gold')
        with put(at((0, .0112, .014))):
            box((.026, .003, .012), 'steel', .001)


# ---- What the rider looks at and through ----
def screen():
    def at_(u, t):
        w, a = .4 - .1 * t * t, u * 1.12
        return Vector(((w * math.sin(a)) / math.sin(1.12), -.6 + .4 * t - .05 * u * u * t, -1.62 + .34 * t - .07 * t ** 3 + .42 * (1 - math.cos(a))))
    out = lambda u, t: (at_(u + .01, t) - at_(u - .01, t)).cross(at_(u, t + .01) - at_(u, t - .01)).normalized()
    sheet([[at_(u, t) for u in line(-1, 1, 37)] for t in line(0, 1, 13)], 'glass')
    pipe([at_(u, 1) for u in line(-1, 1, 29)], .0042, 'cyan light', 60, 6)
    # Black print at its foot, down to the body.
    foot = [[at_(u, t) + out(u, max(t, .02)) * -.0025 for u in line(-1, 1, 37)] for t in (-.42, -.2, 0, .07)]
    loft(foot, 'gloss', facing=(0, .4, 1), sharp=60)
    for s in (-1, 1):
        pipe([at_(s, t) for t in line(-.42, 1, 12)], .0062, 'rubber', 28, 8)
        for t in (.14, .44, .74):
            q = out(s * .94, t)
            q = q if q.z > 0 else -q
            with put(toward(at_(s * .94, t), q)):
                lathe([(.0125, -.001), (.0125, .003), (.0105, .0045), (0, .0045)], 'rubber', 20)
            bolt(at_(s * .94, t) + q * .0045, q, .0072, 'gold')


def dash():
    with put(at((0, -.43, -1.22), (-.8, 0, 0))):
        rect = lambda w, h, r: outline([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], r, 6)
        plate(rect(.534, .29, .024), .036, 'satin', bevel=.005, steps=3)
        with put(at((0, 0, .0225))):
            plate(rect(.526, .281, .021), .009, 'alu', [rect(.5, .25, .01)], .0012)
        with put(at((0, 0, .0285))):
            plate(rect(.518, .273, .019), .017, 'gloss', [rect(.4615, .2315, .004)], .0022, 3)
        with put(at((0, 0, .031))):
            box((.46, .23, .002), 'cover', 0)
        for x in (-1, 1):
            for y in (-1, 1):
                bolt((x * .2452, y * .1215, .0368), (0, 0, 1), .0046, 'steel')
            with put(at((x * .2665, -.004, .021))):
                box((.007, .118, .016), 'satin', .0015)
                with put(at((x * .002, 0, .003))):
                    box((.0075, .1, .008), 'pink light', .002)
        with put(at((0, -.1455, .02))):
            box((.43, .0055, .007), 'cyan light', .0015)
        # The visor: round the top corners and down the sides, where it dies away.
        path = outline([(-.272, -.02), (-.272, .15), (.272, .15), (.272, -.02)], [0, .04, .04, 0], 8, closed=False)
        path = curve([(x, y, 0) for x, y in path], 60)
        rings = []
        for i, p in enumerate(path):
            d = (path[min(i + 1, 60)] - path[max(i - 1, 0)]).normalized()
            n, t = Vector((-d.y, d.x, 0)), i / 60
            deep = .074 * min(1, max(0, 1 - abs(2 * t - 1) - .02) * 3.2) ** .6
            rings.append([p + n * a + Vector((0, 0, z)) for a, z in ((-.004, .0), (-.003, .02 + deep), (.003, .021 + deep), (.009, .014 + deep), (.012, .0), (.004, -.012))])
        loft(rings, 'satin', closed=True, caps=True, bevel=.0012)
        with put(at((0, .1552, .0905), (-.25, 0, 0))):
            text('TOPY.OS', .012, .0004, 'print')
    # What holds it.
    both(lambda s: pipe([(.1, -.5, -1.2), (.095, -.54, -1.12), (.085, -.585, -1.03)], .009, 'satin', 14, 12))


def mirror(s):
    bright = lights(s)[0]
    # An arm out of the rim, thin seen from the front.
    leaf = [(math.cos(a) * (1 + .25 * math.cos(a)), math.sin(a)) for a in line(0, math.tau, 18, endpoint=False)]
    pipe([(.44, -.735, -1.33), (.418, -.6, -1.3), (.418, -.47, -1.258), (.468, -.372, -1.19), (.53, -.32, -1.135), (.578, -.297, -1.09)], lambda t: (.0135 - .005 * t, .0085 - .001 * t), 'satin', 34, shape=leaf, up=(0, 0, 1))
    with put(toward((.436, -.708, -1.325), (-.12, 1, .15))):
        lathe([(.026, 0), (.026, .008), (.02, .013), (.0185, .03), (.016, .033), (.0165, .04), (0, .041)], 'rubber', 28, .001)
    with put(at((.6, -.285, -1.05), (-.06, -.36, .05))):
        # The outline of the glass, as cockpit.ts cuts it.
        c, glass = [(-.115, -.05), (.07, -.062), (.128, -.012), (.112, .05), (-.075, .062), (-.125, .015)], []
        for i, p in enumerate(c):
            p, a, b = np.array(p), np.array(c[i - 1]), np.array(c[(i + 1) % 6])
            u, v = p + (a - p) * .3, p + (b - p) * .3
            glass += [tuple(u * (1 - t) ** 2 + p * 2 * t * (1 - t) + v * t * t) for t in line(0, 1, 7)]
        g = np.array(glass)
        n = np.roll(g, -1, 0) - np.roll(g, 1, 0)
        n = np.c_[n[:, 1], -n[:, 0]] / np.linalg.norm(n, axis=1)[:, None]
        faces([(*q, -.0025) for q in g], [tuple(range(len(g)))], 'cover', facing=(0, 0, 1))
        rows = [(-.0005, -.004), (.0005, .0045), (.003, .0068), (.007, .0066), (.0125, .002), (.0155, -.01), (.015, -.024), (.009, -.04), (-.004, -.054), (-.024, -.064), (-.046, -.068)]
        loft([[(*(q + m * o), z) for q, m in zip(g, n)] for o, z in rows], 'gloss', closed=True, sharp=60)
        loft([[(*(q * k), z) for q in g] for k, z in ((.48, -.0675), (.2, -.0695))], 'gloss', closed=True, caps=True)
        up = [i for i in range(len(g)) if n[i][1] > .8]
        up.sort(key=lambda i: g[i][0])
        pipe([(*(g[i] + n[i] * .0152), -.009) for i in up], .0028, bright, 24, 6)


# ---- What turns with the steering ----
#: A place along the right grip: x outwards from its middle, as in cockpit.ts and rider.mjs.
hold = lambda x, y=0, z=0: Vector((.4 + x, -.375 - .12 * x + y, -.9 + .45 * x + z))
OUT = Vector((1, -.12, .45)).normalized()


def handlebar():
    half = [(.12, -.45, -.957), (.21, -.42, -.957), (.27, -.372, -.952), tuple(hold(-.08)), tuple(hold(.03)), tuple(hold(.1))]
    whole = [(-x, y, z) for x, y, z in half[::-1]] + [(0, -.452, -.955)] + half
    pipe(whole, lambda t: .0112 + .0034 * min(1, max(0, (.3 - abs(t - .5)) * 12)), 'satin', 110, 20)

    # The clamp in the middle: a foot, and a cap with a slope that faces the rider.
    with put(at((0, -.452, -.956), (0, -math.pi / 2, 0))):
        for x in (-1, 1):
            with put(at((0, 0, x * .036))):
                plate(outline([(-.031, -.0015), (.031, -.0015), (.026, -.016), (.021, -.031), (-.021, -.031), (-.026, -.016)], .004), .027, 'satin', bevel=.0014)
        plate(outline([(-.033, .001), (.036, .001), (.036, .006), (.012, .0255), (-.012, .0255), (-.033, .014)], [.002, .002, .004, .008, .01, .006], 5), .106, 'satin', bevel=.0016)
        lean = Vector((.0195, .024, 0)).normalized()
        for x in (-1, 1):
            bolt((.0265, .0135, x * .043), lean, .0062, 'steel')
            bolt((-.0245, .0185, x * .043), (-.35, 1, 0), .0062, 'steel')
    with put(at((0, -.452 + .0163, -.956 + .0246), (-.888, 0, 0))):
        text('TOPY-01', .0165, .0008, 'print')

    # The yoke that holds the fork, milled out where it can be.
    with put(at((0, -.483, -.968), (math.pi / 2, 0, 0))):
        half = [(.045, .034), (.078, .028), (.1, .043), (.138, .042), (.163, .014), (.161, -.026), (.136, -.049), (.096, -.048), (.062, -.036), (.034, -.054)]
        shape = [(0, .036)] + half + [(0, -.06)] + [(-x, y) for x, y in half[::-1]]
        holes = [outline([(s * x, y) for x, y in ((.03, .018), (.062, .012), (.066, -.016), (.036, -.024))][::s], .007, 4) for s in (1, -1)]
        plate(outline(shape, .014, 5), .026, 'satin', holes, .0022, 3)
    with put(at((0, -.471, -1.004))):
        lathe([(.0235, 0), (.0235, .003), (.0195, .0045), (.0195, .0125), (.0165, .0145), (.011, .0145), (.0105, .009), (0, .009)], 'alu', 36, .0007)
        for k in range(6):
            a = k / 6 * math.tau
            with put(at((.0195 * math.cos(a), .009, .0195 * math.sin(a)), (0, -a, 0))):
                box((.004, .0085, .006), 'satin', .0006)

    def fork(s):
        tint = lights(s)[2]
        with put(toward((.115, -.63, -.99), (0, .165, .0242))):
            lathe([(.0265, 0), (.0265, .118)], 'gold', 40)
            lathe([(.0268, .1), (.0268, .162), (.0262, .1645), (.0225, .1645), (.022, .1625), (.0185, .1625), (.0185, .168), (.0175, .169), (0, .169)], 'gold', 40, .0006)
            lathe([(.0125, .168), (.0125, .178), (.0105, .1795), (0, .1795)], tint, 6, .0009, sharp=25)
            with put(at((0, .1792, 0))):
                lathe([(.0058, 0), (.0058, .0035), (0, .004)], 'gold', 20, .0004)
                with put(at((0, .0042, 0), (0, .5, 0))):
                    box((.009, .0008, .0016), 'gloss', 0)
        # The slit and the two bolts that pinch it.
        with put(at((.1495, -.483, -.934), (0, .55, 0))):
            box((.0024, .0268, .024), 'gloss', 0)
        for y in (-.0065, .0065):
            bolt((.131, -.483 + y, -.9262), (.12, 0, 1), .0046, 'steel')

    both(fork)
    both(grip)
    brake()
    clutch()


def grip(s):
    bright, _, tint = lights(s)
    long = 1.1031  # what one unit of `hold` measures
    with put(toward(hold(0), OUT, (0, 0, 1))):
        L = lambda x: x * long
        # Rubber with a collar and rings, as thick as the hand is closed.
        prof = [(.0118, L(-.044)), (.0205, L(-.044)), (.0212, L(-.0425)), (.0205, L(-.041)), (.0168, L(-.0395))]
        for k in range(15):
            a = -.036 + k * .0078
            prof += [(.0168, L(a)), (.0161, L(a + .0009)), (.0161, L(a + .0024)), (.0168, L(a + .0033))]
        lathe([*prof, (.0168, L(.0825)), (.0118, L(.083))], 'rubber', 28, sharp=30)
        # The weight at the end.
        lathe([(.0125, L(.0832)), (.0168, L(.0832)), (.0172, L(.0845)), (.0172, L(.0868)), (.0162, L(.087)), (.0162, L(.0925)), (.0172, L(.0927)), (.0168, L(.102)), (.0135, L(.1115)), (.008, L(.1125)), (0, L(.1125))], tint if s < 0 else 'alu', 36, .0008)
        lathe([(.0163, L(.0872)), (.0178, L(.0878)), (.0178, L(.0918)), (.0163, L(.0924))], bright, 36)
        bolt((0, L(.1123), 0), (0, 1, 0), .0058, 'steel')

        # The switches: two halves of a shell round the bar. x: to the rider, y: outwards, z: up.
        soft = [(math.copysign(abs(math.cos(a)) ** .5, math.cos(a)), math.copysign(abs(math.sin(a)) ** .5, math.sin(a))) for a in line(0, math.tau, 40, endpoint=False)]
        fat = lambda t: (.0205 + .0035 * math.sin(math.pi * t) ** .5, .0215 + .0045 * math.sin(math.pi * t) ** .5)
        for a, b in ((-.0975, -.0735), (-.0728, -.0468)):
            k0, k1 = (a + .0975) / .0507, (b + .0975) / .0507
            pipe([(.002, L(a), .001), (.002, L(b), .001)], lambda t, k0=k0, k1=k1: fat(k0 + (k1 - k0) * t), 'plastic', 6, shape=soft, up=(1, 0, 0), bevel=.0014, crease=50)
        face, roof = .0272, .0268
        if s > 0:
            # Right: engine stop, start, mode.
            with put(at((face, L(-.06), .008), (0, .12, 0))):
                box((.006, .017, .0125), 'red', .0018, steps=3)
            with put(at((face, L(-.085), .009), (0, .12, 0))):
                box((.006, .013, .01), 'satin', .0016)
            with put(at((face - .001, L(-.071), -.011))):
                with put(at((0, 0, 0), (0, 0, -math.pi / 2))):
                    lathe([(.0062, 0), (.0062, .0025), (.005, .0032), (0, .0032)], 'plastic', 20, .0003)
        else:
            # Left: indicators, horn, high beam.
            with put(at((face, L(-.061), .001), (0, .1, 0))):
                box((.006, .02, .008), 'satin', .0016)
                with put(at((.004, 0, 0))):
                    box((.006, .006, .0095), 'plastic', .0018)
            with put(at((face, L(-.085), .009), (0, .12, 0))):
                box((.006, .013, .01), 'satin', .0016)
            with put(at((face - .001, L(-.08), -.011), (0, 0, -math.pi / 2))):
                lathe([(.0068, 0), (.0068, .0025), (.0055, .0032), (0, .0032)], 'red', 20, .0003)
        with put(at((.004, L(-.0855), roof))):
            box((.012, .0155, .003), bright if s < 0 else 'cyan light', .001)
        with put(at((.004, L(-.0605), roof))):
            box((.013, .018, .002), 'gloss', .0008)
            for k in (-1, 0, 1):
                with put(at((0, k * .0052, .0014))):
                    box((.0075, .0026, .0008), 'print', .0002)
        for x, y in ((-.017, -.092), (-.017, -.053)):
            bolt((x * .8, L(y), roof - .002), (0, 0, 1), .0028, 'steel', sides=12)

    # Wires tied to the bar.
    way = [hold(-.096, -.012, .012), Vector((.27, -.387, -.938)), Vector((.215, -.434, -.94)), Vector((.15, -.462, -.938)), Vector((.1, -.505, -.95)), Vector((.07, -.57, -1.0))]
    pipe(way, .0042, 'rubber', 30, 8)
    pipe([p + Vector((0, .002, .0065)) for p in way[:-1]] + [Vector((.05, -.57, -.99))], .0028, 'plastic', 30, 6)
    for p, d in ((Vector((.262, -.3825, -.9485)), (.05, .044, .003)), (Vector((.2, -.425, -.955)), (.08, .04, .002))):
        with put(toward(p, d)):
            lathe([(.0165, -.0022), (.0185, -.0022), (.0185, .0022), (.0165, .0022), (.0165, -.0022)], 'plastic', 24)


def lever(tone, thick=1):
    """Lever, its pivot and the clamp that holds both, on the right."""
    with put(toward(hold(-.1), OUT, (0, 0, 1))):
        # x: to the rider, y: outwards, z: up.
        lathe([(.0145, -.0085), (.0195, -.0085), (.0195, .0085), (.0145, .0085)], 'satin', 32, .0012)
        for hi in (-1, 1):
            with put(at((-.036, .015, hi * .0082 + .004))):
                plate(outline([(.02, -.019), (-.006, -.02), (-.024, -.004), (-.026, .014), (-.016, .022), (-.004, .018), (.006, .002), (.02, .001)], .006), .0042, 'satin', bevel=.0009)
        with put(at((.0165, 0, 0))):
            box((.009, .0145, .026), 'satin', .0016)
        for z in (-.0085, .0085):
            bolt((.0212, 0, z), (1, 0, 0), .0036, 'steel')
        bolt((-.05, .024, .0142), (0, 0, 1), .0058, 'gold')
    path = [hold(-.078, .004, -.052), hold(-.05, .006, -.058), hold(-.01, .004, -.066), hold(.045, -.001, -.062), hold(.09, -.002, -.052), hold(.101, -.002, -.05)]
    pipe(path, lambda t: (.0058 * thick, .0084 - .0022 * min(1, t * 2.2)), tone, 40, shape=[(math.copysign(abs(math.cos(a)) ** .6, math.cos(a)), math.copysign(abs(math.sin(a)) ** .6, math.sin(a))) for a in line(0, math.tau, 16, endpoint=False)], crease=60)
    with put(toward(hold(.099, -.002, -.0505), (hold(.101, 0, -.05) - hold(.09, 0, -.052)))):
        lathe([(0, -.009), (.006, -.0078), (.0086, -.0035), (.0092, 0), (.0086, .0035), (.006, .0078), (0, .009)], tone, 20)
    # The wheel that sets how far it stands out.
    with put(toward(hold(-.066, .0055, -.046), (0, 1, 0))):
        lathe([(0, -.0075), (.0078, -.0075), (.0084, -.006), (.0084, .006), (.0078, .0075), (.004, .0078), (0, .0078)], 'gold' if tone == 'alu' else 'alu', 14, .0006, sharp=20)


def brake():
    lever('gold')
    # Pump, its reservoir on a bracket, and the hose down to the wheel.
    a, b = Vector((.243, -.376, -.985)), hold(-.098, .003, -.034)
    rod(a, b, .0112, 'satin', .0098, 28, .0016)
    with put(toward(a, a - b)):
        lathe([(.0072, 0), (.0072, .006), (.0088, .006), (.0088, .0095), (.0055, .0095), (.0055, .016), (0, .016)], 'alu', 24, .0006)
    with put(toward(a + (a - b).normalized() * .0078, (0, 1, .1))):
        bolt((0, .006, 0), (0, 1, 0), .0072, 'pink')
    hose = [a + (a - b).normalized() * .008, Vector((.222, -.396, -1.0)), Vector((.196, -.452, -1.008)), Vector((.14, -.515, -1.02)), Vector((.085, -.6, -1.05))]
    pipe(hose, .0046, 'braid', 34, 10)
    with put(toward(hose[0], hose[1] - hose[0])):
        lathe([(.0068, .004), (.0068, .02), (.0056, .022), (.0056, .026)], 'alu', 18, .0005)
    c = Vector((.272, -.345, -.968))
    with put(at(c)):
        lathe([(0, 0), (.0165, 0), (.0195, .003), (.0208, .012), (.0212, .044), (0, .044)], 'amber', 40, .0008)
        lathe([(.0218, .0385), (.0232, .0395), (.0232, .0515), (.0215, .054), (.012, .0548), (.0115, .0535), (0, .0535)], 'plastic', 40, .0008)
        for k in range(20):
            q = k / 20 * math.tau
            with put(at((.0232 * math.cos(q), .0455, .0232 * math.sin(q)), (0, -q, 0))):
                box((.0018, .009, .0032), 'plastic', .0006, steps=1)
        for x in (-1, 1):
            bolt((x * .0155, .0545, 0), (0, 1, 0), .003, 'steel', sides=12)
        lathe([(.0214, .009), (.0224, .009), (.0224, .0135), (.0214, .0135), (.0214, .009)], 'satin', 36)
    pipe([c + Vector((0, .002, -.004)), c + Vector((.002, -.012, -.007)), Vector((.279, -.366, -.968))], .0052, 'rubber', 10, 10)
    pipe([c + Vector((.02, .011, .004)), c + Vector((.03, .006, .012)), Vector((.301, -.352, -.953))], .0034, 'steel', 10, 8)


def clutch():
    with put(Matrix.Scale(-1, 4, (1, 0, 0))):
        lever('lever')
        a, b = Vector((.276, -.37, -.985)), hold(-.098, .004, -.04)
        rod(b, a, .0062, 'satin', .0062, 20, .001)
        # Ribbed barrel that takes up the slack of the cable.
        d = (a - b).normalized()
        with put(toward(b + (a - b) * .35, d)):
            lathe([(.006, 0)] + [(r, .001 + k * .0022 + e) for k in range(6) for r, e in ((.0082, 0), (.0082, .0012), (.0075, .0013), (.0075, .0021))] + [(.006, .0145)], 'satin', 22, sharp=25)
        pipe([a, a + d * .02 + Vector((0, -.004, 0)), Vector((.205, -.45, -1.01)), Vector((.15, -.52, -1.02)), Vector((.09, -.6, -1.05))], .0036, 'rubber', 30, 8)


#: Where the rider's eyes can be, and how far the bars turn.
EYES = [(0, .1, 0), (0, .3, 0), (0, .6, 0), (0, 1, 0), (.12, .06, 0), (-.12, .06, 0)]
TURNED = [Matrix.Translation((0, 0, -1)) @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((0, 0, 1)) for a in (0, -.2, .2)]


def build():
    with group('still'):
        body()
        screen()
        with group('still', 1.5):
            dash()
            both(mirror)
    with group('bars', 1.9):
        handlebar()
    kit.unseen(EYES, {'bars': TURNED})


def main(out, keep=None):
    with open(os.path.join(out, 'hand.json')) as f:
        hand = json.load(f)
    # How the hand lies on the left grip and, mirrored, on the right one.
    held = [Matrix(np.array(m).reshape(4, 4).T.tolist()) for m in hand['sides']]
    kit.empty()
    fine = glove.sculpt(hand, hand['fore'])
    print('glove', len(fine.data.vertices), 'corners', flush=True)

    build()
    bike, names, lamp = kit.machine('bike', GLOW)
    sheet_ = kit.lay(bike, 2048, np.concatenate([np.full(len(q['tri']) * 6, q['fine'], np.float32) for q in kit.parts if q['set'] == 'skin']))
    # The screen shines on the bars, and the hands throw their shade on the grips.
    tft = bpy.data.objects.new('screen', bpy.data.meshes.new('screen'))
    tft.data.from_pydata([(x * .23, y * .115, 0) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [], [(0, 1, 2, 3)])
    tft.matrix_world = at((0, -.43, -1.22), (-.8, 0, 0)) @ Matrix.Translation((0, 0, .032))
    bpy.context.scene.collection.objects.link(tft)
    kit.lit(tft, ['screen'])
    hands = []
    for m in held:
        hands.append(bpy.data.objects.new('hand', fine.data))
        bpy.context.scene.collection.objects.link(hands[-1])
        hands[-1].matrix_world = m
    kit.bake(out, 'bike', bike, names, 2048, lamps=(lamp, tft), others=hands)
    kit.write(os.path.join(out, 'bike.json'), {}, sheet_, ('skin', 'chevrons'))

    # The glove, in the space of the hand. The bike comes along for its shade and light, which the city gives the colour of either side.
    kit.parts.clear()
    with group('glove'):
        glove.thin(fine)
        glove.light(fine, hand['joints'])
    kit.unseen([tuple(m.inverted() @ t.inverted() @ Vector(e)) for m in held for t in TURNED for e in EYES], reach=.001, slope=.25)
    skin, _, spark = kit.machine('glove', ('light',))
    sheet_ = kit.lay(skin, 1024)
    for o in (bike, lamp, tft):
        o.matrix_world = held[0].inverted() @ o.matrix_world
    kit.lit(lamp, ['light'] * len(lamp.data.materials))
    kit.bake(out, 'glove', skin, glove.NAMES, 1024, {'far': .02}, fine, (lamp, tft), (bike,), bumps=True)
    kit.write(os.path.join(out, 'glove.json'), {'hands': hand['sides']}, sheet_)

    if keep:
        for o in (bike, lamp, tft):
            o.matrix_world = held[0] @ o.matrix_world
        kit.lit(lamp, sorted({q for q in GLOW}))
        for o in (fine, skin, spark):
            bpy.data.objects.remove(o)
        kit.save(keep)


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
