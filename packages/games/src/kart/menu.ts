// What the library screen shows of the game.
import type { GameDefinition } from "../types.ts";

export const menu: Pick<GameDefinition, "manual" | "box"> = {
  manual: `Controls
Stick: steer
Push it far: drift
Hold A: gas
Hold B: brake, then reverse
X: use your item

The game
3 laps, first to finish wins.
Bots fill the grid to 8 cars.
The pool board is a shortcut.
Fall in and you lose time.
Trailing cars go a bit faster.

Things
Letter block: gives one item
Banana: drop it, spins cars out
Balloon: drop it, throws cars away
Rocket: chases the car ahead
Shield: blocks the next hit
Cat paw: watch for its shadow
Speed, arrow pads: a short boost`,
  box: {
    color: "#a8432f",
    art: "conic-gradient(#fff3d6 25%, #3b2418 0 50%, #fff3d6 0 75%, #3b2418 0)",
  },
};
