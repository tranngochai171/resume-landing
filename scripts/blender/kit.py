"""Builds machines out of bevelled parts in Blender, and turns them into one light mesh with pictures for the city.

Everything is in the space of the city: x to the right, y up, z towards the viewer. A part is made where `put` says,
from a `stuff` (what it is made of) and belongs to a `group` (what moves together). `unseen` drops what nobody can see,
`machine` makes one mesh of the rest, `lay` spreads it out on a sheet, `bake` paints that and `write` hands it all over.
"""
import json
import math
import os
from contextlib import contextmanager

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

stack = [Matrix()]
parts = []
now = {'group': '', 'fine': 1}


# ---- Where ----
def at(p, turn=(0, 0, 0)):
    """A place, turned the way three.js turns things."""
    x, y, z = turn
    return Matrix.Translation(p) @ Matrix.Rotation(x, 4, 'X') @ Matrix.Rotation(y, 4, 'Y') @ Matrix.Rotation(z, 4, 'Z')


def toward(p, d, side=(1, 0, 0)):
    """A place whose y axis points along `d`, its x axis as near to `side` as it can."""
    y = Vector(d).normalized()
    x = Vector(side) - y * Vector(side).dot(y)
    if x.length < 1e-4:
        x = Vector((0, 0, 1)) - y * y.z
    x.normalize()
    return Matrix.Translation(p) @ Matrix((x, y, x.cross(y))).transposed().to_4x4()


@contextmanager
def put(m):
    stack.append(stack[-1] @ m)
    yield
    stack.pop()


@contextmanager
def group(name, fine=1):
    """What is made inside belongs to `name`; `fine`: how much of the picture it gets, compared with others."""
    was = dict(now)
    now.update(group=name, fine=fine)
    yield
    now.update(was)


def both(fn):
    """Once on the right (1), once mirrored on the left (-1)."""
    fn(1)
    with put(Matrix.Scale(-1, 4, (1, 0, 0))):
        fn(-1)


# ---- Parts ----
def keep(mesh, stuff):
    """Takes the corners and directions of a finished mesh to where it belongs."""
    mesh.calc_loop_triangles()
    n = len(mesh.loop_triangles)
    p, t, c, l = np.empty(len(mesh.vertices) * 3, np.float64), np.empty(n * 3, int), np.empty(len(mesh.loops) * 3), np.empty(n * 3, int)
    mesh.vertices.foreach_get('co', p)
    mesh.loop_triangles.foreach_get('vertices', t)
    mesh.loop_triangles.foreach_get('loops', l)
    mesh.corner_normals.foreach_get('vector', c)
    raw(p.reshape(-1, 3), t.reshape(-1, 3), c.reshape(-1, 3)[l].reshape(-1, 3, 3), stuff)
    bpy.data.meshes.remove(mesh)


def raw(p, tri, normal, stuff, uv=None):
    m = np.array(stack[-1])
    turn, flip = np.linalg.inv(m[:3, :3]).T, np.linalg.det(m[:3, :3]) < 0
    normal = normal @ turn.T
    normal = normal / np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-9)
    p = p @ m[:3, :3].T + m[:3, 3]
    if flip:
        tri, normal = tri[:, ::-1], normal[:, ::-1]
        uv = None if uv is None else uv[:, ::-1]
    parts.append({'p': p, 'tri': tri, 'n': normal, 'uv': uv, 'stuff': stuff, **now})


def solid(mesh, stuff, bevel=0, steps=2, sharp=40, crease=30):
    """Rounds the edges of a mesh, shades it like something made on a machine and keeps it."""
    o = bpy.data.objects.new('part', mesh)
    bpy.context.scene.collection.objects.link(o)
    mesh.shade_smooth()
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, steps, 'ANGLE', math.radians(crease)
        b.use_clamp_overlap = True
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(sharp))
    o = bpy.data.objects.new('part', mesh)
    bpy.context.scene.collection.objects.link(o)
    w = o.modifiers.new('normals', 'WEIGHTED_NORMAL')
    w.keep_sharp, w.weight = True, 60
    done = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(mesh)
    keep(done, stuff)


def faces(points, polygons, stuff, bevel=0, facing=None, **how):
    """`facing`: where an open skin looks; closed ones look outwards by themselves."""
    m = bpy.data.meshes.new('part')
    m.from_pydata([tuple(p) for p in points], [], polygons)
    b = bmesh.new()
    b.from_mesh(m)
    bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=1e-6)
    bmesh.ops.dissolve_degenerate(b, edges=b.edges[:], dist=1e-7)
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    if facing and sum(q.normal.dot(Vector(facing)) * q.calc_area() for q in b.faces) < 0:
        bmesh.ops.reverse_faces(b, faces=b.faces[:])
    b.to_mesh(m)
    b.free()
    solid(m, stuff, bevel, **how)


def box(size, stuff, bevel=.002, **how):
    x, y, z = (v / 2 for v in size)
    p = [(i * x, j * y, k * z) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    faces(p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], stuff, bevel, **how)


def lathe(profile, stuff, sides=32, bevel=0, **how):
    """Turns (radius, height) pairs round the y axis. Closed where the radius is 0."""
    p, f = [], []
    for r, h in profile:
        p += [(r * math.cos(a), h, r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, sides, endpoint=False)]
    for j in range(len(profile) - 1):
        for i in range(sides):
            a, b = j * sides + i, j * sides + (i + 1) % sides
            f.append((a, b, b + sides, a + sides))
    if profile[0][0] > 0 and profile[0] != profile[-1]:
        f.append(tuple(range(sides)))
    if profile[-1][0] > 0 and profile[0] != profile[-1]:
        f.append(tuple(range((len(profile) - 1) * sides, len(profile) * sides))[::-1])
    faces(p, f, stuff, bevel, **how)


def rod(a, b, r, stuff, r1=None, sides=24, bevel=.0012, **how):
    """A round bar from a to b, r thick at a and r1 at b."""
    d = Vector(b) - Vector(a)
    with put(toward(a, d)):
        lathe([(0, 0), (r, 0), (r if r1 is None else r1, d.length), (0, d.length)], stuff, sides, bevel, **how)


def curve(points, n):
    """n + 1 points evenly along a smooth line through `points`."""
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        # Centripetal: no loops where points are close to each other.
        t = [0]
        for u, v in ((a, b), (b, c), (c, d)):
            t.append(t[-1] + max((v - u).length, 1e-6) ** .5)
        for s in np.linspace(t[1], t[2], 24, endpoint=False):
            f = lambda u, v, i, j: u * ((t[j] - s) / (t[j] - t[i])) + v * ((s - t[i]) / (t[j] - t[i]))
            A, B, C = f(a, b, 0, 1), f(b, c, 1, 2), f(c, d, 2, 3)
            out.append(f(f(A, B, 0, 2), f(B, C, 1, 3), 1, 2))
    out.append(p[-2])
    far = np.r_[0, np.cumsum([(b - a).length for a, b in zip(out, out[1:])])]
    q = np.array(out)
    return [Vector([np.interp(s, far, q[:, k]) for k in range(3)]) for s in np.linspace(0, far[-1], n + 1)]


def pipe(points, r, stuff, n=24, sides=12, shape=None, up=(0, 1, 0), smooth=True, bevel=0, **how):
    """A tube along a smooth line. `r`: a number, or a function of 0..1 along it. `shape`: (x, y) pairs instead of a circle."""
    line = curve(points, n) if smooth else [Vector(p) for p in points]
    ring = shape or [(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, sides, endpoint=False)]
    k, p, f = len(ring), [], []
    x = None
    for i, c in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        if x is None:
            x = Vector(up).cross(d)
            x = x if x.length > .05 else Vector((1, 0, 0)).cross(d)
        x = (x - d * x.dot(d)).normalized()
        y = d.cross(x)
        w = r(i / (len(line) - 1)) if callable(r) else r
        wx, wy = w if isinstance(w, tuple) else (w, w)
        p += [c + x * (u * wx) + y * (v * wy) for u, v in ring]
    for i in range(len(line) - 1):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            f.append((a, b, b + k, a + k))
    f += [tuple(range(k))[::-1], tuple(range((len(line) - 1) * k, len(line) * k))]
    faces(p, f, stuff, bevel, **how)


def outline(points, r=.004, n=4, closed=True):
    """Cuts the corners of a flat shape, or of a line, round; `r` for all of them, or one by one."""
    out, k = [], len(points)
    for i, q in enumerate(points):
        if not closed and i in (0, k - 1):
            out.append(tuple(q))
            continue
        a, p, b = (Vector(points[(i + j) % k]) for j in (-1, 0, 1))
        w = r[i] if isinstance(r, (list, tuple)) else r
        u, v = (a - p), (b - p)
        half = u.angle(v) / 2 if u.length and v.length else math.pi / 2
        if w <= 0 or half > 1.55:
            out.append(tuple(p))
            continue
        d = min(w / math.tan(half), u.length * .48, v.length * .48)
        u, v = p + u.normalized() * d, p + v.normalized() * d
        for t in np.linspace(0, 1, n + 1):
            out.append(tuple(u * (1 - t) ** 2 + p * (2 * t * (1 - t)) + v * t ** 2))
    return out


def plate(shape, thick, stuff, holes=(), bevel=.0015, steps=2, **how):
    """A flat shape in x and y, `thick` along z with z = 0 in its middle, with holes."""
    c = bpy.data.curves.new('plate', 'CURVE')
    c.dimensions, c.fill_mode = '2D', 'BOTH'
    c.extrude, c.bevel_depth, c.bevel_resolution, c.offset = max(thick / 2 - bevel, 0), bevel, steps - 1, -bevel
    for s in (shape, *holes):
        q = c.splines.new('POLY')
        q.points.add(len(s) - 1)
        q.points.foreach_set('co', np.c_[np.array(s), np.zeros(len(s)), np.ones(len(s))].ravel())
        q.use_cyclic_u = True
    flat(c, stuff, **how)


def text(body, size, thick, stuff, align='CENTER'):
    c = bpy.data.curves.new('text', 'FONT')
    c.body, c.size, c.extrude, c.align_x, c.align_y, c.resolution_u = body, size, thick / 2, align, 'CENTER', 2
    c.font = bpy.data.fonts.load(os.path.join(bpy.utils.system_resource('DATAFILES', path='fonts'), 'DejaVuSansMono.woff2'), check_existing=True)
    c.offset = size * .015
    flat(c, stuff)


def flat(c, stuff, **how):
    o = bpy.data.objects.new('flat', c)
    bpy.context.scene.collection.objects.link(o)
    m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    b = bmesh.new()
    b.from_mesh(m)
    bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=1e-6)
    b.to_mesh(m)
    b.free()
    solid(m, stuff, **how)


def loft(rings, stuff, closed=False, caps=False, bevel=0, **how):
    """A skin through lines of equally many points."""
    k, f = len(rings[0]), []
    for i in range(len(rings) - 1):
        for j in range(k if closed else k - 1):
            a, b = i * k + j, i * k + (j + 1) % k
            f.append((a, b, b + k, a + k))
    if caps:
        f += [tuple(range(k))[::-1], tuple(range((len(rings) - 1) * k, len(rings) * k))]
    faces([p for r in rings for p in r], f, stuff, bevel, **how)


def sheet(rings, stuff):
    """An open skin seen from both sides or lying on another: its normals are those of the surface, facing up."""
    k, n = len(rings[0]), len(rings)
    p = np.array([[tuple(q) for q in r] for r in rings], float)
    du, dv = np.gradient(p, axis=1), np.gradient(p, axis=0)
    d = np.cross(dv, du)
    d /= np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-9)
    if d[..., 1].sum() < 0:
        d = -d
    a = np.arange((n - 1) * k).reshape(n - 1, k)[:, :-1].ravel()
    tri = np.concatenate([np.c_[a, a + 1, a + k], np.c_[a + 1, a + k + 1, a + k]])
    p, d = p.reshape(-1, 3), d.reshape(-1, 3)
    face = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    turn = (face * d[tri[:, 0]]).sum(1) < 0
    tri[turn] = tri[turn][:, ::-1]
    spots = np.stack(np.meshgrid(np.linspace(0, 1, k), np.linspace(0, 1, n)), -1).reshape(-1, 2)
    raw(p, tri, d[tri], stuff, spots[tri])


_bolts = {}


def bolt(p, d, r, stuff='steel', high=.6, sides=18):
    """A round-headed bolt with a hexagon socket, standing on `p`."""
    key = (sides, high, stuff)
    if key not in _bolts:
        hexa = [(lambda q: q / max(abs(math.cos(((q_ + math.pi / 6) % (math.pi / 3)) - math.pi / 6)), .1))(.5) for q_ in np.linspace(0, 2 * math.pi, sides, endpoint=False)]
        loops = [([1] * sides, -.2), ([1] * sides, high * .72), ([.86] * sides, high), ([v * 1.06 for v in hexa], high), (hexa, high - .06), (hexa, high * .35)]
        pts = [(w[i] * math.cos(a), h, w[i] * math.sin(a)) for w, h in loops for i, a in enumerate(np.linspace(0, 2 * math.pi, sides, endpoint=False))]
        f = [(j * sides + i, j * sides + (i + 1) % sides, (j + 1) * sides + (i + 1) % sides, (j + 1) * sides + i) for j in range(len(loops) - 1) for i in range(sides)]
        f.append(tuple(range((len(loops) - 1) * sides, len(loops) * sides)))
        stack.append(Matrix())
        faces(pts, f, stuff, sharp=45)
        stack.pop()
        _bolts[key] = parts.pop()
    with put(toward(p, d) @ Matrix.Scale(r, 4)):
        b = _bolts[key]
        raw(b['p'], b['tri'], b['n'], stuff)


# ---- What it is made of ----
#: colour, roughness, metal, clear coat; then how rough and how high its grain is, and what shows where edges are worn.
STUFF = {}


def stuff(name, colour, rough, metal=0, coat=0, grain=None, wear=None, weave=False, vary=.12):
    STUFF[name] = dict(colour=colour, rough=rough, metal=metal, coat=coat, grain=grain, wear=wear, weave=weave, vary=vary)


def _twill():
    """Carbon cloth: bundles that go over two and under two."""
    n, k = 128, 8
    y, x = np.mgrid[0:n, 0:n] / (n / k)
    over = ((np.floor(x) + np.floor(y)) % 4) < 2
    across = np.where(over, x % 1, y % 1)
    lit = np.where(over, .72, 1.) * (.8 + .2 * np.sin(across * math.pi))
    im = bpy.data.images.get('twill') or bpy.data.images.new('twill', n, n, is_data=True)
    im.pixels.foreach_set(np.repeat(lit[..., None], 4, 2).astype(np.float32).ravel())
    return im


def _material(name, s, shade):
    """Colour in one node, roughness and so on in another; `bake` and `look` pick what they show."""
    m = bpy.data.materials.new(name)
    t = m.node_tree
    t.nodes.clear()
    new, link = lambda k, **v: _set(t.nodes.new('ShaderNode' + k), v), t.links.new

    def maths(op, a, b=None, clamp=True):
        q = new('Math', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if v is not None:
                link(v, q.inputs[i]) if hasattr(v, 'node') else setattr(q.inputs[i], 'default_value', v)
        return q.outputs[0]

    def mix(a, b, f, how='MIX'):
        q = new('Mix', data_type='RGBA', blend_type=how)
        for v, slot in ((f, 0), (a, 6), (b, 7)):
            link(v, q.inputs[slot]) if hasattr(v, 'node') else setattr(q.inputs[slot], 'default_value', v if slot == 0 else (*v, 1))
        return q.outputs[2]

    where = new('NewGeometry')
    big, tiny = new('TexNoise', noise_dimensions='3D'), new('TexNoise')
    big.inputs['Scale'].default_value, big.inputs['Detail'].default_value = 9 / shade['size'], 6
    tiny.inputs['Scale'].default_value, tiny.inputs['Detail'].default_value = 160 / shade['size'], 4
    for q in (big, tiny):
        link(where.outputs['Position'], q.inputs['Vector'])
    cloud = maths('MULTIPLY_ADD', big.outputs[0], 2.4)
    cloud.node.inputs[2].default_value = -.7
    colour = mix([c * (1 - s['vary']) for c in s['colour']], [min(1, c * (1 + s['vary'])) for c in s['colour']], cloud)
    rough = maths('ADD', maths('MULTIPLY', cloud, s['rough'] * .3), s['rough'] * .85)
    normal = None
    if s['weave']:
        cloth, place = new('TexImage', image=_twill()), new('Mapping')
        place.inputs['Scale'].default_value = (28 / shade['size'],) * 3
        place.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
        link(where.outputs['Position'], place.inputs['Vector'])
        link(place.outputs[0], cloth.inputs[0])
        colour = mix(colour, cloth.outputs[0], 1, 'MULTIPLY')
    if s['grain']:
        size, high = s['grain']
        g = new('TexVoronoi', feature='SMOOTH_F1') if size > 0 else new('TexNoise')
        g.inputs['Scale'].default_value = abs(size) / shade['size']
        link(where.outputs['Position'], g.inputs['Vector'])
        b = new('Bump')
        b.inputs['Distance'].default_value, b.inputs['Strength'].default_value = high * shade['size'], 1
        link(g.outputs[0], b.inputs['Height'])
        normal = b.outputs[0]
    if s['wear']:
        # Edges are where the direction changes when they are rounded a little.
        soft, dot = new('Bevel', samples=8), new('VectorMath', operation='DOT_PRODUCT')
        soft.inputs['Radius'].default_value = .0022 * shade['size']
        link(soft.outputs[0], dot.inputs[0])
        link(where.outputs['True Normal'], dot.inputs[1])
        edge = maths('MULTIPLY', maths('SUBTRACT', 1, dot.outputs[1]), 9)
        rub = maths('MULTIPLY', edge, maths('SUBTRACT', maths('MULTIPLY', tiny.outputs[0], 2.6), .72))
        colour = mix(colour, s['wear'], maths('MULTIPLY', rub, .8))
    ao = new('AmbientOcclusion', samples=24)
    ao.inputs['Distance'].default_value = shade['far']
    ramp = new('ValToRGB')
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[0].position = (*shade['dark'], 1), .1
    ramp.color_ramp.elements[1].position = .85
    link(ao.outputs['AO'], ramp.inputs[0])
    shaded = mix(colour, ramp.outputs[0], 1, 'MULTIPLY')
    rest = new('CombineColor')
    rest.inputs[0].default_value, rest.inputs[2].default_value = s['coat'], s['metal']
    link(rough, rest.inputs[1])
    end, glow, matt, shiny = new('OutputMaterial'), new('Emission'), new('BsdfDiffuse'), new('BsdfPrincipled')
    link(colour, matt.inputs['Color'])
    shiny.inputs['Metallic'].default_value, shiny.inputs['Coat Weight'].default_value, shiny.inputs['Coat Roughness'].default_value = s['metal'], s['coat'], .05
    link(shaded, shiny.inputs['Base Color'])
    link(rough, shiny.inputs['Roughness'])
    if normal:
        link(normal, shiny.inputs['Normal'])
        link(normal, matt.inputs['Normal'])

    def show(what):
        if what in ('colour', 'rest'):
            link(shaded if what == 'colour' else rest.outputs[0], glow.inputs[0])
            link(glow.outputs[0], end.inputs[0])
        else:
            link((matt if what == 'glow' else shiny).outputs[0], end.inputs[0])

    show('all')
    return m, show


def _set(node, values):
    for k, v in values.items():
        setattr(node, k, v)
    return node


# ---- All of it as one mesh ----
def unseen(eyes, turning=(), reach=.004, slope=.12):
    """Drops the triangles that none of the eyes ever sees. `turning`: {group: list of matrices} for what moves.
    Parts made of 'cover' stand for what the city puts there itself: they hide what is behind them, and go."""
    before = sum(len(q['tri']) for q in parts)
    solidp, solidt, base = [], [], 0
    for q in parts:
        if q['stuff'] == 'glass':
            continue
        solidp.append(q['p'])
        solidt.append(q['tri'] + base)
        base += len(q['p'])
    tree = BVHTree.FromPolygons(np.concatenate(solidp).tolist(), np.concatenate(solidt).tolist())
    parts[:] = [q for q in parts if q['stuff'] != 'cover']
    for q in parts:
        if q['stuff'] == 'glass':
            continue
        c = q['p'][q['tri']]
        face = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])
        area = np.linalg.norm(face, axis=1)
        face /= np.maximum(area, 1e-12)[:, None]
        spots = [c.mean(1), *(c[:, i] * .9 + c.mean(1) * .1 for i in range(3))]
        seen = np.zeros(len(c), bool)
        for eye in eyes:
            for m in dict(turning).get(q['group'], [Matrix()]):
                e = np.array(m.inverted() @ Vector(eye))
                for s in spots:
                    look = ~seen & (((e - s) * face).sum(1) > -slope * np.linalg.norm(e - s, axis=1))
                    for i in np.nonzero(look)[0]:
                        v = Vector(e - s[i])
                        far = v.length
                        v /= far
                        if tree.ray_cast(Vector(s[i]) + v * reach, v, far - reach)[0] is None:
                            seen[i] = True
        q['tri'], q['n'] = q['tri'][seen], q['n'][seen]
        if q['uv'] is not None:
            q['uv'] = q['uv'][seen]
    parts[:] = [q for q in parts if len(q['tri'])]
    print('triangles', before, 'of which seen', sum(len(q['tri']) for q in parts), flush=True)


def _join(name, chosen):
    """One Blender mesh out of parts, with their own directions and materials."""
    p, tri, n, slot, base, names = [], [], [], [], 0, sorted({q['stuff'] for q in chosen})
    for q in chosen:
        used, back = np.unique(q['tri'], return_inverse=True)
        p.append(q['p'][used])
        tri.append(back.reshape(-1, 3) + base)
        n.append(q['n'].reshape(-1, 3))
        slot.append(np.full(len(q['tri']), names.index(q['stuff'])))
        base += len(used)
    m = bpy.data.meshes.new(name)
    m.from_pydata(np.concatenate(p).tolist(), [], np.concatenate(tri).tolist())
    m.polygons.foreach_set('material_index', np.concatenate(slot))
    m.shade_smooth()
    m.normals_split_custom_set(np.concatenate(n).tolist())
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o, names


def gpu(samples=16):
    scene, prefs = bpy.context.scene, bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    scene.render.engine, scene.cycles.samples = 'CYCLES', samples
    scene.cycles.device = 'GPU' if any(d.use for d in prefs.devices) else 'CPU'


def spread(image, rounds=16):
    """Lets the colours run over the edges of their islands."""
    w, h = image.size
    v = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(v)
    v = v.reshape(h, w, 4)
    v[..., :3] *= v[..., 3:] > .5
    v[..., 3] = v[..., 3] > .5
    mean = v[..., :3][v[..., 3] > 0].mean(0)
    for _ in range(rounds):
        near = sum(np.roll(v, way, axis) for axis in (0, 1) for way in (1, -1))
        v = np.where(v[..., 3:] > 0, v, near / np.maximum(near[..., 3:], 1))
        v[..., 3] = v[..., 3] > 0
    v[..., :3] += (1 - v[..., 3:]) * mean
    v[..., 3] = 1
    image.pixels.foreach_set(v.ravel())


def lay(o, size, fine=None):
    """Spreads the skin of a mesh out on a sheet; `fine`: how much room each corner of a triangle asks for."""
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    o.data.uv_layers.new(name='sheet')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, area_weight=.2)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(o.data.loops) * 2, np.float32)
    if fine is not None:
        o.data.uv_layers.active.data.foreach_get('uv', uv)
        o.data.uv_layers.active.data.foreach_set('uv', uv * fine)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=2.5 / size, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    o.data.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 3, 2)
    a, b = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    print('sheet used', round(float(np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2), 2), flush=True)
    return np.stack([uv[..., 0], 1 - uv[..., 1]], -1)


def machine(name, glow):
    """All parts as two objects: what gets pictures, and what shines by itself (the stuffs in `glow`)."""
    for q in parts:
        q['set'] = q['stuff'] if q['stuff'] in glow else 'skin'
    o, names = _join(name, [q for q in parts if q['set'] == 'skin'])
    lamp, shines = _join(name + ' light', [q for q in parts if q['set'] != 'skin'])
    lit(lamp, shines)
    return o, names, lamp


def bake(out, name, o, names, size, shade=None, source=None, lamps=(), others=(), bumps=False, samples=16):
    """Paints the sheet of `o`: <name>-colour.png with the shade of its folds, <name>-rest.png (coat, roughness, metal),
    <name>-glow.png (what `lamps` throw on it), <name>-bumps.png. `source`: a finer mesh it takes all that from. `others`
    only throw shade."""
    shade = {'size': 1, 'far': .09, 'dark': (.05, .045, .07), **(shade or {})}
    top = source or o
    kinds = [_material(k, STUFF[k], shade) for k in names]
    for m, _ in kinds:
        top.data.materials.append(m)
    canvas = [m for m, _ in kinds]
    if source:
        canvas = [bpy.data.materials.new(name + ' picture')]
        o.data.materials.append(canvas[0])
    scene = bpy.context.scene
    scene.world = scene.world or bpy.data.worlds.new('night')
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    b = scene.render.bake
    b.use_selected_to_active, b.cage_extrusion, b.max_ray_distance = bool(source), .0025, .007
    b.margin, b.use_clear, b.normal_space = 0, True, 'TANGENT'
    b.use_pass_direct = b.use_pass_indirect = b.use_pass_color = True
    show = {q.name for q in (o, top, *others)}
    for q in scene.objects:
        q.hide_render = q.name not in show
    bpy.ops.object.select_all(action='DESELECT')
    top.select_set(True)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for what, kind, n, rays in (('colour', 'EMIT', size, samples), ('rest', 'EMIT', size // 2, 4), *([('glow', 'DIFFUSE', size // 2, 600)] if lamps else []), *([('bumps', 'NORMAL', size, 4)] if bumps else [])):
        gpu(rays)
        for q in lamps:
            q.hide_render = what != 'glow'
        im = bpy.data.images.new(f'{name}-{what}', n, n, alpha=True, is_data=True, float_buffer=what == 'glow')
        im.generated_color = (0, 0, 0, 0)
        for _, look in kinds:
            look(what)
        for m in canvas:
            q = m.node_tree.nodes.new('ShaderNodeTexImage')
            q.image = im
            m.node_tree.nodes.active = q
        bpy.ops.object.bake(type=kind)
        spread(im)
        im.filepath_raw, im.file_format = os.path.join(out, f'{name}-{what}.png'), 'PNG'
        im.save()
    for _, look in kinds:
        look('all')
    for q in scene.objects:
        q.hide_render = False


def write(file, about, uv=None, order=()):
    """`uv`: the sheet of all that gets pictures. All parts as lists of numbers: {group: {stuff: [first, count]}} into one list of corners per group."""
    k = 0
    for q in parts:
        if q['set'] == 'skin':
            q['uv'] = uv[k:k + len(q['tri'])]
            k += len(q['tri'])
    groups = {}
    for g in dict.fromkeys(q['group'] for q in parts):
        mine = [q for q in parts if q['group'] == g]
        kinds = sorted({q['set'] for q in mine}, key=lambda k: (order.index(k) if k in order else 99, k))
        sets, rows, first = {}, [], 0
        for k in kinds:
            c = [np.c_[q['p'][q['tri']].reshape(-1, 3), q['n'].reshape(-1, 3), (np.zeros((len(q['tri']) * 3, 2)) if q['uv'] is None else q['uv'].reshape(-1, 2))] for q in mine if q['set'] == k]
            c = np.concatenate(c)
            sets[k] = [first, len(c)]
            first += len(c)
            rows.append(c)
        rows = np.concatenate(rows)
        keys = np.round(rows * np.array([1e5] * 3 + [300] * 3 + [8192] * 2)).astype(np.int64)
        _, first_at, back = np.unique(keys, axis=0, return_index=True, return_inverse=True)
        back = back.reshape(-1)
        # In the order the triangles use them, which packs better.
        order_of = np.argsort(np.unique(back, return_index=True)[1])
        rank = np.empty(len(order_of), int)
        rank[order_of] = np.arange(len(order_of))
        at_ = first_at[order_of]
        groups[g] = {'sets': sets, 'position': rows[at_, :3].round(6).ravel().tolist(), 'normal': rows[at_, 3:6].round(5).ravel().tolist(), 'uv': rows[at_, 6:].round(6).ravel().tolist(), 'index': rank[back].tolist()}
        print(g, len(at_), 'corners', len(back) // 3, 'triangles', {k: v[1] // 3 for k, v in sets.items()}, flush=True)
    with open(file, 'w') as f:
        json.dump({'about': about, 'groups': groups}, f)


def empty():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)


#: What the lights look like in Blender.
SHINE = {'pink': (1.1, .18, .65), 'cyan': (.15, .85, 1.1), 'white': (2.2, 2.4, 2.6), 'red': (1, .05, .05), 'chevrons': (.3, .06, .2), 'screen': (.02, .11, .14), 'light': (1, 1, 1),
         'head': (2.2, 2.3, 2.5), 'glow': (.35, .9, 1.25), 'window': (1.9, 1.35, .7)}


def lit(o, names):
    """Lets the lights shine and the glass be glass."""
    # Taking the materials away makes every face forget which one it had.
    which = np.empty(len(o.data.polygons), np.int32)
    o.data.polygons.foreach_get('material_index', which)
    o.data.materials.clear()
    for k in names:
        m = bpy.data.materials.new(k)
        b = m.node_tree.nodes['Principled BSDF']
        if k == 'glass':
            b.inputs['Base Color'].default_value, b.inputs['Alpha'].default_value, b.inputs['Roughness'].default_value = (.1, .06, .16, 1), .25, .05
        else:
            b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (*SHINE[k.split()[0]], 1), .45 if 'dim' in k else 1
        o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', which)


def save(file):
    """The machine to open in Blender, upright and lit."""
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and not o.parent:
            o.hide_render = False
            o.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'X') @ o.matrix_world
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(file), compress=True)
