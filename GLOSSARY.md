# Glossary

The words every workspace shares. Code, docs and UI use these names. Words of one workspace or one game are in its own README.

| Term                  | Meaning                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Launcher**          | The web app on the laptop/TV (`apps/launcher`). Owns the room, menus and summary, and runs games.                                                                   |
| **Gamepad**           | The web app on a player's phone (`apps/gamepad`). Shows a controller layout and sends input.                                                                        |
| **Room**              | The single session the launcher opens when it loads and keeps until the tab closes. Phones stay in it across games.                                                 |
| **Host code**         | 4-character code that identifies the room. Players scan it as a QR code or type it.                                                                                 |
| **Player**            | A phone connected to the room: `{ id, name, index, color }`, where `index` is the 0-based join order and `color` the player colour.                                 |
| **Player colour**     | One of ten palette colours a player gets on join and keeps while in the room; grey when all ten are taken. Shared by the launcher and all games.                    |
| **Leader**            | The first connected player in join order. Drives the launcher with the D-pad and can quit a game. Leadership passes to the next player when the leader disconnects. |
| **Game**              | One of the games in `packages/games`. The launcher runs it; it never knows about the room or the phones.                                                            |
| **Home**              | Launcher screen between games: the games, the QR and host code, and who is in the room.                                                                             |
| **Summary**           | Standard end-of-game screen: winner and scores, with Play again (A) / Back to games (B).                                                                            |
| **Controller layout** | The controls a gamepad shows. A game asks for one by name.                                                                                                          |
| **Input**             | Plain data a layout sends to the host. The gamepad says what was pressed or moved; only the game knows what it means.                                               |
| **Quit**              | Standard action that stops the running game without a summary and returns to Home.                                                                                  |
