// What the library screen shows of the game.
import type { GameDefinition } from "../types.ts";

export const menu: Pick<GameDefinition, "manual" | "box"> = {
  manual: `Controls
Stick: sail
Drag A: aim, let go to fire
Tap A: fire at the nearest ship
Hold B: ram, while the bar lasts

The game
Hold treasure to fill your bar.
First full bar wins.
Cannons fire only from the sides.
Sunk ships come back in the middle.

Things
Chest: bigger pays more, slows more
Sinking: your chests fly off
Island: stops shots, bounces ships
Current: carries you along
Wave: sweeps in after a warning
Whale: throws ships in the air`,
  box: {
    color: "#4a7fb0",
    art: "radial-gradient(circle at 50% 100%, transparent 45%, #a5e6e4 46% 58%, transparent 59%)",
  },
};
