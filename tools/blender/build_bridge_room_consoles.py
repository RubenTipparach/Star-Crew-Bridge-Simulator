"""Star Crew bridge-room: the analog console panels, modelled and rendered in Blender.

Owns the still art of every bridge console in the bridge-room version: slate-enamelled steel plates with rolled edges and one line in the station's colour, windows
over recessed screens, ivory gauges, bakelite knobs, slider slots, pressed keys and power sockets. The layout is
data/bridge-room/consoles.json, the same file the page lays its live parts over, so art and controls cannot disagree.
Needles, pointers, slider handles, lamps, chips and text are live and never baked in.

The construction is Fleet Command's Analog Panel Bible, through its panel kit (tools/blender/panelkit, copied with its
provenance in that folder's README). Each console is two 640 x 720 px plates, side by side on a wide screen and stacked
on a phone. 1 px is 1 mm.

    /opt/blender/blender -b --factory-startup --python tools/blender/build_bridge_room_consoles.py -- [--only helm] [--samples 40]
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "panelkit"))
import bpy  # noqa: E402
import panel_kit  # noqa: E402
import ui_render  # noqa: E402
from ui_shapes import NodeKit, Panel, circle, link_layers, metal, offset_poly, printed, rr  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "assets", "bridge-room", "consoles")
SPEC = json.load(open(os.path.join(ROOT, "data", "bridge-room", "consoles.json")))
SCALE = 1.5
LIGHTS = [("Key", (0.55, -0.9, -1.25), 2.3, (1.0, 0.95, 0.86), 9),
          ("Fill", (-0.7, 0.5, -1.0), 0.5, (0.72, 0.84, 1.0), 40)]


def enamel(name, col):
    """Stove enamel on steel: a faint orange peel, slow colour drift, and paint thinned to primer on worn edges."""
    k = NodeKit(name)
    geo = k.N.new("ShaderNodeNewGeometry")
    noise = k.tex("ShaderNodeTexNoise", 9.0, Detail=2.0)
    rgb = [int(col[i:i + 2], 16) for i in (1, 3, 5)]
    lo = "#%02x%02x%02x" % tuple(int(c * 0.93) for c in rgb)
    drift = k.ramp(noise.outputs["Fac"], lo, col, 0.3, 0.62)
    bev = k.N.new("ShaderNodeBevel")
    bev.inputs["Radius"].default_value = 0.0022
    dot = k.N.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    k.L.new(bev.outputs[0], dot.inputs[0])
    k.L.new(geo.outputs["Normal"], dot.inputs[1])
    chip = k.tex("ShaderNodeTexNoise", 260.0, Detail=8.0)
    wear = k.math("MULTIPLY", k.math("SUBTRACT", 1.0, dot.outputs["Value"]), 7.0, clamp=True)
    wear = k.math("GREATER_THAN", k.math("MULTIPLY", wear, chip.outputs["Fac"]), 0.45)
    mix = k.N.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    k.L.new(wear, mix.inputs[0])
    k.L.new(drift, mix.inputs[6])
    mix.inputs[7].default_value = (0.42, 0.40, 0.36, 1)
    k.set(Base_Color=mix.outputs[2], Metallic=wear, Roughness=0.42, Coat_Weight=0.35, Coat_Roughness=0.22)
    peel = k.tex("ShaderNodeTexNoise", 900.0, Detail=1.0)
    k.bump(peel.outputs["Fac"], 0.08)
    return k.mat


def glass(name, col="#050a09"):
    k = NodeKit(name)
    k.set(Base_Color=col, Roughness=0.35)
    return k.mat


def materials(K, col, accent):
    m = lambda key, make: K.mat(key, make)
    K.m.update(plate=m("enamel", lambda: enamel("enamel", col)), groove=m("groove", lambda: printed("groove", "#0c0b0a", 0.8)),
               bezel=m("chrome", lambda: metal("chrome", "#cfcac0", 0.2)), knob=m("bakelite", lambda: bakelite("bakelite", "#1a1614")),
               pointer=m("ivorypaint", lambda: printed("ivorypaint", "#efe4c8")), film=m("glass", lambda: glass("glass")),
               accent=m("accent", lambda: printed("accent", accent, 0.6)), dial=m("dial", lambda: printed("dial", "#e9dfc4", 0.7)), ink=m("ink", lambda: printed("ink", "#1d1a16", 0.8)),
               red=m("red", lambda: printed("red", "#b3261c", 0.7)), key=m("keycap", lambda: bakelite("keycap", "#d9cfb4", 0.38)),
               brass=m("brass", lambda: metal("brass", "#b98f4a", 0.3)))


def bakelite(name, col, rough=0.24):
    k = NodeKit(name)
    k.set(Base_Color=col, Roughness=rough, Coat_Weight=0.6, Coat_Roughness=0.12)
    return k.mat


def screw(K, x, y, a):
    K.cyl(x, y, 9.5, K.pt - 0.3, K.pt + 0.5, K.m["groove"])
    K.cyl(x, y, 8.0, K.pt, K.pt + 2.0, K.m["bezel"], r1=7.0)
    dx, dy = math.cos(a) * 6.4, math.sin(a) * 6.4
    K.tube([(x - dx, y - dy), (x + dx, y + dy)], [1.0, 1.0], K.m["groove"], flat=0.5, z=[K.pt + 2.0] * 2, sharp=True)


def gauge(K, it):
    x, y, r = it["x"], it["y"], it["r"]
    K.slab([circle(x, y, r + 4)], K.dz - 1, K.dz, K.m["dial"], bevel=0.2)
    n = 10
    for i in range(n * 5 + 1):  # the scale runs 240 degrees, from lower left over the top to lower right
        a = math.radians(150 + 240 * i / (n * 5))
        big = i % 5 == 0
        r0, r1 = r * (0.70 if big else 0.78), r * 0.86
        K.stroke([(x + math.cos(a) * r0, y + math.sin(a) * r0), (x + math.cos(a) * r1, y + math.sin(a) * r1)], 2.4 if big else 1.1, K.m["ink"])
    arc = lambda a0, a1, rad: [(x + math.cos(math.radians(a0 + (a1 - a0) * i / 24)) * rad, y + math.sin(math.radians(a0 + (a1 - a0) * i / 24)) * rad) for i in range(25)]
    K.stroke(arc(150, 390, r * 0.88), 1.6, K.m["ink"])
    if it["id"] in ("heat", "threat"):
        K.stroke(arc(318, 390, r * 0.78), 7, K.m["red"], K.dz + 0.04)
    K.slab([circle(x, y, r + 11), circle(x, y, r + 1)], 0, K.pt + 4.5, K.m["bezel"], bevel=2.6)


def knob(K, it):
    x, y, r = it["x"], it["y"], it["r"] * 0.72
    n = it["steps"] if isinstance(it["steps"], int) else len(it["steps"])
    for i in range(n):  # detent marks, 240 degrees like the gauges
        a = math.radians(150 + 240 * i / (n - 1))
        c, s = math.cos(a), math.sin(a)
        K.stroke([(x + c * r * 1.22, y + s * r * 1.22), (x + c * r * 1.38, y + s * r * 1.38)], 4, K.m["pointer"], K.pt)
    K.cyl(x, y, r * 1.12, K.pt - 0.5, K.pt + 1.5, K.m["bezel"], r1=r * 1.08)
    skirt = [(x + math.cos(t) * r * (1.0 + 0.045 * math.cos(20 * t)), y + math.sin(t) * r * (1.0 + 0.045 * math.cos(20 * t)))
             for t in [2 * math.pi * i / 240 for i in range(240)]]
    K.slab([skirt], K.pt, K.pt + r * 0.36, K.m["knob"], bevel=2.0)
    K.cyl(x, y, r * 0.80, K.pt + r * 0.34, K.pt + r * 0.42, K.m["knob"], r1=r * 0.74, seg=96)


def stick(K, it):
    """A flight stick's gate: a brass ring round a pressed rubber boot, with a mark at each quarter. The ball is live."""
    x, y, r = it["x"], it["y"], it["r"]
    K.cyl(x, y, r * 0.90, K.pt - 7, K.pt - 6, K.m["groove"])
    for i in range(5):  # the boot's folds, each ring smaller and higher
        a = r * (0.84 - 0.13 * i)
        K.slab([circle(x, y, a), circle(x, y, a - r * 0.10)], K.pt - 7, K.pt - 4 + i * 1.6, K.m["knob"], bevel=3.0)
    K.slab([circle(x, y, r + 4), circle(x, y, r * 0.90)], 0, K.pt + 5, K.m["bezel"], bevel=2.8)
    for i in range(4):
        c, s = math.cos(i * math.pi / 2), math.sin(i * math.pi / 2)
        K.stroke([(x + c * (r + 9), y + s * (r + 9)), (x + c * (r + 21), y + s * (r + 21))], 4, K.m["pointer"], K.pt)


def build(half, station, side, idx):
    w, h = SPEC["half_w_px"], SPEC["half_h_px"]
    K = Panel(half, w, h, mats=None)
    materials(K, SPEC["plate"], station["accent"])
    items = station[side]
    holes, films = [], []
    for it in items:
        if it["t"] == "screen":
            holes.append(rr(it["x"], it["y"], it["x"] + it["w"], it["y"] + it["h"], 22))
            films.append(holes[-1])
        elif it["t"] == "gauge":
            holes.append(circle(it["x"], it["y"], it["r"], 96))
        elif it["t"] == "stick":
            holes.append(circle(it["x"], it["y"], it["r"] * 0.93, 96))
        elif it["t"] == "slider":
            holes.append(rr(it["x"] - 11, it["y"] - 14, it["x"] + 11, it["y"] + it["h"] + 14, 10.5))
        elif it["t"] == "key":
            holes.append(rr(it["x"], it["y"], it["x"] + it["w"], it["y"] + it["h"], 16))
    p = K.plate([rr(3, 3, w - 3, h - 3, 26)] + holes)
    # pressed seats: the sockets that hold power chips and lamps
    seats = []
    for it in items:
        if it["t"] == "sockets":
            seats += [(it["x"] + c * it["dx"], it["y"] + r * it["dy"], it["r"]) for r in range(it["rows"]) for c in range(it["cols"])]
    if side == "left":
        seats += [(432 + 54 * i, 54, 20) for i in range(4)] if station["id"] != "engineering" else []
    else:
        seats += [(50 + 62 * i, 54, 20) for i in range(7)]
    for x, y, r in seats:
        K.cut(p, K.cyl_bm(__import__("bmesh").new(), x, y, r, K.pt - 5, K.pt + 5))
    K.finish(p, 1.2)
    for x, y, r in seats:
        K.slab([circle(x, y, r + 3), circle(x, y, r - 0.5)], K.pt - 1, K.pt + 1.4, K.m["brass"], bevel=0.9)
        K.cyl(x, y, r - 0.6, K.pt - 5.2, K.pt - 4.6, K.m["groove"])
    K.slab([rr(6, 6, w - 6, h - 6, 22)], K.dz - 8, K.dz - 6, K.m["groove"], bevel=0.2)
    for f in films:
        K.film(f)
        K.slab([offset_poly(f, -0.8), offset_poly(f, 2.6)], K.pt - 4.6, K.pt - 2.0, K.m["bezel"], bevel=0.9)
    for it in items:
        if it["t"] == "gauge":
            gauge(K, it)
        elif it["t"] == "knob":
            knob(K, it)
        elif it["t"] == "stick":
            stick(K, it)
        elif it["t"] == "key":
            x0, y0, x1, y1 = it["x"] + 6, it["y"] + 6, it["x"] + it["w"] - 6, it["y"] + it["h"] - 6
            K.slab([rr(x0, y0, x1, y1, 11)], -8, K.pt + 3.5, K.m["key"], bevel=4.5)
        elif it["t"] == "slider":
            n = it["max"]
            for i in range(n + 1):
                yy = it["y"] + it["h"] * i / n
                for s in (-1, 1):
                    K.stroke([(it["x"] + s * 24, yy), (it["x"] + s * 40, yy)], 4, K.m["pointer"], K.pt)
    if side == "left":
        # the name plate: a brass-edged black plaque, its name set live so it can be translated
        K.slab([rr(28, 26, 392, 82, 9)], K.pt - 0.5, K.pt + 1.6, K.m["brass"], bevel=1.0)
        K.slab([rr(33, 31, 387, 77, 6)], K.pt, K.pt + 1.9, K.m["knob"], bevel=0.5)
    else:
        K.slab([rr(478, 22, 616, 86, 15), rr(484, 28, 610, 80, 11)], K.pt - 0.5, K.pt + 2, K.m["bezel"], bevel=1.0)
        K.slab([rr(486, 30, 608, 78, 10)], K.pt - 2, K.pt + 4, K.m["key"], bevel=4.0)
    # the station's own colour: one painted line under the name plate, running across both halves
    K.stroke([(28 if side == "left" else 0, 95), (w if side == "left" else w - 24, 95)], 4, K.m["accent"], K.pt)
    for i, (x, y) in enumerate(((15, 15), (w - 15, 15), (15, h - 15), (w - 15, h - 15))):
        screw(K, x, y, 0.5 + 1.3 * i + idx)
    return K


def main():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    only = a[a.index("--only") + 1].split(",") if "--only" in a else None
    samples = int(a[a.index("--samples") + 1]) if "--samples" in a else 40
    os.makedirs(OUT, exist_ok=True)
    w, h = SPEC["half_w_px"], SPEC["half_h_px"]
    for idx, st in enumerate(SPEC["stations"]):
        for side in ("left", "right"):
            if only and st["id"] not in only and f"{st['id']}.{side}" not in only:
                continue
            panel_kit.reset_scene()
            build(f"{st['id']}_{side}", st, side, idx)
            ui_render.setup(int(w * SCALE), int(h * SCALE), samples,
                            LIGHTS)
            panel_kit.camera(w * 0.001, h * 0.001)
            link_layers(("glass",), (), softbox=0.9, ceiling=1.1)
            path = os.path.join(OUT, f"{st['id']}_{side}.png")
            bpy.context.scene.render.filepath = path
            bpy.ops.render.render(write_still=True)
            print("RENDERED", path, flush=True)


if __name__ == "__main__":
    main()
