import { Vector3 } from "three";
import { describe, expect, it } from "vite-plus/test";
import { CARDS, VolleyCamera } from "./camera.ts";
import { COURT } from "./court.ts";
import { PLAYER } from "./player.ts";

const SCREENS = [
  ["16:9", 1920, 1080],
  ["4:3", 1024, 768],
] as const;
const CORNERS = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const HIGH = 6; // m: a match of bots sends no ball higher

describe("VolleyCamera", () => {
  it.each(SCREENS)("shows the court, the run round it and a high ball at %s", (_name, w, h) => {
    const view = new VolleyCamera();
    view.resize(w, h);
    view.camera.updateMatrixWorld();
    const points = CORNERS.flatMap(([sx, sz]) => {
      const x = sx * (COURT.halfLength + COURT.chase);
      const z = sz * (COURT.halfWidth + COURT.chase);
      return [
        new Vector3(x, 0, z),
        new Vector3(x, PLAYER.height, z),
        new Vector3(sx * COURT.halfLength, HIGH, sz * COURT.halfWidth),
      ];
    });
    for (const point of points) {
      const p = point.project(view.camera);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(-1);
      expect(p.y).toBeLessThanOrEqual(1 - 2 * CARDS + 1e-6); // under the cards
    }
  });

  it("has x to the right and z toward itself", () => {
    const view = new VolleyCamera();
    view.resize(1280, 720);
    view.camera.updateMatrixWorld();
    const at = (x: number, z: number) => new Vector3(x, 0, z).project(view.camera);
    expect(at(5, 0).x).toBeGreaterThan(at(-5, 0).x);
    expect(at(0, 3).y).toBeLessThan(at(0, -3).y);
  });

  it("moves in on a spot without turning, keeps it in the picture, and comes back", () => {
    const view = new VolleyCamera();
    view.resize(1280, 720);
    const home = view.camera.position.clone();
    const turn = view.camera.rotation.x;
    const spot = { x: -7, z: 3 };
    view.push(spot, 2);
    view.camera.updateMatrixWorld();
    const seen = new Vector3(spot.x, 0, spot.z).project(view.camera);
    expect(Math.abs(seen.x)).toBeLessThan(0.3);
    expect(Math.abs(seen.y)).toBeLessThan(0.3);
    expect(view.camera.position.y).toBeLessThan(home.y * 0.8);
    expect(view.camera.rotation.x).toBe(turn);
    view.push(null, 2);
    expect(view.camera.position.distanceTo(home)).toBeCloseTo(0);
  });

  it("survives a container without a size", () => {
    const view = new VolleyCamera();
    view.resize(0, 0);
    expect(Number.isFinite(view.camera.position.length())).toBe(true);
  });
});
