# tabletop-game

## ADDED Requirements

### Requirement: The round is planned together and played out in a fixed order

Stations SHALL set their controls in any order while a round is planned. Playing the round SHALL resolve room actions,
the helm, the raider's move, our fire, the raider's fire, boarders, fires and strain, then core heat, in that order.

#### Scenario: The helm turns before the guns fire
- **WHEN** the helm sets a turn and Weapons has chosen the fore beams
- **THEN** the shot uses the side the raider is on after the turn and both moves

### Requirement: A mission replays exactly

The rules SHALL draw every random number from a seeded generator held in the state, and SHALL read no clock.

#### Scenario: Same seed, same commands
- **WHEN** two missions start from one seed and take the same commands
- **THEN** their final states are identical

### Requirement: A station works only its own controls

The rules SHALL refuse a command from a station that does not own the control, or with a value out of range, and SHALL
change nothing when they refuse.

#### Scenario: The helm reaches for the sensors
- **WHEN** the helm sends a sensor frequency
- **THEN** it is refused with a reason and the state is unchanged

### Requirement: Talking decides the mission

Scripted crews that pass on what their consoles show SHALL win at least 30 points more often than crews that do not.

#### Scenario: The two crews are compared
- **WHEN** each plays 600 seeded missions
- **THEN** the talking crews win between 60 % and 95 %, and at least 30 points more than the silent ones

### Requirement: Ship interiors are pre-rendered

The tabletop version SHALL show the ship's interior only as rendered images, and SHALL place pawns and touches by
outlines projected through the same camera.

#### Scenario: A room is tapped
- **WHEN** a player taps a room on the board
- **THEN** the outline under the finger is that room's, and its scene opens as a picture
