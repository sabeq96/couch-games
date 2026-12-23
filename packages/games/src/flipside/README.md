# Flipside

A board game that moves by itself: four toy kings turn over the hexes of an island and fight for it with small bands of units, for 1–4 players on one shared screen. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** the first of three wins. **Collect:** bring 5 gems to the bank. **Conquer:** break a rival's two walls and hold the castle. **Capture:** from minute 10, hold the dragon's gold alone. About 10 minutes, 20 at most.
- **Nothing is built.** Mines and other places are captured by standing on them.
- **The king** walks, cannot be hurt and does not fight. Pushing against a dark hex turns it over.
- **Units:** up to five. Spearmen beat cavalry, cavalry beats archers, archers beat spearmen. They fight by themselves.
- **The caravan** goes by itself between the king's gem mines and the bank, and can be robbed.
- **Bank:** moves to another hex after every delivery.

## Features

- **Match.** As a player I want three ways to win on one island, so that I can change my plan when somebody is ahead in one of them.
- **Exploring.** As a player I want to turn over dark hexes by walking against them, so that the map is found by all of us and is different every time.
- **Sending units.** As a player I want to drag A to send my units and tap A to call them back, so that I lead a fight without picking units one by one.
- **Guards.** As a player I want to leave a unit where I stand with X, or pick it up again, so that a mine or a road is not empty when I go. Guards count in the five.
- **Hiring.** As a player I want to hire with gold at a tavern, and for free from a mercenary who wanders by, so that a lost fight is not the end. A king with no units gets a spearman after 5 seconds.
- **Ground.** As a player I want woods to help spearmen, hills archers and roads cavalry, desert to slow everybody, and mountains and the river to block the way, so that where I fight matters.
- **Places.** As a player I want gem mines, gold mines, the goblins' camp (faster caravan), barracks (units heal) and the elves' city (faster captures, better sieges) to be worth fighting for, and to read what a place does when I stand on it.
- **Robbing.** As a player I want to send units at a rival's caravan and win its gems, so that a rich rival can be stopped. Units go for a caravan only when sent and when no foe is near.
- **Castles.** As a player I want an outer wall that costs about 3 units, an inner one that costs about 5, and then 20 seconds of holding, all seen on the castle itself, so that a siege takes a few trips and can be answered. A broken wall stays broken.
- **The dragon.** As a player I want a dragon to land on its gold in the middle at minute 10, so that a long match comes to one last fight. It does not fight itself.
- **Tunnel and boat.** As a player I want to go through the tunnel from end to end and along the river by boat with my units, so that I can arrive where nobody looks.
- **Bots.** As a player I want bots with their own names to fill the island to 4 kings, so that I can play alone.
- **Variety.** As a player I want a new island each match, with several looks for each ground, by day, evening or night, so that it stays fresh.

## Controls

Layout `stick-aim-bx`, read in `FlipsideMatch.input`.

| Control | Does                                                                        |
| ------- | --------------------------------------------------------------------------- |
| Stick   | Walks; against a dark hex, turns it over; picks in the tavern's menu        |
| A       | Hold and drag to send units, tap to call them back; hires in the menu       |
| B       | Tavern, tunnel, boat, mercenary: what it would do is written above the king |
| X       | Leaves the nearest unit as a guard, or picks one up                         |

## Architecture

| Part        | Modules                                                                                                                                                                                                                                                                                             |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure | `match.ts` (kings, orders, fights, castles, dragon, wins), `board.ts` (making an island, walking on it), `hex.ts` (the grid), `path.ts` (ways), `units.ts` (who beats whom), `caravan.ts`                                                                                                           |
| Bots        | `bots.ts`, through the same input as players                                                                                                                                                                                                                                                        |
| Drawing     | `render.ts` (light and sea), `tiles.ts` (hexes, rings, walls), `pieces.ts` (everybody who walks), `outline.ts` (the line round what can be used), `marks.ts` (health and aim), `fx.ts` (what happens for a moment), `camera.ts`, `hud.ts`, `portraits.ts` (pictures of units for the tavern's menu) |
| Models      | `models.ts` loads `../assets/<asset>/`. A hex is a slab with its ground 60 mm up; river, roads and the dark side are made in `tiles.ts`. The part `team` takes a player's colour                                                                                                                    |
| Sound       | `sound.ts`                                                                                                                                                                                                                                                                                          |
| Wiring      | `index.ts` (the game), `menu.ts` (the manual and box), `config.ts` (the values to tune)                                                                                                                                                                                                             |

The rules run in fixed steps with a random source passed in, so a match can be replayed in a test. An island is made by trying until it is fair: every castle has mines near it, and shared places are about as far from everybody.

`balance.test.ts` plays 40 bot matches and checks how long they last, that all three wins happen, and that no corner is best. Run it after changing a number in `FLIPSIDE`.

## Glossary

| Term          | Meaning                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Hex**       | One tile of the island. **Dark** until somebody turns it over.                                                                            |
| **King**      | What a player or a bot walks.                                                                                                             |
| **Unit**      | A spearman, an archer or a cavalryman. **Follows**, is **sent**, or **guards**.                                                           |
| **Place**     | A hex with something on it. Mines, camp, barracks and city are **held** by whoever took them; taverns, tunnels and the bank are nobody's. |
| **Caravan**   | The wagon that carries a king's gems. **Robbed**, it changes sides with its gems.                                                         |
| **Mercenary** | Wanders the island in plain clothes and joins the king who asks.                                                                          |
| **Hoard**     | The dragon's gold in the middle.                                                                                                          |
