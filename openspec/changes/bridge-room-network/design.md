# Design: network play

Status: **proposed** (2026-12-22). The mockup's link (section 0) works; everything after it is not built.

## 0. What the mockup does today

`docs/mockups/lib/bridge-room-link.js` picks one screen as the host, sends its state to the rest ten times a second, and
lets another screen carry the mission on when the host closes. Under it is one of two carriers with the same two calls:

| Carrier | Links |
| --- | --- |
| `BroadcastChannel` | Windows of one browser on one computer, such as a laptop with a TV plugged in |
| `node tools/bridge-room/lan.mjs` | Every device that opens the address it prints, on one home network. No password: trusted networks only |

WebRTC becomes a third carrier. Both of today's send every screen the whole state, so a curious player could read
another station's secrets; section 5 is what fixes that.

## 1. Who runs the simulation

The host is any one device, by default the TV. It holds the state and is the only one that calls `apply` and `step`. A solo game is a host with no guests, through the same path.

## 2. Joining

1. The host registers with the matchmaker, polls for offers as native hosts do today (untried from a browser), and shows a join code and a QR code.
2. A player opens the page, gives the code and picks a free station.
3. The matchmaker relays the WebRTC offer and answer (`matchmaker` design 10). Game traffic never passes through it.

The matchmaker carries one complete offer and one complete answer with no candidates sent later, so both sides wait
for candidate gathering to finish. Its join check compares protocol numbers, so this version must not share the 3D
game's: `sc-matchmaker` gains a `game` field, and lists and joins only match within a game.

## 3. The three routes, tried in this order

| Route | When it works | Cost |
| --- | --- | --- |
| Direct, on one network | Everyone on the same Wi-Fi | None |
| Punched through, with STUN | Most home routers | None: public STUN servers, already in `data/matchmaker/client.json` |
| Relayed, with TURN | Strict routers, some phone networks, guest Wi-Fi that blocks device to device | A paid relay; chosen in `matchmaker` MM1, not set up yet |

**A hosted game** is the other fallback: Node runs the same simulation and is the host for everyone, over WebSocket.
It also keeps a mission alive when the TV's device sleeps.

## 4. Messages

JSON over two channels: a reliable, ordered one for commands and cards, and one that may drop messages for views, so a lost
view is replaced by the next instead of holding up the rest.

| From | Message | Holds |
| --- | --- | --- |
| Player | `cmd` | A number that counts up, and one command as `apply` takes it |
| Host | `view` | The station's own view, ten times a second |
| Host | `no` | The number refused, and the reason |
| Host | `card` | A repair card, to one other station |

The whole state is about 2.3 KB, so ten a second to seven screens is about 160 KB/s from the host. Views are smaller and
are sent whole, not as differences. A player's own knobs and sticks move at once and the host's next view confirms them.

## 5. Secrets

Sensors' findings, Science's library and repair cards are only worth sharing aloud if other devices never receive them.
The host sends each station its own view, built by one function per station in the simulation. A host's own device
holds everything; between friends that is accepted.

## 6. Dropping out

A device that sleeps or drops keeps its station for 120 s, and rejoins with a token kept in the browser. A phone's screen
is held awake while its console is open. If the host drops, the mission
waits: once each screen holds only its own view, no other screen has the whole state to carry on from, which today's link
relies on. The hosted game avoids that.

## Open questions

| Id | Question | Options | Taken for now |
| --- | --- | --- | --- |
| N1 | Which fallback first | The hosted game; a TURN relay | The hosted game: it needs no paid relay and also survives a sleeping TV |
