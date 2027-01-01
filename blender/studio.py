"""Light shared by previews, baking and final stills: a soft sun, an even ambient and softbox reflections."""
import math

import bpy
import numpy as np


def use_gpu(scene):
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"


AMBIENT = .44
MUSTARD = np.array([.783, .397, .0137])
# softboxes: azimuth (deg, 0 = +x, 90 = +y), elevation, half width, half height, brightness
BOXES = [(141, 50, 30, 16, 5.2), (20, 32, 9, 30, 2.6), (262, 34, 34, 7, 2.2), (-60, 62, 20, 12, 1.6), (90, 20, 40, 5, 1.3), (200, 22, 7, 22, 2.0)]


def radiance(az, el):
    """Studio seen by shiny surfaces. Ported one to one to src/scene/studio.ts."""
    def smooth(a, b, x):
        t = np.clip((x - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)
    up = smooth(-4, 6, el)
    sky = (.20 + .34 * smooth(0, 90, el))[..., None] * np.array([1., .97, .92])
    ground = MUSTARD * .78
    out = ground * (1 - up[..., None]) + sky * up[..., None]
    for a, e, w, h, b in BOXES:
        da = np.abs((az - a + 180) % 360 - 180) * np.cos(np.radians(np.clip(el, -80, 80)))
        m = (1 - smooth(w - 4, w + 4, da)) * (1 - smooth(h - 4, h + 4, np.abs(el - e)))
        out = out + m[..., None] * b * np.array([1., .975, .94])
    return out


def world(scene):
    w, h = 1024, 512
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    # Blender equirectangular: u = atan2(y, -x) / 2pi + 0.5
    ang = (u - .5) * 2 * np.pi
    x, y = -np.cos(ang), np.sin(ang)
    rgb = radiance(np.degrees(np.arctan2(y, x)), (v - .5) * 180)
    img = bpy.data.images.new("studio", w, h, float_buffer=True)
    img.colorspace_settings.name = "Linear Rec.709"
    img.pixels = np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel()
    img.pack()
    wd = bpy.data.worlds.new("studio")
    scene.world = wd
    t = wd.node_tree
    t.nodes.clear()
    out = t.nodes.new("ShaderNodeOutputWorld")
    mix = t.nodes.new("ShaderNodeMixShader")
    lp = t.nodes.new("ShaderNodeLightPath")
    amb, env = t.nodes.new("ShaderNodeBackground"), t.nodes.new("ShaderNodeBackground")
    amb.inputs[0].default_value = (1, .985, .96, 1)
    amb.inputs[1].default_value = AMBIENT
    tex = t.nodes.new("ShaderNodeTexEnvironment")
    tex.image = img
    t.links.new(tex.outputs[0], env.inputs[0])
    t.links.new(lp.outputs["Is Glossy Ray"], mix.inputs[0])
    t.links.new(amb.outputs[0], mix.inputs[1])
    t.links.new(env.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])


def camera(scene, name, pos, target, fov, shift=(0, 0)):
    from mathutils import Vector
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    scene.collection.objects.link(cam)
    cam.location = pos
    cam.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle = math.radians(fov)
    cam.data.shift_x, cam.data.shift_y = shift
    cam.data.clip_end = 300
    return cam
