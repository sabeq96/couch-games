import { CircleGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from "three";
import { Script, scriptsOn } from "./script.ts";

type ColliderParams = {
  shape: "box" | "circle";
  width: number;
  depth: number;
  radius: number;
  group: string;
};

/** Two colliders touching. `normal` (unit, on x/z) and `depth` push `a` out of `b`. */
export interface Overlap {
  a: Collider;
  b: Collider;
  normal: { x: number; z: number };
  depth: number;
}

/**
 * A flat box or circle on x/z at the node's world position, for `world.overlaps`.
 * Sizes scale with the node's world scale (x for width and radius, z for depth); rotation is ignored.
 */
export class Collider extends Script<ColliderParams> {
  static params = {
    shape: { choice: ["box", "circle"], value: "box" },
    width: 1,
    depth: 1,
    radius: 0.5,
    group: "default",
  };

  /** An outline for the editor; play hides it. */
  build() {
    const { shape, width, depth, radius } = this.params;
    const geometry =
      shape === "circle" ? new CircleGeometry(radius) : new PlaneGeometry(width, depth);
    const outline = new Mesh(
      geometry,
      new MeshBasicMaterial({ color: "#00ff00", wireframe: true }),
    );
    outline.rotation.x = -Math.PI / 2;
    outline.userData.editorOnly = true;
    this.node.add(outline);
  }

  /** The nearest ancestor's script of `cls`, e.g. the `Ball` this collider belongs to. Throws if none. */
  owner<T extends Script>(cls: abstract new () => T): T {
    for (let node = this.node.parent; node !== null; node = node.parent) {
      for (const script of scriptsOn(node)) {
        // Finding the owner by class is a subclass test; scripts may extend abstract bases.
        // oxlint-disable-next-line @nkzw/no-instanceof
        if (script instanceof cls) {
          return script;
        }
      }
    }
    throw new Error(`collider "${this.node.name}" has no ${cls.name} ancestor`);
  }
}

interface Flat {
  x: number;
  z: number;
  /** Half extents; a circle's are both its radius. */
  hw: number;
  hd: number;
  circle: boolean;
}

const position = new Vector3();
const scale = new Vector3();

function flat(c: Collider): Flat {
  c.node.updateWorldMatrix(true, false);
  c.node.getWorldPosition(position);
  c.node.getWorldScale(scale);
  const { shape, width, depth, radius } = c.params;
  const circle = shape === "circle";
  return {
    x: position.x,
    z: position.z,
    hw: circle ? radius * Math.abs(scale.x) : (width * Math.abs(scale.x)) / 2,
    hd: circle ? radius * Math.abs(scale.x) : (depth * Math.abs(scale.z)) / 2,
    circle,
  };
}

type Push = { normal: { x: number; z: number }; depth: number } | undefined;

/** Two boxes (or a circle centre inside a box, as a box of the circle's size): least-overlap axis. */
function boxes(a: Flat, b: Flat): Push {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const ox = a.hw + b.hw - Math.abs(dx);
  const oz = a.hd + b.hd - Math.abs(dz);
  if (ox < 0 || oz < 0) {
    return undefined;
  }
  return ox <= oz
    ? { normal: { x: dx < 0 ? -1 : 1, z: 0 }, depth: ox }
    : { normal: { x: 0, z: dz < 0 ? -1 : 1 }, depth: oz };
}

function circles(a: Flat, b: Flat): Push {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const distance = Math.hypot(dx, dz);
  const depth = a.hw + b.hw - distance;
  if (depth < 0) {
    return undefined;
  }
  return {
    normal: distance === 0 ? { x: 1, z: 0 } : { x: dx / distance, z: dz / distance },
    depth,
  };
}

/** Pushes circle `a` out of box `b`. */
function circleBox(a: Flat, b: Flat): Push {
  const px = Math.min(Math.max(a.x, b.x - b.hw), b.x + b.hw);
  const pz = Math.min(Math.max(a.z, b.z - b.hd), b.z + b.hd);
  const dx = a.x - px;
  const dz = a.z - pz;
  const distance = Math.hypot(dx, dz);
  if (distance === 0) {
    return boxes(a, b);
  }
  const depth = a.hw - distance;
  if (depth < 0) {
    return undefined;
  }
  return { normal: { x: dx / distance, z: dz / distance }, depth };
}

/** How to push `a` out of `b`, or `undefined` if they don't touch. Touching counts, with depth 0. */
export function overlap(a: Collider, b: Collider): Overlap | undefined {
  const fa = flat(a);
  const fb = flat(b);
  let push: Push;
  if (fa.circle && fb.circle) {
    push = circles(fa, fb);
  } else if (fa.circle) {
    push = circleBox(fa, fb);
  } else if (fb.circle) {
    const out = circleBox(fb, fa);
    // `0 - v` keeps a zero component +0 rather than -0.
    push = out && { normal: { x: 0 - out.normal.x, z: 0 - out.normal.z }, depth: out.depth };
  } else {
    push = boxes(fa, fb);
  }
  return push && { a, b, ...push };
}
