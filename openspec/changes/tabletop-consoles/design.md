# Design: analog consoles

Status: **mocked up** (2026-12-22), `docs/mockups/tabletop.html`.

## 1. One maker, eight colours

Each panel is stove-enamelled steel with rolled edges and slotted screws, ivory dials with red needles, bakelite knobs,
ivory keys and brass-rimmed sockets. The enamel is the station's colour everywhere: its tab, its chips, its pawns, its
lamp on every other console and its desk on the ship board.

| Helm | Sensors | Weapons | Engineering | Shields | Science | Security | Repair |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Blue | Teal | Red | Ochre | Steel | Green | Purple | Orange |

## 2. What is drawn and what is live

Blender renders the plate, wells, dial faces, knob bodies, slots, key caps and sockets once per half console (640 x 720,
rendered at 1.5x). Needles, pointers, slider handles, chips, lamps, glowing keys, text and screens are SVG over it. The
construction rules are Fleet Command's Analog Panel Bible.

## 3. Hands

- A knob turns by dragging round it or tapping a number; a slider by dragging; a key by a tap.
- Arrow keys move a focused knob or slider, Enter and Space press.
- Sockets are filled by tapping how many chips the row should hold.

## 4. The band every console shares

Left: the name plate, which shows a call when one comes in, and the power this station has. Right: a lamp for each other
station, and Ready.

## 5. Sizes

A wide screen shows both halves. An upright phone stacks them at full width and scrolls, so a control 72 units across is
about 44 px on a 390 px phone. The seven request lamps are 62 units (about 38 px) there: under the 44 px goal (C1).

## Open questions

| Id | Question | Options | Taken for now |
| --- | --- | --- | --- |
| C1 | Request lamps on a small phone | Keep one row; two rows of four | One row |
| C2 | One maker for all consoles, or a different build for each | One maker, eight colours; a build per station | One maker |
