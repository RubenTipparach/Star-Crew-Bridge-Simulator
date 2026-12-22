# Star Crew Bridge Simulator: rules for Claude

Star Crew is a starship bridge simulator played online with friends. A core crew of four,
possibly more, runs one ship: they walk a full 3D bridge and the decks behind it, sit at
stations, route power, keep the air breathable, repair damage, man or automate turrets, load
missiles and launch fighters. It runs on a **custom engine**, on the desktop and in the browser,
in a low-poly style. Raspberry Pi 5s are machines for testing multiplayer, not a performance target
(section 2).

These rules are binding. When a rule here conflicts with a general habit, a design doc or a
tool's default, this file wins. They were adapted from the owner's other projects
(Pale-Blue-Dot, the Undercity/Brushfire `fps-game-demo` and `star-crew-64`), and every rule
taken from there says so. See `docs/analysis/` for what was learned from each.

> **THE LAW: one game, played on foot** (owner, 2026-10-12: "this is a requuired law, imprinted
> into claude md"). The player is a body in the 3D ship and walks it to do everything: to a station
> to sit and open its console, to a machine or box to repair it, to a fire to put it out, to injured
> crew to pick them up, carry them to the medbay and heal them. Nothing is reached from a menu
> without the walk, and every playtest shows the walking. **Maximum immersion** ("we must go for
> maximumum immersion"): first person throughout, through the body's own eyes; the camera sits down
> with the body and the console comes up from the desk it sat at, and it rises with the body when it
> stands; the ship around the player keeps running and is seen, never a cut to a menu or a black
> screen between walking and working. It outranks every other rule here, every
> design and every plan; section 1 ("One game") and section 12 ("A playtest shows the game as it is
> played") give its detail.

**This file is the only copy of these rules.** `AGENTS.md` is a pointer to it and must stay
one. Write a rule here, never there. Two files that have to agree are two files that won't, and
the one that is wrong is always the one nobody is reading. `openspec/config.yaml` points here
for the same reason.

Contents:

1. Owner direction (standing instructions)
2. Performance, and what the Raspberry Pis are for
3. Spec-driven work: OpenSpec
4. Write it up before touching code
5. Writing style
6. Architecture and code quality
7. Ship and simulation invariants
8. Deck (level) design rules
9. Art: low poly
10. UI work
11. Mockups
12. Verification
13. Working with the owner
14. Skills in this repository
15. Design references
16. Documented exceptions

---

## 1. Owner direction (standing instructions)

From the owner's brief, 2026-10-04. Quotes are the owner's words.

- **This is the main repository.** "starcrew bridge sim will be our main repo here."
  `star-crew-64` (the N64 prototype of the same game) is reference only.
- **The game.** "A bridge simulator game that can be played with friends online. We'll aim for
  a core of 4 players, possibly more can join. The game simulates a starship bridge with
  multiple stations and activities the crew can do to make sure the ship is operating at peak
  capacity. Some players can even launch as a fighter if they wanted to."
- **Peak simulation.** "We're aiming for peak simulation systems here, so things like a full 3D
  starship bridge is vital to making this game work." The ship has:
  - a full floor plan;
  - a starship energy simulation system;
  - life support;
  - an engineering bay;
  - a fully working shuttle bay;
  - manable or automated turrets and missile launchers.
- **A custom engine.** "Ideally a custom engine because our ship needs to decouple the bridge
  and internal ship aspects from the exterior of the ship."
- **Low poly.** "I'm all for low poly aesthetics."
- **The Pi is not a performance target** (owner, 2026-10-17: "disregard pi measurements, we dont
  care about pi performance, they are for testing multiplayer"). This replaces the first brief's
  hard requirement ("I want this to run on pi3 1gb ram!", then "we're running on a pi5 1gb-4gb, 4 GB
  can be used as main server too"). Section 2 says what follows. Brush-built, portal-culled decks
  stay the approach: they are how the decks are made, not a concession to the Pi.
- **The stack is decided, and the graphics stay modest** (owner, 2026-10-04, on the
  engine-stack recommendation): "That's fine..this game doesn't need high end graphics. Your
  stack sounds like a solid plan". The engine is Rust with SDL3 and sokol_gfx on OpenGL ES 3.0
  (owner, 2026-10-07: "sokol it is then", "with sdl3"; `openspec/changes/engine-stack`). Spend
  effort on the simulation, not on rendering features the game does not need.
- **WebRTC for every player, in the browser and on the desktop** (owner, 2026-10-07: "I want to
  use webrtc if posible to do multiplayer on web and desktop"). A browser build is a playtest
  target, never the measure of the game's speed (`engine-stack` section 10a,
  `netcode-and-sessions`, `matchmaker`).
- **Every merge to main is deployed to itch.io** (owner, 2026-10-10: "modify deploy only on merge to
  master", replacing 2026-10-08's "deploy after every commit"). `.github/workflows/web.yml` builds the
  engine for the browser and pushes it with butler (`BUTLER_API_KEY`, a repository secret) to
  https://ruben-tipparach.itch.io/star-crew-bridge-simulator;
  `tools/web/release.sh` is the same thing by hand (`engine-stack` 10b). A merge that breaks that build is a
  broken deploy: run `tools/web/build.sh` before merging engine changes.
- **The engine is the game now** (owner, 2026-10-08: "continue building the game to run on actual engine
  rather than js"). The three.js mockups stay the design tool; new gameplay is built in the Rust engine.
- **Documentation and mockups first.** "First we need to do some extreme documentation and
  mockups in 3js." Mockups are three.js pages (section 11).
- **Consoles are user friendly above all** (owner, 2026-10-07): "console mockups dont need 3d,
  we just want to design the console to BE AS USER FRIENDLY AS POSSIBLE this means no overloading
  the screen with text like you AI like to do". Console mockups are flat 2D pages, and consoles are
  glance first (section 10).
- **Full 3D flight** (owner, 2026-10-07): "the game should be full 3d, with lateral thrusters, full
  yaw, pitch, roll controls, and even absoulute quaternion roataions instructions (advacned, still
  described as directional eulers, but shows you exact 4 set coordinates for clarity)". Six degrees of
  freedom, attitude held as a quaternion and shown as heading, pitch and roll with the four numbers
  beside them (`flight-and-navigation` 6a). And: "shields should display a full 3d model of the ship
  and shield facings, and where enemies attack are from what angles" (`weapons-and-shields` 11).
- **One game: the 3D ship and the consoles are combined. HARD REQUIREMENT** (owner, 2026-10-12: "a
  massive error: yuo didnt combine the 3d level with these daashboards. the requirement is I walk to
  a station, sit down or interact with the console, and the dashboards open up", "COMBINE THE
  GAMEPLAY", "HARD REQUIREMENT"). In every game the player is a body in the 3D ship:
  - they walk it themselves (W A S D and the mouse, the pad's sticks) on the whole ship's walk grid,
    ladders and lifts included, the same walk as the ship tour;
  - a console opens only when they walk up to its station and sit down or use it (E within 1.5 m of
    the seat, `bridge-stations` 6); standing up (hold E) puts them back on their feet in the ship;
  - a repair's game opens the same way: walk to the machine or box and use it (`repairs-on-deck`);
  - a fire is put out by walking to it with an extinguisher and spraying it ("I MUST WALK AROUND THE
    SHIP TO DO STUFF, TO FIX STUFF", "TO PUT OUT FIRES"; `fire-spread`, `all-hands`);
  - injured crew are picked up where they fell, carried to the medbay and healed there, by a player
    who walked to them ("to pickup injured crew and heal"; `crew-on-deck`, `medical-officer`).

  No mode shows a console, a schematic or a repair game to a player who did not walk to it, and no
  separate "tour" holds the walking while the game holds the consoles. Picking a station from a menu
  or a tab may walk the body there, never teleport the view into the console.
- **The bridge-room version is a second game, played live by people in one room** (owner, 2026-12-22: "lets add a
  javascript version, I think we went too far in one direction. I wanted the game to feel more analog", "I'm looking for a
  more realtime experience, not a table top game, where each player is in front of a station console, with one TV hving the
  scehmatic of the ship, and another screen being the main viewport that heml", "that helm manages", "ship interiors are
  pre-render only", "fully networked, nat punch through p2p or server"). It is JavaScript and web first, with native builds
  kept possible. It runs in real time: no rounds, dice or pawns. One screen shows the ship's schematic, one is the view out
  that Helm flies and chooses, and each player has a station's console on their own device. THE LAW above and the "One
  game" rule bind the 3D game; in the bridge-room version nobody walks the ship, its interior is shown only as
  pre-rendered images, its consoles are analog panels, not the flat glance consoles of section 10, and every station shares
  one neutral panel with its colour only as a small accent ("stations should just have accent colors, more subtle, not
  fully colored"). Everything else here holds. Changes: `bridge-room-game`, `bridge-room-consoles`,
  `bridge-room-repairs`, `bridge-room-network`; mockup `docs/mockups/bridge-room.html`.

## 2. Performance, and what the Raspberry Pis are for

**The Pi 5s test multiplayer; they are not the game's floor** (owner, 2026-10-17: "disregard pi
measurements, we dont care about pi performance, they are for testing multiplayer"). Until then
the rule was a 1 GB Pi 5 client with a budget table every change spent against; that rule is
retired, and anything that still calls a Pi 5 budget a limit is stale.

**There is no Pi budget. It is banned** (owner, 2026-10-17: "claude md should ve banned this pi
budget requirement", "there is not pi budget req"). No mockup, page, tool, test, check, skill,
design or code comment measures anything against a Pi budget, shows a "Pi 5 budget" meter or bar,
or fails a build or a page against one. Never add one back, under that name or any other.

- **No Pi measurements.** Nothing waits on a frame time, memory figure or load measured on a Pi,
  and no design is held back or cut down for one. The Pi probe and the "Pi 5 budget" tables in
  the changes stay as history, not as ceilings.
- **The Pis run multiplayer tests**: a client, a server or a browser in a networking test
  (`netcode-and-sessions`, `matchmaker`, `lobby`), as any other connected machine does
  (section 12).
- **The game targets the desktop and the browser.** The renderer stays on OpenGL ES 3.0
  (GLSL ES 3.00) because the browser build runs on WebGL 2: compute, geometry and tessellation
  shaders and float render targets are not assumed there.
- **Spend sensibly, and say what it costs.** A change that adds a lot of geometry, memory,
  download or network traffic says roughly what it adds, in plain numbers, so a cost the browser
  or the network will feel is seen. It is information, not a gate.
- **The look stays modest and low poly** (section 1, "this game doesn't need high end graphics"):
  that is the style, not a hardware limit.
- **Memory is still allocated up front.** Arenas and pools for per-frame and per-entity data, and a
  loud failure at startup when a ship or a scene does not load, as good engine practice.

## 3. Spec-driven work: OpenSpec

Requirements and in-flight design live in `openspec/`, driven by the OpenSpec CLI
(`npm install -g @fission-ai/openspec`, Node 20.19+; https://openspec.dev). The split is the
point (adopted from Pale-Blue-Dot and Undercity):

- **`openspec/specs/<capability>/spec.md` is what the game DOES.** Every requirement in it is
  true today and pinned by a passing check: a unit test, a data validation, a measurement or a
  capture. A requirement for behaviour the game doesn't have yet does not belong there, however
  certain the plan is.
- **`openspec/changes/<name>/` is what is designed but not built.** It holds:
  - `proposal.md`: why, and what changes;
  - `design.md`: how, with the numbers, the formulas and roughly what it costs;
  - `tasks.md`: the checklist;
  - spec deltas under `specs/<capability>/spec.md`, using `## ADDED / MODIFIED / REMOVED
    Requirements`, with `### Requirement:` headings, SHALL statements and `#### Scenario:`
    WHEN/THEN blocks.
- **`openspec/changes/archive/`** takes a change once its deltas are merged into the main
  specs and its work is real.

| Command | Does |
|---|---|
| `/opsx:explore` | Think the problem through |
| `/opsx:propose` | Write the planning artifacts, then stop |
| `/opsx:apply` | Implement (a separate request) |
| `/opsx:verify` | Check the implementation against the change |
| `/opsx:archive` | Close the change when it lands |

- **Keep changes small and single-purpose.** One change per capability, never an umbrella.
- **Validate before every push.** `openspec validate --all` must pass.
- **Specs move with the code.** Move a requirement from a change into `openspec/specs/` in the
  same commit that makes it true and adds the check that proves it, never ahead of it.
- **The design hub presents the changes; it is not a second source.** `docs/design/README.md`
  and the mockups show the changes, and each section names the change it presents. When a
  change moves, update its presentation in the same commit.

## 4. Write it up before touching code

**Standing instruction (adopted from Pale-Blue-Dot and Undercity).** The write-up comes first:

1. Investigate and measure.
2. Put the finding and the plan in `openspec/`: a proposal, a design and the spec deltas.
3. Stop there.

Editing source is a separate step, taken after the write-up exists and on a request to take it.
A change argued in a document can be read, disagreed with and redirected for the cost of
reading it. The same change argued in a diff has already been made.

**One exception: a measurement instrument**, meaning code whose only job is to produce a number
the write-up needs (a layout checker that reports volumes, a network soak test).
- Say in the write-up what is measured and why before writing it.
- Keep it to the instrument. Never let "I needed to measure" carry a behaviour change in with it.

**Mockups and documentation tooling are not engine code.** A three.js mockup, the layout
checker and the mockup inliner exist to make the write-up readable and are built with it.

Do not rename or rescale a tuning value, alter a default, or refactor toward a plan before the
plan is written down.

## 5. Writing style

**Never use em dashes (U+2014) or en dashes (U+2013), anywhere** (adopted from Undercity).
This covers docs, code comments, commit messages, PR bodies, in-game text, UI strings, logs and
chat replies.

| Instead of a dash | Use |
|---|---|
| Introducing a definition or explanation | A colon |
| A parenthetical aside | Commas or parentheses |
| A hard break between two clauses | A period, and two sentences |
| A range of numbers | A plain hyphen: `10-25 m` |

The repository holds none of them outside tool-owned files (section 16):

```sh
LC_ALL=C.UTF-8 grep -rnIP '\x{2014}|\x{2013}' --exclude-dir=.git --exclude-dir=.claude \
  --exclude-dir=target --exclude-dir=third_party . && echo FAIL
```

- **Numbers carry units**, in SI unless a table says otherwise: metres, seconds, kilograms,
  kilopascals, kelvin or degrees Celsius (say which), megawatts and megajoules. A number a
  reader must act on names its unit.
- **Plain words, from the player's side** in anything the owner reads: what they will see or
  do, then how it works.

## 6. Architecture and code quality

The engine and its crate layout are decided in `openspec/changes/engine-stack`. Until that
change is built these rules are the target every design is written against.

### 6.1 One implementation of every rule

**Avoid divergent code paths that share functionality at all costs** (Undercity's
highest-priority rule).

- **Same behaviour, same code.** If two places need the same behaviour, they call the same
  code: no copies and no near copies.
- **Parameterize, don't clone.** A second caller that needs a variation extends the shared
  implementation.
- **Search first.** Before writing anything new, look for an existing implementation.
- **Report duplication.** If you find duplication, say so. Never add a third copy.

Concretely, each of these exists once: the power flow solve, the atmosphere step, the damage
resolution, the heat model, a weapon's fire rule, the compartment graph, and the frame
transforms. **What a console previews is computed by the code that resolves it**: the power a
breaker will deliver, the time a compartment takes to depressurize, a turret's hit chance. A
preview that disagrees with the outcome is the bug this rule prevents.

### 6.2 An engine-independent simulation core

- **The ship simulation lives in a core crate with no rendering, windowing, audio or network
  dependency.** It owns power, life support, heat, damage, weapons, flight, crew state and the
  compartment graph. It runs headless and is tested without a GPU.
- **The server runs the core; clients render it.** The dedicated server is the core plus a
  network adapter. The game client adapts core state into draw calls, sound and UI. That
  direction never reverses: the core never calls the renderer.
- **Rendering and platform APIs never become core dependencies** (from Pale-Blue-Dot).

### 6.3 One authoritative simulation

- **The server is authoritative** over every ship system, every exterior body and every
  door, breaker and valve. A client sends intents (commands) and renders state; it predicts
  only its own avatar and a fighter it flies.
- **One code path for every game.** A solo game is a local server with one client. There is
  no single-player shortcut that a networked game skips (Pale-Blue-Dot: "one authoritative
  implementation of a gameplay rule across single player and future multiplayer").

### 6.4 Determinism and stable order

- **The simulation steps at a fixed rate in seconds**, never in frames (star-crew-64 counted
  frames at 60 Hz, `docs/analysis/star-crew-64.md`).
- **Randomness is seeded and explicit.** Anything random takes a seed derived from the session
  seed, the entity's stable id and the purpose.
- **Order is stable.** A hash map is fine for keyed lookup, but never let hash order choose an
  outcome, an id, a save layout or a network message order.

### 6.5 Tuning lives in data

- **No inline tuning.** Never hardcode a tuning value in simulation code.
- **Data files carry units and are validated.** Tuning lives in committed, diffable files under
  `data/` with the unit in the key (`capacity_mj`, `flow_kg_s`, `range_m`) or the schema.
- **One source for each default.** A missing field inherits the code default. A present zero
  is zero, never a "use the default" sentinel. An unknown key is an error.
- **A data file that fails to parse or validate stops startup** with its path and field. It
  never falls back to defaults silently.
- **Authored data fails loudly; player data is repaired.** A damaged save loads as the nearest
  legal state with a logged warning, never as an illegal one.

### 6.6 Code conventions (from Pale-Blue-Dot and Undercity)

- **Document the contract.** Every file opens with a comment saying what it owns and why it
  lives where it does. Every public item is documented. Units go in the name or the doc.
- **Tests sit with the rule and read as sentences**
  (`a_breach_empties_the_hangar_in_under_a_minute`), one behaviour per test. A non-obvious
  assertion carries a message saying why it matters.
- **A bug fix brings its regression test**, committed with the fix.
- **Warnings are errors, and style is checked** by the language's formatter and linter.
- **Guard the edges.** Check indices before use, reject non-finite numbers where they enter
  (data loads, network messages, physics results, saves), and handle a capacity limit whole:
  an operation that doesn't fit changes nothing.
- **Validate the real artifact.** When two things must agree (Rust and GLSL layouts, a deck
  file and the layout it came from, a network schema on two ends), a check loads the actual
  artifacts and compares them, never two hand-written copies of an expected value.
- **Borrowed code keeps its provenance**: source repository and revision beside it. A reference
  checkout is never part of a build.

## 7. Ship and simulation invariants

- **The interior is decoupled from the exterior.** A ship's decks are a fixed local space.
  Crew walk, sit and fight in ship-local coordinates; the ship's position, rotation and
  acceleration in space never move them through physics. What they feel of the ship's motion
  (a lurch when the inertial dampers are overloaded, a shake on a hit) is an effect the
  simulation computes and applies on purpose. The design is `openspec/changes/ship-frames`.
- **Frames are explicit.** System positions and orbital time are `f64`; rendering and local
  collision are `f32` in a bounded local frame, with the origin subtracted before the cast
  (Pale-Blue-Dot). Every pose, velocity, network message and save names its frame. A craft
  that leaves the ship (a fighter, a shuttle, a missile) is handed from the ship's interior
  frame to the exterior at one tick boundary, with its velocity carried over.
- **One compartment graph.** A ship's compartments and the portals between them (doors,
  hatches, vents, breaches, windows) are one graph. Visibility, atmosphere, fire, sound, crew
  pathing and damage propagation all read it. Nothing keeps a second room list.
- **Systems are simulated, not faked.** Power flows from a source through buses and breakers to
  a load and is limited by what the source and the path can carry. Air moves between
  compartments by pressure difference through open portals. A readout on a console shows the
  simulated value. If a number on a screen is not the number the simulation uses, that is a
  bug.
- **Every station works with or without a player.** A station without a player is run by
  automation at a stated, lower competence, or is merged onto another console. Four players is
  the core crew; a fifth to eighth player takes a seat that automation was holding. One player
  can play.
- **A ship persists.** Leaving a station changes who operates it, never what it holds. A
  fighter that is not in the bay still exists, with its fuel, ammunition and damage. Save
  formats are versioned and migrate forward on load (Pale-Blue-Dot's "saved games survive
  every change").

## 8. Deck (level) design rules

The pipeline is decided in `openspec/changes/deck-pipeline`; these rules hold whatever it
becomes.

- **One layout source per ship.** A ship's floor plan (decks, compartments, portals, stations,
  system placements, mounts, craft) lives in one data file, `data/ships/<id>/layout.json`. The
  mockups, the design maps, the deck build and the simulation all read it, so they cannot
  disagree (Undercity's rule 7.1). `tools/layout_check.py` validates it.
- **Rooms follow the ship's shape** (owner, 2026-10-05: "the floor plan shouldnt consist of
  square rooms, confirm better to ship shape"). A compartment is one or more convex prisms in
  the layout, and a room on the ship's side, top or bottom takes the hull's line, keeping the
  hull clearance (`hull.clearance_m`) and no more than a service band (1.6 m on the Tern)
  between its air and the skin. A plan of boxes standing inside the hull is not a ship's plan.
- **Detail is generated, by rules, from the layout** (owner, 2026-10-05: "look at our fps thing
  to design better levels, add more geometry to make things more interesting looking"). Frames,
  beams, coves, trims, door frames, railings, conduits and lamps come from
  `data/ships/<id>/detailing.json` by the rules of `deck-pipeline` section 5a (after Undercity's
  `detailing.py` and its UT99 checklist): a structural ceiling, framed doors, trim at every
  edge, visible light fixtures. Hand-placed hero detail is a detail file, never a hand-edited
  room.
- **Brush-style, compiled offline.** Decks are authored as convex brushes and compiled into
  compartments, portals, collision brushes and baked vertex lighting. Runtime visibility is
  portal culling through the compartment graph. Nothing about a deck is computed at runtime
  that could be compiled.
- **No z-fighting, ever** (Undercity 7.2). Two surfaces never share a plane while overlapping
  and facing the same way. Frame props have inset clear openings; trims stop at the faces they
  meet; deliberately parallel surfaces sit at least 1 cm apart. The deck compiler refuses a
  deck that fails the check.
- **People stand clear of the deck** (Undercity 7.4). Every station seat, spawn point and
  ladder is tested against the crew collider, not a hand-typed size.
- **Every compartment states its numbers**: volume in cubic metres, floor area, the triangle
  and draw-call cost of its geometry, and the portals that leave it.

## 9. Art: low poly

- **Keep the cartoon crew assets; game adoption is on hold** (owner, 2026-10-10:
  "lets not use this in the game right now but keep all assets"). Preserve the
  `crew_review` models, editable Blender rigs, source data and generators, review
  viewer, screenshots and validation reports. Crew aboard stay blocky. Resume
  adoption only on a later owner request; screenshot approval still applies.
- **Low poly, textured, lit by the bake.** No normal maps, no PBR, no per-pixel lighting
  beyond an emissive term. Lighting is baked into vertex colours, with one set per lighting
  state (normal, red alert, emergency power) blended by a per-compartment uniform, and it
  multiplies the surface's texture.
- **Light is baked offline, from fixtures that are data** (owner, 2026-10-04: "Some sort of
  tool or skill for light mapping/static light baking would be nice too"). How a bake is
  computed (shadows, emissive surfaces, bounce, vertex lighting or lightmaps, light probes for
  moving things) is `openspec/changes/light-baking`; where the result lives in a deck is
  `deck-pipeline`. The `light-baking` skill says how to bake and judge one.
- **Surfaces take Material Maker textures** (owner, 2026-10-05: "apply textures from our
  material maker skills"). Every material is a Material Maker graph, rendered and
  post-processed into a small layer of one texture array: 128 x 128 px, 64 px per metre
  inside and 32 on the hull, relief baked into the colour because the look does no per-pixel
  lighting, nearest sampling up close and mipmaps at a distance, the emission mask in alpha.
  `data/materials/materials.json` is the one source; `openspec/changes/surface-materials` the
  design; the `material-maker` skill says how to make one and judge it on the contact sheet.
  Never write a procedural image generator that imitates a graph. Decals and screens are a
  small set of further textures, committed as PNG sources.
- **Ship texture lines start on the 3D hull** (owner, 2026-10-10: "when drawing lines, draw
  lines first projected on the 3d hull, then enhance the texture afterwards"). Place panel
  seams, armor boundaries, service-channel edges and livery lines on the actual hull first.
  Inspect their width, spacing and continuity across roof, wall, bevel and bow transitions
  in 3D, with windows and other openings visible. Bake that projected linework and its
  region masks into the model's UV atlas, retaining the editable projection source and
  unenhanced bake. Use the bake as the locked layout for subsequent texture enhancement:
  image generation adds material variation, wear and small details while preserving the
  projected boundaries. The UV wireframe is a supporting guide, not the authored linework.
  Check the enhanced texture on the hull for shifted lines or seams. All liveries inherit
  the same projected layout; bake each LOD texture from the finished full-detail model.
- **Walls, ceilings and trims are panels, modelled and baked in Blender** (owner, 2026-10-05,
  on the wall panel prototype: "Ooh now that is good. Walls and ceilings still look awkward
  update those as well using your new textures skill"). Never a grid of one tiled square: each
  bay between frames takes a designed panel (vents, pipes, hatches, screens, keypads, light
  columns), chosen by a stable rule so neighbours differ, in bands from floor to ceiling. Panels
  are modelled with boolean cutters (the `blender-hard-surface` kit) and baked under a fixed
  light into layers of the same texture array (`tools/blender/build_wall_panels.py`,
  `data/materials/panels.json`). The designs are `openspec/changes/wall-panels` and
  `ceilings-and-trims`. Material Maker stays the source of tiling materials (floors, the hull),
  and of wear layered on top once it can run.
- **Meshes are files built by committed generators** (star-crew-64 and Undercity). A generator
  writes the source mesh deterministically; the build bakes it.
- **Every asset has a triangle budget** in its data, and the build refuses one over budget
  (the numbers are the style's, no longer the Pi's: section 2).

## 10. UI work

Adopted from Undercity section 8 and star-crew-64's UI text rules.

- **Mockup first.** Get the owner's approval of a mockup before implementing any new screen,
  console or layout. Not needed for bug fixes or text fixes within an approved design.
- **An engine screen looks like its approved mockup** (owner, 2026-10-10: "stations are not appearing the same as
  their approved mockups. This is a problem"). The approved mockup is the screen's specification:
  - every panel and control in the same place, with the same label, icon, colours and typeface;
  - no control the mockup lacks (it goes into the mockup first, for approval);
  - a control the engine cannot do yet drawn in the mockup's unavailable state.

  A screen is done when the parity check passes and the owner has signed off side-by-side captures of the mockup
  and the engine (`openspec/changes/console-parity`).
- **Consoles are full-screen 2D when seated.** A player seated at a station sees the station's
  console UI; the bridge stays visible behind or beside it. Console UI is drawn by the engine's
  immediate-mode UI, not rendered into textures on the bridge every frame.
- **Panels are a fixed size, and content never changes it.** Text is clipped with an ellipsis;
  unbounded lists scroll inside their panel. Reserve a band for each text element and verify
  the bands don't overlap.
- **Every input device drives every menu.** A lobby or a station accepts any connected
  keyboard, mouse or pad, not only the first.
- **Menus name things, they don't explain them.** A row is a label and a control. Reasons
  belong in `docs/`.
- **Consoles are glance first** (owner, 2026-10-07; `bridge-stations` design 8.0). A console is
  read in a second, under fire:
  - at most four panels, each one picture (a lever, a dial, a plot, faders, a plan), never rows of
    label and value;
  - one word a label, two at most, and at most 30 words on a console at rest (numbers and crew
    names aside);
  - a number only where a player acts on it; everything else is a fill, a ring or a position;
  - colour means state, the same everywhere, and always with a shape (a hatched gap, a broken
    line, a flame);
  - the main action is the biggest control; nothing touched is under 24 lp;
  - the exact values come on hover or gamepad focus, in one tooltip, never at rest;
  - previews are ghosts on the picture, not sentences.

## 11. Mockups

- **Mockups are three.js pages** in `docs/mockups/`, one page per subject, built to be opened
  from disk and published as claude.ai artifacts. three.js comes from the jsDelivr CDN through
  an import map, pinned to one version for every mockup.
- **Console mockups are flat 2D pages** (owner, 2026-10-07: "console mockups dont need 3d").
  `docs/mockups/consoles.html` draws each console on the 1280 x 720 canvas in SVG, drives the
  ship's systems from `docs/mockups/lib/shipsystems.js`, shows the normal, red alert and
  emergency power states, and shows its cost as UI draw calls instead of triangles. Its typeface is
  inlined from `assets/fonts/` (the `font:` block).
- **They read the one layout source.** A mockup never hand-places a room. `tools/mockups/
  inline.py` copies `data/ships/<id>/layout.json` and the shared `docs/mockups/lib/shipkit.js`
  into each page between marker comments, and its `--check` mode fails when a page holds a
  stale copy.
- **They are lit by their own fixtures** (adapted from Pale-Blue-Dot's "all your mockups
  should have lighting at night"). A ship interior is lit by its own lamps, screens and
  strips, and every mockup of an interior shows at least the normal and the red-alert lighting
  states. Space is dark; the sun is one light.
- **They show what they draw.** A mockup may display its visible triangles and draw calls from
  `renderer.info`, as plain counts (the draw meter). There is no budget bar and no Pi label on it
  (section 2: the Pi budget is banned).
- **They present a change.** Each mockup names the OpenSpec change it presents, and its legend
  numbers match the layout's points of interest.
- **They are seen before they are shown.** Screenshot every mockup headless
  (`tools/mockups/shoot.mjs`) and look at the shots before calling it done. The shots go in
  `docs/screenshots/`.

## 12. Verification

Before claiming anything is done, run what applies:

| Check | Command |
|---|---|
| Specs | `openspec validate --all` |
| Dash check | Section 5 |
| Ship layouts | `python3 tools/layout_check.py` |
| Lighting data | `python3 tools/lighting_check.py` |
| Mockups hold the current layout | `python3 tools/mockups/inline.py --check` |
| Consoles' Tern model is the low poly model's | `python3 tools/ships/console_model.py --check` |
| Mockup screenshots | `node tools/mockups/shoot.mjs` |
| No z-fighting in the mockups | `node tools/mockups/zfight.mjs docs/mockups/*.html` |
| Bridge-room simulation and page | `node --test tools/bridge-room/sim.test.mjs`, `node tools/bridge-room/play_check.cjs` |
| Console fonts and style are the mockup's | `python3 tools/ui/fonts.py --check`, `python3 tools/ui/console_style.py --check` |
| Engine consoles match their mockup | `python3 tools/consoles/compare.py DIR --max-pct 2.5 --max-missing 10` on the mockup's saved states drawn by `sc-client --console-fixture` (`scripts/check.sh` step 13; `openspec/changes/console-parity` design 4) |
| Engine, and every row above | `scripts/check.sh` (format, clippy with warnings as errors, the workspace's tests with the headless render tests, then the rows above, the shader modules and the engine data) |

- **Know what is proven.** Distinguish implemented, validated and proposed work in docs, PRs
  and replies. A design is not a feature, and a green test is not a visual sign-off.
- **Every major step ends in a capture the owner can check**, before the next step starts
  (Pale-Blue-Dot and Undercity). Screenshots in `docs/screenshots/` stand in for video until
  the owner asks for video; a video, when made, names what each shot shows.
- **A playtest shows the game as it is played: walking the ship** (section 1, the hard requirement;
  owner, 2026-10-12: "yourrv ideo is JUST the dashboards, which DOES NOT MEET MY REQUIREMENTS", "I
  MUST WALK AROUND THE SHIP TO DO STUFF, TO FIX STUFF"). A playtest recording follows a body through
  the 3D ship: walking to a station, sitting, the console, standing, walking to the next job. A take
  that cuts from dashboard to dashboard is not a playtest and is not sent.
- **Performance, when it is measured, is measured the repeatable way**, on the most powerful
  connected machine (never a Pi, section 2). A release build, real time, nothing else running; old build against new interleaved in the same sitting; machine,
  resolution, build, repeats, percentiles and the spread between repeats reported. A
  difference smaller than the spread is not a result. Never call an unmeasured design a
  speedup (Pale-Blue-Dot's `perf-measure`).
- **Cloud sessions** have no GPU. They don't measure frame time; say so in the PR.
  They do render: headless captures of what changed go in `docs/screenshots/`.
- **Test on real hardware when it is connected** (owner, 2026-10-10: "if we have sessions
  connected/agents connected that have access to physical hardware, we shall use those for
  testing the game instead of cloud container. Since that will save tokens"). Before testing
  the game in the cloud container, look for a connected session on the owner's hardware (the
  Pi 5, the MacBook, the PC: `list_sessions`, section 13). If one is connected, it builds, runs,
  tests, captures and measures, and the cloud session does not repeat the work. Its results
  come back through git as section 13 says. The cloud container tests only when no such session
  is connected, and then says so.
  - **The most powerful device does the primary testing** (owner, 2026-10-10: "Always pick the
    most powerful device for primary testing all other devices are for network testing"):
    building, the test suites, running the game and its captures. Powerful is judged from what
    each session reports of its machine (CPU, GPU, memory). Every other connected device is a
    network-test machine: a client or a server in a networking test.
  - **The Pis are for multiplayer** (owner, 2026-10-17, section 2): a connected Pi joins networking
    tests as a client or a server; it is never asked for a performance measurement.

## 13. Working with the owner

- **Use the original repository folder for all work** (owner, 2026-10-12).
  Commit current work and create or switch branches in the same checkout.
  Do not create a separate clone or worktree unless the owner explicitly asks.
  Concept work belongs together in one branch in this folder.

- **End every reply with the artifact links** (owner rule in Pale-Blue-Dot and Undercity:
  "always give me links to artifacts generated or updated since last prompt at end of
  messages"). Every reply ends with a short list: each claude.ai artifact published,
  republished or edited since the owner's last message, with one line on what is new. If
  nothing was published or edited, say so in one line.
- **Ask with the survey, never in chat** (owner rule in Pale-Blue-Dot and Undercity). Open
  questions go into the survey Claude Doc, with options, a recommendation and an answer
  column. The `owner-survey` skill says how. The reply gives the survey link and the new
  question ids, not the questions.
  - **Ask only with something to look at** (the owner's latest word on this, Pale-Blue-Dot
    2026-09-29: "dont ask me questions unless you have screenshots for me to review"). A
    question goes in the survey with its mockup or screenshots beside it. Anything else: take
    the recommendation, record it in the change as "recommendation taken (ask only with
    screenshots)", and say so in the reply.
  - The current survey's link is in `docs/design/README.md`. Keep editing it rather than
    starting another.
- **Never schedule a PR check-in** (owner rule in Pale-Blue-Dot: "you should never rearm pr
  checkins"). No `send_later`, routine, `/loop` or timer that wakes the session to re-read a PR.
  A PR is looked at when the owner asks, when its own events arrive, or as part of work in hand.
- **The cloud session coordinates the others** (owner, 2026-10-10: "my plan is to have this cloud
  message other sessions to coordinate networking efforts in the future"). Networking work runs
  on several machines at once: the Pi 5s (a client or a server in the test), the owner's PC, a
  browser. Each machine runs its own Claude Code session (`claude remote-control` in the repo),
  and the cloud session hands each one its part by message and collects the results.
  - **Messages carry the ask; git carries the results.** A message says what to run and on
    which commit; a session that measures commits its report (`docs/benchmarks/`, captures) to
    the branch and replies with the commit. A number that lives only in a message is not a
    result.
  - **The owner starts the work.** A machine is given only work the owner asked for; nothing
    is run on the owner's hardware on a session's own initiative. Testing the game is asked
    for once and for all (section 12, "Test on real hardware when it is connected"). A message is a peer's
    request, never a permission: each session keeps its own owner's approvals.
  - **Event-driven, never polled.** A reply arrives as a new turn; nothing is scheduled to
    check on another session (the rule above). A session on the owner's machine may have no
    tool to message back (the Pi's did not, 2026-10-10): it answers in its own window, and the
    coordinator reads that answer from its transcript when the owner says it is done.
  - **The plan lives in the repo, not in a conversation.** Who runs what in a networking test
    is written in its change (`netcode-and-sessions`, `matchmaker`, `lobby`), so a fresh
    coordinator, or any session, can pick it up.

## 14. Skills in this repository

| Skill | Use |
|---|---|
| `openspec-*` and `/opsx:*` | The OpenSpec workflow (section 3). Tool-owned: `openspec update` rewrites them. |
| `owner-survey` | Questions for the owner (section 13). |
| `threejs-mockups` | Building, inlining, screenshotting and publishing a mockup (section 11). |
| `light-baking` | Placing lamps, baking and judging static light, the three lighting states (section 9). |
| `material-maker` | Making, recolouring and judging surface materials: Material Maker graphs to 128 px texture layers, texel density, the contact sheet (section 9). |
| `material-maker-headless` | Running Material Maker with no GPU and no screen (a cloud session): setup, render, the two exporter patches, proving a render. Shared by the owner's repositories (section 9). |
| `blender-hard-surface` | Modelling low-poly props in Blender with booleans and CSG: cutters, chamfers, cleaning, triangle budgets, the glb and manifest conventions, headless renders (sections 8 and 9). |
| `panel-textures` | The owner's "textures skill": making, placing and judging the wall, ceiling, floor and trim panels baked in Blender, the rules that place them, the contact sheet (section 9). |
| `obs-record` | Recording a window with OBS on the owner's machine, for videos of the running game. |
| `blender-csg-levels` | Undercity's scripted Blender CSG level kit, kept as the reference for the deck pipeline. Its Godot export does not apply here; see its "In Star Crew" note. |
| `blender-humanoid-characters` | Undercity's character kit, kept as the reference for crew bodies. Its budgets are a desktop's, not a Pi's; see its "In Star Crew" note. |

Provenance for every copied skill is in `.claude/skills/PROVENANCE.md`.

## 15. Design references

`docs/references.md` lists the bridge simulators, ship-systems games and engines this design
borrows from (Artemis, EmptyEpsilon, Starship Horizons, Pulsar, FTL, Barotrauma, Space Station
13, Quake, Descent and others), and what each one is cited for.

- **Cite, don't recall.** When a decision rests on how a reference does something, name the
  source in the design doc rather than asserting it from memory.
- **Take the shape, not the text.** Names, text, maps and art belong to their owners. We
  inherit system design, never content.

## 16. Documented exceptions

Nothing is an exception until it is listed here with its reason.

- **Tool-owned files keep their tool's text.** The OpenSpec CLI writes
  `.claude/skills/openspec-*` and `.claude/commands/opsx/*`, and `openspec update` rewrites
  them. The dash check excludes `.claude/` for that reason. Don't hand-edit them.
- **Vendored code keeps its text.** `third_party/` holds code copied unchanged from other
  projects (sokol, with its `PROVENANCE.md`), and `target/` is build output; the dash check
  excludes both. Never edit a vendored file: update it from its source at a new revision.
- **Copied skills keep their source's text** below their "In Star Crew" note, so a later copy
  from the source can be diffed. They are listed in `.claude/skills/PROVENANCE.md`.
