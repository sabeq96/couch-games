import type { Race, RaceEvent } from "./race.ts";
import { RACE } from "./config.ts";

/** m from a player within which a bump is heard. */
const EARSHOT = 12;

/** The effect of `sound.ts` that goes with an event, for what happens to players and not to bots. */
export function cueOf(e: RaceEvent, race: Race): string | null {
  if ("kartId" in e && !race.players.some((k) => k.id === e.kartId)) {
    return null;
  }
  switch (e.type) {
    case "bump":
      return race.players.some(({ pos }) => Math.hypot(pos.x - e.x, pos.y - e.y) < EARSHOT)
        ? "bump"
        : null;
    case "pickup":
      return "pickup";
    case "hit":
      return e.blocked ? "bump" : "spin";
    case "cat":
      return e.phase === "warn" ? "meow" : null;
    case "fall":
      return "splash";
    case "lap":
      return e.lap === RACE.laps - 1 ? "lap" : null;
    default:
      return null;
  }
}
