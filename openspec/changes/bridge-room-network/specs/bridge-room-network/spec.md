# bridge-room-network

## ADDED Requirements

### Requirement: One host decides

Only the host SHALL run the simulation. A guest SHALL send commands and draw the view it is sent.

#### Scenario: Two players act at once
- **WHEN** two guests' commands reach the host together
- **THEN** the host takes them one after the other and sends both guests the result

### Requirement: Devices connect directly when they can

A guest SHALL try a direct connection, using STUN to pass through routers, before any server carries game traffic, and
SHALL fall back to a server when it fails.

#### Scenario: A strict router
- **WHEN** no direct connection opens within 10 s
- **THEN** the guest joins through a server and is told so

### Requirement: A device receives only its station's view

The host SHALL NOT send a station's hidden information to any other station's device.

#### Scenario: Weapons waits for the frequency
- **WHEN** Sensors has tuned in and has not told anyone
- **THEN** nothing sent to the Weapons device contains the frequency
