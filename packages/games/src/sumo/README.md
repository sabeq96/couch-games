# Sumo

Too many pineapple chunks on one pizza, on a stand on the kitchen counter: a sumo brawl for 1–6 players. Knock the others off. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** most knockouts in 4 minutes. The fallen come back after 3 s. A tie plays on until the next knockout, for a minute at most.
- **Walk:** use the stick. Walking alone never takes you over the edge.
- **Dash:** hold A to charge, release to roll. Charge too long and you are stunned.
- **Slap:** tap A. A small push that stuns anyone charging.
- **Meter:** every hit taken fills it; the fuller, the further you fly. A full one stuns you.
- **Guard:** the first moment of a charge stuns whoever rolls into your front.
- **Grab:** roll into a stunned wrestler to swing them round and throw them where your stick points.
- **Pot lid:** roll into it and the side across from it tips down.
- **Anchovy:** roll into a tin and an anchovy flies at someone and stuns them.
- **The slice:** after 3 minutes the cat takes the quarter of the pizza on its side, after a warning.
- **Weather and time:** day, evening or night; clear, overcast, rain or snow, seen through the kitchen window and in the light. Only a different look.

## Features

- **Match.** As a player I want a 4 minute match on one shared screen where every knockout is a point and the fallen come back, so that the whole couch plays all the time.
- **Controller.** As a player I want to walk with the thumb stick and do everything else with one big A button, so that I can play without looking at my phone.
- **Dash.** As a player I want to hold A to dig in and store power, and release it to roll into the others, so that timing and bluffing matter more than mashing.
- **Slap.** As a player I want a quick tap that stuns a charging wrestler, so that digging in is never safe.
- **Guard.** As a player I want the first moment of a charge to stop a roll from the front and stun the roller, so that a well timed guard pays and a lazy one does not.
- **Meter.** As a player I want hits to build up, showing on the belt, until a wrestler flies far and then reels, so that a fight moves toward a knockout.
- **Grab.** As a player I want to grab a stunned wrestler and throw them where I aim, others able to break it up, so that the big moment is mine to earn.
- **Pot lid.** As a player I want a pot lid I can roll into to tip the pizza, with arrows showing the way first, so that I can turn the whole floor against the others.
- **Anchovy.** As a player I want tins that fire an anchovy I can dodge, so that there is trouble from far away too.
- **Mushrooms.** As a player I want mushrooms that throw off harder than I came, so that I can bounce rolls round corners and push people into them.
- **Rim.** As a player I want walking alone never to take me over the edge, so that I fall because of someone, a mushroom or my own roll, not my thumb.
- **The slice.** As a player I want the cat to take a quarter of the pizza late in the match, the whole quarter stained and its cuts glowing while it counts down first, so that the finish gets tight.
- **Bots.** As a player I want bots with their own names and fighting styles to fill the platform to 4 wrestlers, so that I can play alone.
- **Variety.** As a player I want a random mushroom layout, one of them slowly turning, and random weather and time of day for each match, so that matches feel different.
- **Look.** As a player I want pineapple chunks in sumo belts who tuck into a ball to roll, with belts, floor rings and pointers in our colours, and a long drop to the counter off every edge and slow motion at the end, so that I always find myself and the big moments feel big.
- **Points.** As a player I want everyone's name and knockouts and the time left on screen, and the usual Summary right after the match, so that I always know who is ahead.

## Controls

Layout `stick`, read in `SumoMatch.input`.

| Control | Does                                                 |
| ------- | ---------------------------------------------------- |
| Stick   | Walks; aims while charging or throwing               |
| A       | Tap to slap; hold to charge (guard), release to roll |

## Architecture

| Part                   | Modules                                                                                                                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure            | `match.ts` (clock, contacts, knockouts, respawns, score), `sumo.ts` (a wrestler's movement), `floor.ts` (the pizza and its slice), `arena.ts` (mushroom layouts and free spots), and one module per mechanic: `meter.ts`, `slap.ts`, `grab.ts`, `lid.ts`, `tins.ts` |
| Bots                   | `bots.ts` with `botSteering.ts`, through the same input as players                                                                                                                                                                                                  |
| Pace                   | `pace.ts`: how fast match time runs, for the slow motion at the end                                                                                                                                                                                                 |
| Drawing: the stage     | `stage.ts` with `kitchen.ts`, `pizza.ts`, `counter.ts`, `lidView.ts` and `tinView.ts`; light, weather and `shapes.ts` come from [the home](../../README.md#the-home)                                                                                                |
| Drawing: the wrestlers | `wrestlers.ts` with `wrestlerModel.ts`, `wrestlerPose.ts` and `rimLight.ts`                                                                                                                                                                                         |
| Models                 | `models.ts` lists `../assets/<asset>/` (see [games](../../README.md))                                                                                                                                                                                               |
| Drawing: the rest      | `render.ts`, `camera.ts`, `fx.ts`, `hud.ts`                                                                                                                                                                                                                         |
| Sound                  | `sound.ts`                                                                                                                                                                                                                                                          |
| Wiring                 | `index.ts` (the game), `menu.ts` (the manual and box on the menu), `preview.ts` (the dev app's view)                                                                                                                                                                |

The rules run in fixed steps with a random source passed in, so a match can be replayed in a test. Drawing runs up to a step behind and blends the last two (`drawn.ts`). The weather and time of day are only drawn.

## Glossary

| Term           | Meaning                                                                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Wrestler**   | The fighter a player or a bot controls, with a belt, floor ring and pointer in their colour.                                                  |
| **Platform**   | The pizza the wrestlers fight on, 15 m round, on a narrow stand high above the counter.                                                       |
| **Slice**      | The quarter of it on the right, next to the cat. It goes once, after a warning.                                                               |
| **Charge**     | Holding A: the wrestler squats and turns toward the stick, storing power. Held too long, they are **stunned**.                                |
| **Roll**       | Releasing A: the wrestler tucks into a ball and shoots off, faster after a longer charge, unable to steer until back on their feet.           |
| **Slap**       | A tap of A: a short push at whoever stands close in front. It stuns a charging wrestler.                                                      |
| **Guard**      | The first 0.4 s of a charge: a roll or shove from the front is sent back, and a roller is stunned. A slap goes through.                       |
| **Meter**      | How much a wrestler has taken. It makes hits send them further; full, it stuns them. A knockout by someone empties it; a fall alone does not. |
| **Stunned**    | Unable to steer for 2 s, and easy to push or grab.                                                                                            |
| **Grab**       | A roll into a stunned wrestler: the grabber swings them round, then throws them. A hit on the grabber breaks it.                              |
| **Mushroom**   | A cap on the pizza. It throws off whoever runs into it, a roll faster than it came.                                                           |
| **Pot lid**    | One at a time on the rim. A roll into it tips the pizza away from it after a warning; whoever slides off counts for the one who struck.       |
| **Tin**        | A tin of anchovies. A roll bursts it and an anchovy flies at another wrestler, stunning whoever it reaches.                                   |
| **Knockout**   | A wrestler leaving the platform, credited to whoever last touched them within 4 s.                                                            |
| **Temper**     | How a bot likes to fight: bully, turtle or trickster. Bots fill the platform up to 4.                                                         |
| **Conditions** | A match's weather and time of day, picked at random. Drawn only.                                                                              |
