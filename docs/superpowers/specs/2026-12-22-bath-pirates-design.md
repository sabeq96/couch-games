# Home and yard 3 of 4: Cork Pirates in the bath

Changes the game in [Cork Pirates' README](../../../packages/games/src/pirates/README.md). The world it belongs to is described in [sumo's design](2026-12-22-yard-sumo-design.md#the-world-all-four-share).

## Intent

It already fits the home. Keep the bath, drop the rest, and let a rubber duck do the whale's job.

## Changes

- **One setting:** the bath, with its islands, current and tap. Tropic and arctic go.
- **Duck instead of whale.** Same warning shadow, place, size, throw and movement. Only the model changes. The little duck on the sponge island comes off, so there is only one duck.
- **Weather:** clear or steamy. Steamy is a soft haze round the rim; over the water it stays thin enough to see every ship and cork.
- **Time of day:** day, golden evening, night, picked as in the yard. It changes the colour of the light, with a nightlight at night. No window.
- **The cat** sits on the floor beside the tub. It never reaches over the water.

Rules, controls and bots are otherwise the same.

## The cost

Every match is now the same map. Weather and light change the mood, not the play.

## Not goals

No new islands or layout, no new hazard.

## Builder's calls

1. The name stays "Cork Pirates".
2. The duck's look and the steam.
3. Models that nothing else uses are removed: the palm, rock and ice islands, the whales and the narwhal.

## Done when

- The pirate tests pass, including the bot balance test on the one layout.
- Ships, corks and chests read in every time of day, clear and steamy.
- Preview, sounds, README and asset list match what is on screen.
