# Game config files and solo play on the dev page

## Intent

Tune how the games feel and test a real match alone, without phones or a room.

## Config files

- Each game gets `packages/games/src/<game>/config.ts` with the values we are likely to tune: speeds, timings, hit strength, points, match length, how many bots fill in. Colours, model shapes and camera stay where they are.
- The rules import from it. Moving the values changes no behaviour.
- Tuning: edit the file, the dev page reloads. The page keeps the picked game and mode across the reload.

## One contract for every game

Today each game repeats the same wiring twice: `index.ts` (loading, bots, frame loop, result) and `preview.ts` (the same match again, with bots and a free camera).

- A game describes itself once, with `defineGame({...})`: its menu entry, controller layout, `config`, setting choices (weather, time), where the free camera starts, and `createMatch(...)`, which returns `input`, `update(dt)`, `result`, `dispose`.
- One shared runner does loading, filling with bots, the frame loop, bot names and the end of a match. The launcher sees the same `GameDefinition.create` as today.
- **Watch** and **Play** are both built from that definition, so the games' `preview.ts` files and `previews.ts` go. Watch shows `maxPlayers` bots, which is what the previews show today.
- Each value lives in one place: the game's `config.ts`. Each game still draws itself: renderers and HUDs stay per game.
- Adding a game: its folder, one line in the game list, one in the sound list, one in the asset list (the last two stay apart so phones and TV do not load what they do not need). The types enforce the definition; a test fails if a listed game is missing from the other lists or has no `config.ts` or README.

## Dev page

- **Mixtape** (today "Music") is its own screen. Sound plays only there and stops on leaving. The "Play its music" button on Worlds and the stop button in the header go.
- **Worlds** has two modes:
  - **Watch:** as today. Bots play, free camera or the game's camera, weather and time, speed.
  - **Play:** the game itself, as on the TV, with HUD, health bars and statuses. You are the one player, bots fill the rest. When a match ends, the scores show and a button starts another.
- An eye button at the bottom shows and hides the keys.

## Keys (Play)

| Input | Is | Kart | Sumo | Beach Volley | Cork Pirates |
| --- | --- | --- | --- | --- | --- |
| WASD | Stick | Steer | Walk | Walk, aim | Sail |
| Mouse on the A pad | A | Gas | Slap, charge | Serve, hit | Fire; drag to aim |
| Space | B | Brake | - | Jump | Ram |
| X | X | Item | - | - | - |

The A pad is a square button in a bottom corner of the game. Only a press that starts on it counts as A; clicks elsewhere do nothing. Pressing and dragging it works like the phone's A button, so Cork Pirates aims and steers at once. It reuses the phone's button code, shared rather than copied.

## Approaches

- **Tuning:** edit and reload (picked); a live panel with a copy button (later, if reloading gets slow); a settings object per match (large rework).
- **Play:** run each game's own `create()` with one keyboard player (picked: it is the real game, HUD included, and needs nothing per game); extend each preview with a HUD (a second copy of each game's wiring).
- **Contract:** one definition and a shared runner (picked); shared helper functions each game still has to call itself (less change, but nothing forces a new game to follow).

## Not in this change

- The live tuning panel.
- Phone-sized play mode: it needs a keyboard.
- The three Sumo rule changes (leader bonus, falling penalty, heavier rolls into bunches).

## Done when

- Each game plays through a whole match from the keyboard on the dev page.
- Changing a value in a `config.ts` changes the game after the reload.
- No game has its own frame loop or preview wiring.
- The launcher runs all four games as before.
- Existing tests pass unchanged in what they expect.
- `packages/games/README.md` describes the contract and how to add a game.
