// What the library screen shows of the game.
import type { GameDefinition } from "../types.ts";

export const menu: Pick<GameDefinition, "manual" | "box"> = {
  manual: `Controls
Stick: walk and aim
Tap A: slap
Hold A: charge, let go to roll
Charge too long: you are stunned

The game
Knock the others off the pizza.
Most knockouts in 4 minutes wins.
Hits fill your belt. Full: stunned.
A fresh charge blocks a front roll.
Roll into a stunned one to throw.

Things
Mushroom: bounces you away
Pot lid: roll in to tip the pizza
Anchovy tin: fires a stunning fish
The cat: takes a slice at 3:00`,
  box: {
    color: "#4f8a42",
    art: "linear-gradient(45deg, transparent 46%, #d9a520 46% 54%, transparent 54%), linear-gradient(-45deg, #f2c230 46%, #d9a520 46% 54%, #f2c230 54%)",
  },
};
