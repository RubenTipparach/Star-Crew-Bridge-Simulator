# bridge-room-repairs

## ADDED Requirements

### Requirement: A repair is split between two people

A bench SHALL NOT show what its card holds, and the card SHALL hold everything needed to finish the bench.

#### Scenario: Following the card
- **WHEN** a player does exactly what the card says within the time
- **THEN** the repair is finished

### Requirement: A repair needs a team in the room

A repair SHALL open only for a broken room with a repair team in it and no boarders.

#### Scenario: Nobody was sent
- **WHEN** Repair presses Start repair for a room with no repair team
- **THEN** the bench stays shut and the console says to send a team first

### Requirement: Running out of time costs strain, not the room

Running out of time SHALL add 1 stress to the team there and leave the room broken, and the repair SHALL be open to
another try unless the team is shaken.

#### Scenario: Time runs out
- **WHEN** the time reaches zero
- **THEN** the bench closes, the team gains 1 stress and the room is still broken
