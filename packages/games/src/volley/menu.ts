// What the library screen shows of the game.
import type { GameDefinition } from "../types.ts";

export const menu: Pick<GameDefinition, "manual" | "box"> = {
  manual: `Controls
Stick: walk and aim
B: jump
A: serve, or attack in the air
Stick back + A: drop shot
A on the sand: dive

The game
Two against two, 4 minutes.
Stand under the ball to bump it.
Three touches, then over the net.
Jump at the net to block.
Last 30 s: points count double.

Things
Sand ring: where the ball lands
Glowing ball: worth 2 points
Balloon: floats and drifts
Potato: heavy, drops fast
Crab: trips whoever it runs into`,
  box: {
    color: "#e0803e",
    art: "linear-gradient(90deg, #f4ead0 50%, #58bccb 50%)",
  },
};
