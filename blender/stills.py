"""Finished pictures for phones, tablets and everyone who does not get the live scene.

blender -b blender/portfolio.blend --python-exit-code 1 -P blender/stills.py -- [tall|wide] [names...]
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import studio
from kit import linear

OUT = Path(__file__).resolve().parent / "stills"
OUT.mkdir(exist_ok=True)
args = sys.argv[sys.argv.index("--") + 1:]
kind, names = args[0], [a for a in args[1:] if a != "draft"]
DRAFT = "draft" in args  # quick look: a third of the size, few samples
R = 7.6
NAMES = ("hero", "mic", "phone", "console", "film", "web", "loop")
KEYS = ("ring", "angle", "heading", "dist", "height", "look", "fov", "shift")
# the wide pictures use the framing of the live scene
WIDE = {n: tuple(p[k] for k in KEYS) for n, p in zip(NAMES, json.loads((OUT.parent.parent / "src" / "poses.json").read_text()))}
TALL = {
    "hero": (R, .4, 0, 11.0, 2.95, 1.78, 27, 0), "mic": (R, 38, 37, 9.0, 3.6, 1.30, 27, 0), "phone": (R, 97, 92, 8.0, 4.9, .86, 27, 0),
    "console": (R, 158, 161, 10.0, 6.2, .62, 27, 0), "film": (R, 222, 219, 11.2, 6.3, .80, 27, 0), "web": (R, 288, 289, 13.4, 6.4, 1.30, 27, 0),
    "loop": (.3, 360, 360, 17, 40, 0, 29, 0),
}
POSES, (W, H) = (WIDE, (1800, 1125)) if kind == "wide" else (TALL, (1200, 1200))
if DRAFT:
    W, H = W // 3, H // 3
scene = bpy.context.scene
studio.use_gpu(scene)
studio.world(scene)
scene.cycles.samples = 32 if DRAFT else 224
scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.render.use_persistent_data = True
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = W, H, 100
scene.render.image_settings.file_format = "OPEN_EXR"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "32"
floor = bpy.data.objects["floor"]
floor.is_shadow_catcher = True
floor.scale = (4, 4, 1)
last = [bpy.data.objects[n] for n in ("cable_5", "last_plugs")]
MUSTARD = np.array(linear("#e5a91f")[:3])


def encode(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055)


for n in names or POSES:
    ring, angle, heading, dist, height, look, fov, shift = POSES[n]
    a, h = math.radians(angle), math.radians(heading)
    t = Vector((math.sin(a) * ring, math.cos(a) * ring, look))
    eye = Vector((t.x - math.sin(h) * dist, t.y - math.cos(h) * dist, height))
    scene.camera = studio.camera(scene, n, eye, t, fov, (-shift * W / (2 * H), 0))
    for o in last:
        o.hide_render = n != "loop"
    for o in bpy.data.objects:  # upright opening: no corner of the next key board at the edge
        if "mkey" in o.name or o.name == "mic_body":
            o.hide_render = (n, kind) == ("hero", "tall")
    exr = OUT / f"{n}-{kind}.exr"
    scene.render.filepath = str(exr)
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(str(exr))
    px = np.empty(W * H * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(H, W, 4)
    alpha = np.clip(px[..., 3:], 0, 1)
    y = np.linspace(0, 1, H)[:, None, None]
    # top and bottom melt into the page colour; the wide opening has its board close to the edge
    edge = np.clip(np.minimum(y, 1 - y) / (.02 if (n, kind) == ("hero", "wide") else .05), 0, 1)
    edge = edge * edge * (3 - 2 * edge)
    rgb = (px[..., :3] + MUSTARD * (1 - alpha)) * edge + MUSTARD * (1 - edge)
    out = bpy.data.images.new(n, W, H, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    out.pixels.foreach_set(np.dstack([encode(rgb), np.ones((H, W))]).astype(np.float32).ravel())
    out.filepath_raw, out.file_format = str(OUT / f"{n}-{kind}.png"), "PNG"
    out.save()
    bpy.data.images.remove(img)
    exr.unlink()
    print("STILL", n, kind)
