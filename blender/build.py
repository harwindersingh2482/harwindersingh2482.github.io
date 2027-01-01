"""Builds the whole set: one portrait, five machines and the cable that joins them.

blender -b --factory-startup --python-exit-code 1 -P blender/build.py
Writes blender/portfolio.blend and src/scene-data.json (positions the website needs).
Every moving part is modelled in its "switched on" pose; scene-data.json holds the way back to rest.
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kit
from kit import TEX, box, card, cyl, extrude, finish_group, keycap, lathe, material, plate_with_holes, ribbon, smooth_path, tube

R = math.radians
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
kit.make_wood_texture()
LEVELS = [.80, .46, .66, .28, .94, .56]


def make_meter_texture():
    img = bpy.data.images.new("meter", 6, 10, alpha=False)
    px = []
    for s in range(10):
        for lv in LEVELS:
            px += [1, .36, .16, 1] if s < round(lv * 10) else [.20, .085, .055, 1]
    img.pixels, img.filepath_raw, img.file_format = px, str(TEX / "meter.png"), "PNG"
    img.save()


make_meter_texture()

M = {
    "black": material("black", "#1a1713", .46),
    "rubber": material("rubber", "#15120f", .82),
    "foam": material("foam", "#1b1815", .9),
    "bone": material("bone", "#f2ecdf", .42),
    "red": material("red", "#e0391b", .36),
    "steel": material("steel", "#cfcbc3", .26, 1),
    "wood": material("wood", None, .42, image=TEX / "wood.png"),
    "photo": material("photo", image=TEX / "photo-blazer.webp", emit=True),
    "page": material("page", image=TEX / "harvionyx-home.png", emit=True),
    "viewer": material("viewer", image=TEX / "viewer.png", emit=True),
    "paper": material("paper", None, .8, image=TEX / "paper.png", double=True),
    "film": material("film", None, .35, image=TEX / "film.png", double=True),
    "keys": material("keys", None, .42, image=TEX / "keys.png"),
    "logos": material("logos", None, .40, image=TEX / "logos.png"),
    "console": material("console", None, .5, image=TEX / "console.png"),
    "led": material("led", "#ff5a2e", emit=True),
    "meter": material("meter", image=TEX / "meter.png", emit=True),
    "cable": material("cable", "#e0391b", .38),
    "cord": material("cord", "#1a1713", .42),
}

# open-cell foam: relief for the renders (the website adds the same relief itself)
_t = M["foam"].node_tree
_n, _b = _t.nodes.new("ShaderNodeTexNoise"), _t.nodes.new("ShaderNodeBump")
_n.inputs["Scale"].default_value = 46
_b.inputs["Strength"].default_value, _b.inputs["Distance"].default_value = .55, .03
_t.links.new(_n.outputs[0], _b.inputs["Height"])
_t.links.new(_b.outputs[0], _t.nodes["Principled BSDF"].inputs["Normal"])

for _nd in M["meter"].node_tree.nodes:
    if _nd.type == "TEX_IMAGE":
        _nd.interpolation = "Closest"

RADIUS = 7.6
ANGLES = {"portrait": 0, "mic": 38, "phone": 98, "console": 158, "film": 222, "web": 288}
data = {"radius": RADIUS, "stations": {}, "movers": {}, "keys": {}}
stations = {}
for key, deg in ANGLES.items():
    e = bpy.data.objects.new("st_" + key, None)
    scene.collection.objects.link(e)
    a = R(deg)
    e.location = (RADIUS * math.sin(a), RADIUS * math.cos(a), 0)
    e.rotation_euler = (0, 0, -a)
    stations[key] = e
    data["stations"][key] = {"angle": deg}
bpy.context.view_layer.update()


def jack(x, y, z, side, group):
    """Socket on the side of a machine; the cable plug sits in it."""
    rot = (0, R(90) * side, 0)
    lathe("socket", [(0, 0), (.15, 0), (.15, .05), (.105, .06), (.105, .02), (0, .02)], M["steel"], group, 28, (x, y, z), rot)


# ---------------------------------------------------------------- key caps with real logos
LOGOS = json.loads((TEX / "logos.json").read_text())
KEY_DROP = .12  # how far a key sits lower while its machine is off


def logo_keys(station, rows, size, pitch, front, slope, prefix):
    """A sloped black board with one moving cap per logo. `front` is the middle of its front edge."""
    n, k = max(len(r) for r in rows), LOGOS["cells"]
    ang, depth = R(slope), pitch * len(rows) + .16
    cx, cy = front
    rise, run = depth * math.sin(ang), depth * math.cos(ang)
    extrude("board", [(0, 0), (run + .06, 0), (run + .06, .1 + rise - .02), (run, .1 + rise), (0, .1)], n * pitch + .2, M["black"], station + "_body", .035, 4, (cx, cy, 0))
    deck = Matrix.Translation((cx, cy, .1)) @ Matrix.Rotation(ang, 4, "X")
    i = 0
    for r, row in enumerate(rows):
        for c, name in enumerate(row):
            col, line = LOGOS["at"][name]
            gg = f"mv_{prefix}_{i}"
            keycap("cap", size, size * .46, M["logos"], gg, (col / k, 1 - (line + 1) / k, (col + 1) / k, 1 - line / k))
            at = ((c - (len(row) - 1) / 2) * pitch, .08 + pitch * (len(rows) - r - .5), .012)
            finish_group(gg, stations[station], deck @ Matrix.Translation(at))
            i += 1
    data["keys"][station] = {"prefix": prefix, "count": i, "columns": n}
    return deck, run, .1 + rise


# ---------------------------------------------------------------- portrait
g = "portrait_body"
box("foot", (3.34, 1.35, .34), (0, .12, .17), M["wood"], g, .06, 4)
box("foot_inlay", (3.345, 1.355, .03), (0, .12, .20), M["bone"], g, .004, 1)
_, run, back = logo_keys("portrait", [["claude", "openai", "langchain", "n8n", "zapier", "github"], ["python", "typescript", "react", "docker", "aws", "workers"]], .47, .505, (0, -1.44), 36, "pkey")
for s in (-1, 1):
    extrude("cheek", [(-1.5, 0), (-.5, 0), (-.5, back + .1), (-.66, back + .1), (-1.5, .24)], .13, M["wood"], g, .03, 4, (s * 1.685, 0, 0))
for x in (-.72, .72):
    cyl("post", .055, .78, (x, .3, .3), M["black"], g, 20, .008)
tilt = Matrix.Translation((0, .16, .84)) @ Matrix.Rotation(R(-5), 4, "X")
q = tilt.to_euler()
c = tilt @ Vector((0, .1, 1.58))
box("frame", (2.56, .18, 3.16), c, M["black"], g, .075, 5, q)
c = tilt @ Vector((0, .006, 1.58))
card("photo", 2.34, 2.925, .05, M["photo"], g, c, q)
jack(1.67, .12, .17, 1, g)
jack(-1.67, .12, .17, -1, g)
finish_group(g, stations["portrait"])

# ---------------------------------------------------------------- microphone that types
g = "mic_body"
bx, by = -.78, .12
lathe("base", [(0, 0), (.74, 0), (.74, .1), (.66, .16), (.12, .19), (.12, .24), (0, .24)], M["black"], g, 56, (bx, by, 0), bevel=.02)
lathe("base_ring", [(.745, .035), (.76, .035), (.76, .075), (.745, .075)], M["steel"], g, 56, (bx, by, 0))
pivot_z = 2.06
tube("stem", smooth_path([(bx, by, .2), (bx, by, .8), (bx, by + .06, 1.3), (bx, by + .42, 1.72), (bx, by + .62, pivot_z)], .05), .052, M["steel"], g, 14)
mic = Matrix.Translation((bx, by, pivot_z)) @ Matrix.Rotation(R(-58), 4, "Z") @ Matrix.Rotation(R(64), 4, "X")
mr = mic.to_euler()


def on_mic(v):
    return mic @ Vector(v)


o = -1.02  # capsule end points at the speaker
lathe("mic_shell", [(0, 0), (.25, 0), (.31, .05), (.33, .14), (.33, .80), (.30, .83), (.30, .87), (.345, .90), (.345, 1.0), (.3, 1.02), (0, 1.02)],
      M["black"], g, 48, on_mic((0, 0, o)), mr, .012)
lathe("mic_band", [(.332, 0), (.352, .01), (.352, .09), (.332, .1)], M["red"], g, 48, on_mic((0, 0, o + .62)), mr)
lathe("mic_ring", [(.346, 0), (.362, .01), (.362, .05), (.346, .06)], M["steel"], g, 48, on_mic((0, 0, o + .925)), mr)
foam = [(0, 1.0), (.36, 1.0), (.405, 1.05), (.425, 1.14)]
foam += [(.425 * math.cos(a) ** .8, 1.62 + .40 * math.sin(a)) for a in (R(d) for d in range(0, 90, 9))] + [(0, 2.02)]
lathe("foam", foam, M["foam"], g, 48, on_mic((0, 0, o)), mr)
for s in (-1, 1):
    lathe("grip", [(0, 0), (.13, 0), (.13, .05), (.1, .09), (0, .09)], M["steel"], g, 28, on_mic((s * .33, 0, 0)), (mic @ Matrix.Rotation(R(90) * s, 4, "Y")).to_euler(), .01)
arc = [mic @ Vector((.45 * math.cos(R(d)), 0, 0)) + Vector((0, .62 * math.sin(R(d)), 0)) for d in range(0, 181, 9)]
tube("yoke", arc, .04, M["steel"], g, 12)
# the small printer
px, py = .88, .1
box("printer", (1.72, 1.35, .62), (px, py, .31), M["bone"], g, .12, 5)
box("printer_plinth", (1.6, 1.23, .06), (px, py, .02), M["black"], g, .01, 1)
box("slot", (1.34, .16, .05), (px, py + .12, .615), M["black"], g, .02, 2)
box("slot_bar", (1.34, .05, .09), (px, py + .01, .64), M["steel"], g, .015, 2)
cyl("p_button", .075, .05, (px + .58, py - .66, .3), M["red"], g, 24, .015, (R(90), 0, 0))
for i in range(5):
    box("vent", (.5, .02, .028), (px - .42, py - .672, .18 + i * .062), M["black"], g, .005, 1)
logo_keys("mic", [["syllorbit", "electron", "react", "typescript", "python"]], .58, .625, (-.1, -1.74), 24, "mkey")
tube("link", smooth_path([(.55, -1.0, .1), (.55, -.8, .07), (.6, -.5, .1)], .05), .04, M["rubber"], g, 10)
jack(px + .86, py, .17, 1, g)
jack(bx - .72, by, .09, -1, g)
finish_group(g, stations["mic"])
path = smooth_path([(px, py + .12, .6), (px, py + .13, 1.1), (px, py + .26, 1.75), (px, py + .62, 2.35), (px, py + 1.15, 2.62), (px, py + 1.62, 2.36), (px, py + 1.74, 1.96)], .06)
_, paper_len = ribbon("mv_paper", path, (1, 0, 0), 1.16, M["paper"], "mv_paper")
paper = finish_group("mv_paper", stations["mic"])
page_len = 1.16 * 4  # the printed sheet is four times as long as it is wide
for l in paper.data.uv_layers["UVMap"].data:
    s, across = l.uv
    l.uv = (across, 1 - (paper_len - s) / page_len)
data["movers"]["paper"] = {"shift": paper_len / page_len}

# ---------------------------------------------------------------- telephone
g = "phone_body"
W, D = 2.5, 2.3
lo, hi = .34, .86
slope = math.atan2(hi - lo, D - .5)
extrude("shell", [(-D / 2, 0), (D / 2, 0), (D / 2, hi - .1), (D / 2 - .14, hi), (D / 2 - .5, hi), (-D / 2 + .1, lo + .03), (-D / 2, lo - .08)], W, M["red"], g, .075, 5)
box("phone_plinth", (W - .2, D - .2, .05), (0, 0, .0), M["black"], g, .01, 1)
deck = Matrix.Translation((0, -D / 2 + .1, lo + .03)) @ Matrix.Rotation(math.atan2(hi - lo - .03, D - .6), 4, "X")
dr = deck.to_euler()
kx, ky = .58, .34
box("keypad", (1.08, 1.42, .03), deck @ Vector((kx, ky + .58, .0)), M["black"], g, .012, 2, dr)
for row in range(4):
    for col in range(3):
        x, y = kx + (col - 1) * .325, ky + .1 + (3 - row) * .325
        gg = f"mv_dial_{row * 3 + col}"
        keycap("dial", .285, .115, M["keys"], gg, (col / 3, 1 - (row + 1) / 4, (col + 1) / 3, 1 - row / 4), .86)
        finish_group(gg, stations["phone"], deck @ Matrix.Translation((x, y, .008)))
for y in (.36, 1.5):  # cradle
    lathe("cradle", [(0, 0), (.36, 0), (.36, .05), (.3, .05), (.27, -.02), (0, -.02)], M["black"], g, 36, deck @ Vector((-.66, y, 0)), dr)
card("lamp_plate", .5, .1, .05, M["bone"], g, deck @ Vector((kx - .1, 1.79, .012)), (deck @ Matrix.Rotation(R(-90), 4, "X")).to_euler())
jack(W / 2, .2, .2, 1, g)
jack(-W / 2, .2, .2, -1, g)
finish_group(g, stations["phone"])
lamp = lathe("mv_lamp", [(0, 0), (.085, 0), (.085, .03), (.05, .065), (0, .07)], M["led"], "mv_lamp", 24)
finish_group("mv_lamp", stations["phone"], deck @ Matrix.Translation((kx + .42, 1.79, 0)))
# handset, built along y, in its lifted pose
g = "mv_handset"
spine = smooth_path([(0, -.72, .16), (0, -.5, .33), (0, -.2, .41), (0, .2, .41), (0, .5, .33), (0, .72, .16)], .05)
tube("grip", spine, .155, M["black"], g, 24)
# a flat ear pad with a rounded back: quarter ellipse from the rim to the top
cup = [(0, -.17), (.2, -.17), (.25, -.162), (.287, -.135), (.306, -.09), (.31, -.03)]
cup += [(.31 * math.cos(a), -.03 + .27 * math.sin(a)) for a in (R(d) for d in range(10, 90, 10))] + [(0, .24)]
for s in (-1, 1):
    lathe("cup", cup, M["black"], g, 56, (0, s * .7, .05), (R(-14 * s), 0, 0))
    lathe("cup_ring", [(.305, -.07), (.322, -.07), (.322, -.03), (.305, -.03)], M["steel"], g, 56, (0, s * .7, .05), (R(-14 * s), 0, 0))
rest = deck @ Matrix.Translation((-.66, .93, .14))
lifted = Matrix.Translation((-.78, -.12, 1.72)) @ Euler((R(24), R(-20), R(13))).to_matrix().to_4x4()
finish_group(g, stations["phone"], lifted)


def coil(hand):
    a, b = Vector((-.62, -D / 2 + .02, .2)), hand @ Vector((0, -.78, -.02))
    mid = (a + b) / 2 + Vector((-.25, -.95, -.35 if hand is lifted else .0))
    mid.z = max(mid.z, .16)
    line = smooth_path([a, a + Vector((0, -.3, -.03)), mid, b + Vector((0, -.2, -.12)), b], .02)
    length = sum((q - p).length for p, q in zip(line, line[1:]))
    n, turns = 560, 34
    even = kit.resample(line, length / n)[:n]
    even += [line[-1]] * (n + 1 - len(even))
    fr = kit.frames(even)
    out = []
    for i, (p, (_, nn, bb)) in enumerate(zip(even, fr)):
        t = i / n
        ease = min(1, t * 14, (1 - t) * 14)
        ang = 2 * math.pi * turns * t
        out.append(p + (nn * math.cos(ang) + bb * math.sin(ang)) * .072 * ease)
    return out


cord = tube("cord", coil(lifted), .024, M["cord"], "cord", 5)
cord = finish_group("cord", stations["phone"])
cord.shape_key_add(name="Basis", from_mix=False)
key = cord.shape_key_add(name="rest", from_mix=False)
for v, co in zip(key.points, kit.tube_coords(coil(rest), .024, 5)):
    v.co = co
key.value = 0

# ---------------------------------------------------------------- six-channel console
g = "console_body"
W, D = 3.5, 2.5
lo, hi = .34, 1.02
extrude("tray", [(-D / 2, 0), (D / 2, 0), (D / 2, hi), (-D / 2, lo)], W - .12, M["black"], g, .03, 3)
for s in (-1, 1):
    extrude("cheek", [(-D / 2 - .07, 0), (D / 2 + .05, 0), (D / 2 + .05, hi + .74), (D / 2 - .36, hi + .74), (D / 2 - .5, hi + .06), (-D / 2 - .07, lo + .1)], .16, M["wood"], g, .035, 4, (s * W / 2, 0, 0))
ang = math.atan2(hi - lo, D)
L = math.hypot(hi - lo, D)
deck = Matrix.Translation((0, -D / 2, lo)) @ Matrix.Rotation(ang, 4, "X")
dr = deck.to_euler()
flat = (deck @ Matrix.Rotation(R(-90), 4, "X")).to_euler()
pw, ph = W - .2, L - .42
card("face", pw, ph, .03, M["console"], g, deck @ Vector((0, .03 + ph / 2, .004)), flat)
levels = LEVELS
fader_rest = .06
top, bottom = .03 + ph * (1 - .43), .03 + ph * (1 - .87)
for i in range(6):
    x = (i - 2.5) * pw / 6
    box("slot", (.055, top - bottom + .12, .012), deck @ Vector((x, (top + bottom) / 2, .004)), M["rubber"], g, .004, 1, dr)
    for j, yy in enumerate((.90, .72)):
        y = .03 + ph * yy
        lathe("knob", [(0, 0), (.15, 0), (.15, .03), (.115, .05), (.105, .2), (.09, .215), (0, .215)], M["bone" if j else "black"], g, 32, deck @ Vector((x, y, .005)), dr, .008)
        a = R(-130 + 260 * ((i * 7 + j * 4) % 9) / 8)
        box("knob_mark", (.022, .075, .01), deck @ (Vector((x, y, .222)) + Vector((math.sin(a), math.cos(a), 0)) * .055), M["black" if j else "bone"], g, .002, 1, (deck @ Matrix.Rotation(-a, 4, "Z")).to_euler())
    y = bottom + (top - bottom) * levels[i]
    gg = f"mv_fader_{i}"
    extrude("cap", [(-.17, 0), (.17, 0), (.15, .15), (.05, .115), (-.05, .115), (-.15, .15)], .3, M["bone"], gg, .018, 3)
    box("cap_line", (.302, .03, .012), (0, 0, .113), M["red"], gg, .002, 1)
    finish_group(gg, stations["console"], deck @ Matrix.Translation((x, y, .012)))
# meter bridge
mb = Matrix.Translation((0, D / 2 - .17, hi + .36)) @ Matrix.Rotation(R(-14), 4, "X")
mbr = mb.to_euler()
box("bridge", (W - .18, .3, .8), mb.translation, M["black"], g, .05, 4, mbr)
for i in range(6):
    x = (i - 2.5) * pw / 6
    box("well", (.3, .02, .68), mb @ Vector((x, -.146, 0)), M["rubber"], g, .005, 1, mbr)
    for s in range(10):
        led = box("led", (.24, .02, .046), mb @ Vector((x, -.158, -.3 + s * .0665)), M["meter"], "mv_leds", 0, 1, mbr)
        for l in led.data.uv_layers[0].data:  # channel and height, read by the website's shader
            l.uv = ((i + .5) / 6, (s + .5) / 10)
logo_keys("console", [["youtube", "python", "fastapi", "streamlit", "groq"]], .58, .625, (-.13, -2.38), 24, "ckey")
tube("link", smooth_path([(-.9, -1.68, .1), (-.9, -1.5, .07), (-.9, -1.2, .1)], .05), .04, M["rubber"], g, 10)
jack(W / 2 + .08, .2, .2, 1, g)
jack(-W / 2 - .08, .2, .2, -1, g)
finish_group(g, stations["console"])
finish_group("mv_leds", stations["console"])
data["movers"]["faders"] = {"levels": levels, "rest": fader_rest, "travel": top - bottom}

# ---------------------------------------------------------------- film table
g = "film_body"
W, D = 4.0, 2.4
deck = Matrix.Translation((0, 0, .46)) @ Matrix.Rotation(R(13), 4, "X")
dr = deck.to_euler()
box("table", (W, D, .34), deck.translation, M["bone"], g, .1, 5, dr)
box("table_edge", (W - .1, D - .1, .1), deck @ Vector((0, 0, -.19)), M["black"], g, .02, 2, dr)
for x in (-1.6, 1.6):
    cyl("leg_back", .09, .62, (x, .92, 0), M["black"], g, 24, .015)
    cyl("leg_front", .09, .2, (x, -.95, 0), M["black"], g, 24, .015)
RZ = .17
for s, key in ((-1, "l"), (1, "r")):
    c = (s * 1.03, .18)
    cyl("spindle", .07, .62, deck @ Vector((*c, RZ)), M["black"], g, 20, .01, dr)
    gg = "mv_reel_" + key
    lathe("pack", [(.2, .07), (.66 if s < 0 else .54, .07), (.66 if s < 0 else .54, .41), (.2, .41)], M["rubber"], gg, 56)
    holes = [(.50 * math.cos(R(90 + 72 * k)), .50 * math.sin(R(90 + 72 * k)), .2) for k in range(5)] + [(0, 0, .085)]
    for z in (.03, .45):
        plate_with_holes("flange", .85, holes, .05, M["steel"], gg, .012, (0, 0, z), res=8)
    lathe("hub", [(.085, .0), (.2, .0), (.2, .49), (.085, .49)], M["red"], gg, 32, bevel=.01)
    finish_group(gg, stations["film"], deck @ Matrix.Translation((*c, RZ + .02)))
# rollers and the strip between the reels
rollers = [(-1.72, -.78, .16), (-.62, -.92, .11), (.62, -.92, .11), (1.72, -.78, .16)]
for x, y, r in rollers:
    lathe("roller", [(0, 0), (r + .03, 0), (r + .03, .05), (r - .01, .06), (r - .01, .46), (r + .03, .47), (r + .03, .52), (0, .52)], M["steel"], g, 32, deck @ Vector((x, y, RZ)), dr, .006)
a = [deck @ Vector(p) for p in [(-1.72, .12, RZ + .26), (-1.9, -.45, RZ + .26), (-1.885, -.80, RZ + .26), (-1.74, -.955, RZ + .26), (-1.2, -1.01, RZ + .26), (-.62, -1.04, RZ + .26), (0, -1.04, RZ + .26),
                                 (.62, -1.04, RZ + .26), (1.2, -1.01, RZ + .26), (1.74, -.955, RZ + .26), (1.885, -.80, RZ + .26), (1.86, -.45, RZ + .26), (1.57, .12, RZ + .26)]]
ribbon("mv_film", smooth_path(a, .07), deck.to_3x3() @ Vector((0, 0, 1)), .38, M["film"], "mv_film", 1 / (.38 * 8))
finish_group("mv_film", stations["film"])
# viewer
v = Matrix.Translation(deck @ Vector((0, .98, 1.0))) @ Matrix.Rotation(R(-8), 4, "X")
vr = v.to_euler()
box("viewer_box", (1.84, .34, 1.2), v.translation, M["black"], g, .09, 5, vr)
card("viewer_face", 1.62, 1.0125, .05, M["viewer"], g, v @ Vector((0, -.1745, 0)), vr)
box("viewer_neck", (.5, .22, .5), deck @ Vector((0, 1.0, .32)), M["black"], g, .03, 3, dr)
lathe("jog", [(0, 0), (.27, 0), (.27, .07), (.23, .1), (0, .1)], M["red"], g, 40, deck @ Vector((0, -.3, .17)), dr, .015)
cyl("jog_dot", .05, .02, deck @ Vector((.13, -.3, .262)), M["bone"], g, 16, .004, dr)
logo_keys("film", [["vyntravio", "electron", "react", "python", "remotion", "ffmpeg"]], .54, .58, (.34, -2.34), 24, "fkey")
tube("link", smooth_path([(1.1, -1.6, .1), (1.1, -1.4, .07), (1.1, -.9, .07)], .05), .04, M["rubber"], g, 10)
jack(1.6, .92, .26, 1, g)
jack(-1.6, .92, .26, -1, g)
finish_group(g, stations["film"])

# ---------------------------------------------------------------- website in layers
g = "web_body"
turn = Matrix.Rotation(R(-47), 4, "Z")
base = turn.to_euler()
box("web_base", (3.3, 3.9, .3), (0, 0, .15), M["wood"], g, .05, 4, base)
box("web_inlay", (3.305, 3.905, .03), (0, 0, .185), M["bone"], g, .004, 1, base)
for s in (-1, 1):
    box("rail", (.07, 3.6, .05), turn @ Vector((s * 1.2, 0, .31)), M["steel"], g, .012, 2, base)
logo_keys("web", [["harvionyx", "react", "typescript", "tanstack", "threejs", "tailwind", "workers"]], .58, .625, (-.1, -3.42), 24, "wkey")
tube("link", smooth_path([(-.3, -2.72, .1), (-.3, -2.6, .07), (-.3, -2.3, .1)], .05), .04, M["rubber"], g, 10)
for s in (-1, 1):
    lathe("socket", [(0, 0), (.15, 0), (.15, .05), (.105, .06), (.105, .02), (0, .02)], M["steel"], g, 28, turn @ Vector((s * 1.65, 0, .15)), (turn @ Matrix.Rotation(R(90) * s, 4, "Y")).to_euler())
finish_group(g, stations["web"])
pw, ph, gap, step = 3.06, 2.04, 1.02, .17
lean = Matrix.Rotation(R(-6), 4, "X")
order = ["page", "form", "login", "tests"]
for i, kind in enumerate(order):
    gg = f"mv_layer_{i}"
    col = {"page": "black", "form": "bone", "login": "red", "tests": "black"}[kind]
    box("plate", (pw, .1, ph), (0, 0, 0), M[col], gg, .045, 4)
    f, LX = -.052, .92
    if kind == "page":
        card("page", pw - .12, ph - .12, .04, M["page"], gg, (0, f - .001, 0), uv_rect=(0, 0, 1, 1))
    if kind == "form":
        for k in range(3):
            box("field", (2.5, .05, .27), (0, f, .66 - k * .41), M["black"], gg, .02, 3)
        box("send", (.82, .09, .31), (.84, f, -.64), M["red"], gg, .025, 3)
    if kind == "login":
        box("lock", (.74, .14, .6), (LX, f, -.24), M["bone"], gg, .05, 4)
        tube("shackle", smooth_path([(LX + a, f, c) for a, c in ((-.24, .02), (-.24, .28), (-.17, .48), (0, .56), (.17, .48), (.24, .28), (.24, .02))], .05), .065, M["steel"], gg, 14)
        cyl("keyhole", .085, .03, (LX, f - .06, -.18), M["black"], gg, 24, .004, (R(90), 0, 0))
        box("keyslot", (.065, .03, .2), (LX, f - .075, -.3), M["black"], gg, .004, 1)
    if kind == "tests":
        for rr in range(3):
            for cc in range(5):
                x, z = (cc - 2) * .52, (1 - rr) * .55
                last = rr == 2 and cc == 4
                box("cell", (.4, .05, .4), (x, f, z), M["red" if last else "bone"], gg, .03, 3)
                tube("tick", [Vector((x - .1, f - .035, z)), Vector((x - .03, f - .035, z - .08)), Vector((x + .11, f - .035, z + .09))], .018, M["black"], gg, 8)
    for s in (-1, 1):
        box("shoe", (.2, .16, .12), (s * 1.2, 0, -ph / 2 - .02), M["steel"], gg, .02, 2)
        if i:  # each layer stands one step higher than the one in front
            box("post", (.07, .07, i * step + .06), (s * 1.2, 0, -ph / 2 - .05 - i * step / 2), M["steel"], gg, .008, 1, (R(6), 0, 0))
    d = (i - 1.5) * gap
    finish_group(gg, stations["web"], turn @ Matrix.Translation((0, d, .38 + ph / 2 + i * step)) @ lean)
data["movers"]["layers"] = {"gap": gap, "rest": .16, "step": step}

# ---------------------------------------------------------------- the cable
# local jack positions: (left in, right out)
JACKS = {"portrait": ((-1.72, .12, .17), (1.72, .12, .17)), "mic": ((-1.5, .12, .09), (1.8, .1, .17)),
         "phone": ((-1.3, .2, .2), (1.3, .2, .2)), "console": ((-1.88, .2, .2), (1.88, .2, .2)),
         "film": ((-1.66, .92, .26), (1.66, .92, .26)), "web": (tuple(turn @ Vector((-1.71, 0, .15))), tuple(turn @ Vector((1.71, 0, .15))))}
HEADING = {"web": turn.to_3x3() @ Vector((1, 0, 0))}  # direction in which the cable leaves
order = list(ANGLES)
z = .075
curves = []
for i, k in enumerate(order):
    n = order[(i + 1) % 6]
    A, B = stations[k].matrix_world, stations[n].matrix_world
    a0, b0 = Vector(JACKS[k][1]), Vector(JACKS[n][0])
    start, end = A @ a0, B @ b0
    ha, hb = HEADING.get(k, Vector((1, 0, 0))), HEADING.get(n, Vector((1, 0, 0)))
    flat_a, flat_b = a0 + ha * .5, b0 - hb * .5
    d0 = A @ Vector((flat_a.x, flat_a.y, z + .02))
    d1 = B @ Vector((flat_b.x, flat_b.y, z + .02))
    am, bm_ = ANGLES[k], ANGLES[n] if i < 5 else 360
    span = bm_ - am
    mids = []
    if span > 45:
        # between text sides (1, 3) the cable swings towards the viewer, below the words; elsewhere it meanders
        for t, rad in ((.27, .70), (.5, .66), (.73, .70)) if i in (1, 3) else ((.36, 1.10), (.5, 1.0), (.64, .90)):
            th = R(am + span * t)
            mids.append(Vector((math.sin(th) * RADIUS * rad, math.cos(th) * RADIUS * rad, z)))
    pts = [start, A @ (a0 + ha * .22), d0, *mids, d1, B @ (b0 - hb * .22), end]
    curve = smooth_path(pts, .095)
    for p in curve:
        p.z = max(p.z, z)
    # a thick cable cannot bend sharply: relax everything except the straight piece in each plug
    for _ in range(45):
        curve = curve[:5] + [q if k < 5 or k > len(curve) - 6 else (curve[k - 1] + q * 2 + curve[k + 1]) / 4 for k, q in enumerate(curve)][5:]
    curves.append(curve)
for i, curve in enumerate(curves):
    u0, u1 = i / 6, (i + 1) / 6
    tube(f"cable_{i}", curve, .072, M["cable"], f"cable_{i}", 10, True, u0, u1)
    finish_group(f"cable_{i}")
    for end, ref in ((curve[0], curve[3]), (curve[-1], curve[-4])):
        d = (ref - end).normalized()
        rot = d.to_track_quat("Z", "Y").to_euler()
        lathe("plug", [(0, 0), (.1, 0), (.1, .2), (.085, .24), (.085, .34), (.072, .36)], M["black"], "plugs" if i < 5 else "last_plugs", 24, end, rot, .008)
        lathe("plug_ring", [(.101, .04), (.108, .045), (.108, .09), (.101, .095)], M["steel"], "plugs" if i < 5 else "last_plugs", 24, end, rot)
finish_group("plugs")
finish_group("last_plugs")  # the ring closes only at the end of the page

# ---------------------------------------------------------------- rest poses for the website
bpy.context.view_layer.update()
data["pivots"] = {o.name: [[round(v, 5) for v in r] for r in o.matrix_local] for o in scene.objects if o.name.startswith("mv_")}
data["movers"]["key"] = {"drop": KEY_DROP}
data["movers"]["handset"] = {"rest": [[round(v, 5) for v in r] for r in rest]}

# ---------------------------------------------------------------- floor, light, world
bpy.ops.mesh.primitive_plane_add(size=32, location=(0, 0, 0))
floor = bpy.context.object
floor.name = "floor"
fm = material("floor", "#e5a91f", 1.)
fm.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0
floor.data.materials.append(fm)
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
scene.collection.objects.link(sun)
sun.data.energy, sun.data.angle = 2.15, R(16)
sun.rotation_euler = Vector((.62, -.50, -1.05)).to_track_quat("-Z", "Y").to_euler()

scene.render.engine = "CYCLES"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"

out = kit.ROOT.parent / "src" / "scene-data.json"
out.write_text(json.dumps(data, indent=1), encoding="utf-8")
tris = sum(len(p.vertices) - 2 for o in scene.objects if o.type == "MESH" and o.name != "floor" for p in o.data.polygons)
print("TRIANGLES", tris, "OBJECTS", len([o for o in scene.objects if o.type == "MESH"]))
for o in scene.objects:
    if o.type == "MESH" and o.name != "floor":
        t = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if t > 2500:
            print("  ", o.name, t)
bpy.ops.wm.save_as_mainfile(filepath=str(kit.ROOT / "portfolio.blend"), compress=True)
