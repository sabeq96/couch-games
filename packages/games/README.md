# Games

The contract between the launcher and a game, the list of games, and the games. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

- [Kart](src/kart/README.md)
- [Sumo](src/sumo/README.md)
- [Cork Pirates](src/pirates/README.md)
- [Beach Volley](src/volley/README.md)

## Architecture

### The contract

`types.ts` holds the contract, `index.ts` the list of games, and `colors.ts` the player colours. A game exports a `GameDefinition` and gets everything through `create(ctx)`: a container to draw in, its players, and `end(result)`. It also says what the menu shows of it: its `manual` and its `box`. It takes plain-data input (`input(playerId, data)`), and tears down in `stop()`.

The contract also names the controller layouts and what they send:

| Input  | Example                             | From                                     |
| ------ | ----------------------------------- | ---------------------------------------- |
| Tilt   | `{ tilt: 0.4 }`                     | `tilt`, `tilt-abx`                       |
| Stick  | `{ stick: { x: 0, y: -1 } }`        | `stick`, `stick-aim`                     |
| Aim    | `{ aim: { x: 1, y: 0 } }`           | `stick-aim`, while A is held and dragged |
| Button | `{ button: "a", down: true }`       | `tilt`, `tilt-abx`, `stick`, `stick-aim` |
| Menu   | `{ dpad: "up" }`, `{ button: "a" }` | `dpad`, for the launcher only            |

### Rules every game follows

- A game imports only its own folder and what games share: `../types.ts`, `../colors.ts`, `../stl.ts`, `../look.ts`, `../hudKit.ts`, `../home/`, `@couch/theme`, `../assets/`, `../sound/`, and for its preview `../preview.ts` and `../freeCamera.ts`. Never another game.
- Its rules are pure TypeScript modules with unit tests. Three.js is a thin drawing layer over them.
- Rules report what happened as plain events, which the drawing takes each frame to drive effects.
- Input comes from outside, so a game ignores what it does not understand.
- How to play is its `manual`, in `menu.ts`: the game draws no instructions over its picture.

### Models

A thing with a shape of its own is a model: a folder `src/assets/<asset>/`, with an STL file per part and their colours in `colors.json`, in mm, up is z, the front toward -y. All games share them, so an asset's name is unique and it does not belong to a game. A game lists the ones it uses in its `models.ts`, and `stl.ts` loads them all before it draws anything, so the game starts once they are there. A test reads them from disk. Surfaces (ground, road, water, sky) and particles are code.

`assetExplorer.ts` lists them all for the [dev app](../../apps/dev/README.md) as `@couch/games/assets`: what each is made of and who uses it (`assetList.ts`), and a viewer for one (`assetViewer.ts`).

### The home

Games share one home: `src/home/` picks a match's weather and time of day (`conditions.ts`), lights a room with it (`light.ts`), paints a loaded model in one piece (`model.ts`), builds coloured shapes in code (`shapes.ts`) and gives a preview its time and weather controls (`preview.ts`). A game builds its own room. Only drawn: no rules read it.

### Sound

A game's music and effects are in its `sound.ts`, as a `GameSound`: a song written as plain data (chords and melody as text) and effects made of a few sweeps of a wave. `src/sound/` is what they share, on [Tone.js](https://tonejs.github.io/): `song.ts` turns a song into notes (pure), `band.ts` plays them, `effects.ts` has the building blocks, and `menu.ts` is the menu's own sound. There are no audio files. `@couch/games/sound` lists them all.

No game plays its sound yet; only the [dev app](../../apps/dev/README.md) does.

### Previews

A game's `preview.ts` shows its whole world with bots playing in it, to look around in. It runs the game's own rules and drawing, never a copy, so whatever changes in the game shows in the preview: new models, glow, movement. That needs the drawing to be separate from the wiring in `index.ts`, and to take a camera from outside. `@couch/games/previews` lists them all.

### Adding a game

1. Make `src/<game>/` with an `index.ts` that exports its `GameDefinition`, using an existing layout, and a `menu.ts` with its manual and box.
2. Add it to the list in `src/index.ts`.
3. Give it a `sound.ts` and a `preview.ts`, and add them to the lists in `src/sound/index.ts` and `src/previews.ts`. If it has models, add them to the list in `src/assetList.ts`.
4. Give it a `README.md` with its features, controls, code layout and words, and link it above.

Nothing else in the repo should need to change.

## Glossary

| Term                | Meaning                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Game definition** | A game's registration: `id`, `name`, `minPlayers`, `maxPlayers`, `controller`, `manual`, `box` and `create(ctx)`.                                      |
| **Manual**          | A game's how to play as plain text, three panels split by an empty line: Controls, The game, Things.                                                   |
| **Box**             | How a game looks on the menu's shelf: a colour and a printed pattern.                                                                                  |
| **Preview**         | A game's whole world with bots playing in it, for looking around in the dev app.                                                                       |
| **Bot**             | A competitor a game drives itself, through the same input as a player. Bots appear in the result with a name, because the launcher does not know them. |
