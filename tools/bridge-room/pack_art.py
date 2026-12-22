"""Pack the bridge-room version's Blender renders for the page: assets/bridge-room/<set>/<name>.png to .webp beside it.

Opaque panels and scenes are laid on the page's own background colour first. The PNGs are build products and are not
committed. Usage: python3 tools/bridge-room/pack_art.py
"""
import glob
import os

from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "bridge-room"))
SPRITES = ("wheel", "bolt", "crankarm", "plug", "fuse_")
total = 0
for path in sorted(glob.glob(os.path.join(ROOT, "*", "*.png"))):
    name = os.path.basename(path)[:-4]
    im = Image.open(path).convert("RGBA")
    keep = name.startswith(SPRITES) or name == "board" or os.path.basename(os.path.dirname(path)) in ("consoles",) or name in ("patch", "valves", "fuse", "tune", "bolts")
    if not keep:
        bg = Image.new("RGBA", im.size, "#0d1119")
        bg.alpha_composite(im)
        im = bg.convert("RGB")
    out = path[:-4] + ".webp"
    im.save(out, quality=84, method=6)
    total += os.path.getsize(out)
print(f"packed {total / 1e6:.2f} MB")
