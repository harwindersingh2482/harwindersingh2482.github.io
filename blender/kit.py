"""Small modelling kit: bevelled solids, lathes, sweeps, ribbons, materials and grouping."""
import math
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent
TEX = ROOT / "textures"

COLORS = {
    "mustard": "#e5a91f",
    "black": "#1a1713",
    "bone": "#f2ecdf",
    "red": "#e0391b",
    "wood": "#6b4428",
    "steel": "#cfcbc3",
}


def linear(hex_color):
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb) + (1,)


# ---------- materials ----------

def make_wood_texture():
    """Dark rosewood-like grain, generated so that no third-party image is needed."""
    path = TEX / "wood.png"
    h, w = 512, 1024
    rng = np.random.default_rng(7)
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w]).reshape(2, 1, 1)

    def noise(fx, fy, seed):
        r = np.random.default_rng(seed)
        out = np.zeros((h, w))
        for _ in range(10):
            a, b, p = r.integers(1, fx + 1), r.integers(1, fy + 1), r.random() * 6.28
            out += np.sin(2 * np.pi * (a * x + b * y) + p) * r.random()
        return out / 5

    warp = noise(2, 3, 3) * .05
    rings = .5 + .5 * np.sin(2 * np.pi * (y * 26 + warp * 14 + noise(1, 3, 5) * .8))
    fine = np.repeat(rng.random((h, 1)), w, 1) * .5 + .5 * np.repeat(rng.random((h, 64)), w // 64, 1)
    t = np.clip(.16 + .26 * rings ** 1.4 + .30 * fine + .10 * noise(2, 8, 9), 0, 1)[..., None]
    dark, light = np.array([.20, .105, .058]), np.array([.56, .345, .205])
    rgb = dark * (1 - t) + light * t
    img = bpy.data.images.new("wood", w, h, alpha=False)
    img.pixels = np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel()
    img.filepath_raw, img.file_format = str(path), "PNG"
    img.save()
    return path


def material(name, color=None, rough=.5, metal=0., image=None, emit=False, double=False):
    m = bpy.data.materials.new(name)
    m.use_backface_culling = not double
    tree = m.node_tree
    bsdf = tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if color:
        bsdf.inputs["Base Color"].default_value = linear(color)
    if image:
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(str(image), check_existing=True)
        uv = tree.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"
        tree.links.new(uv.outputs[0], node.inputs[0])
        if emit:  # shown exactly as printed, independent of the light
            bsdf.inputs["Base Color"].default_value = (0, 0, 0, 1)
            tree.links.new(node.outputs[0], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = 1
        else:
            tree.links.new(node.outputs[0], bsdf.inputs["Base Color"])
    elif emit:
        bsdf.inputs["Emission Color"].default_value = linear(color)
        bsdf.inputs["Emission Strength"].default_value = 1
    return m


# ---------- solids ----------

GROUPS = {}


def _add(mesh, name, mat, group, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0., seg=3, angle=35):
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    if mat:
        o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    if not o.data.uv_layers:
        o.data.uv_layers.new(name="UVMap")
    if bevel:
        b = o.modifiers.new("Bevel", "BEVEL")
        b.width, b.segments = bevel, seg
        b.limit_method, b.angle_limit = "ANGLE", math.radians(angle)
        b.harden_normals = True
        b.use_clamp_overlap = True
    GROUPS.setdefault(group, []).append(o)
    return o


def box(name, size, loc, mat, group, bevel=.03, seg=3, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:  # box projection, one texture width per 2 units
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [(1, 2), (0, 2), (0, 1)][ax]
        for l in f.loops:
            l[uv].uv = (l.vert.co[a] / 2 + .5, l.vert.co[b] / 2 + .5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _add(me, name, mat, group, loc, rot, bevel, seg)


def extrude(name, profile, width, mat, group, bevel=.05, seg=3, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Side profile in (y, z), extruded along x and centred."""
    bm = bmesh.new()
    a = [bm.verts.new((-width / 2, y, z)) for y, z in profile]
    b = [bm.verts.new((width / 2, y, z)) for y, z in profile]
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    n = len(profile)
    for i in range(n):
        bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n])[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        side = abs(f.normal.x) > .5
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = ((c.y if side else c.x) / 2.6 + .5, c.z / 2.6 + (.1 if side else c.y / 2.6))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _add(me, name, mat, group, loc, rot, bevel, seg)


def lathe(name, profile, mat, group, segs=48, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0., seg=2):
    """Revolve a (radius, z) profile around z."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    rings = []
    for r, z in profile:
        if r < 1e-5:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(t), r * math.sin(t), z))
                          for t in (2 * math.pi * i / segs for i in range(segs))])
    total = len(profile) - 1
    for k in range(total):
        A, B = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            if len(A) == 1 and len(B) == 1:
                continue
            if len(A) == 1:
                vs, uvs = (A[0], B[j], B[i]), ((i, k), (i + 1, k + 1), (i, k + 1))
            elif len(B) == 1:
                vs, uvs = (A[i], A[j], B[0]), ((i, k), (i + 1, k), (i, k + 1))
            else:
                vs, uvs = (A[i], A[j], B[j], B[i]), ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))
            f = bm.faces.new(vs)
            for l, (u, v) in zip(f.loops, uvs):
                l[uv].uv = (u / segs * 4, profile[min(v, total)][1] * 1.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _add(me, name, mat, group, loc, rot, bevel, seg)


def cyl(name, r, h, loc, mat, group, segs=40, bevel=.02, rot=(0, 0, 0), seg=2):
    return lathe(name, [(0, 0), (r, 0), (r, h), (0, h)], mat, group, segs, loc, rot, bevel, seg)


# ---------- curves ----------

def smooth_path(points, step):
    """Centripetal-like Catmull-Rom resampled to even spacing."""
    P = [Vector(p) for p in points]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    dense = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1:i + 3]
        n = max(8, int((p2 - p1).length / step * 4))
        for k in range(n):
            t = k / n
            dense.append(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                               + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    dense.append(P[-2].copy())
    return resample(dense, step)


def resample(pts, step):
    d = [0.]
    for a, b in zip(pts, pts[1:]):
        d.append(d[-1] + (b - a).length)
    n = max(2, round(d[-1] / step))
    out, j = [], 0
    for i in range(n + 1):
        s = d[-1] * i / n
        while j < len(d) - 2 and d[j + 1] < s:
            j += 1
        f = (s - d[j]) / max(1e-9, d[j + 1] - d[j])
        out.append(pts[j].lerp(pts[j + 1], min(1, max(0, f))))
    return out


def frames(pts):
    """Parallel-transport frames so that sweeps never twist."""
    T = [(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(len(pts))]
    up = Vector((0, 0, 1)) if abs(T[0].z) < .9 else Vector((0, 1, 0))
    n = (up - T[0] * up.dot(T[0])).normalized()
    out = []
    for i, t in enumerate(T):
        if i:
            n = (n - t * n.dot(t)).normalized()
        out.append((t, n, t.cross(n)))
    return out


def tube_coords(pts, r, sides):
    co = []
    for p, (_, n, b) in zip(pts, frames(pts)):
        for k in range(sides):
            a = 2 * math.pi * k / sides
            co.append(p + n * math.cos(a) * r + b * math.sin(a) * r)
    return co


def tube(name, pts, r, mat, group, sides=10, caps=True, u0=0., u1=1.):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    V = [bm.verts.new(c) for c in tube_coords(pts, r, sides)]
    n = len(pts)
    for i in range(n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            f = bm.faces.new((V[a], V[b], V[b + sides], V[a + sides]))
            us = (i, i, i + 1, i + 1)
            vs = (k, k + 1, k + 1, k)
            for l, u, v in zip(f.loops, us, vs):
                l[uv].uv = (u0 + (u1 - u0) * u / (n - 1), v / sides)
    if caps:
        bm.faces.new(V[:sides][::-1])
        bm.faces.new(V[-sides:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _add(me, name, mat, group)


def ribbon(name, pts, side, width, mat, group, u_scale=1., cross=1):
    """Flat strip. UV x runs along the strip (units of length * u_scale), y across."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    side = Vector(side).normalized()
    rows, s, prev = [], 0., None
    for p in pts:
        if prev is not None:
            s += (p - prev).length
        prev = p
        rows.append((s, [bm.verts.new(p + side * width * (k / cross - .5)) for k in range(cross + 1)]))
    for (s0, A), (s1, B) in zip(rows, rows[1:]):
        for k in range(cross):
            f = bm.faces.new((A[k], A[k + 1], B[k + 1], B[k]))
            for l, c in zip(f.loops, ((s0, k), (s0, k + 1), (s1, k + 1), (s1, k))):
                l[uv].uv = (c[0] * u_scale, c[1] / cross)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _add(me, name, mat, group), s


def card(name, w, h, radius, mat, group, loc=(0, 0, 0), rot=(0, 0, 0), uv_rect=(0, 0, 1, 1), corner=8):
    """Rounded rectangle facing -y (local x right, z up) with a planar picture UV."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    pts = []
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(corner + 1 if radius else 1):
            a = math.radians(a0 + 90 * i / corner) if radius else 0
            px = cx * (w / 2 - radius) + (radius * math.cos(a) if radius else 0)
            pz = cz * (h / 2 - radius) + (radius * math.sin(a) if radius else 0)
            pts.append((px, pz))
    vs = [bm.verts.new((x, 0, z)) for x, z in pts]
    f = bm.faces.new(vs)
    f.normal_update()
    if f.normal.y > 0:
        f.normal_flip()
    u0, v0, u1, v1 = uv_rect
    for l in f.loops:
        c = l.vert.co
        l[uv].uv = (u0 + (c.x / w + .5) * (u1 - u0), v0 + (c.z / h + .5) * (v1 - v0))
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _add(me, name, mat, group, loc, rot)


def plate_with_holes(name, outer, holes, depth, mat, group, bevel=.012, loc=(0, 0, 0), rot=(0, 0, 0), res=10):
    """Filled 2D curve with circular holes [(x, y, r)], given a real thickness."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.fill_mode = "2D", "BOTH"
    cu.extrude, cu.bevel_depth, cu.bevel_resolution = depth / 2 - bevel, bevel, 1
    k = .5522847
    for x, y, r in [(0, 0, outer)] + holes:
        s = cu.splines.new("BEZIER")
        s.bezier_points.add(3)
        s.use_cyclic_u, s.resolution_u = True, res
        for p, (dx, dy) in zip(s.bezier_points, ((1, 0), (0, 1), (-1, 0), (0, -1))):
            c = Vector((x + dx * r, y + dy * r, 0))
            t = Vector((-dy, dx, 0)) * r * k
            p.co, p.handle_left, p.handle_right = c, c - t, c + t
    o = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    me.materials.clear()
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    obj = _add(me, name, mat, group, loc, rot)
    sharp_by_angle(obj.data, 40)
    return obj


def sharp_by_angle(me, deg):
    bm = bmesh.new()
    bm.from_mesh(me)
    lim = math.radians(deg)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim:
            e.smooth = False
    bm.to_mesh(me)
    bm.free()


def keycap(name, size, height, mat, group, uv_rect, fill=.96):
    """A moulded key cap standing on z = 0: tapered sides, rounded shoulder, hollowed top. The picture cell covers the top;
    the sides take the colour of the cell's border."""
    s, h = size, height
    rings = [(.5, .07, 0), (.5, .07, h * .16), (.455, .085, h * .62), (.425, .095, h * .9), (.412, .1, h * .965), (.39, .1, h * .992), (.365, .095, h)]
    dish = .03 * s
    rings += [(.365 * f, .095 * f, h - dish * (1 - f * f)) for f in (.86, .68, .48, .26)]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    loops = []
    for half, r, z in rings:
        half, r, line = half * s, r * s, []
        for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for i in range(5):
                a = math.radians(a0 + 90 * i / 4)
                line.append(bm.verts.new((cx * (half - r) + r * math.cos(a), cy * (half - r) + r * math.sin(a), z)))
        loops.append(line)
    n = len(loops[0])
    for a, b in zip(loops, loops[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    mid = bm.verts.new((0, 0, h - dish))
    for i in range(n):
        bm.faces.new((loops[-1][i], loops[-1][(i + 1) % n], mid))
    u0, v0, u1, v1 = uv_rect
    cell = .365 * s * 2 / fill
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = (u0 + min(.97, max(.03, c.x / cell + .5)) * (u1 - u0), v0 + min(.97, max(.03, c.y / cell + .5)) * (v1 - v0))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _add(me, name, mat, group)


# ---------- grouping ----------

def finish_group(group, parent=None, pivot=Matrix.Identity(4), name=None):
    """Apply modifiers and join all parts of a group. Moving groups are modelled around their own
    origin; the pivot then places them (and their axes) on the machine."""
    parts = GROUPS.pop(group)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    fresh = []
    for o in parts:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        n = bpy.data.objects.new(o.name + "_m", me)
        bpy.context.collection.objects.link(n)
        fresh.append(n)
    for o in parts:
        bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in fresh:
        o.select_set(True)
    bpy.context.view_layer.objects.active = fresh[0]
    if len(fresh) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = obj.data.name = name or group
    if parent:
        obj.parent = parent
    obj.matrix_local = pivot
    return obj
