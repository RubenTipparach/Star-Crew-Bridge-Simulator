# bridge-room-consoles

## ADDED Requirements

### Requirement: Art and controls come from one layout

The console plates and the live controls SHALL be placed from the same layout file.

#### Scenario: A knob moves in the layout
- **WHEN** a knob's position changes in `data/bridge-room/consoles.json` and the plate is rendered again
- **THEN** the drawn knob and the touch area are both at the new position with no other edit

### Requirement: A readout is the simulation's own number

Every dial and screen SHALL show a value worked out by the simulation.

#### Scenario: The hit strength dial
- **WHEN** Weapons turns the beam frequency
- **THEN** the dial shows the share of its damage a beam fired at that moment would do

### Requirement: A station can ask another for what it needs

Every console SHALL carry a lamp for each other station. Pressing it SHALL light the caller's lamp on that console and
show the request on its name plate until that station answers it.

#### Scenario: Weapons needs the frequency
- **WHEN** Weapons presses the Sensors lamp
- **THEN** the Sensors console blinks the Weapons lamp and its name plate reads "What is the shield frequency?"

### Requirement: Every control works by touch, mouse and keyboard

Every stick, knob, slider, key, socket and room SHALL be usable by touch, by mouse and by keyboard alone.

#### Scenario: Keyboard only
- **WHEN** a player tabs to the throttle and presses the up arrow
- **THEN** the throttle rises one step

### Requirement: A station's colour is an accent

Every console SHALL use the same neutral panel. A station's colour SHALL appear only on small parts: its line, tab strip,
chips, marks, lamps and keys that are ready to act.

#### Scenario: Two consoles side by side
- **WHEN** Weapons and Helm are open on two devices
- **THEN** their panels are the same grey, and the line under the name plate, the tab strip and the chips tell them apart
