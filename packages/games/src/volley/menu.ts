// What the library screen shows of the game.
import type { GameDefinition } from "../types.ts";

export const menu: Pick<GameDefinition, "manual" | "box"> = {
  manual: `Controls
Stick: walk and aim
B: jump
A: serve, or attack in the air
Stick back + A: drop shot
A on the sand: dive, ball goes up
but no jumping till it is over

The game
Two against two, first to 10.
Stand still under it: perfect pass.
Off it, or running: a worse one.
Three touches, then over the net.
Nobody touches it twice in a row.
A high in a jump: stronger hit.
Jump at the net to block.

Things
Red ring: where the ball lands
Ball's shadow: right under it
Glowing ball: worth 2 points
Balloon: floats and drifts
Potato: heavy, drops fast
Crab: trips whoever it runs into`,
  box: {
    color: "#e0803e",
    art: "linear-gradient(90deg, #f4ead0 50%, #58bccb 50%)",
  },
};
