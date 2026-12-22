# Design: the tabletop version

Status: **mocked up** (2026-12-22). `docs/mockups/tabletop.html` plays a whole mission on one device. No game client is
built. What the owner decided is marked **owner**; the rest is proposed here.

## 1. What is on the table

| Thing | Shown on | Holds |
| --- | --- | --- |
| The table | The shared screen, or a tab on any device | The ship board with team pawns, the space map, dice, hull and heat, the round's log |
| A station | One player's device | One console; its secrets are its own |
| A bench | The Repair player's device | The puzzle, while another player's device shows the card |

## 2. The round

1. **Deal.** The rules draw the raider's intent, its shield frequency and its three hull bands. Only some stations can
   find them out.
2. **Plan.** Everyone sets their panel at once and talks. A 90 s timer is optional. Ready lights show on every device.
3. **Play it out**, always in this order: room actions, helm, the raider's move, our fire, its fire, boarders, fires and
   strain, core heat. The order is fixed so a crew can plan around it.

A mission is at most 12 rounds. Winning is destroying the raider or hailing it into surrender at 4 hull or less.

## 3. Stations and rooms (owner's list)

| Group | Members |
| --- | --- |
| Main bridge stations | Helm and navigation; Sensors and comms; Weapons and tactics; Engineering |
| Secondary stations | Security; Repair teams coordinator; Science; Shield control (added by the owner the same day; put here for now, T2) |
| Rooms, non-bridge stations | Transporter bay, Warp core, Medical, Environment control |
| Rooms, other stations | Armory, Turrets (port and starboard), Torpedo launchers, Airlock, Shuttle bay, Psych ward, Recreation, Kitchen, Holodeck |

A room is worked by sending a team pawn there. Each has one action, in `data/tabletop/rules.json`. Hits land on the
rooms of the side that was struck, and a broken room loses its action until it is repaired.

Not on the list, and suggested: a captain, a brig, a cargo bay, flight control, escape pods, a computer core (T1).

## 4. Collaboration

| Station | Knows or holds | Who needs it |
| --- | --- | --- |
| Engineering | All the power, as chips | Everyone |
| Sensors | The shield frequency, the raider's next move, its hull bands as shapes | Weapons, Helm and Shields, Science |
| Science | Which number each shape is, and so the weak point | Weapons |
| Helm | Where the ship will face when the shooting starts | Weapons, Shields |
| Shields | The window a beam-over needs | Security |
| Repair teams | Who loads torpedoes, mans guns, boosts the core | Weapons, Engineering |
| Security | Clears boarders from rooms repair teams need | Repair teams |

**Measured** (`node tools/tabletop/rules.test.mjs --report`, 800 seeded missions each, scripted crews that make no
input mistakes): a crew that passes on what it sees wins 87 %, one that does not wins 2 %. Both average about 6 rounds.
That shows the rules reward talking. It says nothing yet about real players; a real table will win less often.

Every console has a lamp for each other station. Pressing one lights yours on theirs, with the usual request written on
their name plate ("Weapons asks: What is the shield frequency?").

## 5. The rules module

`docs/mockups/lib/tabletop-rules.js` is plain JavaScript with no page, clock or network access. State is one JSON
object. `apply(state, station, command)` takes or refuses a command, `resolve(state)` plays the round,
`view(state)` works out every readout, from the functions that resolve it. Randomness is a seeded generator in the
state, so a mission replays exactly. It moves unchanged into the client when that is built.

**Native builds** wrap the same page: Tauri on desktop, Capacitor on phones. Both use the system's web view, so there is
one code base. Neither has been tried yet.

## 6. Interiors are pictures

`tools/blender/build_tabletop_ship.py` models the ship from `data/tabletop/ship.json` and renders the board
(2400 x 1200) and 15 room scenes (1120 x 630). It writes each room's outline on the board image to
`data/tabletop/board.json` through the same camera, so touches land on the art.

The ship is a new one, the Wayfarer: the Tern has no room for the owner's list.

## Open questions

| Id | Question | Options | Taken for now |
| --- | --- | --- | --- |
| T1 | Which of the missing roles and rooms to add | Captain only; all six; none | None added: the list is built as given |
| T2 | Where Shield control sits | Its own bridge station; part of Engineering; a room below | Its own secondary bridge station |
| T3 | How time runs | Rounds with an optional timer; real time; real time with pauses | Rounds: closest to a board game |
| T4 | Fewer than eight players | One player holds several stations; the ship's computer runs the rest | One player may open any station |
| T5 | What happens to the Rust game | Keep both; pause it; retire it | Keep both, untouched |
