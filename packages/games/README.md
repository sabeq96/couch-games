# Games

The contract between the launcher and a game, the list of games, and the games. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

- [Pong](src/pong/README.md)
- [Kart](src/kart/README.md)
- [Sumo](src/sumo/README.md)

## Architecture

### The contract

`types.ts` holds the contract, `index.ts` the list of games, and `colors.ts` the player colours. A game exports a `GameDefinition` and gets everything through `create(ctx)`: a container to draw in, its players, and `end(result)`. It takes plain-data input (`input(playerId, data)`), and tears down in `stop()`.

The contract also names the controller layouts and what they send:

| Input  | Example                             | From                          |
| ------ | ----------------------------------- | ----------------------------- |
| Tilt   | `{ tilt: 0.4 }`                     | `tilt`, `tilt-abx`            |
| Stick  | `{ stick: { x: 0, y: -1 } }`        | `stick`                       |
| Button | `{ button: "a", down: true }`       | `tilt`, `tilt-abx`, `stick`   |
| Menu   | `{ dpad: "up" }`, `{ button: "a" }` | `dpad`, for the launcher only |

### Rules every game follows

- A game imports only its own folder, `../types.ts` and `../colors.ts`, never another game.
- Its rules are pure TypeScript modules with unit tests. Three.js is a thin drawing layer over them.
- Rules report what happened as plain events, which the drawing takes each frame to drive effects.
- Input comes from outside, so a game ignores what it does not understand.

### Adding a game

1. Make `src/<game>/` with an `index.ts` that exports its `GameDefinition`, using an existing layout.
2. Add it to the list in `src/index.ts`.
3. Give it a `README.md` with its features, controls, code layout and words, and link it above.

Nothing else in the repo should need to change.

## Glossary

| Term                | Meaning                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Game definition** | A game's registration: `id`, `name`, `minPlayers`, `maxPlayers`, `controller` and `create(ctx)`.                                                       |
| **Bot**             | A competitor a game drives itself, through the same input as a player. Bots appear in the result with a name, because the launcher does not know them. |
