# Architecture

## Packages

```
apps/launcher     Vue app at /couch-games/          room, menus, summary, runs games
apps/gamepad      Vue app at /couch-games/gamepad/  controller layouts in a shared frame
packages/net      PeerJS transport + message protocol
packages/games    game contract, registry and games (pong, kart)
```

Workspace names: `@couch/launcher`, `@couch/gamepad`, `@couch/net`, `@couch/games`.

### Dependency rule

- `launcher` depends on `net` and `games`.
- `gamepad` depends on `net`, plus type-only imports from `games` (`ControllerLayout`, `TiltInput`, `DpadInput`, `KartInput`; erased at build).
- `net` and `games` import nothing from the repo. Games never see PeerJS, the room or Vue.

## Topology

Star over WebRTC data connections (PeerJS, public signaling server). The launcher is the host with ID `couch-games-<CODE>`; each phone opens one connection to it. No phone-to-phone traffic, no TURN, no backend.

## Message protocol

JSON over the data connection, one discriminated union per direction.

| Direction     | Message   | Payload                         | Notes                                                                                                         |
| ------------- | --------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| phone -> host | `join`    | `{ name }`                      | Refused with `error` ("Name already taken" / "Game in progress"); the phone returns to the join form.         |
| phone -> host | `input`   | `{ data }`                      | Layout input; at most ~30/s for tilt. Menu input outside a game (leader only).                                |
| phone -> host | `quit`    | none                            | Leader only.                                                                                                  |
| host -> phone | `welcome` | `{ playerId }`                  |                                                                                                               |
| host -> phone | `room`    | `{ players, leaderId, inGame }` | `inGame` is true while a game runs; the gamepad uses it to show the leader's Quit button.                     |
| host -> phone | `layout`  | `{ layout }`                    | The game's layout during a game; `dpad` for the leader and `null` (waiting screen) for others outside a game. |
| host -> phone | `error`   | `{ message }`                   | Shown as a toast; also sends the phone back to the join form.                                                 |

## Games are pure

A game takes plain-data input (`input(playerId, data)`) and emits plain-data results (`end(result)`). It renders into the container it is given and tears down in `stop()`. Rules (e.g. Pong scoring) are pure TypeScript modules with unit tests; Excalibur is a thin rendering layer over them, and Three.js renders the kart game the same way over its pure race rules. Rules report what happened (hits, points, pickups) as plain events that the renderer drains each frame to drive effects.

## Screen flow

Home -> Game -> Summary. A on Home starts the highlighted game once it has `minPlayers`. From Summary: Play again (A) restarts the same game, Back to games (B) returns to Home. Quit during a game returns to Home without a summary.

## Deploy

GitHub Actions (`actions/setup-node`, `npm ci`, `npx vp`) on push to `main` builds both apps, places the gamepad build into the launcher's `dist/gamepad/`, and deploys to GitHub Pages.
