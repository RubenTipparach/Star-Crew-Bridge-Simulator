# Proposal: a new repair game suite for the tabletop version

## Why

The owner, 2026-12-22: "lets redesign the repair minigame suite", for a game that is "more analog" and promotes "cross
collaboration". The 3D game's suite has more than twenty games, mostly played alone (`repair-minigames`).

## What Changes

- **Six benches**, each one physical action: plug, turn, swap, wind, tune, tighten.
- **Every bench takes two people.** One has the bench, another has the card, and neither can see the other's.
- **Every room uses one of the six** (`data/tabletop/rules.json`), so a crew gets good at them.

## Impact

- `docs/mockups/lib/tabletop-repairs.js`, `data/tabletop/repairs.json`, `tools/blender/build_tabletop_repairs.py`.
- The 3D game's repair games are unchanged.
