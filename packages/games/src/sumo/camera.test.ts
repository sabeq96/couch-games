import { readFileSync } from "node:fs";
import { Quaternion, Scene, Vector3 } from "three";
import type { Object3D, SkinnedMesh } from "three";
import { describe, expect, it } from "vite-plus/test";
import { RINGS } from "./arena.ts";
import { ArenaCamera, FRAME } from "./camera.ts";
import { SumoMatch } from "./match.ts";
import { paceOf } from "./pace.ts";
import { SUMO } from "./sumo.ts";
import { createWrestlers } from "./wrestlers.ts";
import { MODELS } from "./models.ts";

await MODELS.load(async (url) => new Uint8Array(readFileSync(url)).buffer);

const SCREENS = [
  ["16:9", 1920, 1080],
  ["4:3", 1024, 768],
  ["21:9", 2520, 1080],
] as const;
/** The highest point of a walking giant as he is drawn, topknot included. */
function giantTop(): number {
  const scene = new Scene();
  const match = new SumoMatch(["a"], () => 0.5);
  const wrestlers = createWrestlers(scene, match, {});
  const [w] = match.wrestlers;
  w.giant = SUMO.giant.time;
  const bodies: Array<SkinnedMesh> = [];
  scene.traverse((o) => {
    if (isBody(o)) {
      bodies.push(o);
    }
  });
  const at = new Vector3();
  let top = 0;
  for (let frame = 0; frame < 150; frame++) {
    w.vel.x = SUMO.walk.speed;
    w.pos.x += w.vel.x / 60;
    wrestlers.update([], 1 / 60);
    // Fully grown by now.
    if (frame > 90 && frame % 5 === 0) {
      const [body] = bodies;
      for (let i = 0; i < body.geometry.getAttribute("position").count; i++) {
        top = Math.max(top, body.getVertexPosition(i, at).y);
      }
    }
  }
  wrestlers.dispose();
  return top;
}
const isBody = (o: Object3D): o is SkinnedMesh => "isSkinnedMesh" in o;
const TALL = giantTop();

/** In a fight: only then does the camera go closer. */
const newMatch = () =>
  Object.assign(new SumoMatch(["a", "b", "c", "d"], () => 0.5), { phase: "fight" as const });

/** A camera that has watched `match` until it stopped moving. */
function settled(match: SumoMatch, width: number, height: number): ArenaCamera {
  const view = new ArenaCamera();
  view.resize(width, height);
  for (let i = 0; i < 900; i++) {
    view.update(match, 1 / 60);
  }
  view.camera.updateMatrixWorld();
  return view;
}

const crowd = (match: SumoMatch, x: number, y: number) => {
  for (const w of match.wrestlers) {
    w.pos = { x, y };
  }
};

describe("ArenaCamera", () => {
  describe.each(SCREENS)("at %s", (_name, width, height) => {
    it.each([...RINGS, 2])("shows all of a platform of %s m below the HUD", (radius) => {
      const match = newMatch();
      match.radius = radius;
      // Everyone at one side pulls the camera as far over as it goes.
      for (const side of [0, 1, 2, 3]) {
        const a = (side * Math.PI) / 2;
        crowd(match, Math.cos(a) * radius, Math.sin(a) * radius);
        const { camera } = settled(match, width, height);
        for (let i = 0; i < 48; i++) {
          const b = (i / 48) * 2 * Math.PI;
          for (const y of [0, TALL]) {
            const p = new Vector3(Math.cos(b) * radius, y, Math.sin(b) * radius).project(camera);
            expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
            expect(p.y).toBeGreaterThanOrEqual(-1);
            expect(p.y).toBeLessThanOrEqual(FRAME.top + 1e-6);
          }
        }
      }
    });
  });

  it("looks down at about 50 degrees and never turns", () => {
    const match = newMatch();
    const view = new ArenaCamera();
    view.resize(1280, 720);
    const start = view.camera.quaternion.clone();
    const down = new Vector3(0, 0, -1).applyQuaternion(start);
    expect(down.x).toBeCloseTo(0);
    expect((Math.asin(-down.y) * 180) / Math.PI).toBeCloseTo(50, 0);
    const turned = new Quaternion();
    for (const radius of [12, 6, 1]) {
      match.radius = radius;
      crowd(match, radius, -radius);
      for (let i = 0; i < 60; i++) {
        view.update(match, 1 / 60);
        turned.copy(view.camera.quaternion);
        expect(turned.angleTo(start)).toBeLessThan(1e-6);
      }
    }
  });

  it("eases closer as the platform shrinks, without a jump", () => {
    const match = newMatch();
    const view = settled(match, 1280, 720);
    const far = view.camera.position.y;
    match.radius = RINGS[2];
    let last = far;
    for (let i = 0; i < 600; i++) {
      view.update(match, 1 / 60);
      const { y } = view.camera.position;
      expect(y).toBeLessThanOrEqual(last + 1e-9);
      expect(last - y).toBeLessThan(0.2);
      last = y;
    }
    expect(last).toBeLessThan(far * 0.75);
  });

  it.each([60, 30])("has the whole platform in view when a new round starts, at %s fps", (fps) => {
    const match = newMatch();
    const [first, ...others] = match.wrestlers;
    first.pos = { x: 0, y: 0 };
    others.forEach((w, i) => {
      w.pos = { x: 20, y: 5 * i };
    });
    match.radius = RINGS[3];
    const view = settled(match, 1920, 1080);
    let sinceLastOut = Infinity;
    for (let i = 0; i < 1000 && match.round === 1; i++) {
      match.update(paceOf(match, ["a"], sinceLastOut) / fps);
      sinceLastOut += 1 / fps;
      if (match.takeEvents().some((e) => e.type === "out" && e.last)) {
        sinceLastOut = 0;
      }
      view.update(match, 1 / fps);
    }
    expect(match.round).toBe(2);
    view.camera.updateMatrixWorld();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 2 * Math.PI;
      for (const y of [0, TALL]) {
        const p = new Vector3(Math.cos(a) * RINGS[0], y, Math.sin(a) * RINGS[0]);
        p.project(view.camera);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
        expect(p.y).toBeGreaterThanOrEqual(-1);
        expect(p.y).toBeLessThanOrEqual(FRAME.top + 0.01);
      }
    }
  });

  it("leans toward the fight, only a little", () => {
    const match = newMatch();
    crowd(match, 0, 0);
    const middle = settled(match, 1280, 720).camera.position.clone();
    crowd(match, 10, 0);
    const right = settled(match, 1280, 720).camera.position.clone();
    expect(right.x - middle.x).toBeGreaterThan(0.3);
    expect(right.x - middle.x).toBeLessThan(1);
  });

  it("sees a loser fall for a moment", () => {
    const match = newMatch();
    const { camera } = settled(match, 1280, 720);
    const after = 0.35; // s
    const drop = -0.5 * SUMO.fall.gravity * after ** 2;
    for (const [x, z] of [
      [13, 0],
      [-13, 0],
      [0, 13],
    ]) {
      const p = new Vector3(x, drop + 1, z).project(camera);
      expect(Math.abs(p.x)).toBeLessThan(1);
      expect(p.y).toBeGreaterThan(-1);
    }
  });

  it("survives a container without a size", () => {
    const view = new ArenaCamera();
    view.resize(0, 0);
    view.update(newMatch(), 1 / 60);
    expect(Number.isFinite(view.camera.position.length())).toBe(true);
  });
});
