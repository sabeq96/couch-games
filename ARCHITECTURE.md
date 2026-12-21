# Architecture

## Packages

```
apps/launcher     Vue app at /couch-games/          room, menus, summary, runs games
apps/gamepad      Vue app at /couch-games/gamepad/  controller layouts in a shared frame
apps/editor       Vue app on port 5175 (dev only, never deployed): edits and plays game scenes
packages/net      PeerJS transport + message protocol
packages/engine   generic scene engine: scenes with scripts, Rapier contacts, actions/bindings input, `mount` shell
packages/games    couch layer, registry and games (pong on the engine, kart)
```

Workspace names: `@couch/launcher`, `@couch/gamepad`, `@couch/editor`, `@couch/net`, `@couch/engine`, `@couch/games`.

### Dependency rule

- `launcher` depends on `net` and `games`.
- `gamepad` depends on `net`, plus type-only imports from `games` (`ControllerLayout`, `TiltInput`, `DpadInput`, `KartInput`; erased at build).
- `editor` depends on `engine` and `games`.
- `games` depends on `engine`. `net` and `engine` import nothing from the repo. Games never see PeerJS, the room or Vue.
- Rapier lives in `engine` only. The gamepad imports types only from `games`, so its bundle has no Rapier (check: `grep -il rapier apps/gamepad/dist/assets/*` prints nothing).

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

A game takes plain-data input (`input(playerId, data)`) and emits plain-data results (`end(result)`). It renders into the container it is given and tears down in `stop()`. Rules (e.g. Pong scoring) are pure TypeScript modules with unit tests; Three.js is a thin rendering layer over them, for Pong and for the kart game's pure race rules alike. Rules report what happened (hits, points, pickups) as plain events that the renderer drains each frame to drive effects.

## Scene games

A game on the engine (`defineCouchGame`; Pong so far) is a scene of Three.js objects with scripts, plus systems for the rules that span nodes.

- **Scene**: Three.js's own JSON (`Object3D.toJSON()`), kept in the game's `scene.json`. `readScene` loads it with `ObjectLoader`; a node's scripts are listed in `userData.scripts`. The editor edits this same JSON.
- **Scripts** are classes with params and `build()` (visuals, also in the editor), `ready()`, `update(dt)` and `destroy()`. What they add is flagged `userData.runtime` and never saved.
- **Engine and couch layer**: the engine is generic (no players or scores; services are passed to `mount`). `packages/games/src/couch` holds the launcher format, layouts, keyboard stand-in and the `Couch` service.
- **Frame**: systems run in substeps, then every script's `update`, then events are dropped.
- **Rapier is used for detection only.** The built-in `Collider` script keeps a Rapier shape in step with its node and `world.contacts(a, b)` returns touching pairs with a normal and depth. There are no rigid bodies and no stepping; systems decide what a contact does.
- **Input is generic.** The engine knows actions (named axes and buttons), sources and bindings, and owners; games read `world.input(owner)` (`axis`, `held`, `pressed`). It has no players. The couch layer adapts the launcher's format: `defineCouchGame` wraps `mount`, a phone message becomes input from the `phone:<id>` source, the game's layout binds it to the player's owner actions, and the editor's Play mode feeds the same layout from the keyboard.

See `packages/engine/docs/` (getting started, concepts, guides, API) and `packages/engine/README.md`.

## Screen flow

Home -> Game -> Summary. A on Home starts the highlighted game once it has `minPlayers`. From Summary: Play again (A) restarts the same game, Back to games (B) returns to Home. Quit during a game returns to Home without a summary.

## Deploy

GitHub Actions (`actions/setup-node`, `npm ci`, `npx vp`) on push to `main` builds both apps, places the gamepad build into the launcher's `dist/gamepad/`, and deploys to GitHub Pages.
