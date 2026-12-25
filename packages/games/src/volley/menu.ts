// What the library screen shows of the game.
import type { GameDefinition } from "../types.ts";

export const menu: Pick<GameDefinition, "manual" | "box"> = {
  manual: `Controls
Stick: walk and aim
A under your ball: jump and spike
B: jump, then A: aim it better
A at a ball out of reach: dive
After a dive save: no jumping
till the ball is over the net
A also serves

The game
Two against two, first to 10.
Right under it: a perfect pass.
Three touches, then over the net.
Nobody touches it twice in a row.
Hit at the top: a power spike,
on the third touch a perfect one.
Jump at the net to block.

Things
Ring: where the ball lands,
in the colour of whose ball it is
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
