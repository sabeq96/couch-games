// What the library screen shows of the game.
import type { GameDefinition } from "../types.ts";

export const menu: Pick<GameDefinition, "manual" | "box"> = {
  manual: `Controls
Stick: walk
Push a dark hex: turn it over
Drag A: send units
Tap A: call them back
B: tavern, tunnel, boat, join
X: leave or pick up a guard

The game
Win one of three ways:
Bring 5 gems to the bank
Break in and hold a rival's castle
From minute 10, hold the dragon's
gold, alone, for 20 seconds
Five units at most. Kings are safe.

Things
Spear beats horse beats bow
Bow beats spear
Woods: spear. Hills: bow
Roads: horse. Desert: slow
Gold hires, gems win
Camp: faster caravan
Barracks: heal. Elves: siege`,
  box: {
    color: "#4f8a42",
    art: "conic-gradient(from 30deg at 50% 50%, #80ad4a 0 60deg, #f4ead0 60deg 120deg, #80ad4a 120deg 180deg, #58bccb 180deg 240deg, #80ad4a 240deg 300deg, #d9a520 300deg)",
  },
};
