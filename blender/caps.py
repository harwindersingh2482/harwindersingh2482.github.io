"""Two empty key caps, one unit and two units wide, seen from the front and above. The page prints the logos on them.

blender -b --factory-startup --python-exit-code 1 -P blender/caps.py      -> blender/stills/cap-1.png, cap-2.png
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kit
import studio

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
studio.use_gpu(scene)
studio.world(scene)
kit.keycap("cap", 1, .44, kit.material("bone", "#f2ecdf", .42), "cap", (0, 0, 1, 1))
cap = kit.finish_group("cap")
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
scene.collection.objects.link(sun)
sun.data.energy, sun.data.angle = 2.15, math.radians(16)
sun.rotation_euler = Vector((.62, -.50, -1.05)).to_track_quat("-Z", "Y").to_euler()
tilt = math.radians(31)  # away from straight above
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.data.type = "ORTHO"
cam.data.ortho_scale = 1.16
cam.location = Vector((0, -math.sin(tilt) * 10, math.cos(tilt) * 10 + .2))
cam.rotation_euler = (tilt, 0, 0)
scene.camera = cam
scene.render.resolution_x = scene.render.resolution_y = 420
scene.render.film_transparent = True
scene.cycles.samples = 512
scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Standard"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
for units in (1, 2):
    if units == 2:
        for v in cap.data.vertices:  # the middle gets longer, the corners keep their shape
            v.co.x += math.copysign(.5, v.co.x) if abs(v.co.x) > .02 else 0
        cam.data.ortho_scale = 2.16
        scene.render.resolution_x, scene.render.resolution_y = 780, 420
    scene.render.filepath = str(Path(__file__).resolve().parent / "stills" / f"cap-{units}.png")
    bpy.ops.render.render(write_still=True)
