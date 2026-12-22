// The time and weather controls of a game's preview.
import type { PreviewChoice, Picked } from "../preview.ts";
import { TIMES, WEATHERS } from "./conditions.ts";
import type { Conditions, Time, Weather } from "./conditions.ts";

const TIME_NAMES: Record<Time, string> = { day: "Day", evening: "Evening", night: "Night" };
const WEATHER_NAMES: Record<Weather, string> = {
  clear: "Clear",
  overcast: "Overcast",
  rain: "Rain",
  snow: "Snow",
};

export const CONDITION_CHOICES: Array<PreviewChoice> = [
  {
    id: "time",
    name: "Time",
    options: TIMES.map((value) => ({ value, name: TIME_NAMES[value] })),
  },
  {
    id: "weather",
    name: "Weather",
    options: WEATHERS.map((value) => ({ value, name: WEATHER_NAMES[value] })),
  },
];

export const conditionsOf = ({ time, weather }: Picked): Conditions => ({
  time: TIMES.find((t) => t === time) ?? TIMES[0],
  weather: WEATHERS.find((w) => w === weather) ?? WEATHERS[0],
});
