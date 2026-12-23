# Dev

A web app for whoever makes the games: look around in each game's world, play it alone, browse the models and listen to its sound, without a phone or a room. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

## Features

- **Worlds.** As a developer I want to fly around a game's whole world (drag to turn, WASD to move, zoom on the middle of the screen) while bots play in it, pick its setting, and slow or pause it, so that I can judge models, light, glow and movement together instead of one by one.
- **As in the game.** As a developer I want to switch to the camera players get, so that I see what they see.
- **Assets.** As a developer I want to see every model the games share, turn it around, hide its parts and know its size and who uses it, so that I can reuse one before making another.
- **Play.** As a developer I want to play a match alone on the computer, against bots and with everything players see, so that I can test how a game feels without phones.
- **Keys.** As a developer I want WASD to be the stick, Space B, X X, and a pad on the screen for A that I can drag to aim, with an eye button that lists them above the game's manual, as in the game library.
- **Tuning.** As a developer I want the page to come back to the same game and mode after I edit a config, so that I see the change at once.
- **Mixtape.** As a developer I want to play every song and effect on its own screen, and hear nothing elsewhere.

## Architecture

It only shows what [`packages/games`](../../packages/games/README.md) lists, so a new song, effect, asset or game appears by itself.

| Module                     | Does                                                                             |
| -------------------------- | -------------------------------------------------------------------------------- |
| `screens.ts`               | The list of screens. The address picks one, such as `/couch-games/dev/#mixtape`. |
| `player.ts`                | The one song that plays, effects and volumes.                                    |
| `screens/WorldsScreen.vue` | Picks a game and Watch (its preview and choices) or Play.                        |
| `screens/PlayView.vue`     | Runs the game itself with you as its one player.                                 |
| `screens/APad.vue`         | The A button on the screen.                                                      |
| `keys.ts`                  | Keys as controller input.                                                        |
| `screens/AssetsScreen.vue` | The grid of assets and the viewer of the picked one.                             |
| `screens/MusicScreen.vue`  | The cassette player and the effect buttons.                                      |

To add a screen, make a component in `screens/` and add it to the list in `screens.ts`.

The page is public like the rest of the site, but nothing links to it and search engines are asked to skip it.

## Glossary

| Term       | Meaning                                                |
| ---------- | ------------------------------------------------------ |
| **Screen** | One page of this app, listed in `screens.ts`.          |
| **World**  | Everything drawn of a game, shown through its preview. |
