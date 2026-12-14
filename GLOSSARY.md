# Glossary

The domain language of the project. Code, docs and UI use these names.

| Term                  | Meaning                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Launcher**          | The web app on the laptop/TV (`apps/launcher`). Owns the room, menus and summary, and runs games.                                                                                          |
| **Gamepad**           | The web app on a player's phone (`apps/gamepad`). Shows a controller layout and sends input.                                                                                               |
| **Room**              | The single session the launcher opens when it loads and keeps until the tab closes. Phones stay in it across games.                                                                        |
| **Host code**         | 4-character code (alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) that identifies the room. The launcher's PeerJS ID is `couch-games-<CODE>`.                                                 |
| **Player**            | A phone connected to the room: `{ id, name, index, color }`, where `index` is the 0-based join order and `color` the player colour. |
| **Player colour**     | One of six palette colours a player gets on join and keeps while in the room; grey when all six are taken. Shared by the launcher and all games. |
| **Leader**            | The first connected player in join order. Drives the launcher with the D-pad and can quit a game. Leadership passes to the next player when the leader disconnects.                        |
| **Home**              | Launcher screen: game list, QR, host code and players in join order, each in their player colour, with the leader crown. Players past the highlighted game's `maxPlayers` are greyed out. A starts the highlighted game. |
| **Summary**           | Standard end-of-game screen: winner and scores, with Play again (A) / Back to games (B).                                                                                                   |
| **Game definition**   | A game's registration: `id`, `name`, `minPlayers`, `maxPlayers`, `controller` and `create(ctx)`.                                                                                           |
| **Controller layout** | The gamepad UI a game asks for (`tilt`, `dpad`).                                                                                                                                           |
| **Gamepad frame**     | The shared wrapper around every layout: player name (👑 for the leader) and the leader-only Quit button.                                                                                   |
| **Input**             | Plain data a layout sends to the host (e.g. `{ tilt: 0.4 }`, `{ dpad: 'up' }`, `{ button: 'a' }`).                                                                                         |
| **Menu input**        | D-pad (up/down/left/right) and A/B buttons from the leader, used to drive the launcher outside a game. A confirms, B goes back.                                                            |
| **Quit**              | Standard action that stops the running game without a summary and returns to Home.                                                                                                         |
