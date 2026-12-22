# Home and yard 1 of 4: Pineapple sumo

A new look for the game in [Sumo's README](../../../packages/games/src/sumo/README.md). Its rules stay, except for the edge that falls. It plays in the kitchen: the garden table first built was turned down, as a house beside a pizza plate made no sense and the edges did not look like a fall. The other three: [volley](2026-12-22-yard-volley-design.md), [kart](2026-12-22-yard-kart-design.md), [pirates](2026-12-22-bath-pirates-design.md).

## The world all four share

- **One home and its yard.** You are toy-sized. Everything is a toy or a household thing, and things everybody knows (a mug, a sneaker, a hose) show the scale.
- **One place per game.** No more settings to pick from.
- **Variety is weather and time of day,** picked at random when a match starts, kept until it ends, and only drawn.
  - Time: day, golden evening, night. Night is a nightlight with garden lanterns, never darkness.
  - Weather in the yard: clear, overcast, rain, snow. The bath has its own two.
- **One cat,** the mascot of every game. It warns before it does anything.
- **Things just move.** Something that happens is a thing sliding, popping up or going away, with the warnings the games already have. No special animations.
- **Unchanged:** menu, controllers, launcher. No camera flights. Toys stay where they are from match to match.
- **Code:** weather, time of day and light are one shared module, `packages/games/src/home/`; each game builds its own room. The cat is a model in `src/assets/`.
- **[DESIGN.md](../../../DESIGN.md):** principle 1 changes from a playset "in a calm room or sky" to toys "in a home or its yard". Its other rules stay.

Build order: sumo, volley, pirates, kart.

## Intent

Too many pineapples on one pizza. Knock the others off. The joke explains the goal and starts the argument on the couch.

## The new look

| Today                  | Becomes                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Wrestler               | Pineapple chunk: little face, stubby arms and legs, sumo belt. It tucks in and rolls. |
| Platform               | A pizza on a narrow stand, high over the kitchen counter                              |
| Cloud sea below        | The dark counter, far below every edge                                                |
| Drum                   | Mushroom cap                                                                          |
| Barrel of fish         | Anchovy tin; an anchovy flies out                                                     |
| Gong                   | Pot lid and spoon; the stone tips as now                                              |
| Outer edge falls       | The cat takes a quarter of the pizza                                                  |
| Temple, lanterns, peak | The kitchen: tiled wall, window, bread bin, flour, rolling pin, tomatoes and bottles  |
| Sunset, night, snow    | The shared time of day and weather, in the window and in the light                    |

**The slice.** At the moment the edge falls today, a quarter of the platform goes instead, always the quarter next to the cat. The quarter is stained and its two cut lines glow, counting down as the cracks do today, then the slice slides away. That is all: it just moves.

This changes the rules: whoever stands on the slice falls, drums, gong and barrels on it go with it, walking alone still never takes you over the new edges, and bots keep off it. A quarter is less floor than today's ring takes (almost half), so the finish is less tight.

**The cat** lies on the bread bin beside the pizza. It never covers the pizza.

**Every edge is a fall.** Nothing reaches out under the pizza, so all round it there is a long drop to a dark counter, with the pizza's shadow on it.

## Reading it from the sofa

The risk: yellow pineapple on yellow cheese, with an amber player.

- The pizza is calm: pale cheese with wide patches of sauce. Toppings are flat and are only the things that do something.
- The pineapple is a deeper gold than the cheese, with a dark outline round its belt.
- Belt, floor ring and pointer in the player's colour, edged dark brown.
- Snow and rain fall outside the window; the pizza stays as it is.

## Not goals

No control, scoring or drum layout changes, and no rule change beyond the slice.

## Builder's calls

1. The name stays "Sumo".
2. Shapes and sizes.
3. Code and README words follow the new things (mushroom, anchovy tin, pot lid).
4. Models that nothing else uses are removed.

## Done when

- The sumo rule tests pass, with new ones for the slice.
- Every time of day with every weather has been looked at in the preview at TV size.
- All ten player colours are told apart on the pizza.
- Preview, sounds, README and asset list match what is on screen.
