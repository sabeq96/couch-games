# Home and yard 4 of 4: Remote-control race

Changes the game in [Kart's README](../../../packages/games/src/kart/README.md). The world it stands in is described in [sumo's design](2026-12-22-yard-sumo-design.md#the-world-all-four-share).

## Intent

Little remote-control cars race round the yard, and your phone is the remote.

## Goals

- One yard instead of four settings, with much more up and down.
- The road is unmistakable in a quarter of the screen.
- The track keeps its shape, and driving keeps its feel.

## The lap

The centre line is today's. Heights are drawn only, as today's hills are. Distances are metres along the lap (1165 in all).

| Along       | Part of the lap                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| 0 to 130    | Patio. The start gate is a swing you drive under                                                         |
| 140 to 350  | Up a board onto the **sandbox**, through the sand, and back down                                         |
| 355 to 410  | **Plank bridge** over a mud puddle (new rule)                                                            |
| 420 to 616  | Hairpin and chicane among flower pots and the vegetable patch                                            |
| 625 to 774  | A board as a ramp, then the big jump over the **paddling pool**                                          |
| 891 to 953  | Round the **cat** (new rule)                                                                             |
| 955 to 1110 | Up the ladder side of the **slide** on a board, then down it. The boost pad at its foot is already there |

## Two new rules

1. **Plank bridge.** The road narrows from 14 m to 8 m and has no fences. Driving off is a fall, like the gorge: 1 s, then back in the middle of the plank from a standstill. The boost pad at 370 moves to the middle of the plank, so fast is also risky.
2. **Cat.** It lies on the inside of the second hairpin. Every so often a shadow warns for 1.5 s, then its paw slides onto the inner half of the road and back. A car it hits spins out as on a banana. The outer line is always safe.

Both are in the pure rules with tests, report events, and bots know them.

## The new look

| Today                      | Becomes                                            |
| -------------------------- | -------------------------------------------------- |
| Kart and driver            | RC buggy with an antenna and a flag in your colour |
| Road                       | Paving and packed earth, edged with lolly sticks   |
| Fences                     | Toy picket fence                                   |
| Gorge                      | Paddling pool                                      |
| Banana                     | Banana peel                                        |
| Bomb                       | Water balloon                                      |
| Rocket                     | Paper plane that follows the car ahead             |
| Shield                     | Soap bubble                                        |
| Speed                      | A battery                                          |
| Mystery box                | A letter block with "?"                            |
| Spectators, stalls, flags  | Toys watching, cups and boxes, socks on a line     |
| Meadow, desert, snow, city | The yard, with the shared time of day and weather  |

Items do what they do today. Behind the road: the house, a forgotten sneaker, a mug, a hose, a watering can, grass taller than the cars.

## Reading it from the sofa

- The road is pale and plain; the lawn beside it is darker and may be busier.
- Big things stand back from the road and never hide a corner from the chase camera.
- The plank is a pale, plain colour against dark mud.
- The paw shadow is large and fills up, like other warnings.

## Not goals

No roads crossing over one another, no change to driving or items, no second track, nothing that moves between races. No sprinkler: rain already covers water.

## Builder's calls

1. The name stays "Kart".
2. Exact places and sizes, tuned by driving it.
3. Models that nothing else uses are removed.

## Done when

- Tests cover the plank and the paw.
- Bot races finish, and bots cross the plank and pass the cat without piling up.
- Four views run as smoothly as today.
- Every time of day with every weather has been looked at in the preview.
- Preview, sounds, README and asset list match what is on screen.
