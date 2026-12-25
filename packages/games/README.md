# Games

The contract between the launcher and a game, the list of games, and the games. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

- [Kart](src/kart/README.md)
- [Sumo](src/sumo/README.md)
- [Cork Pirates](src/pirates/README.md)
- [Beach Volley](src/volley/README.md)
- [Flipside](src/flipside/README.md)

## Architecture

### The contract

`types.ts` holds the contract, `index.ts` the list of games, and `colors.ts` the player colours. A game exports a `GameDefinition` and gets everything through `create(ctx)`: a container to draw in, its players, and `end(result)`. It also says what the menu shows of it: its `manual` and its `box`. It takes plain-data input (`input(playerId, data)`), and tears down in `stop()`.

The contract also names the controller layouts and what they send:

| Input  | Example                             | From                                                     |
| ------ | ----------------------------------- | -------------------------------------------------------- |
| Stick  | `{ stick: { x: 0, y: -1 } }`        | `stick`, `stick-abx`, `stick-aim`, `stick-aim-bx`        |
| Aim    | `{ aim: { x: 1, y: 0 } }`           | `stick-aim`, `stick-aim-bx`, while A is held and dragged |
| Button | `{ button: "a", down: true }`       | the stick layouts                                        |
| Menu   | `{ dpad: "up" }`, `{ button: "a" }` | `dpad`, for the launcher only                            |

### Rules every game follows

- A game imports only its own folder and what games share: `../types.ts`, `../colors.ts`, `../stl.ts`, `../corners.ts`, `../look.ts`, `../hudKit.ts`, `../home/`, `@couch/theme`, `../assets/`, `../sound/`, `../game.ts`, and the types in `../preview.ts`. Never another game.
- Its rules are pure TypeScript modules with unit tests. Three.js is a thin drawing layer over them.
- Rules report what happened as plain events, which the drawing takes each frame to drive effects.
- Input comes from outside, so a game ignores what it does not understand.
- How to play is its `manual`, in `menu.ts`: the game draws no instructions over its picture.

### Models

A thing with a shape of its own is a model: a folder `src/assets/<asset>/`, with an STL file per part and their colours in `colors.json`, in mm, up is z, the front toward -y. All games share them, so an asset's name is unique and it does not belong to a game. A game lists the ones it uses in its `models.ts`, and `stl.ts` loads them all before it draws anything, so the game starts once they are there. While loading, `corners.ts` works out the soft shadows in each model's corners. A test reads them from disk. Surfaces (ground, road, water, sky) and particles are code.

`assetExplorer.ts` lists them all for the [dev app](../../apps/dev/README.md) as `@couch/games/assets`: what each is made of and who uses it (`assetList.ts`), and a viewer for one (`assetViewer.ts`).

### The home

Games share one home: `src/home/` picks a match's weather and time of day (`conditions.ts`), lights a room with it (`light.ts`), paints a loaded model in one piece (`model.ts`), builds coloured shapes in code (`shapes.ts`) and names the time and weather a game lets the dev app pick (`preview.ts`). A game builds its own room. Only drawn: no rules read it.

### Sound

A game's music and effects are in its `sound.ts`, as a `GameSound`: a song written as plain data (chords and melody as text) and effects made of a few sweeps of a wave. `src/sound/` is what they share, on [Tone.js](https://tonejs.github.io/): `song.ts` turns a song into notes (pure), `band.ts` plays them, `effects.ts` has the building blocks, and `menu.ts` is the menu's own sound. There are no audio files. `@couch/games/sound` lists them all.

A game's `cues.ts` says which effect goes with an event of its match, and the match calls the stage's `play` with it. The launcher plays the song and the effects (`createSpeaker`); a game does not know whether anyone listens.

### One runner

A game describes itself once, with `defineGame` in `game.ts`, and never runs its own frame loop. The description holds:

| Field                | What it is                                                               |
| -------------------- | ------------------------------------------------------------------------ |
| `id` … `box`         | The menu entry and controller layout, as in the contract above.          |
| `config`             | From `config.ts`; `fillTo` is how many seats bots fill.                  |
| `load`               | Models that must be there before a match is drawn. Optional.             |
| `botPlayers`         | Names and colours for bots.                                              |
| `choices`, `view`    | What can be picked about the setting, and where the free camera starts.  |
| `createMatch(stage)` | The match: `input`, `update(dt)` (false once over), `result`, `dispose`. |

`create(ctx)`, which the launcher calls, is built from it: loading, bots, the frame loop and the end of a match. `watch.ts` (`@couch/games/previews`) builds the [dev app](../../apps/dev/README.md)'s view from the same description, with bots in every seat, so whatever changes in a game shows there too. That needs the drawing to take a camera from outside.

### Config

The values worth tuning are in each game's `config.ts`, and only there: the rules import them.

### Adding a game

1. Make `src/<game>/` with an `index.ts` that exports `defineGame({...})`, using an existing layout, a `config.ts`, a `menu.ts` with its manual and box, a `sound.ts` and a `cues.ts`.
2. Add it to the lists in `src/index.ts`, `src/sound/index.ts` and, if it has models, `src/assetList.ts`. Those are apart so that the launcher does not load sound or the model list.
3. Give it a `README.md` with its features, controls, code layout and words, and link it above.

The types check the description, and `game.test.ts` checks the files and lists. Nothing else in the repo should need to change.

## Glossary

| Term                | Meaning                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Game definition** | A game's registration: `id`, `name`, `minPlayers`, `maxPlayers`, `controller`, `manual`, `box` and `create(ctx)`.                                      |
| **Manual**          | A game's how to play as plain text, three panels split by an empty line: Controls, The game, Things.                                                   |
| **Box**             | How a game looks on the menu's shelf: a colour and a printed pattern.                                                                                  |
| **Preview**         | A game's whole world with bots playing in it, for looking around in the dev app.                                                                       |
| **Bot**             | A competitor a game drives itself, through the same input as a player. Bots appear in the result with a name, because the launcher does not know them. |
