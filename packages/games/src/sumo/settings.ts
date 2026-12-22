import type { Setting } from "./conditions.ts";

type Vec3 = readonly [number, number, number];

/** Colours and light of a setting. Everything but the clay stays darker than the clay. */
export interface Look {
  /** Direction toward the sun or moon. It stands behind the platform, so shapes get a bright edge. */
  key: { from: Vec3; color: string; intensity: number };
  /** Soft light from above and from below. */
  fill: { sky: string; ground: string; intensity: number };
  /** `near` also is the fog, so everything far away melts into the horizon. */
  sky: { top: string; near: string; stars: number };
  /** `lit` = tops facing the light, `shade` = the rest, `deep` = the gaps between clouds. */
  cloud: { lit: string; shade: string; deep: string };
  clay: string;
  rope: string;
  rock: string;
  /** How much snow lies along the ropes, 0…1. */
  frost: number;
  /** Small things in the air; speeds in m/s, size in metres. */
  air: {
    count: number;
    color: string;
    size: number;
    fall: number;
    drift: number;
    kind: "petal" | "firefly" | "flake";
  };
  /** Cheap lights without shadows, at the lanterns. */
  lamps: { color: string; intensity: number; at: ReadonlyArray<Vec3> };
}

export const LOOKS: Record<Setting, Look> = {
  sunset: {
    key: { from: [-0.66, 0.62, -0.5], color: "#ffc48a", intensity: 3.3 },
    fill: { sky: "#b99ae0", ground: "#a0485a", intensity: 1.15 },
    sky: { top: "#43346f", near: "#f0906a", stars: 0 },
    cloud: { lit: "#d9705f", shade: "#5c3069", deep: "#241648" },
    clay: "#f0d8b2",
    rope: "#d9a94f",
    rock: "#6b4550",
    frost: 0,
    air: { count: 90, color: "#ff9db4", size: 0.3, fall: 0.7, drift: 1.1, kind: "petal" },
    lamps: { color: "#ff9a3c", intensity: 0, at: [] },
  },
  lanterns: {
    key: { from: [-0.4, 0.8, -0.5], color: "#b4c4ff", intensity: 1.7 },
    fill: { sky: "#6f7cb0", ground: "#3a2a3c", intensity: 0.9 },
    sky: { top: "#060a1c", near: "#24305f", stars: 1 },
    cloud: { lit: "#34488c", shade: "#141c48", deep: "#070a22" },
    clay: "#efd6ac",
    rope: "#c9a45c",
    rock: "#39375a",
    frost: 0,
    air: { count: 70, color: "#d8ff6a", size: 0.34, fall: 0, drift: 0.5, kind: "firefly" },
    lamps: {
      color: "#ffa850",
      intensity: 270,
      at: [
        [-15, 9, -1],
        [15, 9, -1],
        [0, 9, -15],
      ],
    },
  },
  snow: {
    key: { from: [0.55, 0.75, -0.42], color: "#fff0d8", intensity: 3 },
    fill: { sky: "#a9ccff", ground: "#6f8fc0", intensity: 1.05 },
    sky: { top: "#2a68b4", near: "#a9cdea", stars: 0 },
    cloud: { lit: "#7fb0dc", shade: "#33659e", deep: "#143a6c" },
    clay: "#ecc494",
    rope: "#cfa65a",
    rock: "#56657f",
    frost: 1,
    air: { count: 420, color: "#ffffff", size: 0.1, fall: 1.8, drift: 0.9, kind: "flake" },
    lamps: { color: "#ff9a3c", intensity: 0, at: [] },
  },
};

/** The glow of breaking ground: the same in every setting, so the warning is learned once. */
export const EMBER = "#ff4a12";

/** Mean height of the cloud tops. */
export const CLOUD_LEVEL = -8;
