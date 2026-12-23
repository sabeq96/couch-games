# Cork Pirates

Toy pirate ships fight over treasure chests in the bath, for 1–6 players on one shared screen. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** hold treasure chests to fill your bar. The first full bar wins, in about 3–5 minutes.
- **Sail:** use the stick. Steering is simple and slides a little.
- **Fire:** drag A to aim and release to fire. Ships fire only from their sides, never from the front or back.
- **Ram:** hold B. The longer you hold, the faster you go and the more of the ram bar you use.
- **Hits:** shots and rams do damage and bump ships. A sunk ship reappears in the middle.
- **Chests:** small, medium and big fill the bar at different speeds. The more you hold, the slower you sail. When you sink, they fly to random places on the map.
- **Islands:** they stop shots, and ships bounce off them like a ball off a wall.
- **Sea:** a current carries ships, a wave sweeps in from a random side, and a rubber duck comes up and throws ships into the air.

## Features

- **Match.** As a player I want a 1–6 player match on one shared screen, where the first to fill their bar by holding treasure wins, so that I always know who to chase.
- **Sailing.** As a player I want my ship to sail where I push the stick, sliding a little through turns, so that steering is easy but has some swing to it.
- **Aiming.** As a player I want to drag A and see on the TV an arrow the way my cork will go before I let go, and to just tap A to fire at the nearest ship, so that shooting is easy to start with and worth getting good at. The cork flies straight and never follows a ship, so that I have to lead my target and can dodge.
- **Ramming.** As a player I want to hold B to speed up and hit harder the longer I hold, paid from a bar that refills, and see a bow wave go from white to gold to red with the damage it would do, so that I pick my moment.
- **Bumps.** As a player I want hits to bump ships without ever taking my steering away for more than half a second, so that a fight is a tumble and not a wait.
- **Coming back.** As a player whose ship sank I want it back in the middle after 2 seconds, whole, so that I am never out for long.
- **Chests.** As a player I want small, medium and big chests that slow me down as much as they are worth, and that fly to random places when a ship sinks, with a glow where each will land, so that being rich is a risk and everybody has a race to pick.
- **Islands.** As a player I want islands to stop shots and to bounce my ship like a ball off a wall, so that I can hide behind them and bank off them on purpose.
- **The sea.** As a player I want a current to ride, a wave from a side I am warned about, and a rubber duck that throws up whoever is above it, so that the map is part of the plan. None of them does damage.
- **Who has the treasure.** As a player I want golden rays round the ship that holds chests, a beam of light in its colour over it, a trail of glitter behind it and the same chests on its card, so that I can tell from the sofa.
- **Bots.** As a player I want bots with their own names to fill the map to 4 ships, so that I can play alone.
- **Variety.** As a player I want each match in the same bath to be by day, evening or night, with nightlights after dark, and sometimes steamy round the rim, so that matches feel different while I still know the map.
- **The cat.** As a player I want the cat sitting on the floor beside the tub, never reaching in, so that the bath is part of the same home as the other games.

## Controls

Layout `stick-aim`, read in `PirateMatch.input`.

| Control | Does                                                                                  |
| ------- | ------------------------------------------------------------------------------------- |
| Stick   | Sails that way on the TV                                                              |
| A       | Hold and drag to aim, release to fire; a tap fires from the side nearest another ship |
| B       | Hold to ram                                                                           |

## Architecture

| Part               | Modules                                                                                                                                                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure        | `match.ts` (phases, shots, contacts, sinking, score), `ship.ts` (all tuning, and one ship), `sea.ts` (the islands, bouncing, current, wave, duck), `chests.ts` (where chests scatter)                                                              |
| Bots               | `bots.ts`, through the same input as players                                                                                                                                                                                                       |
| Drawing: the sea   | `world.ts` with `water.ts` and `steam.ts`; `look.ts` for the colours, the time of day and the steam (light from [the home](../../README.md#the-home)); `wave.ts`; `seaSigns.ts` for the current, where a wave will come from and the duck's shadow |
| Drawing: the ships | `shipModel.ts` (ships and chests), `marks.ts` (health, ram bar), `aim.ts`, `ramming.ts`, `treasure.ts` (light on whoever has chests)                                                                                                               |
| Drawing: the rest  | `render.ts`, `camera.ts`, `fx.ts` (shots, spray, the duck), `hud.ts`                                                                                                                                                                               |
| Models             | `models.ts` loads `../assets/<asset>/`: an STL file per part and `colors.json`, in mm, up is z, the front toward -y, the water at z = 0                                                                                                            |
| Sound              | `sound.ts`                                                                                                                                                                                                                                         |
| Wiring             | `index.ts` (the game), `menu.ts` (the manual and box on the menu), `config.ts` (the values to tune)                                                                                                                                                |

The rules run in fixed steps with a random source passed in, so a match can be replayed in a test. Drawing runs up to a step behind and blends the last two (`drawn.ts`). A ship is a circle in the rules, and so is an island: its model is stretched until its shore is that circle.

`balance.test.ts` plays 60 bot matches and checks how long they last and how long a chest stays with one ship. Run it after changing a number in `PIRATES`.

## Glossary

| Term        | Meaning                                                                                                                           |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Ship**    | What a player or a bot sails, with sails and trim in their colour. **Afloat** unless it sank and is waiting to return.            |
| **Bar**     | A ship's score, filled by the chests it holds. The first full bar wins.                                                           |
| **Ram bar** | What holding B uses up. A press takes at least a quarter of it.                                                                   |
| **Ram**     | Speeding up with B held, and the hit when the bow meets another ship. The rammer goes back a little.                              |
| **Shot**    | A cork fired from a side of the ship. It never leaves toward the bow or the stern.                                                |
| **Stunned** | Sliding without steering, for up to half a second after a bump.                                                                   |
| **Chest**   | Treasure: small, medium or big. **Loose** when nobody holds it.                                                                   |
| **Scatter** | The chests of a sunk ship flying to random places on the map, away from it and from each other. They can be taken once they land. |
| **Current** | A lane that carries ships along it.                                                                                               |
| **Wave**    | Crosses the whole map from one side after a warning and carries ships with it.                                                    |
| **Breach**  | The duck coming up. Ships above it fly for a second, steering nowhere and out of reach.                                           |
