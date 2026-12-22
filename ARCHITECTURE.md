# Architecture

## Packages

```
apps/launcher     Vue app at /couch-games/          room, menus, summary, runs games
apps/gamepad      Vue app at /couch-games/gamepad/  controller layouts in a shared frame
packages/net      PeerJS transport + message protocol
packages/games    game contract, registry and games (pong, kart, sumo)
```

Workspace names: `@couch/launcher`, `@couch/gamepad`, `@couch/net`, `@couch/games`.

### Dependency rule

- `launcher` depends on `net` and `games`.
- `gamepad` depends on `net`, plus type-only imports from `games` (`ControllerLayout`, `TiltInput`, `StickInput`, `ButtonInput`, `DpadInput`; erased at build).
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

## The pad does not know the game

The gamepad is a plain controller: it shows the layout the game asks for and sends what is pressed, tilted or let go. It never knows which game runs, what a button does in it, its rules or its state.

- A layout names its controls after the pad (`A`, stick, D-pad), not after what they do in a game, and shows no hints about the game. How to play belongs on the TV.
- The game gives input its meaning, inside its own folder. A is Dash in sumo (`SumoMatch.input`), Smash in Pong and Gas in Kart, where B is Brake and X uses the item (`Race.input`).
- All a phone hears about the game is its `layout` and that one is running (`room.inGame`).
- A new game uses an existing layout. Add one only for a kind of control no layout has, and keep it usable by any game.

Layouts for games: `tilt` (tilt and A), `tilt-abx` (tilt and A, B, X) and `stick` (thumb stick and A). Their buttons are `PadKey`s, which report press and release (`{ button: "a", down: true }`). Buttons and stick let go when the page is hidden, loses focus or goes away. The menu's `dpad` looks the same (`ChunkyKey` is the shared look and touch handling) but sends presses only, without `down`, so the menu can tell late input from a game's pad and ignore it. The launcher also ignores phones for the first second of the Summary, so that a press meant for the game does not skip it.

## Games are pure

A game takes plain-data input (`input(playerId, data)`) and emits plain-data results (`end(result)`). It renders into the container it is given and tears down in `stop()`. Rules (e.g. Pong scoring) are pure TypeScript modules with unit tests; Three.js is a thin rendering layer over them, in every game. Rules report what happened (hits, points) as plain events that the renderer drains each frame to drive effects.

## Screen flow

Home -> Game -> Summary. A on Home starts the highlighted game once it has `minPlayers`. From Summary: Play again (A) restarts the same game, Back to games (B) returns to Home. Quit during a game returns to Home without a summary.

## Deploy

GitHub Actions (`actions/setup-node`, `npm ci`, `npx vp`) on push to `main` builds both apps, places the gamepad build into the launcher's `dist/gamepad/`, and deploys to GitHub Pages.
