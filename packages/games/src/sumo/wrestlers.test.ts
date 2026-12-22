import { readFileSync } from "node:fs";
import { Matrix4, Scene, Vector3 } from "three";
import type { BufferGeometry, InstancedMesh, Material, Mesh, Object3D, SkinnedMesh } from "three";
import { describe, expect, it } from "vite-plus/test";
import { SumoMatch } from "./match.ts";
import type { SumoEvent } from "./match.ts";
import { SUMO, setMode } from "./sumo.ts";
import { BONES } from "./wrestlerModel.ts";
import { createWrestlers } from "./wrestlers.ts";
import { MODELS } from "./models.ts";

await MODELS.load(async (url) => new Uint8Array(readFileSync(url)).buffer);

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

type Drawn = Mesh<BufferGeometry, Material>;

const isMesh = (o: Object3D): o is Drawn => "isMesh" in o;

function meshes(scene: Scene): Array<Drawn> {
  const found: Array<Drawn> = [];
  scene.traverse((o) => {
    if (isMesh(o)) {
      found.push(o);
    }
  });
  return found;
}

const isBody = (m: Drawn): m is Drawn & SkinnedMesh => "isSkinnedMesh" in m;
const isInstanced = (m: Drawn): m is Drawn & InstancedMesh => "isInstancedMesh" in m;
const bodies = (scene: Scene) => meshes(scene).filter(isBody);

/** Turns and squashes with the body, but takes no part in any pose. */
const core = (scene: Scene, index: number) =>
  bodies(scene)[index].skeleton.bones[BONES.indexOf("ball")].matrixWorld;

/** How far from round the body is drawn: 0 = not squashed. */
function squash(scene: Scene, index: number): number {
  const sizes = [0, 1, 2].map((i) => new Vector3().setFromMatrixColumn(core(scene, index), i));
  const lengths = sizes.map((v) => v.length());
  return Math.max(...lengths) / Math.min(...lengths) - 1;
}

/** Drawn length of the first wrestler's pointer. */
function pointer(scene: Scene): number {
  const matrix = new Matrix4();
  meshes(scene).filter(isInstanced)[1].getMatrixAt(0, matrix);
  return new Vector3().setFromMatrixColumn(matrix, 0).length();
}

/** Height of the lowest point of the first wrestler. */
function lowest(scene: Scene): number {
  const [body] = bodies(scene);
  const at = new Vector3();
  let low = Infinity;
  for (let i = 0; i < body.geometry.getAttribute("position").count; i++) {
    low = Math.min(low, body.getVertexPosition(i, at).y);
  }
  return low;
}

describe("head", () => {
  it("is just above a standing wrestler from the start", () => {
    const { wrestlers, w } = setup();
    const head = wrestlers.head("a");
    expect(head.y).toBeGreaterThan(2.1 * SUMO.radius);
    expect(head.y).toBeLessThan(2.8 * SUMO.radius);
    expect(Math.hypot(head.x - w.pos.x, head.z - w.pos.y)).toBeLessThan(0.33 * SUMO.radius);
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
    expect(wrestlers.head("a").y).toBeLessThan(-10 + 1.2 * standing * SUMO.giant.scale);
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

it("draws him and his ground ring as big as the rules say", () => {
  const { scene, w, frames } = setup();
  const [body] = bodies(scene);
  const at = new Vector3();
  let wide = 0;
  for (let i = 0; i < body.geometry.getAttribute("position").count; i++) {
    body.getVertexPosition(i, at);
    wide = Math.max(wide, Math.hypot(at.x - w.pos.x, at.z - w.pos.y));
  }
  expect(wide).toBeGreaterThan(0.9 * SUMO.radius);
  expect(wide).toBeLessThan(1.35 * SUMO.radius);

  const matrix = new Matrix4();
  const [ring] = meshes(scene).filter(isInstanced);
  ring.getMatrixAt(0, matrix);
  ring.geometry.computeBoundingSphere();
  const drawn = ring.geometry.boundingSphere!.radius * matrix.getMaxScaleOnAxis();
  expect(drawn).toBeGreaterThan(SUMO.radius);
  expect(drawn).toBeLessThan(1.4 * SUMO.radius);

  // Rolling, the ball touches the floor.
  setMode(w, "roll");
  frames(20, 12);
  expect(Math.abs(lowest(scene))).toBeLessThan(0.05);
});

it("does not flip him when a launch bounces off a drum in the same frame", () => {
  const { scene, match, wrestlers, w } = setup();
  match.update(SUMO.countdown);
  const [drum] = match.drums;
  const heading = 0.52;
  const gap = SUMO.radius + drum.radius + 0.02;
  w.pos = {
    x: drum.pos.x - Math.cos(heading) * gap,
    y: drum.pos.y - Math.sin(heading) * gap,
  };
  w.heading = heading;
  match.input("a", { button: "a", down: true });
  match.update(1 / 60);
  wrestlers.update(match.takeEvents(), 1 / 60);
  match.input("a", { button: "a", down: false });
  const forward = new Vector3(1, 0, 0).transformDirection(core(scene, 0));
  const turns = Array.from({ length: 20 }, () => {
    match.update(1 / 60);
    wrestlers.update(match.takeEvents(), 1 / 60);
    const next = new Vector3(1, 0, 0).transformDirection(core(scene, 0));
    const turn = next.angleTo(forward);
    forward.copy(next);
    return turn;
  });
  expect(Math.cos(w.heading - heading)).toBeLessThan(-0.9); // he did bounce back
  expect(Math.max(...turns)).toBeLessThan(0.8);
});

/** Most that either wrestler is squashed after these events, placed on the second one. */
const peaks = (events: (pos: { x: number; y: number }) => Array<SumoEvent>) => {
  const { scene, match, wrestlers } = setup();
  wrestlers.update(events({ ...match.wrestlers[1].pos }), 1 / 60);
  const peak = [0, 0];
  for (let i = 0; i < 20; i++) {
    wrestlers.update([], 1 / 60);
    peak.forEach((p, k) => (peak[k] = Math.max(p, squash(scene, k))));
  }
  return peak;
};
const hit = (pos: { x: number; y: number }): SumoEvent => {
  return { type: "hit", by: "a", to: "b", pos, force: 0.6, blocked: false };
};

const wave = (pos: { x: number; y: number }): SumoEvent => {
  return { type: "pickup", id: "a", kind: "shockwave", pos };
};

describe("squash", () => {
  it("shows a hit even when it is placed right on the victim, on both of them", () => {
    const [by, to] = peaks((pos) => [hit(pos)]);
    expect(to).toBeGreaterThan(0.1);
    expect(by).toBeGreaterThan(0.1);
  });

  it("spares whoever set off a shockwave, but not from a hit after it", () => {
    const [by, to] = peaks((pos) => [wave(pos), hit(pos)]);
    expect(to).toBeGreaterThan(0.1);
    expect(by).toBeLessThan(0.01);
    expect(peaks((pos) => [wave(pos), hit(pos), hit(pos)])[0]).toBeGreaterThan(0.1);
  });

  it("forgets a shockwave that threw nobody by the next frame", () => {
    const { scene, match, wrestlers } = setup();
    const { pos } = match.wrestlers[1];
    wrestlers.update([wave(pos)], 1 / 60);
    wrestlers.update([hit(pos)], 1 / 60);
    let peak = 0;
    for (let i = 0; i < 20; i++) {
      wrestlers.update([], 1 / 60);
      peak = Math.max(peak, squash(scene, 0));
    }
    expect(peak).toBeGreaterThan(0.1);
  });
});

describe("pointer", () => {
  it("shrinks back over several frames when a charge ends, and at once for a new round", () => {
    const { scene, match, wrestlers, w, frames } = setup();
    const rest = pointer(scene);
    setMode(w, "charge");
    w.power = 1;
    frames(30);
    const full = pointer(scene);
    expect(full).toBeGreaterThan(rest + 1);
    setMode(w, "walk");
    frames(1);
    expect(pointer(scene)).toBeGreaterThan(full - 0.6);
    expect(pointer(scene)).toBeLessThan(full);
    wrestlers.update([{ type: "round", round: 2, layout: match.layout }], 0);
    expect(pointer(scene)).toBeCloseTo(rest);
  });
});

it.each([4, 10, 18])(
  "keeps him on the floor while rolling at %i m/s and standing up",
  (speed) => {
    const { scene, w, frames } = setup();
    let low = Infinity;
    let high = -Infinity;
    const watch = (n: number, v: number) => {
      for (let i = 0; i < n; i++) {
        frames(1, v);
        low = Math.min(low, lowest(scene));
        high = Math.max(high, lowest(scene));
      }
    };
    for (const n of [17, 21, 25, 29]) {
      setMode(w, "roll");
      watch(n, speed);
      setMode(w, "recover");
      watch(27, 0);
      setMode(w, "walk");
      watch(15, 0);
    }
    expect(low).toBeGreaterThan(-0.05);
    expect(high).toBeLessThan(0.08); // nor does he float
  },
  30_000,
);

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
  const buffers = new Set(meshes(scene).filter(isInstanced));
  const skins = new Set(bodies(scene).map((b) => b.skeleton));
  let left = used.size + buffers.size + skins.size;
  for (const mesh of buffers) {
    mesh.addEventListener("dispose", () => left--);
  }
  for (const skeleton of skins) {
    skeleton.computeBoneTexture(); // as the renderer does
    skeleton.boneTexture!.addEventListener("dispose", () => left--);
  }
  for (const x of used) {
    // One listener type fits both only on their own.
    if ("isMaterial" in x) {
      x.addEventListener("dispose", () => left--);
    } else {
      x.addEventListener("dispose", () => left--);
    }
  }
  expect(buffers.size).toBeGreaterThan(0);
  expect(skins.size).toBe(2);
  wrestlers.dispose();
  expect(left).toBe(0);
  expect(scene.children).toEqual([]);
});
