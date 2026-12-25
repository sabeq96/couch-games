import { describe, expect, it } from "vite-plus/test";
import { LABELS, placeLabels } from "./labels.ts";
import type { KartPose } from "./pose.ts";
import { Race } from "./race.ts";
import { offset } from "./track.ts";
import { ChaseCamera } from "./views.ts";

/** Kart "me" at 200 m along a straight, the others that far ahead of it and `aside` m to the right. */
function labels(distances: Array<number>, aside: Array<number> = []) {
  const others = distances.map((_, i) => `k${i}`);
  const race = new Race(["me", ...others]);
  race.karts.forEach((k, i) => {
    const along = 200 + (i === 0 ? 0 : distances[i - 1]);
    Object.assign(k, { ...offset(along, aside[i - 1] ?? 0), along });
  });
  const chase = new ChaseCamera();
  chase.follow(race.karts[0], 0);
  chase.camera.aspect = 1;
  chase.camera.updateProjectionMatrix();
  const poses: Array<KartPose> = race.karts.map(() => ({ lift: 0, pitch: 0, ahead: 0 }));
  return placeLabels(chase.camera, "me", race, poses);
}

describe("placeLabels", () => {
  it("shows the place above a kart ahead, in the middle of the view", () => {
    const [label] = labels([15]);
    expect(label.kartId).toBe("k0");
    expect(label.place).toBe(1);
    expect(label.x).toBeCloseTo(0.5, 1);
    expect(label.y).toBeGreaterThan(0);
    expect(label.y).toBeLessThan(0.6);
  });

  it("skips my own kart, karts behind the camera and karts far away", () => {
    expect(labels([-20, LABELS.range + 5])).toEqual([]);
  });

  it("skips a kart that is not drawn because it would fill the view", () => {
    expect(labels([-3])).toEqual([]);
  });

  it("labels only the nearest karts", () => {
    const shown = labels([40, 10, 30, 20, 35], [0, -5, 0, 5, -6]);
    expect(shown).toHaveLength(LABELS.count);
    // Places count from the front: 40, 35, 30, 20, 10 m ahead.
    expect(shown.map((l) => l.place)).toEqual([5, 4, 3]);
  });

  it("leaves out a label that would cover a nearer kart's", () => {
    expect(labels([20, 22]).map((l) => l.kartId)).toEqual(["k0"]);
  });
});
