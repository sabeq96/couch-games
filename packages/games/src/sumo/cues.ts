import type { SumoEvent } from "./match.ts";

/** The effect of `sound.ts` that goes with an event, if any. */
export function cueOf(e: SumoEvent): string | null {
  switch (e.type) {
    case "launch":
    case "throw":
      return "roll";
    case "slap":
    case "hit":
    case "splat":
    case "lid":
      return e.type;
    case "mushroom":
      return "boing";
    case "out":
      return "fall";
    default:
      return null;
  }
}
