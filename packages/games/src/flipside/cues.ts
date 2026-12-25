import type { FlipsideEvent } from "./match.ts";

/** The effect of `sound.ts` that goes with an event, if any. */
export function cueOf(e: FlipsideEvent): string | null {
  switch (e.type) {
    case "flip":
    case "capture":
    case "hit":
    case "robbed":
    case "wall":
    case "dragon":
      return e.type;
    case "join":
      return "hire";
    case "shot":
      return "arrow";
    case "deliver":
      return "gems";
    default:
      return null;
  }
}
