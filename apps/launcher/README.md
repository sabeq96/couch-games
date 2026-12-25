# Launcher

The web app on the laptop or TV. It opens the room, shows the menus and the Summary, and runs the games. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

## Features

- **Toy shelf.** As a player I want the games standing as toy boxes on a shelf, the picked one pulled out, and the shelf scrolling along with it when they do not all fit, so that choosing feels like getting a toy down.
- **Manual.** As a player I want the picked game's controls, goal and things unfolded under the shelf, so that everyone can read them before we start.
- **How to join.** As a player I want a line above the QR code that says to use the same Wi-Fi and scan with my camera so that I can join without being told.
- **Mouse control.** As a person at the laptop I want to click a box to read it, Start, Play again, Back to games and Quit so that I can use the launcher without a phone.
- **Keyboard control.** As a developer I want arrows / Enter / Esc to mirror D-pad / A / B so that I can test without a phone.
- **Screen stays awake.** As a player I want the laptop's screen to stay on while the launcher is open so that it doesn't lock while we play with only our phones in hand.
- **Sound.** As a player I want music and effects in the menu and the games, and a speaker button on Home that mutes, remembered for the next time, so that the room hears what happens unless we do not want it. Sound is on by default, but most browsers stay silent until the first click or key on the laptop; until then the button asks for one.
- **See who plays.** As a player I want players beyond the highlighted game's `maxPlayers` greyed out on Home so that I know who will sit out.
- **Summary.** As a player I want a summary with the winner and scores, and Play again (A) / Back to games (B), so that we can continue or pick another game.

## Architecture

| Module        | Does                                                                                                                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `room.ts`     | Who is in the room: join order, leader, colour slots, rejoining. Pure, no network.                                         |
| `session.ts`  | The state behind the screens. Takes phone messages and menu input, starts and ends games, and tells each phone its layout. |
| `sound.ts`    | Plays the song and effects of the menu or the running game. Loads the sounds only once it may play; remembers mute.        |
| `keyboard.ts` | Turns keys into menu input.                                                                                                |
| `components/` | What the screens are made of: Home's `GameBox` and `Leaflet`, the QR and players, the pad buttons.                         |
| `screens/`    | Home, Game and Summary. `GameScreen` gives the game its container and players.                                             |

### Screen flow

Home -> Game -> Summary. On Home the D-pad moves along the shelf and A starts the highlighted game once it has `minPlayers`. Its box and manual come from its definition, so a new game needs nothing here. From Summary: Play again (A) restarts the same game, Back to games (B) returns to Home. Quit during a game returns to Home without a summary.

### What phones get

- During a game: the game's layout for those who play, the waiting screen for the others.
- Outside a game: `dpad` for the leader, the waiting screen for the others.
- A join with a name that is in takes over that player, even while the old phone seems connected: nobody can tell a sleeping phone from a quiet one. The old phone is told and goes back to the form.
- A new name is refused during a game with "Game in progress".

### Input at the edges of a game

Input goes to the game only while it runs, and only from its players. The last input of a game can arrive after it ends, so the menu ignores anything with `down` (only game pads send it), and ignores phones for the first second of the Summary.

## Glossary

| Term           | Meaning                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Menu input** | D-pad (up/down/left/right) and A/B buttons from the leader, used to drive the launcher outside a game. A confirms, B goes back. |
