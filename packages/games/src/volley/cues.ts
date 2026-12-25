import type { VolleyEvent } from "./match.ts";

/** The effect of `sound.ts` that goes with an event, if any. */
export function cueOf(e: VolleyEvent): string | null {
  switch (e.type) {
    case "serve":
    case "bump":
    case "spike":
    case "block":
    case "super":
    case "sand":
    case "point":
      return e.type;
    default:
      return null;
  }
}
