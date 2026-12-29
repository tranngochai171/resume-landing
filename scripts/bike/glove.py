"""The rider's glove: a real hand (hand.mjs), dressed in Blender in leather with hard knuckles, seams and a cuff.

Metres, in the space of the hand: a left one, fingers to -z, thumb to +y, palm to +x. The hand becomes a field of
distances, and everything the glove adds is a matter of how far from the hand its skin lies.
"""
import math
from concurrent.futures import ThreadPoolExecutor

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils import Vector

import kit
from kit import stuff

#: numpy lets go of Python while it counts, so blocks of cells can be done side by side.
together = ThreadPoolExecutor(10).map

H = .0004  # the size of a cell
LO, HI = np.array((-.075, -.085, -.178)), np.array((.085, .085, .115))
LEATHER, PANEL, ARMOUR, RUBBER, THREAD, SUEDE = KINDS = range(6)
NAMES = ('leather', 'panel', 'armour', 'tab', 'thread', 'suede')

stuff('leather', (.105, .1, .118), .5, 0, .12, grain=(700, .00035), vary=.2)
stuff('panel', (.16, .15, .185), .46, 0, .15, grain=(560, .0004), vary=.18)
stuff('armour', (.05, .047, .06), .24, .1, 1, wear=(.3, .3, .34), vary=.05)
stuff('tab', (.07, .066, .08), .6, 0, 0, vary=.05)
stuff('thread', (.46, .4, .52), .7)
stuff('suede', (.14, .13, .15), .85, 0, 0, grain=(-1500, .0003))

step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
bell = lambda v, w: np.exp(-(v / w) ** 2)
dot = lambda a, b: (a * b).sum(-1)


def soft(a, b, k):
    """The nearer of two, blended where they meet."""
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def field(hand):
    """How far every cell near the bare hand is from its skin."""
    p, t = np.array(hand['points']).reshape(-1, 3), np.array(hand['index']).reshape(-1, 3)
    m = bpy.data.meshes.new('hand')
    m.from_pydata(p.tolist(), [], t.tolist())
    b = bmesh.new()
    b.from_mesh(m)
    bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=2e-5)
    # Closed at the wrist.
    bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    b.to_mesh(m)
    b.free()
    o = bpy.data.objects.new('hand', m)
    bpy.context.scene.collection.objects.link(o)
    s = o.modifiers.new('round', 'SUBSURF')
    s.levels = 3
    q = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    q.calc_loop_triangles()
    p, t = np.empty(len(q.vertices) * 3, np.float32), np.empty(len(q.loop_triangles) * 3, np.int32)
    q.vertices.foreach_get('co', p)
    q.loop_triangles.foreach_get('vertices', t)
    p = p.reshape(-1, 3)
    grid = openvdb.FloatGrid.createLevelSetFromPolygons((p - LO) / H, triangles=t.reshape(-1, 3).astype(np.uint32), halfWidth=26)
    n = np.ceil((HI - LO) / H).astype(int)
    v = np.full(n, 26., np.float32)
    grid.copyToArray(v)
    return v * H, p


class Bones:
    """Which bone a point lies next to, how far along it, and on which side of it."""
    FINGERS = {'Thumb': ('Metacarpal', 'Proximal', 'Distal', 'Tip'), **{f: ('Metacarpal', 'Proximal', 'Intermediate', 'Distal', 'Tip') for f in ('Index', 'Middle', 'Ring', 'Little')}}

    def __init__(self, joints):
        self.at = {k: np.array(m).reshape(4, 4).T for k, m in joints.items()}
        self.list = []
        for f, names in self.FINGERS.items():
            for i, (a, b) in enumerate(zip(names, names[1:])):
                A, B = self.at[f'{f}_{a}'], self.at[f'{f}_{b}'][:3, 3]
                o, d = A[:3, 3], B - A[:3, 3]
                long = np.linalg.norm(d)
                d = d / long
                x = A[:3, 0] - d * dot(A[:3, 0], d)
                x /= np.linalg.norm(x)
                k = i if f == 'Thumb' else i - 1  # -1: inside the palm
                self.list.append((f, k, o, d, x, np.cross(x, d) if np.cross(x, d) @ A[:3, 2] > 0 else np.cross(d, x), long, .009 if k >= 0 else .0125))

    def near(self, p):
        best, out = np.full(len(p), 9.), [np.zeros(len(p)) for _ in range(5)]
        for i, (f, k, o, d, x, z, long, r) in enumerate(self.list):
            q = p - o
            a = q @ d
            c = np.clip(a, 0, long)
            far = np.linalg.norm(q - c[:, None] * d, axis=1) - r
            s = far < best
            best[s] = far[s]
            side = np.arctan2(q[s] @ z, -(q[s] @ x))
            for w, v in zip(out, (np.full(s.sum(), i), a[s], long - a[s], side, a[s] / long)):
                w[s] = v
        return out[0].astype(int), *out[1:]


def dress(p, d, bones, fore):
    """How far each point is from the skin of the glove, and what that is made of."""
    at = bones.at
    i, a, b, side, t = bones.near(p)
    finger = np.array([list(Bones.FINGERS).index(q[0]) for q in bones.list])[i]
    k = np.array([q[1] for q in bones.list])[i]
    deg = np.degrees(np.abs(side))
    what = np.full(len(p), LEATHER)
    high = np.full(len(p), .0012)
    on = k >= 0
    thumb = finger == 0

    # Seams run along both sides of every finger, sewn on the outside.
    r = np.maximum(.006, .0085)
    seam = (deg - 96) * math.pi / 180 * r
    sewn = on & ~((k == 0) & (a < .008))
    high += sewn * (.0009 * bell(seam, .0011) - .0005 * bell(np.abs(seam) - .0024, .0007))
    # Folds over the joints.
    j = np.where(a < b, a, -b)
    joint = on & ((k > 0) & (a < b) | (k < 2) & (b <= a))
    fold = joint * step(.0105, .0065, np.abs(j)) * step(72, 56, deg)
    high += fold * (.0006 + .0008 * np.cos(j / .0036 * math.tau))
    what[(fold > .45)] = PANEL
    # Hard plates over the first bones, padded leather over the second.
    first = np.where(thumb, k == 1, k == 0)
    plate = np.minimum(np.minimum(a - np.where(thumb, .009, .0125), b - .0092), (50 - deg - 9 * step(.5, 1, t)) * math.pi / 180 * r)
    plate = np.where(first, plate, -1)
    high += .0026 * step(0, .0011, plate) + .0006 * step(.0024, .0034, plate)
    what[plate > .0001] = ARMOUR
    second = np.where(thumb, -1, np.where(k == 1, np.minimum(np.minimum(a - .0085, b - .0075), (52 - deg) * math.pi / 180 * r), -1))
    high += .0013 * step(-.0002, .0022, second)
    what[second > .0004] = PANEL
    # The tips are cut from another piece.
    tip = (k == 2)
    ring = a - .0065
    high += tip * (-.0006 * bell(ring, .0007) + .0004 * bell(ring - .0016, .0008))
    thread = np.zeros(len(p), bool)
    thread |= sewn & (deg < 96) & (np.abs(seam + .0024) < .00042) & (np.sin(a / .0027 * math.tau) > -.25) & (plate < 0)

    # ---- The back of the hand. u: from the little finger to the thumb, v: from the knuckles to the wrist, over: how far on the back ----
    K = np.array([at[f'{f}_Proximal'][:3, 3] for f in ('Little', 'Ring', 'Middle', 'Index')])
    ky = np.r_[K[0, 1] - .02, K[:, 1], K[3, 1] + .02]
    arc = lambda c: np.interp(p[:, 1], ky, np.r_[K[0, c] + (.012 if c == 0 else .006), K[:, c], K[3, c] + (.01 if c == 0 else .004)])
    u, v, over = p[:, 1], p[:, 2] - arc(2), arc(0) - p[:, 0]
    back = step(-.002, .004, over + .15 * np.maximum(v, 0)) * ~(thumb & on)
    mid, half = (K[0, 1] + K[3, 1]) / 2, (K[3, 1] - K[0, 1]) / 2 + .0095
    # Knuckle guard: one hard shell, scalloped towards the fingers, vented between them.
    near = np.min([np.abs(u - y) for y in K[:, 1]], 0)
    between = np.min([np.abs(u - y) for y in (K[1:, 1] + K[:-1, 1]) / 2], 0)
    front = .0095 - .0045 * step(.004, .0105, near)
    rear = .0195 - .3 * np.abs(u - mid) ** 1.5 * 3
    guard = np.minimum(np.minimum(half - np.abs(u - mid), v + front), rear - v)
    guard = np.where(back > .5, guard, -1)
    lump = np.max([np.exp(-((u - y) ** 2 + (v * .9) ** 2) / .0088 ** 2) for y in K[:, 1]], 0)
    slot = step(.0014, .0008, between) * step(-.001, .0008, v) * step(.0125, .0105, v)
    shell = .0032 * step(0, .0012, guard) + .0022 * lump * step(0, .003, guard) + .0008 * step(.0032, .0042, guard)
    high += shell * back - .0026 * slot * (guard > 0)
    what[guard > .0001] = ARMOUR
    what[(guard > 0) & (slot > .5)] = SUEDE
    # Behind it a padded tongue with ribs that let the wrist bend.
    tongue = np.minimum(np.minimum(.0185 - .1 * np.maximum(v - .02, 0) - np.abs(u - mid - .003), v - rear - .003), .079 - v)
    tongue = np.where(back > .5, tongue, -1)
    high += .0016 * step(-.0002, .0024, tongue) * back
    ribs = step(0, .003, tongue) * step(.04, .044, v)
    high += ribs * .0008 * np.cos((v - .042) / .0052 * math.tau)
    what[tongue > .0003] = PANEL
    thread |= (np.abs(tongue + .0018) < .00042) & (np.sin((u + v) / .0027 * math.tau) > -.25) & (guard < -.001)
    # Seams from the guard towards both sides of the wrist.
    for y, lean in ((K[3, 1] + .004, -.09), (K[0, 1] + .001, .12)):
        s = u - (y + lean * v)
        run = back * step(.012, .018, v) * (tongue < -.002)
        high += run * (.0007 * bell(s, .001) - .0004 * bell(np.abs(s) - .0021, .0006))
        thread |= (run > .5) & (np.abs(s - .0021) < .00042) & (np.sin(v / .0027 * math.tau) > -.25)
    what[(what == LEATHER) & (over < -.004) & ~on] = SUEDE

    # The strap round the wrist, its tab on the back.
    w = p[:, 2]
    strap = np.minimum(w - .0055, .0275 - w)
    high += .0021 * step(0, .0009, strap)
    what[strap > .0001] = RUBBER
    tab = np.minimum(np.minimum(strap - .0022, .021 - np.abs(u + .004)), np.where(p[:, 0] < -.004, 1, -1))
    high += .0013 * step(0, .0008, tab) - .0009 * step(.0012, .0018, tab) * (np.cos(u / .0042 * math.tau) > .35)
    what[tab > .0001] = ARMOUR
    thread |= (np.abs(strap - .0014) < .0004) & (tab < -.001) & (np.sin(u / .0027 * math.tau + p[:, 0] * 900) > -.25)
    skin = d - high

    near, s, way, fat = cuff(p, at, fore)
    skirt = np.maximum(np.maximum(np.abs(near) - fat, s - .0815), -s)
    on_cuff = skirt < skin
    what = np.where(on_cuff, np.where((s > .0445) & (s < .0765), PANEL, LEATHER), what)
    thread = np.where(on_cuff, (np.abs(np.abs(s - .047) - .0024) < .00042) & (np.sin(way * .045 / .0027 * math.tau) > -.25), thread)
    what[thread & (what != ARMOUR)] = THREAD
    return soft(skin, skirt, .0016), what


def cuff(p, at, fore):
    """The cuff over the sleeve, a bell with ribs, a seam and a thick rim: how far from its middle, how far along it, on
    which side, and how thick it is there."""
    f = np.array(fore)
    y = np.array((0, 1., 0)) - f * f[1]
    y /= np.linalg.norm(y)
    q = p - at['Wrist'][:3, 3] - np.array((0, 0, -.012))
    s = q @ f
    g = np.clip(s / .082, 0, 1) ** .8
    rx, ry = .0255 + .0225 * g, .0335 + .0195 * g
    ex, ey = q @ np.cross(y, f) / rx, q @ y / ry
    fat = .0013 + .0009 * bell(s - .079, .0022) + .0006 * bell(s - .047, .0011) - .0004 * bell(np.abs(s - .047) - .0022, .0006)
    fat = fat + .0009 * step(.012, .016, s) * step(.042, .038, s) * (.5 + .5 * np.cos(s / .0068 * math.tau))
    return (np.hypot(ex, ey) - 1) * (rx + ry) / 2, s, np.arctan2(ey, ex), fat


def sculpt(hand, fore):
    """The fine glove as a Blender object."""
    d, _ = field(hand)
    n = np.array(d.shape)
    bones = Bones(hand['joints'])
    # Only cells that can hold the skin: near the hand, or where the cuff goes.
    ax = [np.arange(k) * H + low for k, low in zip(n, LO)]
    near = np.abs(d) < .0095
    for k in range(np.searchsorted(ax[2], hand['joints']['Wrist'][14] - .014), n[2]):
        q = np.stack(np.meshgrid(ax[0], ax[1], ax[2][k:k + 1], indexing='ij'), -1).reshape(-1, 3)
        far, s, _, _ = cuff(q, bones.at, fore)
        near[:, :, k] |= ((np.abs(far) < .005) & (s < .084)).reshape(n[0], n[1])
    at = np.argwhere(near)
    out, what = np.where(d > 0, 9, -9).astype(np.float32), np.zeros(d.shape, np.int8)

    def some(part):
        i = tuple(part.T)
        out[i], what[i] = dress(part * H + LO, d[i].astype(np.float64), bones, fore)

    list(together(some, np.array_split(at, len(at) // 150000 + 1)))
    grid = openvdb.FloatGrid(9.)
    grid.copyFromArray(out)
    p, quads = grid.convertToQuads(0.)
    kind = what[tuple(np.clip(np.round(p).astype(int), 0, n - 1).T)]
    p = p * H + LO
    m = bpy.data.meshes.new('glove')
    m.from_pydata(p.tolist(), [], quads.tolist())
    m.polygons.foreach_set('material_index', kind[quads[:, 0]].astype(np.int32))
    m.shade_smooth()
    o = bpy.data.objects.new('glove', m)
    bpy.context.scene.collection.objects.link(o)
    return o


def thin(fine, count=11000):
    """The mesh the city gets, as one of the parts, with a line of light let into the knuckle guard."""
    o = bpy.data.objects.new('thin', fine.data.copy())
    bpy.context.scene.collection.objects.link(o)
    less = o.modifiers.new('less', 'DECIMATE')
    less.ratio = count / (len(fine.data.polygons) * 2)
    m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    m.shade_smooth()
    kit.keep(m, 'glove')


def light(fine, joints):
    K = np.array([joints[f'{f}_Proximal'][12:15] for f in ('Little', 'Ring', 'Middle', 'Index')])
    mid, points = (K[0, 1] + K[3, 1]) / 2, []
    for u in np.linspace(mid - .031, mid + .031, 15):
        x, z = (np.interp(u, K[:, 1], K[:, k]) for k in (0, 2))
        hit = fine.ray_cast(Vector((x - .05, u, z + .0195 - .9 * abs(u - mid) ** 1.5 - .0058)), Vector((1, 0, 0)))
        if hit[0]:
            points.append(hit[1] + Vector((.0002, 0, 0)))
    kit.pipe(points, .00095, 'light', 28, 6)
