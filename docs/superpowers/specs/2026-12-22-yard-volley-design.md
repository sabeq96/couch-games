# Home and yard 2 of 4: Sandbox volley

A new look for the game in [Beach Volley's README](../../../packages/games/src/volley/README.md). Its rules stay. What it shares with the other three is in [sumo's design](2026-12-22-yard-sumo-design.md#the-world-all-four-share).

## Intent

Somebody dropped their sweets in the sandbox, and the sweets are playing volleyball.

## The new look

The camera sits close over a child's sandbox. Sand fills the screen, and the gummy bears are bigger on it than today's players.

| Today                    | Becomes                                                                  |
| ------------------------ | ------------------------------------------------------------------------ |
| Beach                    | A sandbox with a thick wooden frame                                      |
| Court lines              | Grooves drawn in the sand                                                |
| Net and posts            | A tea towel on a skipping rope between two toy spades stuck in buckets   |
| Players                  | Gummy bears, each one colour from head to toe                            |
| Ball                     | Beach ball, as now                                                       |
| Balloon                  | Stays                                                                    |
| Coconut                  | A potato: just as heavy, drops just as fast                              |
| Crab                     | A toy crab                                                               |
| Sea, islands and palms   | Only small things round the frame: sandcastles, a dump truck, daisies, a flip-flop |

**Nothing big.** No house, fence or hose: beside a court this small they looked wrong around sumo's pizza.

**The gummy bears** are the one glossy thing in the game, so that they read as sweets. Everything else stays matte. They do what the players do now: walk, jump, dive and block. They squash on a landing and a dive; there is no other new animation.

**The cat** lies behind the back of the frame. It is never over the court.

**The crab** stays, and comes round as often as now.

**Weather and time:** day, evening, night; clear, overcast, rain, snow. Rain darkens the sand. Snow lies on the frame and the grass and leaves the sand clear. At night, garden lanterns light the court.

## Reading it from the sofa

- The frame stands outside where players may run, and is low at the front so it hides nobody.
- The top of the net stays one thick band.
- The ball, its shadow and the landing ring read on wet, snowy and night sand.
- All ten player colours are told apart on the sand, amber and white among them.
- The things round the frame are wood and muted colours, never a player's colour.

## Not goals

No rule, control or bot changes. No sand that slows or trips beyond the crab.

## Builder's calls

1. The name stays "Beach Volley".
2. Shapes and sizes.
3. Code and README words follow the new things (gummy bear, potato).
4. Models that nothing else uses are removed.

## Done when

- The volley rule tests pass, changed only by renames.
- Every time of day with every weather has been looked at in the preview at TV size.
- All ten player colours are told apart.
- The cat never covers the court or the ball from the game camera.
- Preview, sounds, README and asset list match what is on screen.
