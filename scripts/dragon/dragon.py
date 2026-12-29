"""Sculpts the head and the legs of the dragon in Blender and lays the sculpture as pictures over a light mesh.

blender --background --factory-startup --python dragon.py -- <folder> [<file.blend>]
shape.py says what it looks like. Here it becomes a mesh of about a million corners, gets its skin, its scales and its red
lacquer and gold leaf, and is baked: colour.png, normal.png (directions in the space of each piece) and dragon.json (the
light mesh) go into the folder. Only the left half of every piece is made, the city mirrors it.
"""
import json
import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils.kdtree import KDTree

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shape  # noqa: E402
from shape import BONE, FLESH, GOLD, HORN, SKIN  # noqa: E402

out, *keep = sys.argv[sys.argv.index('--') + 1:]
PICTURE = 2048
#: The box around each piece, the size of its cells, how many triangles the city gets, how much of the picture it earns.
PIECES = {
    'head': ((-.05, -1.5, -4.9), (3.2, 3.3, 5.0), .014, 7600, 1.5),
    'antler': ((-.05, .8, -7.3), (3.9, 6.6, .5), .02, 1500, .9),
    'jaw': ((-.05, -1.5, -1.9), (1.8, 1.1, 4.4), .014, 3200, 1.4),
    'upper': ((-.05, -4.8, -1.9), (1.7, 2.2, 1.9), .014, 420, 1),
    'fore': ((-.05, -4, -1.2), (1.2, 1.1, 1.5), .013, 340, 1),
    'foot': ((-.05, -2.9, -2.8), (2.9, .8, 4.2), .013, 1200, 1.2),
}
rng = np.random.default_rng(2024)
#: numpy lets go of Python while it counts, so pieces that only count can run side by side.
together = ThreadPoolExecutor(6).map
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
mix = lambda a, b, t: np.asarray(a) + (np.asarray(b) - np.asarray(a)) * (t[:, None] if np.ndim(t) else t)


def surface(name):
    """The skin of a piece as points and quads. Only the blocks its surface runs through are looked at closely."""
    lo, hi, h = np.array(PIECES[name][0]), np.array(PIECES[name][1]), PIECES[name][2]
    f, B = getattr(shape, name), 8
    n = np.ceil((hi - lo) / h / B).astype(int)
    block = np.stack(np.meshgrid(*map(np.arange, n), indexing='ij'), -1).reshape(-1, 3)
    half = h * B * .87
    d = f(*(lo + (block * B + (B - 1) / 2) * h).T.astype(np.float32), near=half * 1.4).d
    v = np.where(d.reshape(n) > 0, 9, -9).astype(np.float32)
    for axis in range(3):
        v = np.repeat(v, B, axis)
    cell = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing='ij'), -1).reshape(-1, 3)
    at = (block[np.abs(d) < half * 1.5][:, None] * B + cell[None]).reshape(-1, 3)
    v[tuple(at.T)] = f(*(lo + at * h).T.astype(np.float32)).d
    grid = openvdb.FloatGrid(9.0)
    grid.copyFromArray(v)
    p, quads = grid.convertToQuads(0.0)
    return p * h + lo, quads


def mesh(name, p, quads):
    """x, y, z of the city become x, -z, y of Blender. Cut in the middle, only the half with x >= 0 stays."""
    m = bpy.data.meshes.new(name)
    m.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], -1), [], quads)
    b = bmesh.new()
    b.from_mesh(m)
    bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=1e-5, plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
    b.to_mesh(m)
    b.free()
    m.shade_smooth()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def read(m):
    p, n = np.empty(len(m.vertices) * 3), np.empty(len(m.vertices) * 3)
    m.vertices.foreach_get('co', p)
    m.vertices.foreach_get('normal', n)
    return [np.stack([a[:, 0], a[:, 2], -a[:, 1]], -1) for a in (p.reshape(-1, 3), n.reshape(-1, 3))]


def smoothed(m, v, rounds):
    """Every corner takes the mean of its neighbours, over and over."""
    e = np.empty(len(m.edges) * 2, int)
    m.edges.foreach_get('vertices', e)
    a, b = e.reshape(-1, 2).T
    deg = np.bincount(np.r_[a, b], minlength=len(v))
    for _ in range(rounds):
        v = np.stack([np.bincount(a, c[b], len(v)) + np.bincount(b, c[a], len(v)) for c in v.T], -1) / deg[:, None]
    return v


def cells(p, size):
    """Distance to the border between random cells: 0 on it, about 1 in the middle of a cell."""
    q = p / size
    base, d1, d2 = np.floor(q - .5), np.full(len(p), 9.), np.full(len(p), 9.)
    for i in range(8):
        c = base + [i & 1, i >> 1 & 1, i >> 2]
        r = np.sin(c @ np.array([[127.1, 269.5, 113.5], [311.7, 183.3, 271.9], [74.7, 246.1, 124.6]])) * 43758.5453
        d = np.linalg.norm(c + .5 + (r - np.floor(r) - .5) * .75 - q, axis=1)
        d1, d2 = np.minimum(d1, d), np.minimum(np.maximum(d1, d), d2)
    return np.clip((d2 - d1) * 1.4, 0, 1)


def cloudy(p, size):
    """Soft random patches between 0 and 1."""
    return .5 + .5 * sum(np.sin(p @ w / size + s) for w, s in zip(rng.normal(size=(7, 3)), rng.random(7) * 6)) / 3.2


def tiles(p, n, flow, size):
    """Scales that lie over each other like tiles, tips along `flow`: height, how close to a tip (0..1), a number of its own."""
    f = np.asarray(flow) - n * (n @ np.asarray(flow))[:, None]
    f /= np.linalg.norm(f, axis=1)[:, None] + 1e-9
    some = rng.permutation(len(p))[:24000]
    grid, seeds = {}, []
    for i in some:  # no two seeds closer than a scale is wide
        s = size[i]
        key = tuple((p[i] / .5).astype(int))
        near = [j for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) for j in grid.get((key[0] + a, key[1] + b, key[2] + c), ())]
        if all(((p[i] - p[j]) ** 2).sum() > (1.18 * s) ** 2 for j in near):
            grid.setdefault(key, []).append(i)
            seeds.append(i)
    seeds = np.array(seeds)
    at = p[seeds]
    for _ in range(5):  # then they settle into even rows
        t = KDTree(len(at))
        for j, c in enumerate(at):
            t.insert(c, j)
        t.balance()
        own = np.array([t.find(c)[1] for c in p[some]])
        count = np.bincount(own, minlength=len(at))
        mean = np.stack([np.bincount(own, c, len(at)) for c in p[some].T], -1) / np.maximum(count, 1)[:, None]
        at = np.where(count[:, None] > 0, mean, at)
    t, ground = KDTree(len(at)), KDTree(len(some))
    for j, c in enumerate(p[some]):
        ground.insert(c, j)
    ground.balance()
    home = some[[ground.find(c)[1] for c in at]]
    for j, c in enumerate(p[home]):
        t.insert(c, j)
    t.balance()
    near = np.array([[q[1] for q in t.find_n(c, 9)] for c in p])
    high, rim, own = np.zeros(len(p)), np.zeros(len(p)), np.zeros(len(p))
    tint = rng.random(len(home))
    for j in near.T:
        c, s, along = p[home[j]], size[home[j]], f[home[j]]
        side = np.cross(n[home[j]], along)
        u, v = ((p - c) * along).sum(1) / s, ((p - c) * side).sum(1) / s
        tip = .98 - .75 * v * v
        h = (.4 + .3 * u + .12 * (1 - np.abs(v))) * .26 * s * step(0, .1, tip - u) * step(1, .86, np.abs(v))
        h[(u > tip) | (np.abs(v) > 1) | (u < -1.25) | ((n * n[home[j]]).sum(1) < .2)] = 0
        up = h > high
        high[up], rim[up], own[up] = h[up], step(.34, .06, (tip - u)[up]), tint[j[up]]
    return high, rim, own


RED, DEEP, BRIGHT, LEAF, CREAM = (.56, .03, .018), (.17, .006, .012), (.86, .12, .03), (1, .55, .12), (.92, .64, .3)


def finish(name, o):
    """Skin, scales, grain and colour for the fine mesh."""
    m = o.data
    p, n = read(m)
    # The cells it was cut from leave faint terraces: smooth them, but not along the cut, which would shrink.
    soft = smoothed(m, p, 6)
    soft[p[:, 0] < .06] = p[p[:, 0] < .06]
    m.vertices.foreach_set('co', np.stack([soft[:, 0], -soft[:, 2], soft[:, 1]], -1).ravel())
    m.update()
    p, n = read(m)
    what = getattr(shape, name)(*p.T.astype(np.float32)).what
    skin, gold, horn = what == SKIN, what == GOLD, what == HORN
    leg = name in ('upper', 'fore', 'foot')
    high, rim, own, bare = np.zeros(len(p)), np.zeros(len(p)), np.full(len(p), .5), np.ones(len(p))
    if leg:
        # Small scales towards the toes, none on the soles.
        size = {'upper': .3 - .1 * step(-1, -4, p[:, 1]), 'fore': .21 - .05 * step(0, -3.3, p[:, 1]), 'foot': np.full(len(p), .15)}[name]
        bare = step(-.55, -.8, n[:, 1]) if name == 'foot' else np.zeros(len(p))
        where, flow = skin, (0, -1, .15) if name != 'foot' else (0, -.35, 1)
    elif name == 'head':
        # The face is smooth, scales begin behind the cheeks and grow towards the neck.
        bare = step(-1.75, -.95, p[:, 2] + .25 * np.sin(p[:, 1] * 3))
        size, where, flow = .2 + .12 * step(-1.2, -3.2, p[:, 2]), skin & (p[:, 2] < -.8), (0, 0, -1)
    if leg or name == 'head':
        i = np.nonzero(where)[0]
        high[i], rim[i], own[i] = tiles(p[i], n[i], flow, size[i])
        high, rim = high * (1 - bare), rim * (1 - bare)
    # Leather with fine pores on the bare skin, hammered leaf on the gold, furrows along the horn.
    pores = cells(p, .07) * .012 + cells(p + 3, .17) * .02
    high += np.where(skin, pores * bare, 0) + np.where(gold, .02 * cloudy(p, .22), 0)
    if horn.any() and name == 'antler':
        a = p @ np.array([[1., .2, 0], [0, .35, .5], [.2, .25, .4]]).T
        high += np.where(horn, .035 * np.abs(np.sin(a[:, 0] * 9 + 2 * np.sin(a[:, 1] * 2.1))) * step(6.2, 3, p[:, 1]) + .05 * cloudy(p, .16) * step(5, 2, p[:, 1]), 0)
    # What stands out from its surroundings, and what lies deep.
    rough = ((p - smoothed(m, p, 60)) * n).sum(1)
    a = np.cross(n, (.31, .87, .39))
    a /= np.linalg.norm(a, axis=1)[:, None]
    b = np.cross(n, a)
    bulge = sum(together(lambda w: getattr(shape, name)(*(p + w).T.astype(np.float32), near=.25).d, (a * .17, -a * .17, b * .17, -b * .17))) / 4
    up, low = step(.012, .055, bulge + rough), step(0, -.045, bulge + rough)
    patch, grain = cloudy(p, .5), cloudy(p, .09)

    c = mix(RED, BRIGHT, step(.2, 1, .75 * up + .5 * patch * (1 - low)))
    c = mix(c, DEEP, .8 * low)
    c *= (.75 + .5 * own)[:, None]
    # Gold leaf on the tips of the scales and on every ridge, rubbed off here and there.
    c = mix(c, LEAF, np.clip(rim * .95 + bare * step(.035, .085, bulge) * step(.3, .75, grain * .7 + .5 * patch) * .8, 0, 1))
    # The throat is pale like the belly.
    if name in ('head', 'jaw'):
        c = mix(c, CREAM, .85 * step(-.35, -.8, n[:, 1]) * (step(-.8, -1.6, p[:, 2]) if name == 'head' else step(-.6, -.85, p[:, 1])))
    if name == 'foot':
        c = mix(c, CREAM, .8 * bare)
    c = np.where(gold[:, None], mix(mix(LEAF, (1, .68, .24), up), (.45, .05, .02), .9 * low) * (.88 + .18 * grain)[:, None], c)
    c = np.where((what == FLESH)[:, None], mix((.5, .035, .045), (.68, .1, .1), up), c)
    c = np.where((what == BONE)[:, None], mix((.95, .9, .76), (.62, .4, .2), step(.12, 0, np.abs(p[:, 1] + .12))), c)
    if name == 'antler':
        c = mix(mix((.24, .09, .035), (.72, .5, .26), step(1.6, 4.6, p[:, 1] + .6 * patch)), (.97, .87, .66), step(3.6, 6.4, p[:, 1])) * (.7 + .5 * step(-.02, .03, rough))[:, None]
    if name == 'foot':
        far = np.minimum.reduce([np.linalg.norm(p - np.array(t[2]), axis=1) for t in shape.TOES])
        c = np.where(horn[:, None], mix((.5, .27, .1), (.07, .045, .04), step(.1, .9, far)), c)
    p = p + n * high[:, None]
    p[:, 0] = np.where(p[:, 0] < 1e-4, 0, p[:, 0])
    m.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], -1).ravel())
    m.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[np.clip(c, 0, 1), np.ones(len(p))].ravel())
    m.update()


def light(name, o):
    """The mesh the city gets."""
    q = bpy.data.objects.new(name + ' light', o.data.copy())
    bpy.context.scene.collection.objects.link(q)
    d = q.modifiers.new('less', 'DECIMATE')
    d.ratio = PIECES[name][3] / (len(o.data.polygons) * 2)
    with bpy.context.temp_override(object=q, active_object=q, selected_objects=[q]):
        bpy.ops.object.modifier_apply(modifier='less')
    b = bmesh.new()
    b.from_mesh(q.data)
    bmesh.ops.triangulate(b, faces=b.faces[:])
    for e in b.edges:  # the cut stays exactly in the middle
        if e.is_boundary:
            for w in e.verts:
                w.co.x = 0
    b.to_mesh(q.data)
    b.free()
    q.data.shade_smooth()
    return q


def spread(image, rounds=24):
    """Lets the colours run over the edges of their islands, and into the few spots no ray has found.

    The margin Blender can make itself would run over the pieces baked before."""
    v = np.empty(PICTURE * PICTURE * 4, np.float32)
    image.pixels.foreach_get(v)
    v = v.reshape(PICTURE, PICTURE, 4)
    v[..., :3] *= v[..., 3:] > .5
    v[..., 3] = v[..., 3] > .5
    for _ in range(rounds):
        near = sum(np.roll(v, way, axis) for axis in (0, 1) for way in (1, -1))
        v = np.where(v[..., 3:] > 0, v, near / np.maximum(near[..., 3:], 1))
        v[..., 3] = v[..., 3] > 0
    v[..., :3] += (1 - v[..., 3:]) * .5
    v[..., 3] = 1
    image.pixels.foreach_set(v.ravel())


def only(*objects, active):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene
fine, thin = {}, {}
for name, skin in zip(PIECES, together(surface, PIECES)):
    fine[name] = mesh(name, *skin)
    thin[name] = light(name, fine[name])
    finish(name, fine[name])
    print(name, len(fine[name].data.vertices), 'corners, light', len(thin[name].data.polygons), flush=True)

# One picture for all pieces.
bpy.ops.object.select_all(action='DESELECT')
for name, o in thin.items():
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(75), island_margin=0, area_weight=.4)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode='OBJECT')
for name, o in thin.items():
    uv = np.empty(len(o.data.loops) * 2, np.float32)
    o.data.uv_layers.active.data.foreach_get('uv', uv)
    o.data.uv_layers.active.data.foreach_set('uv', uv * PIECES[name][4])
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.003, shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')

# ---- Bake: colour with the shade of its own folds, then directions ----
skin = bpy.data.materials.new('dragon')
t = skin.node_tree
t.nodes.clear()
col, ao, warm, dark, glow, end = (t.nodes.new('ShaderNode' + k) for k in ('Attribute', 'AmbientOcclusion', 'ValToRGB', 'Mix', 'Emission', 'OutputMaterial'))
col.attribute_name = 'Col'
ao.inputs['Distance'].default_value, ao.samples = .7, 32
# Folds go dark red, not black.
warm.color_ramp.elements[0].color, warm.color_ramp.elements[0].position = (.2, .05, .04, 1), .08
warm.color_ramp.elements[1].position = .92
dark.data_type, dark.blend_type = 'RGBA', 'MULTIPLY'
dark.inputs['Factor'].default_value = 1
t.links.new(ao.outputs['AO'], warm.inputs[0])
t.links.new(col.outputs['Color'], dark.inputs['A'])
t.links.new(warm.outputs['Color'], dark.inputs['B'])
t.links.new(dark.outputs['Result'], glow.inputs['Color'])
t.links.new(glow.outputs[0], end.inputs['Surface'])
for o in fine.values():
    o.data.materials.append(skin)
paint = bpy.data.materials.new('picture')
slot = paint.node_tree.nodes.new('ShaderNodeTexImage')
paint.node_tree.nodes.active = slot
for o in thin.values():
    o.data.materials.append(paint)
    o.hide_render = True
# The other half throws shade too.
for o in fine.values():
    q = bpy.data.objects.new(o.name + ' right', o.data)
    q.scale.x = -1
    scene.collection.objects.link(q)
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
gpu = [d for d in prefs.devices if d.type == 'OPTIX']
for d in prefs.devices:
    d.use = d.type == 'OPTIX'
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU' if gpu else 'CPU'
scene.cycles.samples = 16
b = scene.render.bake
b.use_selected_to_active, b.cage_extrusion, b.max_ray_distance, b.margin, b.use_clear = True, .09, .24, 0, False
b.normal_space, b.normal_r, b.normal_g, b.normal_b = 'OBJECT', 'POS_X', 'POS_Z', 'NEG_Y'
#: What shades what: the jaw hangs a little open in the head, the pieces of the leg do not touch.
shade = {'head': ('head', 'antler', 'jaw'), 'antler': ('head', 'antler'), 'jaw': ('jaw', 'head')}
for kind in ('EMIT', 'NORMAL'):
    image = bpy.data.images.new(kind, PICTURE, PICTURE, alpha=True, is_data=True)
    image.generated_color = (0, 0, 0, 0)
    slot.image = image
    for name, o in thin.items():
        for k, f in fine.items():
            for q in (f, bpy.data.objects[k + ' right']):
                q.hide_render = k not in shade.get(name, (name,))
                if k == 'jaw':
                    q.location, q.rotation_euler = ((0, .2, -.5), (.35, 0, 0)) if name != 'jaw' else ((0, 0, 0), (0, 0, 0))
                if k == 'head':
                    q.location = (0, -.2, .5) if name == 'jaw' else (0, 0, 0)
        o.hide_render = False
        only(fine[name], bpy.data.objects[name + ' right'], o, active=o)
        bpy.ops.object.bake(type=kind)
        o.hide_render = True
    spread(image)
    image.filepath_raw = os.path.join(out, {'EMIT': 'colour.png', 'NORMAL': 'normal.png'}[kind])
    image.file_format = 'PNG'
    image.save()

# ---- The light mesh: a corner for every pair of place and spot in the picture ----
parts = {}
for part, names in {'head': ('head', 'antler'), 'jaw': ('jaw',), 'upper': ('upper',), 'fore': ('fore',), 'foot': ('foot',)}.items():
    position, uv, index = [], [], []
    for name in names:
        m = thin[name].data
        p, _ = read(m)
        loops, spots = np.empty(len(m.loops), int), np.empty(len(m.loops) * 2)
        m.loops.foreach_get('vertex_index', loops)
        m.uv_layers.active.data.foreach_get('uv', spots)
        spots = np.round(spots.reshape(-1, 2) * 8192).astype(int)
        spots[:, 1] = 8192 - spots[:, 1]
        pair, back = np.unique(np.c_[loops, spots], axis=0, return_inverse=True)
        index.append(back.reshape(-1) + sum(map(len, position)))
        position.append(p[pair[:, 0]])
        uv.append(pair[:, 1:] / 8192)
    # In the order the triangles use them, which packs better.
    index, position, uv = np.concatenate(index), np.concatenate(position), np.concatenate(uv)
    first = np.unique(index, return_index=True)[1]
    order = np.argsort(first)
    rank = np.empty(len(order), int)
    rank[order] = np.arange(len(order))
    parts[part] = {'position': position[order].round(5).ravel().tolist(), 'uv': uv[order].ravel().tolist(), 'index': rank[index].tolist()}
    print(part, len(order), 'corners', len(index) // 3, 'triangles')
with open(os.path.join(out, 'dragon.json'), 'w') as f:
    json.dump({'parts': parts, 'eye': [*shape.EYE, shape.EYE_R, shape.GAZE]}, f)
if keep:
    # To look at: the jaw open in the head, a leg beside it, everything lit.
    shiny = t.nodes.new('ShaderNodeBsdfPrincipled')
    shiny.inputs['Roughness'].default_value = .35
    t.links.new(dark.outputs['Result'], shiny.inputs['Base Color'])
    t.links.new(shiny.outputs[0], end.inputs['Surface'])
    for o in thin.values():
        o.hide_set(True)
    for name, at, turn in (('head', (0, 0, 0), 0), ('antler', (0, 0, 0), 0), ('jaw', (0, .2, -.5), .35), ('upper', (7, 0, 1), 0), ('fore', (7, 0, -2.7), 0), ('foot', (7, 0, -6.05), 0)):
        for o in (fine[name], bpy.data.objects[name + ' right']):
            o.location, o.rotation_euler, o.hide_render = at, (turn, 0, 0), False
    amber = bpy.data.materials.new('eye')
    amber.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.9, .3, .02, 1)
    for side in (-1, 1):
        x, y, z = shape.EYE
        bpy.ops.mesh.primitive_uv_sphere_add(radius=shape.EYE_R, location=(side * x, -z, y))
        bpy.context.object.name = 'eye'
        bpy.context.object.data.shade_smooth()
        bpy.context.object.data.materials.append(amber)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(keep[0]), compress=True)
