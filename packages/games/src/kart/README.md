# Kart

A three-lap kart race for 1–4 players in split screen, against bots. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** finish 3 laps first. 1–4 players race bots in split screen, on a grid of 8 karts.
- **Drive:** tilt the phone like a steering wheel. Hold A for gas and B to brake or reverse.
- **Items:** drive through a mystery box to get a banana, bomb, rocket, shield or speed boost, and press X to use it.
- **Track:** boost pads on the straights, fences that bump you back, and a big jump over a gorge that you need speed to clear.
- **Catch-up:** the further behind you are, the slightly faster you go.
- **Settings:** meadow, desert, snow or city, by day or night, with changing weather. None of it changes how karts drive.

## Features

- **Race.** As a player I want a 1–4 player kart race on one track in split screen (the whole screen for 1, side by side for 2, quarters for 3–4, with an overview of the track in the spare quarter for 3), with a 3-2-1-GO countdown and the controls shown during it, 3 laps, a card at the top left of my view with my name, held item, place and lap, a border in my colour, and banners for laps, falls, wrong way and my finish, so that I always know how I'm doing; when every player has finished, or 30 s after the first player to finish, the finishing order is the result.
- **Controller.** As a player I want to steer my kart by tilting my phone like a steering wheel (it turns the kart relative to itself, gentler at top speed), hold the big A button for gas and B to brake (at a stop B reverses) and press X to use my item, so that I can drive without looking at my phone.
- **Bots.** As a player I want bots with their own names and unused player colours to fill the grid to 8 karts, starting in front of me, using items and pads, and staying near the players, so that the track is never empty and I can race alone; nobody waits for a bot to finish.
- **Items.** As a player I want mystery boxes that give me one item at a time — banana (dropped behind, spins out whoever hits it), bomb (dropped behind, blows whoever hits it several metres away in a tumble, costing most of their speed), rocket (homes on the kart one place ahead and spins it out), shield (blocks the next hit for a few seconds), speed (short boost) — each equally likely whatever my place, so that the boxes stay a surprise.
- **Catch-up.** As a player I want my kart to get slightly faster on the road for each place I am behind, up to three, so that I can catch up and the race stays close.
- **Bumps.** As a player I want karts to bump each other apart, and fences along both sides of the track to bump me back onto it, so that contact is fun and nobody leaves the track; trees and buildings outside the fence are only scenery.
- **Jump.** As a player I want one big jump on the back straight, a tall ramp launching karts over a wide gorge, where enough speed carries me over (I keep my speed in the air, even when bumped) and too little drops me in and restarts me just after it from a standstill, so that taking it fast is the high point of the lap.
- **Boost pads.** As a player I want glowing arrow pads on the straights that give me a one-second boost when I drive over them, so that picking my line through the lap pays off.
- **Place labels.** As a player I want to see the place, in the kart's colour, above the nearest karts in my view so that I know who I am fighting.
- **Day or night.** As a player I want each race to be randomly by day (a warm sun and short shadows) or by a nightlight-bright night (a moon and stars, headlights, lit windows and lamps along the track) so that races look different.
- **Settings.** As a player I want each race to be randomly set in a meadow, a desert, snow or a city, each with its own plants, buildings, monuments and sky, thick with trees, grass that bends in the wind, spectators, stalls and flags, so that races look different.
- **Toy race set.** As a player I want the race to look like a toy playset with a wooden rim, standing in a calm sky, so that it looks like the rest of the games ([DESIGN.md](../../../../DESIGN.md)).
- **Weather.** As a player I want drifting clouds and randomly clear, overcast or wet races (rain, or snowfall in the snow; never in the desert) that don't change how my kart drives, so that races have different moods.
- **Air.** As a player I want petals, fireflies, sand or snowflakes to drift through the air, and northern lights over the snow on clear nights, so that the world feels alive.
- **Effects.** As a player I want dust and spray behind wheels, skid marks from tight turns and hard braking, flames while boosting, smoke behind rockets, sparks on bumps and big explosions, so that I see and feel what karts do.
- **Hills.** As a player I want the road to climb and drop over hills that don't change how my kart drives, so that the track feels less flat.
- **Surfaces.** As a player I want the road and the ground to be calm flat colours with one soft wide pattern (track pieces, mown stripes, dunes, drifts, pavement slabs), with puddles in the rain, so that the karts stand out and the track isn't plain.

## Controls

Layout `tilt-abx`, read in `Race.input`.

| Control | Does                                   |
| ------- | -------------------------------------- |
| Tilt    | Steers                                 |
| A       | Gas while held                         |
| B       | Brake while held; reverses from a stop |
| X       | Uses the held item                     |

## Architecture

| Part                       | Modules                                                                                                                                                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure                | `race.ts` (laps, places, items in play), `kart.ts` (driving), `track.ts`, `items.ts`                                                                                                                |
| Bots                       | `bots.ts`, through the same input as players                                                                                                                                                        |
| What is where, pure        | `conditions.ts`, `terrain.ts`, `decor.ts`, `pose.ts`                                                                                                                                                |
| Drawing: light and shaders | `look.ts` (light, sky and haze of a race, over the shared `../look.ts`), `shader.ts` (what every lit material shares), `picture.ts` (all views on one canvas)                                       |
| Drawing: the world         | `world.ts` with `ground.ts`, `grass.ts`, `surface.ts`, `scenery.ts`, `decorParts.ts`, `edge.ts` (the rim round the world), `weather.ts` (sky and air), `jump.ts`, `pads.ts`, `mesh.ts`, `canvas.ts` |
| Drawing: karts and effects | `actors.ts`, `kartModel.ts`, `itemModels.ts`, `effects.ts`, `skids.ts`                                                                                                                              |
| Models                     | `models.ts` lists `../assets/<asset>/` (see [games](../../README.md)); only the bomb and the rocket are built in code                                                                               |
| Views and HUD              | `views.ts`, `labels.ts`, `hud.ts`                                                                                                                                                                   |
| Sound                      | `sound.ts`                                                                                                                                                                                          |
| Wiring                     | `raceScene.ts` (everything drawn, without cameras and HUD), `index.ts` (the game), `preview.ts` (the dev app's view)                                                                                |

The rules see a flat 2D track. Hills, the ramp's shape, settings, weather and time of day are only drawn, so they never change how a kart drives.

What keeps 4 views fast: all views are drawn onto one canvas with no post-processing, scenery and grass are split into blocks so a view skips those it doesn't see or the haze hides, a scenery block further off is drawn as at most two simple meshes instead of in full detail (plus its lit windows and glowing parts), and grass fades out a short way from the camera. The shadows of the still world are drawn once per race, so leaves sway but their shadows don't; only those of karts, items and windmill sails are drawn every frame (`SHADOW` in `mesh.ts`, joined in `shader.ts`).

## Glossary

| Term            | Meaning                                                                                                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mystery box** | Spinning "?" cube in rows across the kart track. Driving through one gives a random item if the kart holds none; it comes back after a few seconds.                                                                     |
| **Item**        | What a kart holds from a mystery box, one at a time: banana, bomb, rocket, shield or speed. All five are equally likely.                                                                                                |
| **Lap**         | One trip round the kart track, counted when a kart crosses the start/finish line after passing every checkpoint in order. A race is 3 laps.                                                                             |
| **Checkpoint**  | One of the ordered marks along the kart track a kart must pass for a lap to count, so cutting the infield or reversing over the line doesn't.                                                                           |
| **Fence**       | Barrier along both sides of the kart track, a little outside the road edge. A kart that hits it bounces back inward; scenery outside it can't be reached.                                                               |
| **Jump**        | The ramp on the kart back straight and the hole right after its lip, drawn as a gorge through the land. Crossing the lip forward launches the kart; air time grows with speed, and the kart keeps its speed in the air. |
| **Fall**        | Dropping into the jump's hole: a kart that is on the ground over the hole falls for 1 s, then respawns.                                                                                                                 |
| **Respawn**     | After a fall, the kart is put back on the road just after the hole, facing forward, from a standstill.                                                                                                                  |
| **Wrong way**   | Banner a kart's view shows after it has driven backwards along the track faster than a crawl for over 1 s; it clears as soon as the kart moves forward again.                                                           |
| **Setting**     | The surroundings of a race, picked at random: meadow, desert, snow or city. Drawn only.                                                                                                                                 |
| **Weather**     | Clear, overcast or wet (rain, or snowfall in the snow setting), picked at random. Drawn only.                                                                                                                           |
| **Hill**        | A rise in the kart road. Drawn only: the race rules treat the track as flat.                                                                                                                                            |
| **Catch-up**    | Extra top speed a kart gets on the road for each place it is behind first place, up to three.                                                                                                                           |
| **Boost pad**   | Glowing arrows on a straight of the kart track. Driving over them on the ground gives one second of boost, the same extra speed as the speed item.                                                                      |
| **Grid**        | The starting places. Bots fill it up to `RACE.karts` (8).                                                                                                                                                               |
| **Place label** | The place (1st, 2nd…) shown above the nearest other karts in a player's view.                                                                                                                                           |
