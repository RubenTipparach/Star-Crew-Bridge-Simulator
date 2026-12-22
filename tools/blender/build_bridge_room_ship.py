"""Star Crew bridge-room: the ship board and the room scenes, modelled and rendered in Blender.

Owns the only views of the ship's interior in the bridge-room version (owner, 2026-12-22: "ship interiors are pre-render
only"): one cutaway board seen from above, which crew tokens are moved across, and one scene per room for when a team
works there. Rooms come from data/bridge-room/ship.json. It also writes data/bridge-room/board.json, each room's outline and
centre in board image fractions, projected through the same camera, so tokens and touches land on the art.

    /opt/blender/blender -b --factory-startup --python tools/blender/build_bridge_room_ship.py -- [--views board,warpcore] [--samples 48]
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "panelkit"))
import ui_render  # noqa: E402
from panel_kit import srgb  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
SHIP = json.load(open(os.path.join(ROOT, "data", "bridge-room", "ship.json")))
OUT = os.path.join(ROOT, "assets", "bridge-room", "ship")
STATION = {s["id"]: s["accent"] for s in json.load(open(os.path.join(ROOT, "data", "bridge-room", "consoles.json")))["stations"]}
WALL = 1.5
BW, BH = 2400, 1200
_m = {}


def mat(col, rough=0.55, metal=0.0, glow=0.0):
    k = (col, rough, metal, glow)
    if k not in _m:
        m = bpy.data.materials.new(col)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        c = (*srgb(col), 1)
        b.inputs["Base Color"].default_value = c
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        if glow:
            b.inputs["Emission Color"].default_value = c
            b.inputs["Emission Strength"].default_value = glow
        _m[k] = m
    return _m[k]


def add(bm, m, bevel=0.03, smooth=False):
    me = bpy.data.meshes.new("p")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = smooth and abs(f.normal.z) < 0.9
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    ob = bpy.data.objects.new("p", me)
    bpy.context.scene.collection.objects.link(ob)
    if bevel:
        b = ob.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method = bevel, 2, "ANGLE"
    return ob


def box(x, y, z, w, d, h, m, rot=0.0, bevel=0.04):
    """A box standing on height z, centred on (x, y), turned rot degrees."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((x, y, z + h / 2)) @ Matrix.Rotation(math.radians(rot), 4, "Z") @ Matrix.Diagonal((w, d, h, 1)))
    return add(bm, m, bevel)


def cyl(x, y, z, r, h, m, r1=None, axis=None, seg=28, bevel=0.03):
    """A cylinder standing on z, or lying along "x" or "y" with its axis at height z."""
    bm = bmesh.new()
    t = Matrix.Translation((x, y, z + (0 if axis else h / 2)))
    if axis:
        t = t @ Matrix.Rotation(math.pi / 2, 4, "Y" if axis == "x" else "X")
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r1 is None else r1, depth=h, matrix=t)
    return add(bm, m, bevel, True)


def ball(x, y, z, r, m, sz=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((1, 1, sz, 1)))
    ob = add(bm, m, 0)
    for f in ob.data.polygons:
        f.use_smooth = True
    return ob


def prism(poly, z0, z1, m, bevel=0.0):
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, y, z0)) for x, y in poly])
    ex = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, z1 - z0), verts=[v for v in ex["geom"] if isinstance(v, bmesh.types.BMVert)])
    return add(bm, m, bevel)


def walls(poly, door, m, cap):
    """Low cutaway walls round a room, open where the door is (a point on the outline, 1.4 m clear)."""
    n = len(poly)
    for i in range(n):
        a, b = Vector(poly[i]), Vector(poly[(i + 1) % n])
        d = b - a
        L = d.length
        u = d / L
        spans = [(0, L)]
        high = 0.42 if u.x > 0.5 else WALL  # the wall nearest the viewer is cut low so it hides nothing
        if door:
            t = (Vector(door) - a).dot(u)
            if abs((Vector(door) - a - u * t).length) < 0.05 and 0 < t < L:
                spans = [(0, t - 0.75), (t + 0.75, L)]
                for s in (-0.75, 0.75):
                    c = a + u * (t + s)
                    box(c.x, c.y, 0, 0.22, 0.34, high + 0.12, cap, math.degrees(math.atan2(u.y, u.x)))
        for s0, s1 in spans:
            if s1 - s0 < 0.05:
                continue
            c = a + u * (s0 + s1) / 2
            r = math.degrees(math.atan2(u.y, u.x))
            box(c.x, c.y, 0, s1 - s0 + 0.12, 0.14, high, m, r, 0.02)
            box(c.x, c.y, high, s1 - s0 + 0.16, 0.2, 0.07, cap, r, 0.02)


STEEL, DARK, IVORY, BRASS, WOOD = "#9aa0a2", "#24282c", "#e6dcc2", "#b98f4a", "#7a4e2c"


def chair(x, y, rot, col):
    box(x, y, 0.0, 0.16, 0.16, 0.4, mat(DARK))
    box(x, y, 0.4, 0.62, 0.62, 0.14, mat(col), rot, 0.06)
    a = math.radians(rot)
    box(x - math.cos(a) * 0.29, y - math.sin(a) * 0.29, 0.5, 0.12, 0.6, 0.55, mat(col), rot, 0.05)


def desk(x, y, rot, col, w=1.9):
    a = math.radians(rot)
    box(x, y, 0, 0.6, w, 0.62, mat(col, 0.4), rot, 0.06)
    box(x - math.cos(a) * 0.08, y - math.sin(a) * 0.08, 0.62, 0.5, w - 0.16, 0.05, mat("#c98f3e", glow=0.5), rot, 0.01)
    box(x + math.cos(a) * 0.28, y + math.sin(a) * 0.28, 0.62, 0.12, w, 0.4, mat(col, 0.4), rot, 0.04)


def furnish(r):
    """The one thing that makes each room readable from above, then its small parts."""
    i = r["id"]
    if i == "bridge":
        for s, x, y, a in (("helm", 18.6, 1.0, 0), ("weapons", 18.6, -1.0, 0), ("sensors", 17.4, 3.1, 60), ("engineering", 17.4, -3.1, -60),
                           ("shields", 15.6, 3.9, 78), ("science", 15.6, -3.9, -78), ("security", 14.0, 3.0, 180), ("repair", 14.0, -3.0, 180)):
            desk(x, y, a, STATION[s], 1.5)
            c = math.radians(a)
            chair(x - math.cos(c) * 1.0, y - math.sin(c) * 1.0, a, STATION[s])
        cyl(16.3, 0, 0, 1.15, 0.2, mat(BRASS, 0.3, 1))
        chair(16.2, 0, 0, "#3a3030")
        box(20.2, 0, 0.5, 0.1, 2.1, 0.9, mat("#7ab8ff", glow=2.2))
    elif i == "warpcore":
        x, y = -17.4, -3.8
        cyl(x, y, 0, 2.2, 0.25, mat(STEEL, 0.35, 0.8), seg=48)
        cyl(x, y, 0.25, 0.98, 2.9, mat("#3fd0ff", glow=2.6))
        for z in (0.35, 1.25, 2.15):
            cyl(x, y, z, 1.18, 0.16, mat(BRASS, 0.3, 1), seg=40)
        for a in range(0, 360, 60):
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            box(x + c * 1.75, y + s * 1.75, 0.25, 0.5, 0.36, 1.7, mat(DARK, 0.4, 0.5), a)
        for yy in (-0.2, -7.4):
            cyl(-17.6, yy, 0.55, 0.32, 6.4, mat("#c4622a", 0.4), axis="x")
        for k in range(3):
            desk(-14.4, -6.6 + 2.6 * k, 0, STATION["engineering"], 1.8)
    elif i == "transporter":
        cyl(-10.9, -3.7, 0, 1.35, 0.28, mat(STEEL, 0.35, 0.7), seg=40)
        for k in range(6):
            a = math.radians(60 * k)
            cyl(-10.9 + math.cos(a) * 0.86, -3.7 + math.sin(a) * 0.86, 0.28, 0.33, 0.05, mat("#58c4ff", glow=2.4), bevel=0)
        cyl(-10.9, -3.7, 0.28, 0.3, 0.05, mat("#58c4ff", glow=2.4), bevel=0)
        desk(-8.3, -3.4, 180, STATION["helm"], 1.9)
    elif i == "medical":
        for k in range(3):
            x = -6.0 + 1.75 * k
            box(x, -4.2, 0.25, 0.85, 1.7, 0.32, mat("#f2f2ea"), bevel=0.08)
            box(x, -3.65 - 1.1, 0.57, 0.65, 0.4, 0.12, mat("#8fd0c8"), bevel=0.05)
            box(x, -5.0, 0.7, 0.8, 0.1, 0.55, mat("#7dffcf", glow=1.8))
        box(-2.2, -1.9, 0, 1.1, 0.5, 0.9, mat("#dfe6e2"))
        box(-2.2, -1.9, 0.9, 0.5, 0.14, 0.03, mat("#2fa860", glow=1.0), bevel=0)
        box(-2.2, -1.9, 0.9, 0.14, 0.4, 0.035, mat("#2fa860", glow=1.0), bevel=0)
    elif i == "environment":
        for k in range(3):
            x = -11.9 + 1.55 * k
            cyl(x, 4.3, 0, 0.58, 1.6, mat("#c9d8c4", 0.3, 0.4))
            cyl(x, 4.3, 0.55, 0.61, 0.4, mat("#8aff7a", glow=1.8), bevel=0)
        cyl(-8.3, 3.1, 0, 0.72, 0.3, mat(DARK))
        for k in range(4):
            box(-8.3, 3.1, 0.3, 1.2, 0.2, 0.06, mat(STEEL, 0.3, 0.8), 45 * k)
        box(-11.2, 1.8, 0, 2.6, 0.7, 0.45, mat(WOOD))
        rnd = random.Random(7)
        for k in range(22):
            ball(-12.3 + 0.105 * k, 1.8 + rnd.uniform(-.2, .2), 0.6 + rnd.uniform(0, .2), rnd.uniform(.14, .24), mat(rnd.choice(("#4f9a3a", "#6fb04a", "#356f33"))))
    elif i == "kitchen":
        box(-4.1, 4.75, 0, 5.0, 0.7, 0.85, mat("#d8d2c0"))
        for k in range(3):
            cyl(-5.8 + 0.8 * k, 4.75, 0.85, 0.26, 0.06, mat("#ff6a2a", glow=2.2) if k == 1 else mat(DARK))
        cyl(-3.4, 4.75, 0.85, 0.3, 0.35, mat("#b04a34"))
        for x in (-5.4, -2.9):
            cyl(x, 2.6, 0, 0.13, 0.62, mat(DARK))
            cyl(x, 2.6, 0.62, 0.72, 0.09, mat(WOOD))
            for a in (20, 140, 260):
                cyl(x + math.cos(math.radians(a)) * 0.98, 2.6 + math.sin(math.radians(a)) * 0.98, 0, 0.25, 0.42, mat("#c3912b"))
            cyl(x + 0.2, 2.7, 0.71, 0.2, 0.05, mat("#f4f0e4"), bevel=0)
    elif i == "recreation":
        box(1.1, 3.5, 0.2, 2.5, 1.45, 0.5, mat(WOOD), bevel=0.08)
        box(1.1, 3.5, 0.68, 2.15, 1.1, 0.05, mat("#2f9a5e"), bevel=0)
        rnd = random.Random(3)
        for k in range(7):
            ball(1.1 + rnd.uniform(-.9, .9), 3.5 + rnd.uniform(-.4, .4), 0.79, 0.075, mat(rnd.choice(("#e8d23a", "#d2392c", "#f2efe4", "#2c55c0"))))
        box(4.2, 3.4, 0, 0.75, 2.4, 0.42, mat("#a8372b"), bevel=0.12)
        box(4.5, 3.4, 0.4, 0.22, 2.4, 0.45, mat("#a8372b"), bevel=0.09)
        cyl(3.1, 3.4, 0, 0.42, 0.36, mat(WOOD))
        box(-0.35, 2.0, 0, 0.5, 0.7, 1.25, mat("#6b4a80"))
        box(-0.08, 2.0, 0.65, 0.05, 0.5, 0.4, mat("#ff7ad8", glow=3))
    elif i == "psych":
        cyl(1.9, -3.3, 0, 1.5, 0.04, mat("#c98a9a"), bevel=0, seg=48)
        cyl(1.9, -3.3, 0.04, 1.0, 0.03, mat("#e6cdb0"), bevel=0, seg=48)
        box(1.4, -4.0, 0.12, 2.3, 0.85, 0.34, mat("#4e7f8f"), bevel=0.14)
        box(0.45, -4.0, 0.42, 0.55, 0.85, 0.32, mat("#4e7f8f"), 0, 0.12)
        chair(3.0, -2.5, 215, "#8d5a3a")
        cyl(4.2, -4.6, 0, 0.3, 0.45, mat("#b9785a"), 0.24)
        for k in range(6):
            ball(4.2 + math.cos(k) * .2, -4.6 + math.sin(k) * .2, 0.75 + .08 * k, 0.24, mat("#4f8a4a"))
        cyl(-0.3, -4.7, 0, 0.05, 1.3, mat(BRASS, 0.3, 1))
        cyl(-0.3, -4.7, 1.2, 0.34, 0.35, mat("#ffdca0", glow=2.5), 0.2)
    elif i == "armory":
        for k in range(4):
            x = 6.2 + 1.45 * k
            y = 7.5 - 0.66 * k - 0.2
            box(x, y, 0, 1.1, 0.42, 1.35, mat("#6a2f28"))
            for j in range(3):
                box(x - 0.32 + 0.32 * j, y - 0.25, 0.3, 0.1, 0.1, 0.95, mat(STEEL, 0.3, 0.9), bevel=0.02)
        for x, y, r in ((7.2, 3.2, 8), (9.6, 2.7, -6)):
            box(x, y, 0, 1.4, 0.85, 0.6, mat("#5c6a3c"), r, 0.06)
            box(x, y, 0.6, 1.44, 0.89, 0.09, mat("#46522e"), r, 0.03)
        for k in range(3):
            cyl(11.6, 2.2 + .5 * k, 0, 0.2, 0.55, mat("#d2a22c"))
    elif i == "torpedo":
        for y in (-2.4, -4.0):
            cyl(10.6, y, 0.75, 0.56, 3.9, mat("#767c80", 0.35, 0.8), axis="x")
            for x in (9.0, 10.4, 11.8):
                cyl(x, y, 0.75, 0.66, 0.24, mat(BRASS, 0.3, 1), axis="x")
            cyl(8.5, y, 0.75, 0.42, 0.12, mat("#ff8a3a", glow=2.4), axis="x")
        for k, y in enumerate((-3.0, -4.3, -5.6, -6.9)):
            cyl(6.6, y, 0.42, 0.36, 1.7, mat("#c8c2b2", 0.4), axis="x")
            cyl(7.58, y, 0.42, 0.36, 0.3, mat("#b3261c"), 0.1, axis="x")
    elif i in ("turret_p", "turret_s"):
        s = 1 if i == "turret_p" else -1
        cyl(0.8, 7.5 * s, 0, 1.3, 0.3, mat(STEEL, 0.35, 0.7), seg=40)
        cyl(0.8, 7.5 * s, 0.3, 0.95, 0.75, mat("#a8372b", 0.4), 0.75, seg=40)
        for dx in (-0.3, 0.3):
            cyl(0.8 + dx, 8.8 * s, 0.75, 0.15, 2.6, mat(DARK, 0.3, 0.8), axis="y")
        chair(0.8, 6.5 * s, 90 * s, "#3a3030")
        for k in range(3):
            box(-2.4 + .0 * k, (6.4 + .85 * k) * s, 0, 0.8, 0.62, 0.55, mat("#5c6a3c"))
        desk(3.6, 7.3 * s, 0, STATION["weapons"], 1.7)
    elif i == "holodeck":
        g = mat("#ffd23a", glow=1.1)
        for k in range(9):
            box(-12.3 + k, 7.65, 0.0, 0.05, 3.5, 0.05, g, bevel=0)
        for k in range(4):
            box(-8.3, 6.2 + k * .98, 0.0, 8.8, 0.05, 0.05, g, bevel=0)
        ball(-10.4, 7.6, 0.1, 1.25, mat("#e2c27a"), 0.35)
        for x, y in ((-10.5, 7.9), (-9.6, 7.2)):
            cyl(x, y, 0.3, 0.09, 1.3, mat(WOOD), 0.06)
            for a in range(0, 360, 60):
                box(x + math.cos(math.radians(a)) * .42, y + math.sin(math.radians(a)) * .42, 1.55, 0.85, 0.24, 0.06, mat("#3f9a4a"), a)
        ball(-6.2, 7.6, 0.05, 1.3, mat("#3ab0d8", 0.15, glow=0.3), 0.08)
    elif i == "airlock":
        for k in range(8):
            box(-11.9 + 1.05 * k, -9.2, 0.05, 0.6, 0.35, 0.04, mat("#e0b020" if k % 2 else "#201d18"), 25, 0)
        cyl(-8.3, -9.35, 0.85, 0.85, 0.3, mat("#c3912b", 0.4), axis="y", seg=40)
        cyl(-8.3, -9.1, 0.85, 0.5, 0.2, mat(STEEL, 0.3, 0.9), axis="y")
        for k in range(3):
            x = -12.1 + .95 * k
            box(x, -6.4, 0, 0.55, 0.42, 1.0, mat("#e8e4d6"), bevel=0.12)
            ball(x, -6.4, 1.22, 0.27, mat("#d08a2a", 0.15))
        box(-5.0, -6.6, 0, 1.4, 0.6, 0.45, mat(DARK))
        cyl(-5.0, -8.4, 0, 0.24, 1.05, mat("#3a78c0", 0.35))
        cyl(-4.4, -8.4, 0, 0.24, 1.05, mat("#3a78c0", 0.35))
    elif i == "shuttle":
        prism([(-19.9, 4.2), (-16.4, 4.2), (-14.9, 5.1), (-14.9, 6.3), (-16.4, 7.2), (-19.9, 7.2)], 0.35, 1.35, mat("#e4dfd0", 0.35), 0.18)
        prism([(-16.6, 4.7), (-15.5, 5.3), (-15.5, 6.1), (-16.6, 6.7)], 1.34, 1.5, mat("#1c3040", 0.1), 0.05)
        for y in (3.8, 7.6):
            cyl(-18.4, y, 0.6, 0.34, 3.0, mat("#2b5f94", 0.35), axis="x")
            cyl(-19.95, y, 0.6, 0.27, 0.12, mat("#7ae0ff", glow=4), axis="x")
        box(-18.2, 5.7, 1.35, 2.2, 0.3, 0.02, mat("#a8372b"), bevel=0)
        for k in range(3):
            box(-14.2, 7.6 - .0 * k, 0.0 + .5 * k, 0.7, 0.7, 0.48, mat("#8a6a3a"))


def build():
    sc = bpy.context.scene
    hull = SHIP["hull_m"]
    prism(hull, -1.5, -0.32, mat("#c9c3b2", 0.4, 0.15), 0.35)
    prism([(x * 0.985, y * 0.97) for x, y in hull], -0.4, -0.12, mat("#33383c", 0.6), 0.05)
    for s in (-1, 1):  # drive bells at the stern and a painted band down each side
        for y in (3.4, 6.2):
            cyl(-22.7, y * s, -0.8, 0.95, 1.4, mat("#5a5e62", 0.3, 0.8), axis="x", seg=36)
            cyl(-23.42, y * s, -0.8, 0.7, 0.1, mat("#6ae0ff", glow=6), axis="x", seg=36)
        box(-4, 10.0 * s, -0.14, 19, 0.24, 0.05, mat("#b3452c"), bevel=0)
    prism(SHIP["corridor"], -0.12, 0.0, mat("#8b8674", 0.6))
    for k in range(13):
        box(-12 + 2 * k, 0, 0.0, 1.5, 0.12, 0.02, mat("#ffe6b0", glow=1.4), bevel=0)
    wall, cap = mat("#b9b2a0", 0.5), mat("#ece4d0", 0.4)
    for r in SHIP["rooms"]:
        prism(r["poly"], -0.12, 0.0, mat(r["floor"], 0.55))
        xs = [p[0] for p in r["poly"]]
        ys = [p[1] for p in r["poly"]]
        cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
        # doors face the corridor; outer rooms open on the room inboard of them
        door = {"bridge": (13.4, 0.0), "warpcore": (-13.4, 0.0), "shuttle": (-13.4, 5.5)}.get(r["id"])
        if door is None:
            y = min(ys, key=abs)
            door = (max(xs) - 1.6, y)
        walls(r["poly"], door, wall, cap)
        furnish(r)
        ld = bpy.data.lights.new("lamp", "AREA")
        ld.energy, ld.size, ld.color = 80 if r["id"] not in ("holodeck", "bridge") else 52, 2.2, srgb(r["lamp"])
        ob = bpy.data.objects.new("lamp", ld)
        ob.location = (cx, cy, 4.2)
        ob.visible_camera = False
        sc.collection.objects.link(ob)


def camera_board():
    """Straight on to the ship's length, tipped 32 degrees off vertical: walls read as walls, no room hides another."""
    cd = bpy.data.cameras.new("Board")
    cd.type, cd.ortho_scale = "ORTHO", 48.5
    cam = bpy.data.objects.new("Board", cd)
    a = math.radians(32)
    cam.rotation_euler = (a, 0, 0)
    cam.location = (-0.6, -math.sin(a) * 60 + 0.1, math.cos(a) * 60)
    bpy.context.scene.collection.objects.link(cam)
    return cam


def camera_room(r):
    xs = [p[0] for p in r["poly"]]
    ys = [p[1] for p in r["poly"]]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    size = max(max(xs) - min(xs), (max(ys) - min(ys)) * 1.35)
    cd = bpy.data.cameras.new(r["id"])
    cd.lens, cd.dof.use_dof, cd.dof.aperture_fstop = 42, True, 0.35
    cam = bpy.data.objects.new(r["id"], cd)
    d = size * 1.42
    cam.location = (cx - d * 0.24, cy - d * 0.66, d * 0.80)
    look = Vector((cx, cy + 0.1, 0.4))
    cam.rotation_mode = "QUATERNION"
    cam.rotation_quaternion = (look - cam.location).to_track_quat("-Z", "Y")
    cd.dof.focus_distance = (look - cam.location).length
    bpy.context.scene.collection.objects.link(cam)
    return cam


def main():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    views = a[a.index("--views") + 1].split(",") if "--views" in a else ["board"] + [r["id"] for r in SHIP["rooms"]]
    samples = int(a[a.index("--samples") + 1]) if "--samples" in a else 48
    scale = float(a[a.index("--scale") + 1]) if "--scale" in a else 1.0
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ui_render.setup(BW, BH, samples, [("Key", (0.45, 0.5, -1.0), 1.5, (1.0, 0.93, 0.82), 6)], world=(0.10, 0.115, 0.15),
                    bounces=dict(max_bounces=5, diffuse_bounces=3))
    build()
    sc = bpy.context.scene
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    cam = camera_board()
    bpy.context.view_layer.update()

    def uv(x, y, z=0.0):
        sc.render.resolution_x, sc.render.resolution_y = BW, BH
        v = world_to_camera_view(sc, cam, Vector((x, y, z)))
        return [round(v.x, 4), round(1 - v.y, 4)]
    board = {"image_px": [BW, BH], "rooms": {}}
    for r in SHIP["rooms"]:
        n = len(r["poly"])
        board["rooms"][r["id"]] = {"outline": [uv(x, y) for x, y in r["poly"]],
                                   "centre": uv(sum(p[0] for p in r["poly"]) / n, sum(p[1] for p in r["poly"]) / n)}
    with open(os.path.join(ROOT, "data", "bridge-room", "board.json"), "w") as f:
        json.dump(board, f, separators=(",", ":"))
        f.write("\n")
    rooms = {r["id"]: r for r in SHIP["rooms"]}
    for v in views:
        w, h = (BW, BH) if v == "board" else (1120, 630)
        sc.camera = cam if v == "board" else camera_room(rooms[v])
        sc.render.resolution_x, sc.render.resolution_y = int(w * scale), int(h * scale)
        sc.render.filepath = os.path.join(OUT, f"{v}.png")
        bpy.ops.render.render(write_still=True)
        print("RENDERED", v, flush=True)


main()
