"""Models one face of a pillar of Khuê Văn Các in Blender: whitewashed brick, a sunk panel, in it the dragon of carving.py.

blender --background --factory-startup --python pillar.py -- <folder> [<file.blend>]
Writes face.png (the face as the light falls on it) and face.json (a light mesh of it) into the folder, and keeps the
model as a Blender file if asked to. build.mjs packs them for the city.
"""
import json
import os
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from carving import PANEL, blur, carve  # noqa: E402

out, *keep = sys.argv[sys.argv.index('--') + 1:]
# The face in units of the carving, and where the panel lies on it; `CITY` is how big a unit is in the city.
FACE, AT, CITY = (149, 526), (24.5, 19), 4.2 / 149
S, SUNK, DEEP, TRIANGLES, PICTURE = 6, 5, 6.6, 3600, 576
rng = np.random.default_rng(1805)

W, H = FACE[0] * S, FACE[1] * S
y, x = (np.indices((H, W)) + .5) / S
px, py = x - AT[0], y - AT[1]


def rounded(x0, x1, y0, y1, r):
    """How far a spot lies outside a rectangle with rounded corners."""
    dx, dy = np.abs(px - (x0 + x1) / 2) - (x1 - x0) / 2 + r, np.abs(py - (y0 + y1) / 2) - (y1 - y0) / 2 + r
    return np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0) - r


def cloudy(*sizes):
    """Soft random blotches between 0 and 1."""
    n = sum(blur(rng.standard_normal((H // 6, W // 6)), r / 6 * S) * r for r in sizes)
    n = np.kron((n - n.min()) / (n.max() - n.min()), np.ones((6, 6)))
    return blur(np.pad(n, ((0, H - n.shape[0]), (0, W - n.shape[1])), mode='edge'), 3)


# ---- The stone: a panel with stepped corners, sunk into the face, and the carving in it ----
inside = np.clip(.5 - np.minimum(rounded(10, 90, 0, PANEL[1], 7), rounded(0, 100, 13, PANEL[1] - 13, 6)) / .9, 0, 1)
stone = np.zeros((H, W))
top, left = int(AT[1] * S), int(AT[0] * S)
stone[top:top + PANEL[1] * S, left:left + PANEL[0] * S] = carve(S) * DEEP
grain = blur(rng.standard_normal((H, W)), 2)
chips = np.clip((cloudy(1.5, 3) - .72) * 14, 0, 1)
high = inside * (stone - SUNK) + (cloudy(4, 9) - .5) * .7 + grain / grain.std() * .025 - chips * .4
high *= np.clip(np.minimum(x, FACE[0] - x) / 1.5, 0, 1)  # the faces meet at the corners

# ---- Its colour: old whitewash, dirt in the hollows, damp climbing up from the ground, rain from above, bare plaster ----
hollow = np.clip((blur(high, 1.4 * S) - high) / 2.2, 0, 1)
damp = np.clip((y - FACE[1] + 92) / 85 + 1.5 * (cloudy(1.5, 4, 9) - .5), 0, 1) * np.clip((y - FACE[1] + 135) / 60, 0, 1)
reach = np.interp(np.arange(W), np.arange(0, W + 24, 12), rng.random(W // 12 + 2 + (W % 12 > 0)) ** 2 * 150 + 12)
rain = np.clip(1 - y / reach, 0, 1) * (.4 + .6 * cloudy(2, 6))
worn = blur(rng.standard_normal((H // 24, W // 6)), 1.6)
worn = blur(np.pad(np.kron(worn / worn.std(), np.ones((24, 6))), ((0, H % 24), (0, W % 6)), mode='edge'), 6)
bare = np.clip(worn * 1.4 - .5, 0, 1) * np.clip(1.15 - np.minimum(x, FACE[0] - x) / 13, 0, 1)
colour = np.array((.82, .8, .76)) * (1 + .16 * (cloudy(2, 6, 20) - .5) + grain / grain.std() * .012)[..., None]
for how, c in [(.55 * bare, (.55, .44, .33)), (.42 * rain, (.27, .27, .25)), (.7 * hollow, (.3, .28, .24)), (.85 * damp, (.13, .135, .11))]:
    colour += (np.array(c) - colour) * how[..., None]


def grid(step, name):
    """The face as a mesh with a corner every `step` pixels: x to the right, z up, its front towards -y."""
    rows, cols = np.unique(np.r_[0:H:step, H - 1]), np.unique(np.r_[0:W:step, W - 1])
    r, c = np.meshgrid(rows, cols, indexing='ij')
    u, v = c / (W - 1), 1 - r / (H - 1)
    at = np.stack([(u - .5) * FACE[0], -high[r, c], v * FACE[1]], -1).reshape(-1, 3) * CITY
    n, m = len(rows), len(cols)
    a = (np.arange(n - 1)[:, None] * m + np.arange(m - 1)).ravel()
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(at, [], np.stack([a + m, a + m + 1, a + 1, a], -1).tolist())
    mesh.uv_layers.new()
    loops = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get('vertex_index', loops)
    mesh.uv_layers[0].data.foreach_set('uv', np.stack([u.ravel(), v.ravel()], -1)[loops].ravel())
    mesh.shade_smooth()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return o


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
face = grid(2, 'Pillar face')
picture = bpy.data.images.new('Whitewash', W, H, alpha=False)
picture.pixels.foreach_set(np.dstack([colour, np.ones((H, W))])[::-1].astype(np.float32).ravel())
picture.pack()
mat = bpy.data.materials.new('Whitewash')
mat.use_nodes = True
tex, skin = mat.node_tree.nodes.new('ShaderNodeTexImage'), mat.node_tree.nodes['Principled BSDF']
tex.image = picture
mat.node_tree.links.new(tex.outputs['Color'], skin.inputs['Base Color'])
skin.inputs['Roughness'].default_value = .9
face.data.materials.append(mat)

# ---- Light from above on the side the dragon looks to, and a dim sky ----
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
sun.data.energy, sun.data.angle = 3.4, .16
sun.rotation_euler = (np.radians(48), 0, np.radians(-52))
scene.collection.objects.link(sun)
scene.world = bpy.data.worlds.new('Sky')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .42

cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
cam.data.type, cam.data.ortho_scale = 'ORTHO', FACE[1] * CITY
cam.location, cam.rotation_euler = (0, -10, FACE[1] * CITY / 2), (np.pi / 2, 0, 0)
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = PICTURE, round(PICTURE * FACE[1] / FACE[0])
scene.render.engine, scene.cycles.samples, scene.cycles.use_denoising = 'CYCLES', 96, True
scene.view_settings.view_transform = 'Standard'
gpu = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
    try:
        gpu.compute_device_type = kind
    except TypeError:
        continue
    gpu.get_devices()
    if any(d.type == kind for d in gpu.devices):
        for d in gpu.devices:
            d.use = d.type == kind
        scene.cycles.device = 'GPU'
        break
scene.render.filepath = os.path.join(out, 'face.png')
bpy.ops.render.render(write_still=True)

# ---- The same face with as few triangles as show its shape ----
light = grid(4, 'Pillar face, light')
less = light.modifiers.new('Less', 'DECIMATE')
less.ratio, less.use_collapse_triangulate = TRIANGLES / (2 * len(light.data.polygons)), True
mesh = light.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
mesh.calc_loop_triangles()
at = np.array([v.co for v in mesh.vertices]) / CITY
u, v = np.clip(at[:, 0] / FACE[0] + .5, 0, 1), np.clip(at[:, 2] / FACE[1], 0, 1)
smooth = blur(high, .8 * S)
dv, du = np.gradient(smooth, 1 / S)
r, c = np.minimum(((1 - v) * H).astype(int), H - 1), np.minimum((u * W).astype(int), W - 1)
way = np.stack([-du[r, c], dv[r, c], np.ones(len(r))], -1)
way /= np.linalg.norm(way, axis=1)[:, None]
sides = [list(t.vertices) for t in mesh.loop_triangles]
json.dump({
    # Across -1..1, up 0..1, and how far the farthest spot stands out of the face.
    'size': [FACE[0] * CITY, FACE[1] * CITY, float(np.abs(at[:, 1]).max() * CITY)],
    'position': np.stack([u * 2 - 1, v, -at[:, 1] / np.abs(at[:, 1]).max()], -1).round(5).ravel().tolist(),
    'normal': way.round(4).ravel().tolist(),
    'uv': np.stack([u, 1 - v], -1).round(5).ravel().tolist(),
    'index': [i for t in sides for i in t],
}, open(os.path.join(out, 'face.json'), 'w'))
print('triangles', len(sides), 'corners', len(at), 'stands out', at[:, 1].min() * CITY, at[:, 1].max() * CITY)
light.location.x = FACE[0] * CITY * 1.2
if keep:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(keep[0]))
