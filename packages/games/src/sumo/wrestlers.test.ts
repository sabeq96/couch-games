import { Scene } from "three";
import type { BufferGeometry, Material, Mesh, Object3D } from "three";
import { describe, expect, it } from "vite-plus/test";
import { SumoMatch } from "./match.ts";
import { SUMO, setMode } from "./sumo.ts";
import { createWrestlers } from "./wrestlers.ts";

function setup() {
  const scene = new Scene();
  const match = new SumoMatch(["a", "b"], () => 0.5);
  const wrestlers = createWrestlers(scene, match, { a: "#ff0000", b: "#0000ff" });
  wrestlers.update(match.takeEvents(), 0);
  const [w] = match.wrestlers;
  const frames = (n: number, vx = 0) => {
    for (let i = 0; i < n; i++) {
      w.vel.x = vx;
      w.pos.x += vx / 60;
      w.modeTime += 1 / 60;
      wrestlers.update([], 1 / 60);
    }
  };
  return { scene, match, wrestlers, w, frames };
}

const isMesh = (o: Object3D): o is Mesh<BufferGeometry, Material> => "isMesh" in o;

function meshes(scene: Scene): Array<Mesh<BufferGeometry, Material>> {
  const found: Array<Mesh<BufferGeometry, Material>> = [];
  scene.traverse((o) => {
    if (isMesh(o)) {
      found.push(o);
    }
  });
  return found;
}

const bodies = (scene: Scene) => meshes(scene).filter((m) => "isSkinnedMesh" in m);

describe("head", () => {
  it("is just above a standing wrestler from the start", () => {
    const { wrestlers, w } = setup();
    const head = wrestlers.head("a");
    expect(head.y).toBeGreaterThan(1.9);
    expect(head.y).toBeLessThan(2.5);
    expect(Math.hypot(head.x - w.pos.x, head.z - w.pos.y)).toBeLessThan(0.3);
  });

  it("follows a squat down, a giant up and a fall", () => {
    const { wrestlers, w, frames } = setup();
    const standing = wrestlers.head("a").y;
    setMode(w, "charge");
    w.power = 1;
    frames(30);
    expect(wrestlers.head("a").y).toBeLessThan(standing - 0.2);
    setMode(w, "walk");
    w.giant = 5;
    frames(90);
    expect(wrestlers.head("a").y).toBeCloseTo(standing * SUMO.giant.scale, 0);
    setMode(w, "out");
    w.height = -10;
    frames(1);
    expect(wrestlers.head("a").y).toBeLessThan(-6);
  });

  it("stays right over a rolling ball, with no lag", () => {
    const { wrestlers, w, frames } = setup();
    setMode(w, "roll");
    frames(20, 15);
    const head = wrestlers.head("a");
    expect(head.x).toBeCloseTo(w.pos.x);
    expect(head.z).toBeCloseTo(w.pos.y);
    expect(head.y).toBeGreaterThan(2 * SUMO.radius);
  });
});

it("hides a wrestler once he is gone and brings him back clean for the next round", () => {
  const { scene, match, wrestlers, w, frames } = setup();
  const start = wrestlers.head("a").clone();
  const pos = { ...w.pos };
  setMode(w, "roll");
  w.giant = 5;
  frames(20, 10);
  setMode(w, "out");
  w.height = SUMO.fall.gone;
  frames(5);
  expect(bodies(scene).map((b) => b.visible)).toEqual([false, true]);

  Object.assign(w, { pos, vel: { x: 0, y: 0 }, height: 0, giant: 0 });
  setMode(w, "walk");
  wrestlers.update([{ type: "round", round: 2, layout: match.layout }], 0);
  expect(bodies(scene).map((b) => b.visible)).toEqual([true, true]);
  expect(wrestlers.head("a").distanceTo(start)).toBeLessThan(0.05);
});

it("disposes of everything it made", () => {
  const { scene, wrestlers } = setup();
  const used = new Set(meshes(scene).flatMap((m) => [m.geometry, m.material]));
  let left = used.size;
  for (const x of used) {
    // One listener type fits both only on their own.
    if ("isMaterial" in x) {
      x.addEventListener("dispose", () => left--);
    } else {
      x.addEventListener("dispose", () => left--);
    }
  }
  expect(left).toBeGreaterThan(5);
  wrestlers.dispose();
  expect(left).toBe(0);
  expect(scene.children).toEqual([]);
});
