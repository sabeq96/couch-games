// The weather and the time of day of a match in the house and its yard. Only ever drawn.

export const TIMES = ["day", "evening", "night"] as const;
export type Time = (typeof TIMES)[number];

export const WEATHERS = ["clear", "overcast", "rain", "snow"] as const;
export type Weather = (typeof WEATHERS)[number];

export interface Conditions {
  time: Time;
  weather: Weather;
}

/** A match's time and weather, each at random. */
export function pickConditions(random: () => number): Conditions {
  const pick = <T>(list: ReadonlyArray<T>): T => list[Math.floor(random() * list.length)];
  return { time: pick(TIMES), weather: pick(WEATHERS) };
}
