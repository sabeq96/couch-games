export const SETTINGS = ["meadow", "desert", "snow", "city"] as const;
export type Setting = (typeof SETTINGS)[number];
export type TimeOfDay = "day" | "night";
/** Wet is rain, or snowfall in the snow setting. */
export type Weather = "clear" | "overcast" | "wet";

/** How one race looks; none of it changes the driving. */
export interface Conditions {
  setting: Setting;
  time: TimeOfDay;
  weather: Weather;
}

/** Picks a race's look at random; it never rains in the desert. */
export function pickConditions(random: () => number): Conditions {
  const pick = <T>(list: ReadonlyArray<T>): T => list[Math.floor(random() * list.length)];
  const setting = pick(SETTINGS);
  return {
    setting,
    time: pick(["day", "night"] as const),
    weather: pick(
      setting === "desert"
        ? (["clear", "overcast"] as const)
        : (["clear", "overcast", "wet"] as const),
    ),
  };
}
