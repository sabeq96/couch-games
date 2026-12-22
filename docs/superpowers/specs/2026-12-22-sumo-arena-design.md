# Sumo arena — design

## Intent

A third game: fast, funny, whole-couch chaos. Low-poly sumo wrestlers shove each other off a shrinking platform. Pong and Kart are head-to-head skill games in split screen; this is one shared screen for up to six people, with rounds under a minute, easy to follow after you are knocked out.

## Goals

- 1–6 players on one shared camera; bots fill the ring to four wrestlers, so it can be played alone.
- Readable depth from a D-pad and one button: ram, dig in, fake, bank shot.
- Pretty: lighting, shaders and motion make up for low-poly models.
- Replayable: no two matches feel the same (see Replayability).
- Measured balance: headless bot matches check round length and who wins, not just taste.

## Non-goals

Sound, phone vibration, online play, imported models or textures, choosing the arena in a menu, grabbing or throwing.

## Anti-goals

- Not being able to tell who is who, or which way a wrestler faces, from the sofa.
- Dying to the controls rather than to a person (hence the rim rule below).
- Waiting: long rounds, or watching bots after every person is out.
- Rules that need Three.js, or edits spread through the other games.

## Approaches

- **Controls: D-pad + A (user's choice, after first trying a thumb stick and a Dash button)**, the plain pad every game can use, over tilting in every direction (no clear level position, slow to reverse, tapping jolts it) and tilt-to-steer (left/right feels swapped on a shared camera).
- **Physics: circles in 2D with hand-written shoves (my call)** over a physics library: the feel depends on exact, tunable, testable rules, and the other games work this way.
- **Models: code-built primitives with procedural animation (my call)** over imported rigged models: matches the project, no assets to license.

## Moves (user's decisions, numbers are starting points)

| Mode | How | Behaviour |
|---|---|---|
| Walk | D-pad, eight directions | Slow heavy waddle, good grip |
| Charge | Hold A | Squat, nearly still, turns where he is steered; hard to shove **from the front only** |
| Roll | Release | Tucks into a ball, launches where he faces; longer hold = faster; can't steer; bounces |
| Recover | Roll runs out | 0.45 s standing up, open to a hit |
| Dizzy | Held over 1.5 s | 1.2 s stagger, easy to shove |
| Out | Off the platform | Falls, arms flailing |

A quick tap is a short dash. **Rim rule (my call):** walking alone never takes you over the edge; being shoved, rolling, or the floor falling away does.

Shoves: faster hits harder. A front-on charge sends the attacker back. A hit from behind breaks a charge. Whoever last touched you within 4 s gets the knockout.

**Taiko drums** stand on the platform; a roll bounces off at full speed. That is the bank shot, and the way round someone dug in.

## Match

- Round: 3-2-1, then fight. Radius 12 m in rings; the outer ring cracks for 3 s, then drops, at about 15, 27 and 39 s. The last core then crumbles steadily, so a round always ends (about 55 s at most).
- Last one standing wins the round. Everyone out at once: nobody scores.
- First to 3 round wins. Order: round wins, then knockouts. The Summary score is round wins.
- When no person is left in, the round fast-forwards (my call).

## Replayability

- **Pickups**, used on touch, about every 8 s, at most two out: **Giant** (big, heavy, slow to turn, 5 s), **Shockwave** (blasts everyone near), **Spikes** (can't be shoved, can't dash, pushes others no harder than anyone else, 4 s), **Ice** (a slippery patch for everyone, 6 s).
- **Drum layouts** change every round, never the same twice running, including one that slowly turns.
- **Settings** picked per match: sunset temple, lantern-lit night, snowy peak. Look only.
- **Bots** with different temperaments: bully, turtle, trickster.

## Look

- Floating stone-and-wood ring with straw-rope rim, above a sea of clouds, with a setting around it (torii gate, lanterns, peaks).
- Wrestler: huge belly, short legs, topknot, thick belt (mawashi) in the player colour; ground ring in the player colour with a pointer for facing. Names and points are on the cards at the top; no names over the wrestlers and no end screen of its own (user's choice), the launcher's Summary follows.
- Shaders: rim light on wrestlers, animated cloud sea and gradient sky, cracks that glow before a ring falls, charge glow, shockwave ripple, ice sheen. Soft shadows, filmic tone mapping, restrained bloom.
- Motion: belly wobble, waddle, squash on impact, dust, sparks, camera shake, slow motion on the last knockout.
- Colour is never the only cue: names on the cards and the pointer always show.

## Phone

The plain `dpad` layout: the D-pad walks, A charges and rolls, B does nothing. Up is up on the TV. The pad knows nothing about sumo and shows no hints; `pad.ts` gives its buttons their meaning.

## Constraints

- Everything lives in `packages/games/src/sumo/`. Outside it: the registry, the layout type and input type, press and release on the `dpad` layout.
- Rules are pure TypeScript with unit tests, seeded randomness and a fixed step.
- 60 fps on a typical laptop with six wrestlers: one shadow light, instancing, pixel ratio at most 1.5.

## Tuned in play

The values live in `SUMO` (`sumo.ts`). Changed after seeing the first playable version: wrestlers and drums about 30% bigger on the same platform, because they looked too small from a sofa; shorter rolls, because 42% of falls were wrestlers rolling off on their own (now 34% with four bots). Playing against simulated beginners then led to bots who aim worse and, until the first ring falls, go for each other first and never two at one person (a beginner among three bots won 6% of rounds, now about 19%; just standing in the middle won 38%, now 24%, since bots no longer spare whoever stands still), and to drums that no longer add speed. The D-pad aims more coarsely than the thumb stick did, so turtles and tricksters now aim a little wider, and tricksters rest longer: a beginner wins about 15% and a regular player about 20% of rounds against three of them.

## Success checks

Headless bot matches: median round 15–45 s, none over 60 s; no temperament wins over 45% of four-way rounds; at least 60% of knockouts credited to someone; drums cause some knockouts. Then a played match in the real launcher with a real gamepad page, and screenshots of each setting.
