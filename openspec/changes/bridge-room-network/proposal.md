# Proposal: the bridge-room version across devices

## Why

The owner, 2026-12-22: "fully networked, nat punch through p2p or server". Every player's own device is their station,
in one room or not.

## What Changes

- **One device hosts the simulation**; the others connect to it by a six-character join code.
- **Peer to peer first**: WebRTC data channels, punched through home routers with STUN.
- **A server when that fails**: a TURN relay, or the same simulation run on a server as the host.
- **Each device is sent only what its station may see.**

## Impact

- Reuses `sc-matchmaker` for join codes and connection set-up. It needs a game kind and version of its own for this.
- The mockup already links screens two ways: windows of one browser, and devices on one home network through
  `tools/bridge-room/lan.mjs`. Play over the internet is not built: an artifact page may not open WebRTC connections.
