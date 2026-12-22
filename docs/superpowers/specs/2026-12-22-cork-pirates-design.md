# Cork Pirates — design

Approved by the user on 2026-12-22. "User" marks the user's decisions; "my call" marks proposals. All numbers are starting points to tune by playing.

## Intent

A shooter that is easy to pick up and fun for the whole couch: toy pirate ships fight over treasure chests. Whoever holds treasure fills their bar, and the more they hold, the slower they sail and the more everyone wants them.

## Goals

- 1–6 players on one shared screen, everyone for themselves; bots fill the map to four ships.
- A match of about 3–5 minutes.
- Few things to do, each with a clear purpose: sail, aim and fire, ram, hold chests.
- Simple, smooth, slidy sailing (user).
- A map that is part of the tactics, not a flat field (user).

## Non-goals

Power-ups, healing, combo counters, chest physics, comeback mechanics (user). Teams, and rules that differ per setting (my call; maybe later).

## Anti-goals

- Realistic or hard physics.
- Losing control of the ship for long after a hit.
- Chests changing hands so often that nobody feels they own one.
- Not being able to tell from the sofa who holds which chest.

## Approaches

- **Goal: hold chests to fill a bar (user)** over carrying them to a harbour or sinking the most ships. One sentence explains it, and it always shows who to chase.
- **Win: first full bar (my call)** over most points when time runs out, where a big lead makes the last minute pointless.
- **Controls: stick, draggable A and B (user)** over firing both sides at once, or steering by tilt.
- **Sinking: chests scatter (user)** over the attacker taking the whole stack, which swings too much at once.
- **Physics: circles in 2D with hand-written bumps (my call)** over a physics library, so the feel is exact, tunable and testable.

## Controls

| Control | Does |
|---|---|
| Stick | Sails that way on the TV, sliding a little through turns |
| A | Drag to aim, release to fire from that side |
| B | Hold to ram |

- **Aim:** 90° on each side of the ship, shown on the TV. Nothing fires at the front or back; aiming there uses the nearest allowed angle. A tap without dragging fires straight out of the side nearest an enemy (my call). Reload 1.5 s.
- **Ram:** pressing B costs at least a quarter of the bar, so tapping is wasteful. Speed builds while it is held. A full bar lasts 2 s and refills in 6 s.
- Up on the stick and on the aim is up on the TV.

## Fighting

- A ship has 6 health (5 at first; see Tuning). A shot does 1 damage and a small bump; a ram does 1–3 damage and a bigger bump, both by speed.
- The rammer bounces back, so ships never stick together.
- Hits can be chained freely; there is no protection after a hit (user).
- A bump never takes away steering for more than half a second after the last hit.
- A sunk ship reappears in the middle after 2 s with full health.

## Chests

| Chest | Points per second | Slows the ship by |
|---|---|---|
| Small | 1 | 5% |
| Medium | 2 | 10% |
| Big | 3 | 15% |

- One of each, starting apart on the map. Sailing over one takes it; it shows stacked on the ship.
- The bar is full at 300 points (400 at first; see Tuning).
- When a ship sinks, its chests hop in different directions and land a few ship-lengths away, in open water and too far apart to sweep up together. They can be taken once they land, about 1 s later.

## Map

- **Islands** stop shots. A ship bounces off one like a ball off a wall, leaving at the angle it came in, so players can bank off it on purpose.
- **Current:** one visible lane that carries ships along it.
- **Wave:** about every 30 s, after a clear warning, a wave crosses the map from a random side (top, bottom, left or right) and pushes every ship along.
- **Whale:** from time to time a shadow and bubbles show for 2 s, then the whale throws up any ship above it for about 1 s. A ship in the air can't be hit. The place is random, more often ahead of a sailing ship.
- The map never does damage; only players do.
- The middle stays open, because sunk ships return there.

## Settings

Picked at random for each match. Each has its own look and island layout; the rules are the same.

| Setting | Islands | Current | Whale |
|---|---|---|---|
| Bath | Soap, sponges | Running tap | Wind-up toy whale |
| Tropic | Rocks, palms | Sea current | Whale |
| Arctic | Ice floes | Cold stream | Narwhal |

## Phone

One new layout, usable by any game: a stick, a draggable A that sends its direction, and B. The `stick` layout has only A, and no button sends a direction today. The pad shows no hints about the game.

## Tuning

Medians of 60 seeded bot matches, after building it:

| Ships | 5 health, 400 points | 6 health, 300 points |
|---|---|---|
| 2 | 151 s, a chest stays 14 s | 108 s, 17 s |
| 4 | 294 s, 6.0 s | 193 s, 7.5 s |
| 6 | 441 s, 4.3 s | 305 s, 5.0 s |

With the first numbers a full table took over seven minutes and chests changed hands too often. Bots fill the map to four ships, so four to six is what is played.

## Changes after the first play (user, 2026-12-22)

- The sea is 72 × 42 m instead of 56 × 30, for room to run. 60 bot matches: median 213 s with 4 ships, 319 s with 6.
- Aiming shows a short arrow out of the side of the ship: only a direction, no mark on what it would hit (user). It fills up while the ship reloads.
- Corks fly at 14 m/s instead of 20, a second over their full range, so that they can be dodged. Bots hit with 60% instead of 65%; median 208 s with 4 ships, 349 s with 6.
- The wave is a shader: it swells at the edge as a warning, then rolls across. Smooth water with one band of foam, no finer detail.
- Whoever has chests stands in golden rays under a beam of light in their colour. Ships have no coloured rings; sails and trim are enough.
- A ram pushes a bow wave that goes white, gold, red with the damage it would do, and ends in a shock ring.
- The chests of a sunk ship land anywhere on the map, at least 12 m from it and 14 m apart, after 1.6 s, with a glow where each will land. Whoever sinks a ship gets no head start on the loot. 60 bot matches: median 228 s with 4 ships, 350 s with 6; a chest stays 8.6 s and 6.1 s.
- Every setting is a tub on a tiled floor, with the tap that feeds its current.

## Constraints

- Everything lives in `packages/games/src/pirates/`. Outside it: the lists of games, sounds and previews, and the new layout with its input type.
- Rules are pure TypeScript with unit tests, seeded randomness and a fixed step. Bots use the same input as players.

## Success checks

- Headless bot matches: median length 3–5 minutes; a chest stays with one ship for a while before changing hands.
- If chests change hands too often, raise ship health to 6 first.
- A played match in the real launcher with real phones: aiming with a dragged A feels natural, and hits feel smooth.
