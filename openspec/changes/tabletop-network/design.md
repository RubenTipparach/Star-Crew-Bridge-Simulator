# Design: network play

Status: **proposed** (2026-12-22). Nothing is built.

## 1. Who runs the rules

The host is any one device, by default the shared table. It holds the state and is the only one that calls `apply` and
`resolve`. A solo game is a host with no guests, through the same path.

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

**A hosted game** is the other fallback: Node runs the same rules module and is the host for everyone, over WebSocket.
It also keeps a mission alive when the table's device sleeps.

## 4. Messages

One reliable, ordered channel of JSON.

| From | Message | Holds |
| --- | --- | --- |
| Player | `cmd` | A number that counts up, and one command as `apply` takes it |
| Host | `view` | The station's own view, after every accepted command and every round |
| Host | `no` | The number refused, and the reason |
| Host | `card` | A repair card, to one other station |

The whole state is a few kilobytes and changes only when someone acts, so views are sent whole, not as differences.

## 5. Secrets

Sensors' findings, Science's library and repair cards are only worth sharing aloud if other devices never receive them.
The host sends each station its own view, built by one function per station in the rules module. A host's own device
holds everything; between friends that is accepted.

## 6. Dropping out

A device that sleeps or drops keeps its station for 120 s, and rejoins with a token kept in the browser. A phone's screen
is held awake while its console is open. If the host drops, the mission waits. Moving the host to another device is not
planned for the first version.

## Open questions

| Id | Question | Options | Taken for now |
| --- | --- | --- | --- |
| N1 | Which fallback first | The hosted game; a TURN relay | The hosted game: it needs no paid relay and also survives a sleeping table |
