import { Color } from "three";
import type { Conditions, Time, Weather } from "./conditions.ts";

type Vec3 = readonly [number, number, number];

/** How the yard is lit in some conditions. */
export interface Light {
  sun: { color: string; strength: number; from: Vec3 };
  sky: { above: string; below: string; strength: number };
  /** Behind everything, seen only when looking up from a free camera. */
  background: string;
  /** How bright the garden lanterns are; 0 by day. */
  lamps: number;
  lawn: string;
}

const TIME: Record<Time, Omit<Light, "lawn">> = {
  day: {
    sun: { color: "#fff0d8", strength: 2.8, from: [-0.4, 0.86, -0.3] },
    sky: { above: "#ffffff", below: "#c8d8a8", strength: 1.5 },
    background: "#a5e6e4",
    lamps: 0,
  },
  evening: {
    sun: { color: "#ffb052", strength: 3.3, from: [-0.8, 0.5, -0.35] },
    sky: { above: "#ffd6c4", below: "#d99a78", strength: 1.55 },
    background: "#ffd29a",
    lamps: 120,
  },
  // A nightlight, not darkness: the same colours, bluer, with warm lamps.
  night: {
    sun: { color: "#e0e4ff", strength: 2.3, from: [-0.4, 0.8, -0.5] },
    sky: { above: "#bcc6f8", below: "#b08c9c", strength: 1.6 },
    background: "#35458f",
    lamps: 700,
  },
};

/** What the weather does to it: less sun, more even sky, and the lawn's colour. */
const WEATHER: Record<Weather, { sun: number; sky: number; veil: number; lawn: string }> = {
  clear: { sun: 1, sky: 0, veil: 0, lawn: "#80ad4a" },
  overcast: { sun: 0.5, sky: 0.35, veil: 0.5, lawn: "#76a048" },
  rain: { sun: 0.4, sky: 0.3, veil: 0.6, lawn: "#5f8f45" },
  snow: { sun: 0.65, sky: 0.2, veil: 0.4, lawn: "#e4eef6" },
};

const veiled = (color: string, share: number): string =>
  `#${new Color(color).lerp(new Color("#c8d6e0"), share).getHexString()}`;

export function lightOf({ time, weather }: Conditions): Light {
  const base = TIME[time];
  const w = WEATHER[weather];
  // Night is dim already, so the weather takes less of it: never darkness.
  const share = time === "night" ? 1 - (1 - w.sun) / 3 : w.sun;
  return {
    ...base,
    sun: { ...base.sun, strength: base.sun.strength * share },
    sky: { ...base.sky, strength: base.sky.strength + w.sky },
    // Night keeps its own blue.
    background: time === "night" ? base.background : veiled(base.background, w.veil),
    lawn: w.lawn,
  };
}
