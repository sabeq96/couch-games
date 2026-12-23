import { TIMES } from "../home/conditions.ts";
import type { Time } from "../home/conditions.ts";

/** The time of day of a match in the bath, and whether the room is steamy. Only ever drawn. */
export interface Bathroom {
  time: Time;
  steam: boolean;
}

export function pickBathroom(random: () => number): Bathroom {
  return { time: TIMES[Math.floor(random() * TIMES.length)], steam: random() < 0.5 };
}

/** The colours of the bathroom. Its light is the home's, by the time of day. */
export const LOOK = {
  water: { deep: "#58bccb", shallow: "#a5e6e4", foam: "#ffffff" },
  /** The rim round the sea: m wide and high, and how rough. */
  rim: { color: "#fdfaf2", width: 2.6, height: 0.7, roughness: 0.2 },
  /** The tiles of the bathroom floor. */
  around: "#8fb9b4",
};
