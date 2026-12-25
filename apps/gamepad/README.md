# Gamepad

The web app on a player's phone: the join form, a waiting screen and the controller layouts. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

## Features

- **Screen stays awake.** As a player I want my phone screen to stay on for as long as the gamepad is open so that it doesn't lock in a game or while I wait for one.
- **Back by itself.** As a player whose phone lost the launcher I want it to join again when I look at it so that I don't type anything.
- **Fixed stick.** As a player I want the thumb stick to stay in the middle of the left half and its knob to go to my thumb as soon as I touch, so that a place on the phone always means the same direction.
- **Play sideways.** As a player holding my phone upright I want to be shown to turn it before I even type my name so that it is no surprise in the game. Installed on Android it opens sideways.
- **Install help.** As a player on a phone I want to be told how to put the gamepad on my home screen, with a button or pictured steps for my phone, so that I can play full screen.
- **Install help again.** As a player who closed the install help I want an i button on the join, waiting and menu screens so that I can bring it back.

## Architecture

### The pad does not know the game

- A layout names its controls after the pad (A, stick, D-pad), not after what they do in a game, and shows no hints about the game. How to play belongs on the TV.
- A new game uses an existing layout. Add one only for a kind of control no layout has, and keep it usable by any game.

### Layouts

| Layout         | Controls                                     | Sends                            |
| -------------- | -------------------------------------------- | -------------------------------- |
| `stick`        | Thumb stick and A                            | stick, presses and releases      |
| `stick-abx`    | Thumb stick and A, B, X                      | stick, presses and releases      |
| `stick-aim`    | Thumb stick, B, and an A that can be dragged | stick, aim, presses and releases |
| `stick-aim-bx` | The same with X above B                      | stick, aim, presses and releases |
| `dpad`         | Arrows and A, B, for the menu                | presses only, without `down`     |

The names and the shape of what they send are part of the contract in [`packages/games`](../../packages/games/README.md). To add a layout, add its name there and its component to the list in `App.vue`; an unknown name shows the waiting screen.

### Installing

`public/manifest.webmanifest` and the icons make the gamepad installable. The help opens by itself once per browser, never in the installed app, on a computer or over a game. The installed app does not get the host code, so the player types it.

Android shows an Install button once Chrome allows it (after a tap and about 30 seconds on the page, over trusted HTTPS), and the menu steps until then. iPhone has no button: its steps are pictures in `install/`, taken from Safari in iOS 27, to retake when Safari's menus change.

### Parts

| Module           | Does                                                                               |
| ---------------- | ---------------------------------------------------------------------------------- |
| `session.ts`     | Joining and joining again, what the host last said, and `sendInput`.               |
| `install/`       | The install help, its i button and which phone this is.                            |
| `rotate/`        | The turn-your-phone screen, shown in place of everything on an upright phone.      |
| `layouts/`       | One component per layout.                                                          |
| `ChunkyKey.vue`  | The look and touch handling of every key. Each key follows the first finger on it. |
| `PadKey.vue`     | A key on a game's pad: a `ChunkyKey` that sends its press and release.             |
| `ThumbStick.vue` | The stick, fixed in the middle of the left half of the stick layouts.              |
| `AimKey.vue`     | An A key that also sends where it is dragged.                                      |
| `useLetGo.ts`    | Buttons and the stick let go when the page is hidden, loses focus or goes away.    |

## Glossary

| Term               | Meaning                                                                                                                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Gamepad frame**  | The shared wrapper around every layout: player name (👑 for the leader) and the leader-only Quit button.                                                                                                                   |
| **Waiting screen** | What a phone shows when it has no layout: who is in the room and what everyone is waiting for.                                                                                                                             |
| **Stick layout**   | Controller layout with a thumb stick on the left half, and one big A button on the right. `stick-abx` has X and B above it; `stick-aim` has B above it, and an A that can be dragged to aim; `stick-aim-bx` has X as well. |
