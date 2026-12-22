# bridge-room-game

## ADDED Requirements

### Requirement: The bridge runs in real time

The simulation SHALL advance in fixed steps while a mission runs, whether or not anyone acts, and commands SHALL take
effect as they arrive.

#### Scenario: Nobody touches anything
- **WHEN** a mission runs for a minute with no commands
- **THEN** the raider closes in, its guns charge and it fires

### Requirement: Each screen has one job

The version SHALL offer the ship schematic, the main screen and each station's console as separate screens of one
mission, and the schematic SHALL NOT show what only a station has found out about the raider.

#### Scenario: Three screens in a room
- **WHEN** a TV shows the schematic, a second screen the view out and a tablet the helm
- **THEN** all three show the same moment of the same mission

### Requirement: Helm manages the main screen

Only the helm's controls SHALL choose the main screen's view and zoom. Nothing else SHALL move its camera, except the
shake of a hit.

#### Scenario: Helm looks astern
- **WHEN** the helm presses Astern
- **THEN** the main screen shows the view astern, and stays there until the helm changes it

### Requirement: The ship flies in three dimensions

The helm SHALL control yaw, pitch, roll, forward speed and sideways and vertical thrust, with attitude held as a quaternion.

#### Scenario: The stick is let go
- **WHEN** the helm lets go of the steering stick
- **THEN** it returns to the middle and the ship stops turning

### Requirement: A mission replays exactly

The simulation SHALL draw every random number from a seeded generator held in the state, and SHALL read no clock.

#### Scenario: Same seed, same commands
- **WHEN** two missions start from one seed and take the same commands at the same steps
- **THEN** their final states are identical

### Requirement: A station works only its own controls

The simulation SHALL refuse a command from a station that does not own the control, or with a value out of range, and
SHALL change nothing when it refuses.

#### Scenario: The helm reaches for the sensors
- **WHEN** the helm sends a sensor frequency
- **THEN** it is refused with a reason and the state is unchanged

### Requirement: Talking decides the mission

Scripted crews that pass on what their consoles show SHALL win at least 30 points more often than crews that do not.

#### Scenario: The two crews are compared
- **WHEN** each plays the same seeded missions
- **THEN** the talking crews win at least 30 points more than the silent ones

### Requirement: Ship interiors are pre-rendered

The bridge-room version SHALL show the ship's interior only as rendered images, and SHALL place team marks and touches by
outlines projected through the same camera.

#### Scenario: A room is tapped
- **WHEN** a player taps a room on the schematic
- **THEN** the outline under the finger is that room's, and its scene opens as a picture
