# Gamepad

The web app on a player's phone: the join form, a waiting screen and the controller layouts. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

## Features

- **Screen stays awake.** As a player I want my phone screen to stay on while I play so that the controller doesn't lock mid-game.
- **Motion permission.** As an iPhone player I want to be asked for motion access when I join, and see a toast if I deny it, so that I know why tilt isn't working.
- **Floating stick.** As a player I want the thumb stick to appear wherever my left thumb lands, with the phone sideways or upright, so that I can play without looking at my phone.

## Architecture

### The pad does not know the game

- A layout names its controls after the pad (A, stick, D-pad), not after what they do in a game, and shows no hints about the game. How to play belongs on the TV.
- A new game uses an existing layout. Add one only for a kind of control no layout has, and keep it usable by any game.

### Layouts

| Layout      | Controls                                     | Sends                            |
| ----------- | -------------------------------------------- | -------------------------------- |
| `tilt`      | Tilt and A                                   | tilt, presses and releases       |
| `tilt-abx`  | Tilt and A, B, X                             | tilt, presses and releases       |
| `stick`     | Thumb stick and A                            | stick, presses and releases      |
| `stick-aim` | Thumb stick, B, and an A that can be dragged | stick, aim, presses and releases |
| `dpad`      | Arrows and A, B, for the menu                | presses only, without `down`     |

The names and the shape of what they send are part of the contract in [`packages/games`](../../packages/games/README.md). To add a layout, add its name there and its component to the list in `App.vue`; an unknown name shows the waiting screen.

### Parts

| Module           | Does                                                                               |
| ---------------- | ---------------------------------------------------------------------------------- |
| `session.ts`     | Joining, what the host last said, and `sendInput`.                                 |
| `layouts/`       | One component per layout.                                                          |
| `ChunkyKey.vue`  | The look and touch handling of every key. Each key follows the first finger on it. |
| `PadKey.vue`     | A key on a game's pad: a `ChunkyKey` that sends its press and release.             |
| `ThumbStick.vue` | The floating stick: the left half of the stick layouts.                            |
| `AimKey.vue`     | An A key that also sends where it is dragged.                                      |
| `useTilt.ts`     | Phone tilt, sent about 30 times a second.                                          |
| `useLetGo.ts`    | Buttons and the stick let go when the page is hidden, loses focus or goes away.    |

## Glossary

| Term               | Meaning                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Gamepad frame**  | The shared wrapper around every layout: player name (👑 for the leader) and the leader-only Quit button.                                                                    |
| **Waiting screen** | What a phone shows when it has no layout: who is in the room and what everyone is waiting for.                                                                              |
| **Tilt layouts**   | Controller layouts steered by tilting the phone: `tilt` has one big A button, `tilt-abx` has A, B and X.                                                                    |
| **Stick layout**   | Controller layout with a thumb stick that appears under the left thumb, and one big A button on the right. `stick-aim` has B above it, and an A that can be dragged to aim. |
