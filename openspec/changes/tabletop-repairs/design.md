# Design: the repair benches

Status: **mocked up** (2026-12-22), the Benches tab of `docs/mockups/tabletop.html`.

| Bench | The hand does | The card holds | Rooms |
| --- | --- | --- | --- |
| Patch bay | Drags five cables between sockets | Which goes to which | Bridge, Warp core, Holodeck |
| Valve balance | Turns three wheels that pull on each other | Where each needle must sit | Environment control, Kitchen |
| Fuse box | Reads four lamps aloud, swaps two fuses | Which fuse and colour each pattern means | Armory, both Turrets, Recreation |
| Loading crank | Winds a crank and locks three heights | The heights | Torpedo launchers |
| Pattern lock | Shapes a wave with three knobs | The wave to match | Transporter bay, Medical, Psych ward |
| Hull plate | Tightens six bolts, three pulls each | The order | Airlock, Shuttle bay |

- **Time**: 45 s, or 60 s after a Holodeck rehearsal. A wrong move costs 5 s on the fuse box, crank and hull plate.
- **Success** puts the room back to work at once. **Running out** gives that repair team 1 stress; it may try again.
- **No dead ends**: every bench can be finished from any state. Each card is drawn from a seed.
- On one device the mockup shows the card beside the bench. Across devices it goes to another player's screen
  (`tabletop-network`).

## Open questions

| Id | Question | Options | Taken for now |
| --- | --- | --- | --- |
| P1 | Who holds the card | The station that lost the room; whoever offers; Engineering always | Whoever offers |
| P2 | Does planning wait for a repair | The timer keeps running; it pauses | It keeps running |
