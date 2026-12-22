import type { Setting } from "./conditions.ts";

type Vec3 = readonly [number, number, number];

/** Colours and light of a setting. The clay stays the lightest and calmest thing to play on. */
export interface Look {
  /** Direction toward the sun or moon. It stands behind the platform, so shapes get a bright edge. */
  key: { from: Vec3; color: string; intensity: number };
  /** Soft light from above and from below. */
  fill: { sky: string; ground: string; intensity: number };
  /** The cloud sea melts into `near` at the horizon. */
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
    key: { from: [-0.66, 0.62, -0.5], color: "#ffd9a8", intensity: 2.8 },
    fill: { sky: "#fff0f4", ground: "#e0a89a", intensity: 1.5 },
    sky: { top: "#7fa8e0", near: "#ffd29a", stars: 0 },
    cloud: { lit: "#ffc2a0", shade: "#ee8c92", deep: "#c46f98" },
    clay: "#f6e2bc",
    rope: "#e8ab3c",
    rock: "#c4806c",
    frost: 0,
    air: { count: 60, color: "#ffc4cc", size: 0.36, fall: 0.6, drift: 0.9, kind: "petal" },
    lamps: { color: "#ffb05a", intensity: 0, at: [] },
  },
  // A nightlight, not darkness: the same colours, bluer, with warm lamps.
  lanterns: {
    key: { from: [-0.4, 0.8, -0.5], color: "#d8e0ff", intensity: 2 },
    fill: { sky: "#bcc8ff", ground: "#a890b8", intensity: 1.4 },
    sky: { top: "#35458f", near: "#8f86d8", stars: 1 },
    cloud: { lit: "#8c98e8", shade: "#5a62bc", deep: "#444a98" },
    clay: "#f6e2bc",
    rope: "#e8ab3c",
    rock: "#8a80bc",
    frost: 0,
    air: { count: 50, color: "#ffe27a", size: 0.42, fall: 0, drift: 0.4, kind: "firefly" },
    lamps: {
      color: "#ffb864",
      intensity: 240,
      at: [
        [-15, 9, -1],
        [15, 9, -1],
        [0, 9, -15],
      ],
    },
  },
  snow: {
    key: { from: [0.55, 0.75, -0.42], color: "#fff0d8", intensity: 2.6 },
    fill: { sky: "#eaf6ff", ground: "#9fc4e8", intensity: 1.5 },
    sky: { top: "#58aee8", near: "#c8ecff", stars: 0 },
    cloud: { lit: "#d6f0ff", shade: "#8cccf0", deep: "#62a8de" },
    clay: "#f2d6a6",
    rope: "#e0a038",
    rock: "#8a9ccc",
    frost: 1,
    air: { count: 260, color: "#fdfaf2", size: 0.17, fall: 1.2, drift: 0.7, kind: "flake" },
    lamps: { color: "#ffb05a", intensity: 0, at: [] },
  },
};

/** The glow of breaking ground: the same in every setting, so the warning is learned once. */
export const EMBER = "#ff6a14";

/** Mean height of the cloud tops. */
export const CLOUD_LEVEL = -8;
