# Design: the bridge-room version

Status: **mocked up** (2026-12-22). `docs/mockups/bridge-room.html` plays a whole mission live, on one screen or across
several. No game client is built. What the owner decided is marked **owner**; the rest is proposed here.

## 1. The screens (owner)

| Screen | Shown on | Shows |
| --- | --- | --- |
| Ship schematic | The TV | The cutaway ship: what is broken, burning or boarded, where each team is, shield charge by side, hull, heat, power, the time left, what just happened |
| Main screen | A second big screen | The view out of the ship, chosen by Helm |
| Console | Each player's own device | One station |

The TV shows only our own ship. What the raider is about to do stays on the Sensors console, so it has to be said aloud.
A single computer can show all three at once, to try the game alone.

## 2. Time runs (owner)

There are no rounds. The simulation steps every 0.1 s. A mission lasts at most 12 minutes; it ends when the raider is
destroyed or gives up on an open channel at 10 hull or less, when our hull is gone, or when the time is out and the
raider slips away. The TV can pause it.

| Runs by itself | At this rate |
| --- | --- |
| A beam bank charges | About 19 s at 3 weapons power, faster with a team on that gun |
| The raider fires | Every 8.5 s while its guns work and we are ahead of it within 1400 m |
| Its shield frequency changes | Every 50 s |
| Its weak point's bands change | Every 75 s |
| A fire breaks the room it is in | After 22 s |

## 3. Helm flies, and manages the main screen (owner)

- **Flying** is six degrees of freedom: a sprung stick for turning and pitching, a second for the thrusters, a roll
  knob, a throttle. Attitude is a quaternion, shown as heading, pitch and roll with its four numbers. Keys (arrows, A D R F,
  Q E, W S) and a gamepad fly it too.
- **The view**: ahead, port, starboard, astern, the raider, or outside looking at our own ship, at 1x, 2x or 4x. Nothing
  else moves the camera. Weapons, Sensors, Science and Security have to ask Helm to put something on the screen.
- **Rocks** block beams and torpedoes, and flying into one costs hull.

The picture is three.js: two low poly ships, rocks, a ringed planet and a seeded star field, with the raider bracketed.
Our own ship is grown from the outline the schematic uses. In a view with everything in it, it draws about 15,000 triangles in 50 draw calls.

## 4. Stations and rooms (owner's list)

| Group | Members |
| --- | --- |
| Main bridge stations | Helm and navigation; Sensors and comms; Weapons and tactics; Engineering |
| Secondary stations | Security; Repair teams coordinator; Science; Shield control (added by the owner the same day; put here for now, T2) |
| Rooms, non-bridge stations | Transporter bay, Warp core, Medical, Environment control |
| Rooms, other stations | Armory, Turrets (port and starboard), Torpedo launchers, Airlock, Shuttle bay, Psych ward, Recreation, Kitchen, Holodeck |

A team works a room by walking there, which takes time, and staying. Each room does one thing, in
`data/bridge-room/rules.json`. Hits land on the rooms of the side that was struck, and a broken room stops helping until
it is repaired.

Not on the list, and suggested: a captain, a brig, a cargo bay, flight control, escape pods, a computer core (T1).

## 5. Collaboration

| Station | Knows or holds | Who needs it |
| --- | --- | --- |
| Engineering | All the power, as chips | Everyone |
| Helm | Where the ship points, how far off the raider is, what is on the main screen | Weapons, Shields, Security, Sensors |
| Sensors | The shield frequency, the raider's next move and which side it is on, its hull bands as shapes | Weapons, Shields, Science |
| Science | Which number each shape is, and so the weak point | Weapons |
| Shields | The window a beam-over needs | Security |
| Repair teams | Who loads torpedoes, mans guns, boosts the core | Weapons, Engineering |
| Security | Clears boarders from rooms repair teams need | Repair teams |

**Measured** (`node tools/bridge-room/sim.test.mjs --report`, scripted crews that react at set delays and make no
mistakes): a crew that passes on what it sees wins 93 % of missions, in 5.4 minutes on average. One that does not wins
none and lasts 2.4 minutes. That shows the simulation rewards talking. It says nothing yet about real players, who will be
slower: expect to ease it after the first real evening.

Every console has a lamp for each other station. Pressing one lights yours on theirs, with the usual request on their
name plate ("Weapons asks: What is the shield frequency?"). Their Answer key clears it.

## 6. The simulation

`docs/mockups/lib/bridge-room-sim.js` is plain JavaScript with no page, clock or network access. State is one JSON
object. `apply(state, station, command)` takes or refuses a command, `step(state)` moves the world on by 0.1 s, and
`view(state)` works out every readout with the functions that resolve it. Randomness is a seeded generator in the state,
so the same commands at the same steps replay exactly. It moves unchanged into the client when that is built.

**Native builds** wrap the same page: Tauri on desktop, Capacitor on phones. Both use the system's web view, so there is
one code base. Neither has been tried yet.

## 7. Interiors are pictures (owner)

`tools/blender/build_bridge_room_ship.py` models the ship from `data/bridge-room/ship.json` and renders the schematic
(2400 x 1200) and 15 room scenes (1120 x 630). It writes each room's outline on the picture to
`data/bridge-room/board.json` through the same camera, so touches land on the art.

The ship is a new one, the Wayfarer: the Tern has no room for the owner's list.

## Open questions

| Id | Question | Options | Taken for now |
| --- | --- | --- | --- |
| T1 | Which of the missing roles and rooms to add | Captain only; all six; none | None added: the list is built as given |
| T2 | Where Shield control sits | Its own bridge station; part of Engineering; a room below | Its own secondary bridge station |
| T4 | Fewer than eight players | One player holds several stations; the ship's computer runs the rest | One player may open any station |
| T5 | What happens to the Rust game | Keep both; pause it; retire it | Keep both, untouched |
