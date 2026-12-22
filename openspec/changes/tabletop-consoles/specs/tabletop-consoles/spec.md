# tabletop-consoles

## ADDED Requirements

### Requirement: Art and controls come from one layout

The console plates and the live controls SHALL be placed from the same layout file.

#### Scenario: A knob moves in the layout
- **WHEN** a knob's position changes in `data/tabletop/consoles.json` and the plate is rendered again
- **THEN** the drawn knob and the touch area are both at the new position with no other edit

### Requirement: A readout is the rules' own number

Every dial and screen SHALL show a value worked out by the rules module.

#### Scenario: The hit chance dial
- **WHEN** Weapons turns the beam frequency
- **THEN** the dial shows the chance the same roll will use if the round is played as it stands

### Requirement: A station can ask another for what it needs

Every console SHALL carry a lamp for each other station. Pressing it SHALL light the caller's lamp on that console and
show the request on its name plate until it is answered or the round is played.

#### Scenario: Weapons needs the frequency
- **WHEN** Weapons presses the Sensors lamp
- **THEN** the Sensors console blinks the Weapons lamp and its name plate reads "What is the shield frequency?"

### Requirement: Every control works by touch, mouse and keyboard

Every knob, slider, key, socket and room SHALL be usable by touch, by mouse and by keyboard alone.

#### Scenario: Keyboard only
- **WHEN** a player tabs to the throttle and presses the up arrow
- **THEN** the throttle rises one step
