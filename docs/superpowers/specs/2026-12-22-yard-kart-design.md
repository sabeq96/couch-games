# Home and yard 4 of 4: Remote-control race

Changes the game in [Kart's README](../../../packages/games/src/kart/README.md). The world it stands in is described in [sumo's design](2026-12-22-yard-sumo-design.md#the-world-all-four-share).

## Intent

Little remote-control cars race round the yard, and your phone is the remote.

## Goals

- One yard instead of four settings, with much more up and down.
- A risky shortcut for those who want it; a main road that is always safe.
- The road is unmistakable in a quarter of the screen.
- Driving keeps its feel.

## The lap

A new track, a figure of eight about 1400 m long that crosses over itself once on a wooden bridge. In order:

| Part           | What happens                                                             |
| -------------- | ------------------------------------------------------------------------ |
| Patio          | Start and finish. The start gate is a swing you drive under              |
| Under the path | The first diagonal passes below the bridge                               |
| Sandbox        | Climb in, then a kicker throws you out. Safe: there is nothing to fall in |
| Paddling pool  | Main road goes round it. **The shortcut** jumps straight across          |
| Mud puddle     | The road bends round it                                                  |
| Board ramp     | Climbs to the bridge, 10 m up                                            |
| Slide          | Down off the bridge, with boost pads                                     |
| Cat            | The paw swipes the inside of the corner                                  |
| Veg patch      | The road bends round it                                                  |

## Heights

Drawn only, as today's hills are: climbing and dropping never change speed or steering. Only a jump lifts a car (the sandbox kicker and the pool jump). Slides give speed through boost pads.

## Shortcut

- One: a narrow board over the paddling pool, with a jump in the middle. No rails, entrance marked with flags.
- Driving off, or too slow for the jump, is a fall: 1 s, then back on the main road at the entrance from a standstill.
- It saves about 3 s; a fall costs about 4 s.
- Bots take it now and then, and sometimes fall.

## Cat

Every so often a shadow warns for 1.5 s, then its paw slides onto the inner half of the road and back. A car it hits spins out as on a banana. The outer line is always safe.

## The new look

| Today                      | Becomes                                           |
| -------------------------- | ------------------------------------------------- |
| Kart and driver            | RC buggy with an antenna and a flag in your colour |
| Road                       | Paving and packed earth, edged with lolly sticks  |
| Fences                     | Toy picket fence                                  |
| Banana                     | Banana peel                                       |
| Bomb                       | Water balloon                                     |
| Rocket                     | Paper plane that follows the car ahead            |
| Shield                     | Soap bubble                                       |
| Speed                      | A battery                                         |
| Mystery box                | A letter block with "?"                           |
| Spectators, stalls, flags  | Toys watching                                     |
| Meadow, desert, snow, city | The yard, with the shared time of day and weather |

Items do what they do today. Around the road, only things that fit a toy car's scale: the sandbox toys, a sneaker, a mug, a hose, a watering can, flower pots, vegetables, grass, and a fence round the yard. No house.

## Reading it from the sofa

- The road is pale and plain; the lawn beside it is darker and may be busier.
- Big things stand back from the road and never hide a corner from the chase camera.
- The shortcut is bright, and what is under it is dark.
- The paw shadow is large and fills up, like other warnings.

## Not goals

No change to items, no second track, nothing that moves between races. No sprinkler: rain already covers water.

## Builder's calls

1. The name stays "Kart".
2. Exact places and sizes, tuned by driving it.
3. Models that nothing else uses are removed.

## Done when

- Tests cover the shortcut, the bridge (cars and items on one level never touch the other) and the paw.
- Bot races finish, bots use the shortcut and pass the cat without piling up.
- Four views run as smoothly as today.
- Every time of day with every weather has been looked at in the preview.
- Preview, sounds, README and asset list match what is on screen.

## Added after trying it

The user asked for a stick and three buttons instead of tilting (layout `stick-abx`: stick, A gas, B brake, X item), and for drifting past a turn threshold: the stick almost all the way over at speed makes the car slide and turn tighter. No boost for drifting.
