"""Quick look at every station. blender -b blender/portfolio.blend -P blender/preview.py -- [names]"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import studio

scene = bpy.context.scene
studio.use_gpu(scene)
studio.world(scene)
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 960, 600
scene.render.use_persistent_data = True
names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["portrait", "mic", "phone", "console", "film", "web", "all"]
for n in names:
    if n == "all":
        cam = studio.camera(scene, n, (0, -18, 37), (0, 0, 0), 28)
    else:
        st = bpy.data.objects["st_" + n].matrix_world
        d, h, t = {"portrait": (8.6, 2.6, 1.75), "mic": (7.6, 3.5, 1.3)}.get(n, (7.6, 4.3, .8))
        cam = studio.camera(scene, n, st @ Vector((0, -d, h)), st @ Vector((0, 0, t)), 30)
    scene.camera = cam
    scene.render.filepath = str(Path(__file__).resolve().parent.parent / "review" / f"preview-{n}.png")
    bpy.ops.render.render(write_still=True)
