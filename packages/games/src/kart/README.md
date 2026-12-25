# Kart

Remote-control cars race round the yard, and the phone is the remote: a two-lap race for 1–4 players in split screen, against bots. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** finish 2 laps first. 1–4 players race bots in split screen, on a grid of 8 cars.
- **Drive:** steer with the thumb stick. Hold A for gas and B to brake or reverse.
- **Grip:** the car goes where the stick points it, at once. The stick alone never makes it slide.
- **Drift:** hold B in a turn at speed and the car swings its tail out and turns tighter. With A still held it loses little speed.
- **Help:** with the stick let go the car straightens up along the road, and steering far off the road turns it less. Only for players, not bots.
- **Items:** drive through a letter block to get a banana peel, water balloon, paper plane, soap bubble or battery, and press X to use it.
- **Track:** a long snake of bends through the yard, whose deepest U-turn crosses the run home twice on bridges: a sandbox, a paddling pool, a slide with boost pads and a picket fence that bumps you back.
- **Things you drive through:** a toy shed, a bench and a tyre stand over the road.
- **Shortcut:** a narrow board straight over the pool, with a jump in the middle. Quicker than the road round, and the only place you can fall.
- **Cat:** it jumps onto one bend and on to the other side, after its shadow warns.
- **Catch-up:** the further behind you are, the slightly faster you go.
- **Weather and time:** day, evening or night; clear, overcast, rain or snow. Only a different look.

## Features

- **Race.** As a player I want a 1–4 player race of little cars in split screen (the whole screen for 1, side by side for 2, quarters for 3–4, with an overview of the yard in the spare quarter for 3), with a 3-2-1-GO countdown, 2 laps, a card at the top left of my view with my name, held item, place and lap, a border in my colour, and banners for laps, falls, wrong way and my finish, so that I always know how I'm doing; when every player has finished, or 30 s after the first player to finish, the finishing order is the result.
- **Controller.** As a player I want to steer my car with a thumb stick under my left thumb (left and right turn the car relative to itself, gentler at top speed), hold the big A button for gas and B to brake (at a stop B reverses) and press X to use my item, so that I can drive without looking at my phone.
- **Bots.** As a player I want bots with their own names and unused player colours to fill the grid to 8 cars, starting in front of me, using items and pads, sometimes trying the shortcut and sometimes getting it wrong, and staying near the players, so that the yard is never empty and I can race alone; nobody waits for a bot to finish.
- **Items.** As a player I want letter blocks that give me one item at a time — banana peel (dropped behind, spins out whoever hits it), water balloon (dropped behind, bursts and throws whoever hits it several metres away, costing most of their speed), paper plane (follows the car one place ahead and spins it out), soap bubble (blocks the next hit for a few seconds), battery (short boost) — each equally likely whatever my place, so that the blocks stay a surprise.
- **Drift.** As a player I want holding B in a turn at speed to make my car drift, its tail out, turning tighter and leaving smoke and skid marks, until I let go of B or the stick or slow down, so that I drift when I choose to and never by accident.
- **Steady hands.** As a player I want my car to straighten up along the road when I let go of the stick, to turn less when I already point far off the road, and to be turned back along a fence I scrape at little cost, so that I can race the first time I hold the phone.
- **Catch-up.** As a player I want my car to get slightly faster on the road for each place I am behind, up to three, so that I can catch up and the race stays close.
- **Bumps.** As a player I want cars to bump each other apart, and toy picket fences along both sides of the road to bump me back onto it, so that contact is fun and nobody leaves the road by accident.
- **Shortcut.** As a player I want to choose a narrow flagged board over the paddling pool instead of the road round it, with no rails and a jump in the middle that lines me up with the landing, where driving off or going too slowly drops me in the water and puts me back before the entrance from a standstill, so that I can take a risk when I want to and am never forced to.
- **Kicker.** As a player I want a ramp in the sandbox that throws me into the air for a short hop, with nothing to fall into, so that the safe road has a jump too.
- **Cat.** As a player I want the cat by one bend to jump onto the half of the road nearest to it now and then, and on to the other side, after its shadow warns me, so that I choose which side to pass it on.
- **Bridges.** As a player I want the road to climb a board ramp, cross over the run home on stacks of flower pots, turn back and cross it again before coming down a slide, so that the lap goes up and over itself.
- **Drive-throughs.** As a player I want the road to run through a toy shed and under a garden bench and a standing tyre, never into them, so that the yard is part of the track and not only scenery.
- **Boost pads.** As a player I want glowing arrow pads on the straights and the slide that give me a one-second boost when I drive over them, so that picking my line pays off.
- **Clear view.** As a player I want a car right behind me left out of my view so that it never covers the road.
- **Place labels.** As a player I want to see the place, in the car's colour, above the nearest cars in my view so that I know who I am fighting.
- **The yard.** As a player I want to race among things a toy car would really meet — a swing over the start, a garden gnome, a lawnmower, a barbecue, a wheelbarrow, a tree with a tyre swing, a washing line, a house with a terrace, sandbox toys, a sneaker, a mug, a hose, a watering can, flower pots, vegetables, grass, gummy bears and pineapple sumos watching and a fence round it all — so that I feel tiny and it looks like the rest of the games ([DESIGN.md](../../../../DESIGN.md)).
- **Weather and time.** As a player I want each race to be randomly by day, evening or night and in clear, overcast, rainy or snowy weather, with lanterns and fireflies at night and puddles in the rain, so that races look different while the cars drive the same.
- **Effects.** As a player I want dust and spray behind wheels, skid marks, flames while boosting, a splash in the pool, sparks on bumps and a burst of water from a balloon, so that I see and feel what cars do.
- **Readable road.** As a player I want the road pale and plain, the things round it standing back from it, and the shortcut bright over dark water, so that I can read it in a quarter of the screen.

## Controls

Layout `stick-abx`, read in `Race.input`.

| Control | Does                                                              |
| ------- | ----------------------------------------------------------------- |
| Stick   | Steers left and right                                             |
| A       | Gas while held                                                    |
| B       | Brake while held; drifts in a turn at speed; reverses from a stop |
| X       | Uses the held item                                                |

## Architecture

| Part                       | Modules                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure                | `race.ts` (laps, places, falls, the cat, items in play), `kart.ts` (driving), `track.ts` (the lap, the shortcut, fences), `items.ts`                                      |
| Bots                       | `bots.ts`, through the same input as players                                                                                                                              |
| What is where, pure        | `terrain.ts`, `pose.ts`                                                                                                                                                   |
| Drawing: light and shaders | `look.ts` (light, sky and haze of a race), `shader.ts` (what every lit material shares), `picture.ts` (all views on one canvas)                                           |
| Drawing: the world         | `world.ts` with `road.ts`, `yard.ts`, `sky.ts` (rain, snow, fireflies), `cat.ts`, `setpieces.ts` (the big things by and over the road), `pads.ts`, `mesh.ts`, `canvas.ts` |
| Drawing: cars and effects  | `actors.ts`, `kartModel.ts`, `itemModels.ts`, `effects.ts`, `skids.ts`                                                                                                    |
| Models                     | `models.ts` lists `../assets/<asset>/` (see [games](../../README.md)); weather and time come from [the home](../../README.md#the-home)                                    |
| Views and HUD              | `views.ts`, `labels.ts`, `hud.ts`                                                                                                                                         |
| Sound                      | `sound.ts` (song and effects), `cues.ts` (which effect goes with which event)                                                                                             |
| Wiring                     | `raceScene.ts` (everything drawn, without cameras and HUD), `index.ts` (the game), `menu.ts` (the manual and box on the menu), `config.ts` (the values to tune)           |

The rules see a flat track: a place on it is how far along the lap (or the shortcut) and how far across. That is what keeps the two levels at the bridges apart. Heights, weather and time of day are only drawn, so they never change how a car drives.

What keeps 4 views fast: all views are drawn onto one canvas with no post-processing, things that repeat are drawn as copies, one call for each square of the yard, so a view skips the squares behind it and flowers too far to see, and the shadows of the still world are drawn once per race; only those of what moves are drawn every frame (`SHADOW` in `mesh.ts`, joined in `shader.ts`).

## Glossary

| Term             | Meaning                                                                                                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Letter block** | Spinning "?" cube in rows across the road. Driving through one gives a random item if the car holds none; it comes back after a few seconds.                                       |
| **Item**         | What a car holds from a letter block, one at a time: banana peel, water balloon, paper plane, soap bubble or battery (`banana`, `bomb`, `rocket`, `shield`, `speed` in the rules). |
| **Lap**          | One trip round the road, counted when a car crosses the start/finish line after passing every checkpoint in order. A race is 2 laps.                                               |
| **Checkpoint**   | One of the ordered marks along the lap a car must pass for the lap to count, so cutting across the lawn or reversing over the line doesn't.                                        |
| **Fence**        | Barrier along both sides of the road, a little outside its edge. A car that hits it bounces back.                                                                                  |
| **Shortcut**     | The narrow board that leaves the road before the paddling pool and rejoins it after. No rails.                                                                                     |
| **Jump**         | The gap in the middle of the shortcut's board. Crossing its lip launches the car; air time grows with speed.                                                                       |
| **Kicker**       | The ramp in the sandbox. A short hop with nothing to fall into.                                                                                                                    |
| **Fall**         | Driving off the shortcut or into its gap: the car splashes for 1 s, then respawns.                                                                                                 |
| **Respawn**      | After a fall, the car is put back on the road just before the shortcut, facing forward, from a standstill.                                                                         |
| **Bridge**       | One of the two places where the lap crosses over itself, 10 m up. Cars and items on one level never touch the other.                                                               |
| **Cat jump**     | The cat's leap onto half of one bend and on to the other side, warned by a shadow. A car under it spins out as on a banana peel.                                                   |
| **Set piece**    | A big yard thing placed by or over the road. The road is laid so that cars pass through or under it and never hit it.                                                              |
| **Wrong way**    | Banner a car's view shows after it has driven backwards along the lap faster than a crawl for over 1 s; it clears as soon as the car moves forward again.                          |
| **Conditions**   | A race's weather and time of day, picked at random. Drawn only.                                                                                                                    |
| **Drift**        | What braking in a turn at speed does: the car turns tighter. Its nose is drawn pointing further into the turn than it goes.                                                        |
| **Catch-up**     | Extra top speed a car gets on the road for each place it is behind first place, up to three.                                                                                       |
| **Boost pad**    | Glowing arrows on the road. Driving over them on the ground gives one second of boost, the same extra speed as the battery.                                                        |
| **Grid**         | The starting places. Bots fill it up to `RACE.karts` (8).                                                                                                                          |
| **Place label**  | The place (1st, 2nd…) shown above the nearest other cars in a player's view.                                                                                                       |
