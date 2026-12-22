# Proposal: the tabletop version, in JavaScript

## Why

The owner, 2026-12-22: "lets add a javascript version, I think we went too far in one direction. I wanted the game to
feel more analog. would still be nice to have it be cross compatible with native builds, but web seems to probably be
the best way for now." And: "Analog focus: ship interiors are pre-render only, we want the players to treat this like
a board game, in person, assisted with touch screen, mouse keyboard etc".

So this version is a co-operative board game for a crew in one room. A shared screen is the table; each player's phone,
tablet or laptop is their station. Nobody walks a 3D ship. The Rust game stays as it is.

## What Changes

- **A round structure** (design 2): plan together, then the board plays the round out in a fixed order.
- **A station and room list** (design 3), the owner's, 2026-12-22.
- **Collaboration by design** (design 4): each station holds a fact or a resource another one needs.
- **Rules in one JavaScript module** (design 5) that needs no page, clock or network.
- **Pre-rendered interiors** (design 6): one cutaway board and a scene for each room, made in Blender.

Consoles are `tabletop-consoles`, repairs `tabletop-repairs`, play across devices `tabletop-network`.

## Impact

- New: `data/tabletop/`, `assets/tabletop/`, `tools/tabletop/`, `docs/mockups/tabletop.html` and its `lib/tabletop-*.js`.
- `CLAUDE.md` section 1: the walk-the-ship law covers the 3D game, not this version.
- No Rust code changes.
