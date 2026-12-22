import { Color, Vector3 } from "three";
import type { Conditions, Setting, TimeOfDay } from "./conditions.ts";

/** Light, sky and air of one race. */
export interface Look {
  /** Toward the sun or the moon. */
  sunDir: Vector3;
  sun: { color: Color; intensity: number };
  /** Soft light from above and off the ground. */
  fill: { sky: Color; ground: Color; intensity: number };
  /** Sky at the horizon, also the colour of the haze, and overhead. */
  horizon: Color;
  zenith: Color;
  /** Haze and sky on the side of the sun. */
  glow: Color;
  /** m from the camera over which things fade into the haze. */
  fog: readonly [number, number];
}

interface Light {
  sun: readonly [color: string, intensity: number];
  sky: string;
  bounce: string;
  fill: number;
  horizon: string;
  zenith: string;
  glow: string;
}

const LIGHT: Record<Setting, Record<TimeOfDay, Light>> = {
  meadow: {
    day: {
      sun: ["#ffe2b0", 4.9],
      sky: "#a4ccff",
      bounce: "#5d7434",
      fill: 1.5,
      horizon: "#9fd6f7",
      zenith: "#1f6fd0",
      glow: "#ffe6b0",
    },
    night: {
      sun: ["#a8c2ff", 1.9],
      sky: "#5f7cc8",
      bounce: "#26382a",
      fill: 1.15,
      horizon: "#1d3a63",
      zenith: "#040a20",
      glow: "#5b7fbd",
    },
  },
  desert: {
    day: {
      sun: ["#ffd09a", 4.6],
      sky: "#c2c6ee",
      bounce: "#b58a5a",
      fill: 1.3,
      horizon: "#f5cfa4",
      zenith: "#3f78c4",
      glow: "#ffd083",
    },
    night: {
      sun: ["#b4b8ff", 1.9],
      sky: "#6d6cc0",
      bounce: "#4a3040",
      fill: 1.1,
      horizon: "#3c2c62",
      zenith: "#070720",
      glow: "#7a68b8",
    },
  },
  snow: {
    day: {
      sun: ["#ffdcb4", 3.7],
      sky: "#94b8ff",
      bounce: "#8ea6d6",
      fill: 1.25,
      horizon: "#bcd9f0",
      zenith: "#1d5cb8",
      glow: "#ffeccb",
    },
    night: {
      sun: ["#a6c4ff", 1.7],
      sky: "#5676c8",
      bounce: "#32466e",
      fill: 0.95,
      horizon: "#25477a",
      zenith: "#040b24",
      glow: "#6a93cf",
    },
  },
  city: {
    day: {
      sun: ["#ffc286", 4.4],
      sky: "#a6b6ee",
      bounce: "#8a7a70",
      fill: 1.4,
      horizon: "#ecc7b0",
      zenith: "#3f6fc4",
      glow: "#ffcb8c",
    },
    night: {
      sun: ["#b0b8ff", 1.6],
      sky: "#6a6cc0",
      bounce: "#3e2f4a",
      fill: 1.15,
      horizon: "#3a3566",
      zenith: "#060820",
      glow: "#7a5f9c",
    },
  },
};

/** How the weather dims the sun, greys the sky, and pulls in the haze. */
const WEATHER = {
  clear: { sun: 1, fill: 1, grey: 0, fog: 1 },
  overcast: { sun: 0.42, fill: 1.35, grey: 0.6, fog: 0.8 },
  wet: { sun: 0.3, fill: 1.6, grey: 0.75, fog: 0.62 },
};
const GREY = { day: "#93a2b2", night: "#1a2238" };
const FOG = { day: [110, 460], night: [80, 400] } as const;

export function lookOf({ setting, time, weather }: Conditions): Look {
  const light = LIGHT[setting][time];
  const mood = WEATHER[weather];
  const grey = new Color(GREY[time]);
  const dull = (color: string) => new Color(color).lerp(grey, mood.grey);
  return {
    // Low, so shadows are long; ahead and to the side of the start straight.
    sunDir: new Vector3(0.66, 0.52, 0.55).normalize(),
    sun: { color: new Color(light.sun[0]), intensity: light.sun[1] * mood.sun },
    fill: {
      sky: dull(light.sky).lerp(new Color(light.sky), 0.5),
      ground: new Color(light.bounce),
      intensity: light.fill * mood.fill,
    },
    horizon: dull(light.horizon),
    zenith: dull(light.zenith),
    glow: dull(light.glow),
    fog: [FOG[time][0] * mood.fog, FOG[time][1] * mood.fog],
  };
}
