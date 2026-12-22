# Proposal: the bridge-room version, in JavaScript

## Why

The owner, 2026-12-22: "lets add a javascript version, I think we went too far in one direction. I wanted the game to
feel more analog. would still be nice to have it be cross compatible with native builds, but web seems to probably be
the best way for now." Then, on the first draft, which was played in rounds on a board: "I'm looking for a more realtime
experience, not a table top game, where each player is in front of a station console, with one TV hving the scehmatic of
the ship, and another screen being the main viewport that heml", "that helm manages".

So a room becomes the bridge. One TV shows the ship's schematic, another screen is the view out, and each player sits at
a console on their own device. Everything runs live. Nobody walks a 3D ship. The Rust game stays as it is.

## What Changes

- **Three kinds of screen** (design 1): the schematic, the main screen, and a console for each station.
- **A live simulation** (design 2): the ship flies, guns charge, fires grow and teams walk while people talk.
- **Helm manages the main screen** (design 3): it flies the ship and picks what everyone sees.
- **A station and room list** (design 4), the owner's, 2026-12-22.
- **Collaboration by design** (design 5): each station holds a fact or a resource another one needs.
- **Pre-rendered interiors** (design 7): one cutaway of the ship and a scene for each room, made in Blender.

Consoles are `bridge-room-consoles`, repairs `bridge-room-repairs`, play across devices `bridge-room-network`.

## Impact

- New: `data/bridge-room/`, `assets/bridge-room/`, `tools/bridge-room/`, `docs/mockups/bridge-room.html` and its `lib/bridge-room-*.js`.
- `CLAUDE.md` section 1: the walk-the-ship law covers the 3D game, not this version.
- No Rust code changes.
