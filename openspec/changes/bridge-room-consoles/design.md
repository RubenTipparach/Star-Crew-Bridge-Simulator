# Design: analog consoles

Status: **mocked up** (2026-12-22), `docs/mockups/bridge-room.html`.

## 1. One maker, one panel, eight accents

The owner, 2026-12-22, on the first consoles, whose whole panels were blue, teal, red and so on: "stations should just have
accent colors, more subtle, not fully colored".

Every panel is the same slate-grey enamelled steel with rolled edges and slotted screws, ivory dials with red needles,
bakelite knobs, ivory keys and brass-rimmed sockets. A station's colour appears only in small things: one painted line
under its name plate, a strip on its tab, its power chips, its teams' marks, and its lamp on the other consoles. A chosen key glows the same warm
yellow everywhere; a key that fires or acts keeps its own colour when it is ready.

| Helm | Sensors | Weapons | Engineering | Shields | Science | Security | Repair |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Blue | Teal | Red | Ochre | Steel | Green | Purple | Orange |

The panel's colour and each accent are in `data/bridge-room/consoles.json` (`plate`, `accent`).

## 2. What is drawn and what is live

Blender renders the plate, wells, dial faces, knob bodies, slots, key caps and sockets once per half console (640 x 720,
rendered at 1.5x). Needles, pointers, stick balls, slider handles, chips, lamps, glowing keys, text and screens are SVG over it. The
construction rules are Fleet Command's Analog Panel Bible.

## 3. Hands

- A stick is dragged and springs back to the middle when let go. Several fingers work several controls at once.
- A knob turns by dragging round it or tapping a number; a slider by dragging; a key by a tap.
- Arrow keys move a focused stick, knob or slider, Enter and Space press.
- Sockets are filled by tapping how many chips the row should hold.

## 4. The band every console shares

Left: the name plate, which shows a call when one comes in, and the power this station has. Right: a lamp for each other
station, and the Answer key, which lights when someone calls.

## 5. Sizes

A wide screen shows both halves. An upright phone stacks them at full width and scrolls, so a control 72 units across is
about 44 px on a 390 px phone. The seven request lamps are 62 units (about 38 px) there: under the 44 px goal (C1).

## Open questions

| Id | Question | Options | Taken for now |
| --- | --- | --- | --- |
| C1 | Request lamps on a small phone | Keep one row; two rows of four | One row |
