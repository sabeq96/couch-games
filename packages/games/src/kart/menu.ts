// What the library screen shows of the game.
import type { GameDefinition } from "../types.ts";

export const menu: Pick<GameDefinition, "manual" | "box"> = {
  manual: `Controls
Tilt: steer, like a wheel
Hold A: gas
Hold B: brake, then reverse
X: use your item

The game
3 laps, first to finish wins.
Bots fill the grid to 8 karts.
Take the big jump at full speed.
Trailing karts go a bit faster.

Things
Mystery box: gives one item
Banana: drop it, spins karts out
Bomb: drop it, blows karts away
Rocket: chases the kart ahead
Shield: blocks the next hit
Speed, arrow pads: a short boost`,
  box: {
    color: "#a8432f",
    art: "conic-gradient(#fff3d6 25%, #3b2418 0 50%, #fff3d6 0 75%, #3b2418 0)",
  },
};
