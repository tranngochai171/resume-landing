"""The dragon's head and legs as distance fields: numbers only, no Blender.

Head space: x to its left side, y up, z forward to the nose. Everything is mirrored, so only x >= 0 is described.
The face follows dragons of Vietnamese temples and of the tombs in Huế: smooth skin with cloud-like lumps, round bulging
eyes under flame brows, a broad lion's nose, an upper lip like a ribbon that rolls up at the corner of the mouth.
"""
import numpy as np

EYE, EYE_R, GAZE = (1.0, 1.02, 1.5), .47, .82
#: Where the lower jaw hangs in the head.
HINGE = (0, -.5, -.2)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def line(pts, n):
    """A smooth curve through the points (Catmull-Rom), as n + 1 points."""
    p = np.array(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    q = np.linspace(0, len(pts) - 1, n + 1)
    i = np.minimum(q.astype(int), len(pts) - 2)
    f = (q - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


def spiral(centre, r, turns, start, way=1, out=.0, n=30):
    """A roll seen from the side: from its outer end into its middle, bulging sideways by `out`."""
    t = np.linspace(0, 1, n + 1)
    a, q = start + way * t * turns * 2 * np.pi, r * (1 - .86 * t)
    return np.stack([centre[0] + out * t, centre[1] + np.sin(a) * q, centre[2] + np.cos(a) * q], -1)


class Clay:
    """Points in space and how far they are from the surface built up so far. `near` is how far off a piece still matters."""

    def __init__(self, x, y, z, near):
        self.x, self.y, self.z, self.near = np.abs(x), y, z, near
        self.d = np.full(x.shape, 9., np.float32)
        self.what = np.zeros(x.shape, np.int8)

    def add(self, dist, box, k, what=None, cut=False):
        """Melts a piece in (or cuts it out): its distance function, the box around it, how soft the seam is, what it is made of."""
        lo, hi = np.array(box, float)
        m = self.near + k
        i = np.nonzero((self.x > lo[0] - m) & (self.x < hi[0] + m) & (self.y > lo[1] - m) & (self.y < hi[1] + m) & (self.z > lo[2] - m) & (self.z < hi[2] + m))[0]
        if not len(i):
            return
        q, old = dist(self.x[i], self.y[i], self.z[i]).astype(np.float32), self.d[i]
        if what is not None:
            self.what[i[q < (.05 if cut else old + .01)]] = what
        self.d[i] = -smin(-old, q, k) if cut else smin(old, q, k)

    def ell(self, c, r, k, **how):
        c, r = np.array(c, float), np.array(r, float)

        def f(x, y, z):
            a, b, e = (x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]
            k0 = np.sqrt(a * a + b * b + e * e)
            k1 = np.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (e / r[2]) ** 2) + 1e-6
            return k0 * (k0 - 1) / k1
        self.add(f, (c - r, c + r), k, **how)

    def tube(self, pts, radii, k, n=0, **how):
        """A tube through the points; `radii` are spread evenly along it."""
        p = line(pts, n) if n else np.array(pts, float)
        r = np.interp(np.linspace(0, 1, len(p)), np.linspace(0, 1, len(radii)), radii)

        def f(x, y, z):
            best = np.full(x.shape, 9., np.float32)
            for a, b, ra, rb in zip(p, p[1:], r, r[1:]):
                v = b - a
                t = np.clip(((x - a[0]) * v[0] + (y - a[1]) * v[1] + (z - a[2]) * v[2]) / max(v @ v, 1e-9), 0, 1)
                best = np.minimum(best, np.sqrt((x - a[0] - v[0] * t) ** 2 + (y - a[1] - v[1] * t) ** 2 + (z - a[2] - v[2] * t) ** 2) - ra - (rb - ra) * t)
            return best
        m = r.max()
        self.add(f, (p.min(0) - m, p.max(0) + m), k, **how)

    def flame(self, pts, width, k, side, strands=3, n=12, **how):
        """A lock like a flame: strands side by side that meet in one tip."""
        p, s = line(pts, n), np.array(side, float) / np.linalg.norm(side)
        t = np.linspace(0, 1, n + 1)[:, None]
        for j in np.linspace(-1, 1, strands):
            q = p + s * j * width * (.35 + 1.5 * t * (1 - t)) * (1 - t ** 3)
            w = width / strands * (1.25 - .2 * abs(j))
            self.tube(q, [w * .8, w * 1.15, w * .95, w * .55, .012], k if j == 0 else min(k, .05), **how)

    def leaf(self, a, b, width, thick, flat, k, **how):
        """A pointed leaf from a to b; `flat` is the way it faces."""
        a, b, f = np.array(a, float), np.array(b, float), np.array(flat, float)
        v = b - a
        L = np.linalg.norm(v)
        v /= L
        f -= v * (f @ v)
        f /= np.linalg.norm(f)
        s = np.cross(v, f)

        def g(x, y, z):
            q = np.stack([x - a[0], y - a[1], z - a[2]], -1)
            t, c, h = q @ v / L, q @ s, q @ f
            u = np.clip(t, 0, 1)
            w = width * np.sin(np.pi * u ** .62) ** .9 * (1 - .3 * u) + .03
            bend = h + (c / width) ** 2 * width * .5  # curled lengthwise, so that its front is hollow
            return np.maximum(np.sqrt((c / w) ** 2 + (bend / thick) ** 2 + (np.maximum(np.abs(t - .5) - .5, 0) * L / .05) ** 2) - 1, -1) * thick * .8
        c = np.array([a - width, a + width, b - width, b + width])
        self.add(g, (c.min(0), c.max(0)), k, **how)


SKIN, GOLD, FLESH, HORN, BONE = range(5)


def head(x, y, z, near=.1):
    c = Clay(x, y, z, near)
    # Skull, neck and the box of the muzzle.
    c.ell((0, .5, -.8), (1.36, 1.2, 1.75), .1)
    c.tube([(0, .1, -1.4), (0, -.1, -3.6)], [1.28, 1.12], .8)
    c.tube([(0, .3, .6), (0, .34, 3.6)], [1.02, .8], .6)
    c.ell((.45, .3, 3.3), (.55, .55, 1.3), .35)
    # Forehead: a dome in the middle, a ball above each brow, folds down the bridge of the nose.
    c.ell((0, 1.42, .35), (.62, .56, .85), .22)
    c.ell((.62, 1.6, .55), (.4, .36, .46), .12)
    c.ell((.5, 1.78, -.15), (.34, .3, .38), .1)
    for i, (h, d, w) in enumerate([(1.55, 1.35, .42), (1.36, 1.72, .4), (1.22, 2.08, .38), (1.12, 2.44, .37), (1.08, 2.8, .37), (1.1, 3.16, .39)]):
        c.tube(line([(0, h, d + .1), (w * .6, h - .06, d), (w, h - .3, d - .14)], 6), [.19, .17, .1], .07)
    # Nose: a bulb between two flared wings, each rolled up behind.
    c.ell((0, .98, 4.0), (.46, .42, .6), .16)
    c.ell((0, .72, 4.42), (.34, .26, .2), .12)
    c.tube([(.3, .56, 4.5), (.62, .5, 4.42), (.9, .66, 4.12), (.96, .92, 3.78), (.74, 1.1, 3.62), (.46, 1.06, 3.8)], [.13, .16, .21, .24, .2, .14], .09, n=16)
    c.tube(spiral((.96, .92, 3.22), .36, 1.25, .5, 1, .16), [.18, .15, .11, .06], .045, what=GOLD)
    c.tube([(.6, .78, 4.62), (.66, .84, 4.2), (.6, .86, 3.7)], [.15, .17, .1], .06, n=6, what=FLESH, cut=True)
    # Cheek bone under the eye, then lumps like clouds back to the neck.
    c.ell((1.18, .42, .9), (.5, .42, .75), .22)
    for at, r in [((1.2, .04, .3), .5), ((1.32, .2, -.42), .42), ((1.3, -.42, -.35), .46), ((1.22, -.06, -1.08), .44), ((1.1, -.68, -1.0), .44)]:
        c.ell(at, (r * .9, r, r * 1.15), .16)
    # Folds that run from the nose and the eye down to the corner of the mouth: it snarls.
    for a, b, d, w in [((.74, .96, 3.02), (.93, .62, 2.5), (1.12, .1, 1.55), .14), ((.66, 1.04, 2.74), (.94, .74, 2.24), (1.2, .26, 1.2), .13), ((.8, .72, 3.3), (.92, .42, 2.8), (1.04, .1, 2.2), .12)]:
        c.tube([a, b, d], [.04, w, w, .04], .14, n=10)
    c.tube(spiral((1.52, .86, -.35), .36, 1.35, 3.4, -1, .2), [.16, .15, .11, .06], .045, what=GOLD)
    # The mouth is hollow; the lip hangs over it like a ribbon and rolls up at the corner.
    c.ell((0, -.82, 2.4), (.8, .84, 2.55), .1, what=FLESH, cut=True)
    lip = [(0, .12, 4.55), (.42, .02, 4.5), (.8, .2, 4.2), (1.02, .06, 3.78), (1.06, -.2, 3.3), (1.06, -.06, 2.75), (1.12, -.22, 2.2), (1.22, -.06, 1.65), (1.36, -.26, 1.15), (1.44, -.52, .85)]
    c.tube(lip, [.2, .2, .19, .2, .21, .19, .19, .19, .2, .2], .1, n=36, what=GOLD)
    c.tube(spiral((1.42, -.3, .62), .34, 1.3, -1.0, -1, .2), [.2, .17, .12, .07], .05, what=GOLD)
    c.tube([(q[0] + .02, q[1] + .36 + .05 * np.sin(i * 1.9), q[2] - .06) for i, q in enumerate(lip[2:9])], [.1, .15, .15, .14, .13, .1], .12, n=24)
    # Round eye in a ring of lids, tilted into a scowl.
    e, out = np.array(EYE), np.array([np.sin(GAZE), 0, np.cos(GAZE)])
    across, up = np.array([np.cos(GAZE), 0, -np.sin(GAZE)]), np.array([0, 1., 0])
    c.ell(e - out * .16, (.56, .54, .56), .14)
    ring = lambda r, low, high, f: [e + out * f + across * np.cos(a) * r + up * (np.sin(a) * (high if np.sin(a) > 0 else low) + .17 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 33)]
    c.tube(ring(.52, .44, .33, .13), [.13] * 2, .05, what=GOLD)
    c.tube(ring(.7, .62, .52, -.05), [.13] * 2, .06)
    # A heavy brow, low over the nose.
    c.tube([(.3, 1.2, 2.62), (.62, 1.38, 2.36), (1.04, 1.62, 1.98), (1.44, 1.72, 1.4), (1.62, 1.6, .8)], [.13, .24, .27, .22, .1], .1, n=16, what=GOLD)
    # Brows: flames that start over the eye and sweep up and back.
    for i, (at, mid, tip, w) in enumerate([
        ((.46, 1.42, 2.36), (.7, 1.92, 1.75), (.74, 2.24, .95), .17),
        ((.76, 1.6, 2.16), (1.08, 2.16, 1.5), (1.24, 2.72, .5), .22),
        ((1.1, 1.74, 1.86), (1.5, 2.14, 1.1), (1.78, 2.72, -.1), .23),
        ((1.4, 1.74, 1.42), (1.84, 1.88, .7), (2.22, 2.3, -.5), .21),
        ((1.54, 1.56, .98), (1.94, 1.5, .3), (2.36, 1.72, -.7), .17),
    ]):
        q = np.array(tip) - np.array(at)
        far = np.array(tip) + np.array([.12, -.12 + .05 * i, -.42])
        c.flame([at, mid, tip, far], w, .07, np.cross(q, (.5, .3, 1)) + (0, .4, 0), what=GOLD)
    # Ears like leaves, hollow in front.
    c.leaf((1.35, 1.12, -.95), (2.85, 1.72, -2.35), .42, .13, (.55, .1, .8), .1)
    # Folds of skin where the head meets the neck.
    for i in range(4):
        q = -1.75 - i * .42
        c.tube([(1.2 * np.sin(a) * (1 - .04 * i), .02 + 1.26 * np.cos(a) * (1 - .05 * i), q - .2 * np.sin(a)) for a in np.linspace(.5, 2.8, 12)], [.03, .13, .13, .03], .14)
    # Teeth: broad ones in front, long fangs beside them, short points further back.
    for at, L, w in [((.13, .02, 4.42), .42, .13), ((.38, -.02, 4.36), .4, .12), ((.72, .04, 4.0), 1.18, .19), ((.9, -.1, 3.5), .6, .13)] + [((.93 + .03 * i, -.16 + .02 * i, 3.12 - .34 * i), .36 + .1 * (i % 2), .11) for i in range(6)]:
        fang(c, at, L, w, -1)
    return c


def fang(c, at, L, w, way):
    x, y, z = at
    c.tube([(x, y - way * .1, z), (x * 1.04, y + way * L * .5, z + L * .1), (x, y + way * L, z - L * .1)], [w, w * .82, .012], .025, n=6, what=BONE)


def jaw(x, y, z, near=.1):
    c = Clay(x, y, z, near)
    c.tube([(1.12, -.1, -.15), (1.0, -.42, 1.4), (.86, -.5, 2.6), (.62, -.46, 3.5), (0, -.44, 3.86)], [.42, .4, .34, .32, .36], .1, n=18)
    c.ell((0, -.72, 1.7), (.86, .3, 2.15), .3)
    c.ell((0, -.45, -.5), (1.05, .6, 1.1), .4)
    c.ell((0, -.82, 3.62), (.46, .4, .46), .16)
    c.ell((0, .14, 1.9), (.6, .62, 2.05), .1, what=FLESH, cut=True)
    c.tube([(0, -.16, 4.0), (.4, -.2, 3.86), (.68, -.08, 3.45), (.86, -.24, 2.95), (.94, -.12, 2.4), (1.03, -.24, 1.8), (1.12, -.06, 1.2), (1.2, .02, .75)], [.17, .17, .17, .16, .16, .16, .16, .14], .08, n=30, what=GOLD)
    for at, r in [((.8, -.78, 2.75), .27), ((.92, -.72, 2.05), .33), ((1.02, -.64, 1.25), .38), ((1.06, -.52, .4), .42)]:
        c.ell(at, (r * .9, r * .9, r * 1.25), .13)
    for z in np.arange(.2, 3.2, .42):
        c.tube([(0, -1.0, z), (.4, -.98, z - .08), (.72, -.86, z - .24)], [.12, .12, .04], .12, n=6)
    # The tongue curls up at its tip.
    c.tube([(0, -.42, .2), (0, -.2, 1.3), (0, -.12, 2.3), (0, .06, 3.1), (0, .3, 3.6), (0, .28, 3.95)], [.42, .44, .42, .36, .24, .05], .05, n=16, what=FLESH)
    c.tube([(0, .24, 1.3), (0, .32, 2.3), (0, .42, 3.0), (0, .56, 3.5)], [.04, .06, .06, .03], .1, n=8, what=FLESH, cut=True)
    for at, L, w in [((.12, -.06, 3.96), .28, .1), ((.33, -.08, 3.88), .3, .1), ((.6, -.02, 3.6), .92, .17)] + [((.8 + .045 * i, -.14 + .02 * (i % 2), 3.06 - .36 * i), .32 + .08 * (i % 2), .1) for i in range(6)]:
        fang(c, at, L, w, 1)
    return c


def antler(x, y, z, near=.1):
    c = Clay(x, y, z, near)
    root = (.72, 1.5, -.75)
    beam = line([root, (1.1, 2.5, -1.95), (1.7, 3.5, -3.55), (2.0, 4.75, -5.1), (1.62, 5.9, -6.8)], 40)
    c.tube(beam, [.4, .36, .33, .3, .27, .22, .17, .1, .03], .02, what=HORN)
    for t, mid, tip, r in [(.17, (.12, .85, .62), (.12, 1.85, .75), .2), (.38, (.78, .75, .05), (1.3, 1.95, -.6), .19), (.62, (.72, .55, -.6), (1.15, 1.6, -1.6), .15), (.8, (-.3, .5, -.25), (-.55, 1.15, -.8), .11)]:
        at = beam[int(t * 40)]
        c.tube([at, at + mid, at + tip], [r * 1.25, r, r * .8, r * .5, .02], .16, n=10, what=HORN)
    # The burr around its foot.
    a = np.linspace(0, 2 * np.pi, 15)
    v = np.array([.3, .82, -.98]) / np.linalg.norm([.3, .82, -.98])
    s = np.cross(v, (1, 0, 0))
    s /= np.linalg.norm(s)
    w = np.cross(v, s)
    c.tube([np.array(root) + v * .12 + (s * np.cos(q) + w * np.sin(q)) * .42 for q in a], [.13, .17, .12, .16, .13, .17, .13], .06, what=HORN)
    return c


# ---- Legs: every piece hangs from its joint along -y, z is forward ----

def upper(x, y, z, near=.1):
    c = Clay(x, y, z, near)
    # The shoulder is a ball around the joint, so it stays in the flank however the leg swings.
    c.ell((0, .25, 0), (1.2, 1.75, 1.6), .1)
    c.tube([(0, .2, 0), (0, -3.6, 0)], [1.2, .72], .4)
    c.ell((.08, -1.1, .5), (1.05, 1.75, 1.0), .35)
    c.ell((.1, -2.1, -.6), (.66, 1.3, .62), .3)
    c.ell((0, -3.72, -.1), (.8, .76, .88), .3)
    return c


def fore(x, y, z, near=.1):
    c = Clay(x, y, z, near)
    c.tube([(0, .1, 0), (0, -3.35, 0)], [.76, .47], .1)
    c.ell((.05, -.95, .28), (.76, 1.35, .82), .3)
    c.ell((.2, -1.3, -.35), (.45, 1.2, .45), .25)
    c.tube([(0, -.6, -.55), (0, -3.1, -.34)], [.28, .17], .15)
    return c


#: Four toes in front and one behind: five claws, the sign of an emperor's dragon.
TOES = []
for i in (.5, 1.5):
    a = i * .48
    s, k, q = np.sin(a), np.cos(a), 1.16 - i * .09
    TOES.append(([s * .6, -.74, .35 + k * .5], [s * (.6 + q), -.42, .35 + k * (.5 + q)], [s * (1.42 + q), -.98, .35 + k * (1.32 + q)], [s, -.62, k], .34))
TOES.append(([0, -.6, -.2], [0, -.44, -.98], [0, -.95, -1.52], [0, -.85, -.65], .29))


def foot(x, y, z, near=.1):
    c = Clay(x, y, z, near)
    c.tube([(0, .1, 0), (0, -.55, .25)], [.5, .56], .1)
    c.ell((0, -.7, .5), (.9, .42, .86), .25)
    for k0, k1, k2, way, r in TOES:
        c.tube([k0, k1, k2], [r, r * .82, r * .66], .12)
        c.ell(k1, (r * 1.12, r * 1.08, r * 1.12), .08)
        c.ell(k2, (r * .84, r * .84, r * .84), .06)
        c.ell(np.array(k2) + (0, -r * .42, 0) - np.array(way) * .1, (r * .74, r * .55, r * .8), .08)
        w, k2 = np.array(way), np.array(k2)
        c.tube([k2 - w * .05, k2 + w * (.55, .4, .55), k2 + w * (.95, .95, .95), k2 + w * (.98, 1.75, .98)], [r * .62, r * .55, r * .4, r * .2, .01], .025, n=10, what=HORN)
    return c
