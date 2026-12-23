# Architecture

How the workspaces fit together. How each one works inside is in its own README.

## Workspaces

| Workspace                                    | Name              | Owns                                                                                    |
| -------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| [`apps/launcher`](apps/launcher/README.md)   | `@couch/launcher` | The room, the screens on the TV, and running games. Vue app at `/couch-games/`.         |
| [`apps/gamepad`](apps/gamepad/README.md)     | `@couch/gamepad`  | Joining from a phone and the controller layouts. Vue app at `/couch-games/gamepad/`.    |
| [`apps/dev`](apps/dev/README.md)             | `@couch/dev`      | Looking at and listening to what the games are made of. Vue app at `/couch-games/dev/`. |
| [`packages/net`](packages/net/README.md)     | `@couch/net`      | The connection between them and the messages on it.                                     |
| [`packages/games`](packages/games/README.md) | `@couch/games`    | The game contract, the list of games and the games themselves.                          |
| [`packages/theme`](packages/theme/README.md) | `@couch/theme`    | The look every screen shares: the values of `DESIGN.md` as code.                        |
| [`packages/pad`](packages/pad/README.md)     | `@couch/pad`      | How a thumb on a key becomes a stick or an aim.                                         |

## Boundaries

- `launcher` depends on `net` and `games`.
- `gamepad` depends on `net`, plus type-only imports from `games` (layout names and input shapes; erased at build).
- `dev` depends on `games`, and nothing depends on `dev`.
- `launcher`, `gamepad`, `dev` and `games` depend on `theme`, which depends on nothing.
- `gamepad` and `dev` depend on `pad`, which depends on nothing.
- `net` imports nothing from the repo, and `games` only `theme`. Games never see PeerJS, the room or Vue.
- **The pad does not know the game.** It shows the layout it is asked for and sends what is pressed, moved or let go. All it hears about a game is its layout and that one is running.
- **The launcher does not know the rules.** It passes input to the game untouched and gets back only a result.
- **`net` does not know what it carries.** Input is `unknown` to it.
- **Only the game gives input its meaning**, inside its own folder.

## How a press reaches a game

```
phone: layout -> net  ~~ WebRTC ~~>  net -> launcher: session -> game.input(playerId, data)
                                            launcher: Summary <- game ends with a result
```

The phones form a star around the launcher, which is the host. No phone-to-phone traffic and no backend.

## Deploy

GitHub Actions (`actions/setup-node`, `npm ci`, `npx vp`) on push to `main` builds the apps, places the gamepad and dev builds into the launcher's `dist/gamepad/` and `dist/dev/`, and deploys to GitHub Pages. The launcher and the gamepad show the version from the root `package.json`.

## Where things are written

| Level     | Where                                                                  | What belongs there                                                                                              |
| --------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Repo      | `ARCHITECTURE.md`, `FEATURES.md`, `GLOSSARY.md`, `DESIGN.md`           | What needs more than one workspace: boundaries, features, words and the look they share. No game is named here. |
| Workspace | `README.md` in `apps/*` and `packages/*`                               | Its own features, how it works inside, and its own words.                                                       |
| Game      | `README.md` in [`packages/games/src/<game>`](packages/games/README.md) | Its features, its controls, how its code is laid out, and its words.                                            |

- Write a thing once, at the lowest level that owns it. The level above links to it and does not repeat it.
- A README may use words from the levels above it, never from a neighbour: a game's README does not mention another game.
- When a second neighbour needs the same word or rule, move it up one level.
- `docs/superpowers/` holds the dated designs and plans of past work. They are history and are not kept up to date.
