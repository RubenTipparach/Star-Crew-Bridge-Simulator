# Proposal: the tabletop version across devices

## Why

The owner, 2026-12-22: "fully networked, nat punch through p2p or server". Every player's own device is their station,
in one room or not.

## What Changes

- **One device hosts the rules**; the others connect to it by a six-character join code.
- **Peer to peer first**: WebRTC data channels, punched through home routers with STUN.
- **A server when that fails**: a TURN relay, or the same rules module run on a server as the host.
- **Each device is sent only what its station may see.**

## Impact

- Reuses `sc-matchmaker` for join codes and connection set-up. It needs a game kind and version of its own for this.
- Nothing here is built. The published mockup plays on one device: an artifact page may not open WebRTC connections.
