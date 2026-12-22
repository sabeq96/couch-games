import { readFileSync } from "node:fs";
import { Matrix4, Scene, Vector3 } from "three";
import type { InstancedMesh, Object3D } from "three";
import { describe, expect, it } from "vite-plus/test";
import { drawnAt, newDrawn } from "./drawn.ts";
import { SumoMatch } from "./match.ts";
import { PACE } from "./pace.ts";
import { SUMO } from "./sumo.ts";
import { createWrestlers } from "./wrestlers.ts";
import { RADIUS } from "./floor.ts";
import { MODELS } from "./models.ts";

await MODELS.load(async (url) => new Uint8Array(readFileSync(url)).buffer);

/** A fight on a platform with an empty middle; the first wrestler rolls at full speed through it. */
function rolling() {
  const scene = new Scene();
  const match = new SumoMatch(["a", "b"], () => 0.5);
  match.layout = "gate";
  const wrestlers = createWrestlers(scene, match, { a: "#ff0000", b: "#0000ff" });
  match.update(SUMO.countdown);
  const [w, other] = match.wrestlers;
  w.pos = { x: -9, y: 0 };
  w.heading = 0;
  other.pos = { x: 0, y: 9 };
  match.input("a", { button: "a", down: true });
  w.power = 1;
  match.input("a", { button: "a", down: false });
  match.update(SUMO.step);
  wrestlers.update(match.takeEvents(), SUMO.step);
  return { scene, match, wrestlers, w };
}

const isInstanced = (o: Object3D): o is InstancedMesh => "isInstancedMesh" in o;

/** Where the floor ring of the first wrestler is drawn. */
function ring(scene: Scene): Vector3 {
  const found: Array<InstancedMesh> = [];
  scene.traverse((o) => {
    if (isInstanced(o)) {
      found.push(o);
    }
  });
  const matrix = new Matrix4();
  found[0].getMatrixAt(0, matrix);
  return new Vector3().setFromMatrixPosition(matrix);
}

describe("drawn motion", () => {
  it.each([
    [60, 1],
    [120, 1],
    [60, PACE.slow],
    [120, PACE.slow],
  ])("is even at %s Hz and pace %s with uneven frame times", (hz, pace) => {
    const { scene, match, wrestlers } = rolling();
    // Until he is a ball his head still moves about on him.
    for (let i = 0; i < 24; i++) {
      match.update(1 / 60);
      wrestlers.update(match.takeEvents(), 1 / 60);
    }
    const drawn = () => [ring(scene).x, wrestlers.head("a").x];
    let xs = drawn();
    let speeds: Array<number> = [];
    for (let i = 0; i < hz / 2; i++) {
      const dt = pace * (1 / hz + 0.0001 * Math.sin(i * 2.4));
      match.update(dt);
      wrestlers.update(match.takeEvents(), dt);
      const next = drawn();
      const now = next.map((x, k) => (x - xs[k]) / dt);
      xs = next;
      // The first frames may still catch up with how the roll was set up.
      if (i > 4) {
        // Only the drag of the roll may change it, and that a step late.
        now.forEach((v, k) => {
          expect(Math.abs(v - speeds[k])).toBeLessThan(SUMO.roll.drag * (dt + 2 * SUMO.step));
        });
      }
      speeds = now;
    }
  });

  it("is never more than a step behind", () => {
    const { match, w } = rolling();
    const at = newDrawn();
    for (let i = 0; i < 60; i++) {
      match.update(0.003);
      const late = w.pos.x - drawnAt(match, w, at).x;
      expect(late).toBeGreaterThanOrEqual(0);
      expect(late).toBeLessThanOrEqual(SUMO.launch.max * SUMO.step + 1e-9);
    }
  });

  it("jumps to where a fallen one comes back at once", () => {
    const { match, w } = rolling();
    const at = newDrawn();
    const other = match.wrestlers[1];
    other.pos = { x: 0, y: 20 };
    for (let i = 0; i < 2000 && !(other.mode === "walk" && other.height === 0 && i > 10); i++) {
      match.update(0.003);
    }
    expect(Math.hypot(other.pos.x, other.pos.y)).toBeLessThan(RADIUS);
    drawnAt(match, other, at);
    expect(Math.hypot(at.x - other.pos.x, at.y - other.pos.y)).toBeLessThan(0.1);
    expect(at.height).toBe(0);
    expect(w.id).not.toBe(other.id);
  });

  it("turns the short way round", () => {
    const { match, w } = rolling();
    match.update(SUMO.step / 2);
    w.before.heading = 3.1;
    w.heading = -3.1;
    expect(Math.cos(drawnAt(match, w, newDrawn()).heading)).toBeLessThan(-0.99);
  });

  it("moves the mushrooms of the carousel evenly, and holds them when the fight is over", () => {
    const { match } = rolling();
    let last = match.drawnTime;
    for (let i = 0; i < 60; i++) {
      const dt = 1 / 60 + 0.0001 * Math.sin(i * 2.4);
      match.update(dt);
      expect(match.drawnTime - last).toBeCloseTo(dt, 6);
      last = match.drawnTime;
    }
    match.phase = "final";
    match.phaseTime = 0;
    match.update(SUMO.step);
    const held = match.drawnTime;
    for (let i = 0; i < 20; i++) {
      match.update(0.003);
      expect(match.drawnTime).toBe(held);
    }
  });
});
