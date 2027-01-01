"""Bakes the studio light into one lightmap and one floor picture, then exports the web model.

blender -b blender/portfolio.blend --python-exit-code 1 -P blender/bake.py
Reads portfolio.blend, writes blender/baked/*.png and blender/baked/set.glb. Does not change portfolio.blend.
"""
import sys
import time
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import studio

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "baked"
OUT.mkdir(exist_ok=True)
LM_SIZE, FLOOR_SIZE, FLOOR_AREA = 2048, 2560, 26
LM_MAX = 1.5
scene = bpy.context.scene
studio.use_gpu(scene)
studio.world(scene)
t0 = time.time()

OWN_LIGHT = ("cable_", "cord", "mv_leds", "mv_film", "floor")  # lit live in the browser
meshes = [o for o in scene.objects if o.type == "MESH"]
baked = [o for o in meshes if not o.name.startswith(OWN_LIGHT)]


def select(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


# second UV set, one shared atlas
for o in baked:
    layer = o.data.uv_layers.new(name="LM")
    o.data.uv_layers.active = layer
select(baked)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=1.05, island_margin=0, area_weight=.2)
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(shape_method="CONCAVE", margin_method="ADD", margin=.0013, rotate=True, scale=True)
bpy.ops.object.mode_set(mode="OBJECT")
print("unwrapped", round(time.time() - t0, 1))

# joined copies to bake, so the scene is only sent to the GPU once per bake
copies = []
for o in baked:
    c = o.copy()
    c.data = o.data.copy()
    c.matrix_world = o.matrix_world
    scene.collection.objects.link(c)
    c.parent = None
    c.matrix_world = o.matrix_world
    copies.append(c)
    o.hide_render = True


def join(objs):
    select(objs)
    bpy.ops.object.join()
    one = bpy.context.view_layer.objects.active
    one.data.uv_layers.active = one.data.uv_layers["LM"]
    return one


# the sliders move on the website: no shadow of them may stay behind on the console (the engine gives each one its own)
moving = [c for c in copies if c.name.startswith("mv_fader")]
fixed = [c for c in copies if not c.name.startswith("mv_fader")]
sliders, body = join(moving), join(fixed)
sliders.visible_shadow = sliders.visible_diffuse = sliders.visible_glossy = False

scene.cycles.samples = 768
scene.cycles.use_denoising = False
scene.render.bake.use_pass_direct = scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = False
scene.render.bake.margin = 6


def bake(obj, size, name):
    img = bpy.data.images.new(name, size, size, float_buffer=True, alpha=True)
    img.colorspace_settings.name = "Linear Rec.709"
    for m in {s.material for s in obj.material_slots if s.material}:
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Metallic"].default_value = 0
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = img
        m.node_tree.nodes.active = n
    select([obj])
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, use_clear=True)
    px = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(size, size, 4)


def encode(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055)


def save(rgb, path):
    h, w, _ = rgb.shape
    img = bpy.data.images.new(path.stem, w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel())
    img.filepath_raw, img.file_format = str(path), "PNG"
    img.save()


lm = bake(body, LM_SIZE, "lightmap")
scene.render.bake.margin = 2
own = bake(sliders, LM_SIZE, "sliders")
scene.render.bake.margin = 6
lm = np.where(own[..., 3:] > 0, own, lm)
print("lightmap", round(time.time() - t0, 1), "max", lm[..., :3].max(), "p99", np.percentile(lm[..., :3][lm[..., 3] > 0], 99))
save(encode(lm[..., :3] / LM_MAX), OUT / "lightmap.png")

# floor: only the part with shadows on it, as a ratio of the undisturbed floor
bpy.data.objects.remove(body)
bpy.data.objects.remove(sliders)
for o in baked:
    o.hide_render = False
floor = bpy.data.objects["floor"]
bpy.ops.mesh.primitive_plane_add(size=FLOOR_AREA, location=(0, 0, .0005))
patch = bpy.context.object
patch.data.materials.append(floor.data.materials[0])
floor.hide_render = True
scene.cycles.samples = 400
for o in scene.objects:  # the last stretch of cable is not there until the ring closes
    if o.name in {"cable_5", "last_plugs"}:
        o.hide_render = True
fl = bake(patch, FLOOR_SIZE, "floor")[..., :3]
edge = np.concatenate([fl[:40].reshape(-1, 3), fl[-40:].reshape(-1, 3), fl[:, :40].reshape(-1, 3)])
ref = np.median(edge, 0)
print("floor", round(time.time() - t0, 1), "reference", ref)
ratio = fl / ref
yy, xx = np.mgrid[0:FLOOR_SIZE, 0:FLOOR_SIZE] / (FLOOR_SIZE - 1) * 2 - 1
fade = np.clip((1 - np.maximum(np.abs(xx), np.abs(yy))) / .06, 0, 1)[..., None]
fade = fade * fade * (3 - 2 * fade)
save(encode(1 - (1 - np.minimum(ratio, 1)) * fade), OUT / "floor.png")
bpy.data.objects.remove(patch)
for o in scene.objects:
    o.hide_render = False

# export: geometry, both UV sets and hierarchy; the website owns materials and textures
for o in baked:
    o.hide_render = False
for m in bpy.data.materials:
    for n in [n for n in m.node_tree.nodes if n.type in {"TEX_IMAGE", "BUMP"}]:
        m.node_tree.nodes.remove(n)
floor.hide_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT / "set.glb"), export_format="GLB", use_visible=True, export_yup=True,
                          export_texcoords=True, export_normals=True, export_tangents=False, export_morph=True,
                          export_morph_normal=True, export_animations=False, export_lights=False, export_cameras=False)
print("done", round(time.time() - t0, 1))
