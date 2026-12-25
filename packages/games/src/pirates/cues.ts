import type { PirateEvent } from "./match.ts";

/** The effect of `sound.ts` that goes with an event, if any. */
export function cueOf(e: PirateEvent): string | null {
  switch (e.type) {
    case "fire":
      return "cork";
    case "hit":
    case "bounce":
      return "ram";
    case "splash":
    case "sink":
    case "duck":
      return e.type;
    case "take":
      return "chest";
    default:
      return null;
  }
}
