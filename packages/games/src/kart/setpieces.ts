// The big everyday things the yard is built around: those the road goes through or under, and those
// that stand beside it. All only scenery; the road was laid to miss their solid parts.
import { Mesh, MeshBasicMaterial } from "three";
import type { BufferGeometry, InstancedMesh, Matrix4 } from "three";
import type { Conditions } from "../home/conditions.ts";
import { mergeModel } from "../home/model.ts";
import { toyMaterial } from "../look.ts";
import { SHADOW, copies, stand } from "./mesh.ts";
import { MODELS } from "./models.ts";
import type { Model } from "./models.ts";
import type { Air, Chunks } from "./shader.ts";
import { RIM, shade } from "./shader.ts";
import type { Vec2 } from "./track.ts";

interface Piece {
  model: Model;
  x: number;
  y: number;
  /** Rule heading its front faces; a tunnel is passed along it. */
  heading: number;
  size?: number;
  /** m round its middle that nothing small is strewn in. */
  room: number;
}

const SOUTH = Math.PI / 2;

export const PIECES: ReadonlyArray<Piece> = [
  // On the road: through the shed and the tyre, under the bench.
  { model: "mouse_shed", x: 132, y: 112, heading: 0.013, room: 22 },
  { model: "garden_bench", x: 144.2, y: -32.2, heading: 0.006, room: 18 },
  { model: "tyre_tunnel", x: -194.8, y: 13.1, heading: -3.094, room: 20 },
  // Beside it.
  { model: "garden_gnome", x: -218, y: -98, heading: 0.8, room: 7 },
  { model: "big_tree", x: -40, y: 18, heading: SOUTH, room: 10 },
  { model: "wheelbarrow", x: 66, y: 64, heading: 2.4, size: 10, room: 12 },
  { model: "lawnmower", x: -122, y: 2, heading: -0.5, room: 15 },
  { model: "barbecue", x: -118, y: -48, heading: SOUTH, room: 9 },
  { model: "house_wall", x: -90, y: -212, heading: SOUTH, room: 50 },
];

/** Where the washing line stands, and the branch of the big tree the tyre swing hangs from. */
export const LINE_AT = { x: 12, y: -152, heading: SOUTH };
const SWING = { x: -25, y: 18, heading: SOUTH, hung: 24, rope: 18.9 };

/** The parts of the washing line that hang and flap. */
const isCloth = (part: string) => part.startsWith("cloth");

/** Is `p` clear of every big thing, with `by` m to spare? */
export function clearOfPieces(p: Vec2, by = 1): boolean {
  return (
    PIECES.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > q.room + by) &&
    !(Math.abs(p.x - LINE_AT.x) < 24 + by && Math.abs(p.y - LINE_AT.y) < 3 + by)
  );
}

/** Parts that shine at night, unlit. */
const LIT = new Set(["glow", "glass"]);

/** Its parts that `take` lets through, as one shape with its front turned to local +x. */
function shape(model: Model, take: (part: string) => boolean): BufferGeometry {
  const parts = MODELS.get(model);
  const left: Record<string, null> = {};
  for (const name of parts.keys()) {
    if (!take(name)) {
      left[name] = null;
    }
  }
  return mergeModel(parts, left).rotateY(Math.PI / 2);
}

export interface SetPieces {
  meshes: Array<Mesh>;
  instanced: Array<InstancedMesh>;
  materials: Array<{ dispose(): void }>;
}

export function buildPieces({ time }: Conditions, air: Air): SetPieces {
  const meshes: Array<Mesh> = [];
  const instanced: Array<InstancedMesh> = [];
  const matte = shade(toyMaterial({ vertexColors: true }), air, "piece", { light: RIM });
  const lit = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const materials: Array<{ dispose(): void }> = [matte, lit];

  for (const { model, x, y, heading, size = 1 } of PIECES) {
    const at: Array<Matrix4> = [stand(x, 0, y, heading, size)];
    const shines = (part: string) => time === "night" && LIT.has(part);
    instanced.push(
      copies(
        shape(model, (p) => !shines(p)),
        matte,
        at,
      ),
    );
    if ([...MODELS.get(model).keys()].some(shines)) {
      instanced.push(copies(shape(model, shines), lit, at, false));
    }
  }

  /** A thing that moves in the breeze: `vertex` shifts it, so its shadow is left out. */
  const swaying = (key: string, geometry: BufferGeometry, vertex: string) => {
    const chunks: Chunks = { vertexHead: "uniform float surfaceTime;", vertex, light: RIM };
    const material = shade(toyMaterial({ vertexColors: true }), air, key, chunks);
    materials.push(material);
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    meshes.push(mesh);
  };

  // The tyre swings from the top of its rope.
  const top = SWING.hung;
  const swing = shape("tyre_swing", () => true).applyMatrix4(
    stand(SWING.x, top - SWING.rope, SWING.y, SWING.heading),
  );
  swaying(
    "swing",
    swing,
    `transformed.z += sin(surfaceTime * 1.6) * (${top.toFixed(1)} - transformed.y) * 0.2;`,
  );

  const line = stand(LINE_AT.x, 0, LINE_AT.y, LINE_AT.heading);
  const posts = copies(
    shape("washing_line", (p) => !isCloth(p)),
    matte,
    [line],
  );
  posts.layers.enable(SHADOW.still);
  instanced.push(posts);
  swaying(
    "washing",
    shape("washing_line", isCloth).applyMatrix4(line),
    `transformed.z += sin(surfaceTime * 2.2 + transformed.x * 0.25) * max(0.0, 20.0 - transformed.y) * 0.12;`,
  );
  return { meshes, instanced, materials };
}
