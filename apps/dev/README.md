# Dev

A web app for whoever makes the games: look around in each game's world, browse the models and listen to its sound, without a phone or a room. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

## Features

- **Worlds.** As a developer I want to fly around a game's whole world while bots play in it, pick its setting, and slow or pause it, so that I can judge models, light, glow and movement together instead of one by one.
- **As in the game.** As a developer I want to switch to the camera players get, so that I see what they see.
- **Assets.** As a developer I want to see every model the games share, turn it around, hide its parts and know its size and who uses it, so that I can reuse one before making another.
- **Music player.** As a developer I want to play every song and effect, and to keep a song on while I look at a world, so that I can judge how they fit.

## Architecture

It only shows what [`packages/games`](../../packages/games/README.md) lists, so a new song, effect, asset or game appears by itself.

| Module                     | Does                                                                           |
| -------------------------- | ------------------------------------------------------------------------------ |
| `screens.ts`               | The list of screens. The address picks one, such as `/couch-games/dev/#music`. |
| `player.ts`                | The one song that plays, effects and volumes. Goes on when the screen changes. |
| `screens/WorldsScreen.vue` | Runs a game's preview and offers its choices.                                  |
| `screens/AssetsScreen.vue` | The grid of assets and the viewer of the picked one.                           |
| `screens/MusicScreen.vue`  | The cassette player and the effect buttons.                                    |

To add a screen, make a component in `screens/` and add it to the list in `screens.ts`.

The page is public like the rest of the site, but nothing links to it and search engines are asked to skip it.

## Glossary

| Term       | Meaning                                                |
| ---------- | ------------------------------------------------------ |
| **Screen** | One page of this app, listed in `screens.ts`.          |
| **World**  | Everything drawn of a game, shown through its preview. |
