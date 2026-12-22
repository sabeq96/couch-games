# Sumo

A sumo match for 1–6 players on one shared platform. Shove everyone else off. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** shove everyone else off the platform. A round won is a point, and the first to 3 wins the match.
- **Walk:** use the stick. Walking alone never takes you over the edge.
- **Dash:** hold A to charge and release to roll. Charge too long and you get dizzy.
- **Guard:** while charging you send back whoever hits you from the front, but you are open from behind.
- **Platform:** the outer rings crack and fall, then the core crumbles, so every round ends.
- **Drums:** a roll bounces off them at full speed.
- **Pickups:** giant, shockwave, spikes and ice work as soon as you touch them.
- **Settings:** sunset temple, lantern-lit night or snowy peak, each only a different look.

## Features

- **Match.** As a player I want a 1–6 player sumo match on one shared screen, where shoving everyone else off a floating platform wins the round and the first to 3 rounds wins the match, so that the whole couch plays at once and nobody is out for long.
- **Controller.** As a player I want to walk with the thumb stick and do everything else with one big A button, so that I can play without looking at my phone.
- **Dash.** As a player I want to hold A to dig in and store power, and release it to roll into the others, faster the longer I held, but dizzy if I hold too long, so that timing and bluffing matter more than mashing.
- **Guard.** As a player I want a wrestler who is digging in to send back whoever hits him from the front, but to be open from behind, so that every attack has an answer.
- **Drums.** As a player I want drums that my roll bounces off at full speed so that I can fake a charge and hit someone round a corner.
- **Rim.** As a player I want walking alone never to take me over the edge so that I fall because of someone, or of my own roll, not of my thumb.
- **Falling rings.** As a player I want the outer rings to crack, glow and count down before they fall, and the last core to crumble, so that every round gets tighter and always ends.
- **Pickups.** As a player I want giant, shockwave, spikes and ice to appear during a round and work as soon as I touch them so that there is something worth leaving safety for.
- **Bots.** As a player I want bots with their own names and fighting styles to fill the platform to 4 wrestlers, and the round to speed up when only bots are left, so that I can play alone and nobody waits for a bot.
- **Variety.** As a player I want a new drum layout every round, one of them slowly turning, and each match randomly at a sunset temple, on a lantern-lit night or on a snowy peak, so that matches feel different.
- **Look.** As a player I want real low-poly sumo wrestlers with a slow waddle who tuck into a ball to roll, belts, floor rings and pointers in our colours, and slow motion on the last knockout, so that I always find myself and the big moments feel big.
- **Points.** As a player I want everyone's name and points at the top of the screen, one point for each round won, and the usual Summary right after the match, so that I always know who is ahead.

## Controls

Layout `stick`, read in `SumoMatch.input`.

| Control | Does                                  |
| ------- | ------------------------------------- |
| Stick   | Walks; aims while charging            |
| A       | Dash: hold to charge, release to roll |

## Architecture

| Part                   | Modules                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure            | `match.ts` (rounds, contacts, knockouts), `sumo.ts` (a wrestler's movement), `arena.ts` (rings and drums), `pickups.ts`                                  |
| Bots                   | `bots.ts`, through the same input as players                                                                                                             |
| Pace                   | `pace.ts`: how fast match time runs, for slow motion and bot-only rounds                                                                                 |
| Drawing: the stage     | `stage.ts` with `stageMotion.ts`, `stageShaders.ts` and `props.ts`; the setting is picked in `conditions.ts`, its colours and light are in `settings.ts` |
| Drawing: the wrestlers | `wrestlers.ts` with `wrestlerModel.ts`, `wrestlerPose.ts` and `rimLight.ts`                                                                              |
| Models                 | `models.ts` lists `../assets/<asset>/` (see [games](../../README.md))                                                                                    |
| Drawing: the rest      | `render.ts`, `camera.ts`, `fx.ts`, `hud.ts`                                                                                                              |
| Sound                  | `sound.ts`                                                                                                                                               |
| Wiring                 | `index.ts` (the game), `preview.ts` (the dev app's view)                                                                                                 |

The rules run in fixed steps with a random source passed in, so a match can be replayed in a test. Drawing runs up to a step behind and blends the last two (`drawn.ts`). The setting is only drawn.

## Glossary

| Term         | Meaning                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Wrestler** | The fighter a player or a bot controls, with a belt, floor ring and pointer in their colour.                                                                                                |
| **Platform** | The round floor the wrestlers fight on. Its outer rings crack, glow and fall one by one during a round; the last core crumbles away.                                                        |
| **Dash**     | What a wrestler does with A: hold it to charge, release it to roll.                                                                                                                         |
| **Charge**   | Holding A. The wrestler squats, almost stands still and turns toward the stick, storing power for the roll. Held too long, he gets **dizzy**: a short stagger in which he is easy to shove. |
| **Guard**    | A charging wrestler holds off hits from the front and sends the attacker back; a hit from behind breaks his charge.                                                                         |
| **Roll**     | Releasing A. The wrestler tucks into a ball and shoots off the way he faces, faster after a longer charge, and cannot steer until he is back on his feet.                                   |
| **Drum**     | A taiko drum standing on the platform. A roll bounces off it at full speed.                                                                                                                 |
| **Knockout** | A wrestler leaving the platform, credited to whoever last touched him within 4 s.                                                                                                           |
| **Pickup**   | A power used by touching it: giant (big and heavy), shockwave (blasts everyone near), spikes (cannot be shoved, cannot dash) or ice (a slippery patch for everyone).                        |
| **Temper**   | How a bot likes to fight: bully, turtle or trickster. Bots fill the platform up to 4.                                                                                                       |
| **Setting**  | The surroundings of a match, picked at random: sunset temple, lantern-lit night or snowy peak. Drawn only.                                                                                  |
