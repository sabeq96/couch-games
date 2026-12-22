import { BoxGeometry, Color, Group, Mesh, PlaneGeometry } from "three";
import type { Material, Object3D, Scene, BufferGeometry } from "three";
import { createLights, toyMaterial } from "../look.ts";
import { COURT } from "./court.ts";
import { MODELS } from "./models.ts";

const COLORS = {
  sky: "#a5e6e4",
  sea: "#58bccb",
  foam: "#fdfaf2",
  sand: "#f4ead0",
  line: "#a8432f",
  cord: "#7a4a28",
  tape: "#4a7fb0",
};
/** m of beach past where a player may run, and of foam round it. */
const BEACH = { margin: 1.5, foam: 0.6, deep: 1 };
const LINE = 0.12;
/** Palms stand on the back of the beach, islands lie in the sea behind it: `turn` rad, `size` times. */
const PALMS = [
  { x: -10.6, z: -6.6, turn: 0, size: 0.75 },
  { x: 10.6, z: -6.6, turn: Math.PI, size: 0.75 },
];
const ISLANDS = [
  { x: -5.5, z: -13, turn: 0.6, size: 0.8 },
  { x: 6.5, z: -12, turn: 2.6, size: 0.8 },
];
const SEA = -0.6; // m, its surface
/** `tape` m wide: the camera sees the net edge on, so the top has to be thick enough to read. */
const NET = { depth: 1.1, gap: 0.45, cord: 0.035, tape: 0.22 };

export interface Beach {
  dispose(): void;
}

/** The beach, its court and net, the sea round it and the light on it. */
export function createScene(scene: Scene): Beach {
  scene.background = new Color(COLORS.sky);
  const group = new Group();
  scene.add(group);

  const { sun, sky } = createLights();
  sun.position.set(-9, 18, 8);
  const wide = COURT.halfLength + COURT.chase + BEACH.margin;
  Object.assign(sun.shadow.camera, {
    left: -wide,
    right: wide,
    top: wide,
    bottom: -wide,
    near: 1,
    far: 45,
  });
  group.add(sun, sun.target, sky);

  /** A model at `x`, `y`, `z`. */
  const model = (
    asset: "net_post" | "palm" | "palm_island",
    [x, y, z]: [number, number, number],
    turn = 0,
    size = 1,
  ): void => {
    for (const { geometry, color } of MODELS.get(asset).values()) {
      // A copy, because it is disposed with the scene.
      const mesh = new Mesh(geometry.clone(), toyMaterial({ color }));
      mesh.position.set(x, y, z);
      mesh.rotation.y = turn;
      mesh.scale.setScalar(size);
      mesh.castShadow = true;
      group.add(mesh);
    }
  };

  const box = (
    color: string,
    [w, h, d]: [number, number, number],
    [x, y, z]: [number, number, number],
  ): Mesh => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), toyMaterial({ color }));
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const sea = new Mesh(new PlaneGeometry(600, 600), toyMaterial({ color: COLORS.sea }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = SEA;
  group.add(sea);

  // The beach is a slab whose top is the ground, on a slightly larger one of foam.
  const long = 2 * wide;
  const across = 2 * (COURT.halfWidth + COURT.chase + BEACH.margin);
  box(COLORS.sand, [long, BEACH.deep, across], [0, -BEACH.deep / 2, 0]);
  box(COLORS.foam, [long + 2 * BEACH.foam, 0.2, across + 2 * BEACH.foam], [0, -0.55, 0]);

  // The outer edge of a line is the edge of the court: a ball on it is in.
  const x = COURT.halfLength - LINE / 2;
  const z = COURT.halfWidth - LINE / 2;
  for (const s of [-1, 1]) {
    box(COLORS.line, [2 * COURT.halfLength, 0.02, LINE], [0, 0.01, s * z]);
    box(COLORS.line, [LINE, 0.02, 2 * COURT.halfWidth], [s * x, 0.01, 0]);
  }
  box(COLORS.line, [LINE, 0.02, 2 * COURT.halfWidth], [0, 0.01, 0]);

  // The net: posts, a tape along the top and open cords, so that players show through it.
  const post = COURT.halfWidth + 0.3;
  for (const s of [-1, 1]) {
    model("net_post", [0, 0, s * post]);
  }
  // Its shadow is what shows its height to a camera that sees it edge on.
  const net: typeof box = (...args) => {
    const mesh = box(...args);
    mesh.castShadow = true;
    return mesh;
  };
  net(COLORS.tape, [NET.tape, 0.16, 2 * post], [0, COURT.netHeight - 0.08, 0]);
  const bottom = COURT.netHeight - NET.depth;
  net(COLORS.tape, [0.05, 0.06, 2 * post], [0, bottom, 0]);
  for (let y = bottom + NET.gap / 2; y < COURT.netHeight - 0.2; y += NET.gap / 2) {
    net(COLORS.cord, [NET.cord, NET.cord, 2 * post], [0, y, 0]);
  }
  for (let at = -post + NET.gap; at < post; at += NET.gap) {
    net(COLORS.cord, [NET.cord, NET.depth, NET.cord], [0, bottom + NET.depth / 2, at]);
  }

  for (const { x, z, turn, size } of PALMS) {
    model("palm", [x, 0, z], turn, size);
  }
  for (const { x, z, turn, size } of ISLANDS) {
    model("palm_island", [x, SEA, z], turn, size);
  }

  return {
    dispose() {
      scene.remove(group);
      group.traverse((o) => {
        if (isMesh(o)) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      sun.dispose();
    },
  };
}

const isMesh = (o: Object3D): o is Mesh<BufferGeometry, Material> => "isMesh" in o;
