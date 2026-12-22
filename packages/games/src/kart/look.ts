import { Color, Vector3 } from "three";
import type { Conditions, Setting, TimeOfDay } from "./conditions.ts";

/** Light, sky and air of one race. */
export interface Look {
  /** Toward the sun or the moon. */
  sunDir: Vector3;
  sun: { color: string; strength: number };
  /** Soft light from above and off the ground. */
  sky: { above: string; below: string; strength: number };
  /** Sky at the horizon, also the colour of the haze, and overhead. */
  horizon: Color;
  zenith: Color;
  /** Haze and sky on the side of the sun. */
  glow: Color;
  /** m from the camera over which things fade into the haze. */
  fog: readonly [number, number];
}

/** What makes a setting that setting; the rest is the shared light (`../look.ts`). */
interface Light {
  sun: readonly [color: string, strength: number];
  /** The fill from above and off the ground. */
  sky: readonly [above: string, below: string, strength: number];
  horizon: string;
  zenith: string;
  glow: string;
}

const LIGHT: Record<Setting, Record<TimeOfDay, Light>> = {
  meadow: {
    day: {
      sun: ["#fff0d8", 2.8],
      sky: ["#ffffff", "#a9cf8e", 1.5],
      horizon: "#c4ecec",
      zenith: "#4fa8c8",
      glow: "#fff0c4",
    },
    night: {
      sun: ["#bccbff", 1.8],
      sky: ["#a9bcf4", "#5a7a80", 1.5],
      horizon: "#5c7cb8",
      zenith: "#263a74",
      glow: "#96aee0",
    },
  },
  desert: {
    day: {
      sun: ["#ffe9bd", 2.9],
      sky: ["#fff6ea", "#e2a274", 1.4],
      horizon: "#ffe3bc",
      zenith: "#68aecb",
      glow: "#ffdc9a",
    },
    night: {
      sun: ["#c8c6ff", 1.8],
      sky: ["#b4b0ee", "#8a5c6c", 1.45],
      horizon: "#85699f",
      zenith: "#35306a",
      glow: "#b89ac8",
    },
  },
  snow: {
    day: {
      sun: ["#ffe6cc", 2.3],
      sky: ["#e6f1ff", "#8fb4d6", 1.3],
      horizon: "#d6edf4",
      zenith: "#5698c6",
      glow: "#fff0d0",
    },
    night: {
      sun: ["#b8ccff", 1.4],
      sky: ["#a0b8f0", "#56709c", 1.25],
      horizon: "#5678b4",
      zenith: "#203670",
      glow: "#9ab8e4",
    },
  },
  city: {
    day: {
      sun: ["#ffdfb6", 2.8],
      sky: ["#fff4ee", "#b8a4a0", 1.5],
      horizon: "#ffdcc8",
      zenith: "#6aa0c8",
      glow: "#ffd49a",
    },
    night: {
      sun: ["#c4c6ff", 1.7],
      sky: ["#b0aef0", "#70607c", 1.5],
      horizon: "#776ca6",
      zenith: "#302f68",
      glow: "#b898bc",
    },
  },
};

/** How the weather dims the sun, softens the sky, and pulls in the haze. */
const WEATHER = {
  clear: { sun: 1, fill: 1, grey: 0, fog: 1 },
  overcast: { sun: 0.65, fill: 1.15, grey: 0.55, fog: 0.85 },
  wet: { sun: 0.5, fill: 1.2, grey: 0.7, fog: 0.7 },
};
const GREY = { day: "#a8c2cc", night: "#44578a" };
/** The haze is light: it starts far out. */
const FOG = { day: [210, 460], night: [180, 400] } as const;

export function lookOf({ setting, time, weather }: Conditions): Look {
  const light = LIGHT[setting][time];
  const mood = WEATHER[weather];
  const grey = new Color(GREY[time]);
  const dull = (color: string) => new Color(color).lerp(grey, mood.grey);
  const [above, below, strength] = light.sky;
  return {
    // Well up, so shadows are short; ahead and to the side of the start straight.
    sunDir: new Vector3(0.5, 0.75, 0.43).normalize(),
    sun: { color: light.sun[0], strength: light.sun[1] * mood.sun },
    sky: {
      above: `#${dull(above).lerp(new Color(above), 0.5).getHexString()}`,
      below,
      strength: strength * mood.fill,
    },
    horizon: dull(light.horizon),
    zenith: dull(light.zenith),
    glow: dull(light.glow),
    fog: [FOG[time][0] * mood.fog, FOG[time][1] * mood.fog],
  };
}
