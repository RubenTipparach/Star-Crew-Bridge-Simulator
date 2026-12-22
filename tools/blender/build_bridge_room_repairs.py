"""Star Crew bridge-room: the repair benches and their loose parts, modelled and rendered in Blender.

Owns the still art of the six repair games (openspec/changes/bridge-room-repairs): one bench plate per game, laid out from
data/bridge-room/repairs.json, and the parts a player's finger moves (valve wheel, bolt, crank arm, plug, fuses) as sprites on
nothing. It uses the consoles' materials and gauges, so a bench belongs to the same ship.

    /opt/blender/blender -b --factory-startup --python tools/blender/build_bridge_room_repairs.py -- [--only valves,bolt] [--samples 40]
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "panelkit"))
import bmesh  # noqa: E402
import bpy  # noqa: E402
import build_bridge_room_consoles as C  # noqa: E402
import panel_kit  # noqa: E402
import ui_render  # noqa: E402
from ui_shapes import Panel, circle, link_layers, rr  # noqa: E402

SPEC = json.load(open(os.path.join(C.ROOT, "data", "bridge-room", "repairs.json")))
OUT = os.path.join(C.ROOT, "assets", "bridge-room", "repairs")
GREEN = "#5f7468"
FUSES = {"red": "#b8392c", "yellow": "#d9a52a", "blue": "#2c66b0", "white": "#e8e2d2"}


def bench(name, g):
    w, h = SPEC["w_px"], SPEC["h_px"]
    K = Panel(name, w, h)
    C.materials(K, GREEN)
    holes, films, seats = [], [], []
    for it in g["items"]:
        if it["t"] == "gauge":
            holes.append(circle(it["x"], it["y"], it["r"], 96))
        elif it["t"] in ("well", "key"):
            holes.append(rr(it["x"], it["y"], it["x"] + it["w"], it["y"] + it["h"], 16))
            if it["t"] == "well":
                films.append(holes[-1])
        elif it["t"] == "bays":
            for i in range(it["n"]):
                x, y = it["x"] + i * it["dx"], it["y"]
                holes.append(rr(x - it["w"] / 2, y - it["h"] / 2, x + it["w"] / 2, y + it["h"] / 2, 12))
                films.append(holes[-1])
        elif it["t"] == "jacks":
            seats += [(it["x"] + i * it["dx"], it["y"], 27) for i in range(it["n"])]
    p = K.plate([rr(3, 3, w - 3, h - 3, 24)] + holes)
    for x, y, r in seats:
        K.cut(p, K.cyl_bm(bmesh.new(), x, y, r, K.pt - 6, K.pt + 5))
    K.finish(p, 1.2)
    K.slab([rr(6, 6, w - 6, h - 6, 20)], K.dz - 8, K.dz - 6, K.m["groove"], bevel=0.2)
    for x, y, r in seats:
        K.slab([circle(x, y, r + 8), circle(x, y, r - 4)], K.pt - 1, K.pt + 3, K.m["brass"], bevel=1.6)
        K.cyl(x, y, r - 1, K.pt - 6.2, K.pt - 5.6, K.m["groove"])
    for f in films:
        K.film(f)
    for it in g["items"]:
        if it["t"] == "gauge":
            C.gauge(K, dict(it))
        elif it["t"] == "knob":
            C.knob(K, dict(it, steps=8))
        elif it["t"] == "key":
            K.slab([rr(it["x"] + 6, it["y"] + 6, it["x"] + it["w"] - 6, it["y"] + it["h"] - 6, 11)], -8, K.pt + 3.5, K.m["key"], bevel=4.5)
        elif it["t"] == "hub":
            K.cyl(it["x"], it["y"], it["r"] * 0.5, K.pt - 1, K.pt + 3, K.m["bezel"], r1=it["r"] * 0.44, seg=64)
        elif it["t"] == "patchplate":
            x0, y0, x1, y1 = it["x"], it["y"], it["x"] + it["w"], it["y"] + it["h"]
            K.slab([rr(x0, y0, x1, y1, 34)], K.pt - 1, K.pt + 5, K.mat("steel", lambda: C.enamel("steel", "#9aa1a2")), bevel=2.2)
            K.slab([rr(x0 + 110, y0 + 110, x1 - 110, y1 - 110, 20)], K.pt + 4, K.pt + 7, K.mat("steel", None), bevel=1.6)
        elif it["t"] == "seats":
            for x, y in it["pts"]:
                K.cyl(x, y, it["r"] * 1.08, K.pt + 4.5, K.pt + 5.6, K.m["groove"], seg=64)
    for i, (x, y) in enumerate(((15, 15), (w - 15, 15), (15, h - 15), (w - 15, h - 15))):
        C.screw(K, x, y, 0.7 + i)
    return K


def part(name):
    """A loose part, drawn centred in its own small square. Returns (K, size px)."""
    n = {"wheel": 220, "bolt": 90, "crankarm": 300}.get(name, 110)
    K = Panel(name, n, n)
    C.materials(K, "#b3452c")
    c = n / 2
    if name == "wheel":
        K.slab([circle(c, c, 98, 96), circle(c, c, 76, 96)], 14, 30, K.m["plate"], bevel=7.9)
        for a in range(0, 360, 72):
            t = math.radians(a - 90)
            K.tube([(c, c), (c + math.cos(t) * 86, c + math.sin(t) * 86)], [9, 7], K.m["plate"], flat=0.7, z=[24, 22], sharp=True)
        K.cyl(c, c, 24, 8, 32, K.m["brass"], r1=20)
        K.blob(c, c - 87, 9, 9, 4, K.m["pointer"], z=30)
    elif name == "bolt":
        K.slab([[(c + math.cos(math.radians(60 * i + 30)) * 34, c + math.sin(math.radians(60 * i + 30)) * 34) for i in range(6)]], 0, 18, K.m["bezel"], bevel=2.4)
        K.cyl(c, c, 21, 17, 19, K.m["bezel"], r1=18)
        K.tube([(c, c - 8), (c, c - 25)], [2.4, 2.4], K.m["red"], flat=0.5, z=[19, 18.6], sharp=True)
    elif name == "crankarm":
        K.cyl(c, c, 38, 8, 26, K.m["bezel"], r1=34, seg=64)
        K.tube([(c, c), (c, c - 112)], [19, 13], K.m["bezel"], flat=0.6, z=[28, 28], sharp=True)
        K.cyl(c, c - 112, 28, 28, 62, K.m["knob"], r1=24, seg=64)
    elif name == "plug":
        K.cyl(c, c, 25, 0, 22, K.m["knob"], r1=22, seg=64)
        K.cyl(c, c, 16, 22, 30, K.m["brass"], r1=14, seg=64)
    else:
        col = FUSES[name.split("_")[1]]
        K.tube([(c - 34, c), (c + 34, c)], [21, 21], K.mat("glassy", lambda: C.bakelite("glassy", col, 0.18)), flat=0.9, z=[18, 18], sharp=True)
        for s in (-1, 1):
            K.tube([(c + s * 27, c), (c + s * 47, c)], [23, 23], K.m["bezel"], flat=0.9, z=[18, 18], sharp=True)
    return K, n


def main():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    names = list(SPEC["games"]) + ["wheel", "bolt", "crankarm", "plug"] + ["fuse_" + f for f in FUSES]
    if "--only" in a:
        names = a[a.index("--only") + 1].split(",")
    samples = int(a[a.index("--samples") + 1]) if "--samples" in a else 40
    os.makedirs(OUT, exist_ok=True)
    for name in names:
        panel_kit.reset_scene()
        if name in SPEC["games"]:
            bench(name, SPEC["games"][name])
            w, h = SPEC["w_px"], SPEC["h_px"]
        else:
            _k, w = part(name)
            h = w
        ui_render.setup(int(w * C.SCALE), int(h * C.SCALE), samples, C.LIGHTS)
        panel_kit.camera(w * 0.001, h * 0.001)
        link_layers(("glass",), (), softbox=0.9, ceiling=1.1)
        bpy.context.scene.render.filepath = os.path.join(OUT, name + ".png")
        bpy.ops.render.render(write_still=True)
        print("RENDERED", name, flush=True)


main()
