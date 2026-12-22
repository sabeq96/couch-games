import type { LayoutId } from "./sea.ts";

/** The colours and light of a setting. */
export interface Look {
  water: { deep: string; shallow: string; foam: string };
  /** The rim round the sea: m wide and high, and how rough. */
  rim: { color: string; width: number; height: number; roughness: number };
  /** The tiles of the bathroom floor. */
  around: string;
  sun: { color: string; strength: number; from: [number, number, number] };
  sky: { above: string; below: string; strength: number };
}

export const LOOKS: Record<LayoutId, Look> = {
  bath: {
    water: { deep: "#58bccb", shallow: "#a5e6e4", foam: "#ffffff" },
    rim: { color: "#fdfaf2", width: 2.6, height: 0.7, roughness: 0.2 },
    around: "#8fb9b4",
    sun: { color: "#fff0d8", strength: 2.6, from: [-16, 34, 14] },
    sky: { above: "#ffffff", below: "#9fd0d0", strength: 1.5 },
  },
  tropic: {
    water: { deep: "#158fb4", shallow: "#4fd6c4", foam: "#ffffff" },
    rim: { color: "#fff1d6", width: 2.6, height: 0.7, roughness: 0.2 },
    around: "#e2a274",
    sun: { color: "#ffe9bd", strength: 3.2, from: [14, 32, 10] },
    sky: { above: "#d6f1ff", below: "#7fb79a", strength: 1.5 },
  },
  arctic: {
    water: { deep: "#2a6a92", shallow: "#6fbcd2", foam: "#f4fbff" },
    rim: { color: "#eef7fc", width: 2.6, height: 0.7, roughness: 0.3 },
    around: "#8fb2d0",
    sun: { color: "#ffd9b8", strength: 2.7, from: [-20, 22, 8] },
    sky: { above: "#dbeaff", below: "#8fb4d6", strength: 1.6 },
  },
};
