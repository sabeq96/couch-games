# Architecture

## Packages

```
apps/launcher     Vue app at /couch-games/          room, lobby, menus, summary, runs games
apps/gamepad      Vue app at /couch-games/gamepad/  controller layouts in a shared frame
packages/net      PeerJS transport + message protocol
packages/games    game contract, registry and games (e.g. pong)
```

Workspace names: `@couch/launcher`, `@couch/gamepad`, `@couch/net`, `@couch/games`.

### Dependency rule

- `launcher` depends on `net` and `games`.
- `gamepad` depends on `net`, plus type-only imports from `games` (`ControllerLayout`, `TiltInput`, `DpadInput`; erased at build).
- `net` and `games` import nothing from the repo. Games never see PeerJS, the lobby or Vue.

## Topology

Star over WebRTC data connections (PeerJS, public signaling server). The launcher is the host with ID `couch-games-<CODE>`; each phone opens one connection to it. No phone-to-phone traffic, no TURN, no backend.

## Message protocol

JSON over the data connection, one discriminated union per direction.

| Direction     | Message   | Payload                                           | Notes                                                                                                               |
| ------------- | --------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| phone -> host | `join`    | `{ name }`                                        | Refused with `name-taken` if a connected player has that name.                                                      |
| phone -> host | `input`   | `{ data }`                                        | Layout input; at most ~30/s for tilt. Menu input outside a game (leader only).                                      |
| phone -> host | `quit`    | none                                              | Leader only.                                                                                                        |
| host -> phone | `welcome` | `{ playerId }`                                    |                                                                                                                     |
| host -> phone | `lobby`   | `{ players, leaderId, gameId, inGame, canStart }` | `gameId` is null on Home. `inGame` is true while a game runs; the gamepad uses it to show the leader's Quit button. |
| host -> phone | `layout`  | `{ layout }`                                      | The game's layout during a game; `dpad` for the leader and `null` (waiting screen) for others outside a game.       |
| host -> phone | `ended`   | `{ result }`                                      | Game finished.                                                                                                      |
| host -> phone | `error`   | `{ message }`                                     | Shown as a toast.                                                                                                   |

## Games are pure

A game takes plain-data input (`input(playerId, data)`) and emits plain-data results (`end(result)`). It renders into the container it is given and tears down in `stop()`. Rules (e.g. Pong scoring) are pure TypeScript modules with unit tests; Excalibur is a thin rendering layer over them.

## Screen flow

Home -> Lobby -> Game -> Summary. From Summary: Play again returns to the same game's Lobby, Back to games returns to Home. B goes back from Lobby to Home; Quit during a game returns to the Lobby without a summary.

## Deploy

GitHub Actions on push to `main` builds both apps, places the gamepad build into the launcher's `dist/gamepad/`, and deploys to GitHub Pages.
