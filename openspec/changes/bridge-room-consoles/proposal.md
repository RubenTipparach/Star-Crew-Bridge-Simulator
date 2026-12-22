# Proposal: analog consoles for the bridge-room version

## Why

The owner, 2026-12-22: "use art skills from fleet command, and design the bridge console UI really nicely, to promote
cross collaboration between bridge officers", for a game that should "feel more analog".

## What Changes

- **Eight consoles** on one slate-grey steel panel, each with a small accent colour, with sticks, knobs, sliders, dials, keys, lamps and power chips.
- **One layout file** (`data/bridge-room/consoles.json`) that the Blender plates and the live page both read.
- **Two halves a console**: side by side on a wide screen, stacked on an upright phone.
- **Request lamps and power sockets on every console**, so what others need is always in view.

## Impact

- `tools/blender/build_bridge_room_consoles.py`, with Fleet Command's panel kit copied to `tools/blender/panelkit/`.
- These consoles do not replace the flat consoles of the 3D game (`bridge-stations` 8).
