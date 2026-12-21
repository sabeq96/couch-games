import RAPIER from "@dimforge/rapier3d-compat";
import type { BufferGeometry, Object3D } from "three";
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  CapsuleGeometry,
  Vector3,
} from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { Script, scriptsOn } from "./script.ts";

let physics: Promise<void> | undefined;

/** Starts Rapier's WebAssembly once. Colliders need it done before they are asked for contacts. */
export function initPhysics(): Promise<void> {
  physics ??= RAPIER.init();
  return physics;
}

type ColliderParams = {
  shape: "cuboid" | "ball" | "capsule" | "cylinder" | "cone" | "convexHull" | "trimesh";
  hx: number;
  hy: number;
  hz: number;
  radius: number;
  halfHeight: number;
  group: string;
  ox: number;
  oy: number;
  oz: number;
};

/** Two colliders touching. `normal` (unit) pushes `a` out of `b`; `depth` is how far in, 0 when just touching. */
export interface Contact {
  a: Collider;
  b: Collider;
  normal: Vector3;
  depth: number;
}

/** Touching is a contact despite float error: a gap this small counts. */
const TOUCH = 1e-6;

const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();

/** Where a collider is in the world, and the Rapier shape at that scale. */
interface Pose {
  shape: RAPIER.Shape;
  position: Vector3;
  rotation: Quaternion;
}

/**
 * A Rapier shape that follows its node, for `world.contacts`. There is no Rapier world and no
 * body: the shape is rebuilt whenever its params or the node's world scale change, and
 * placed from `matrixWorld` on each query.
 */
export class Collider extends Script<ColliderParams> {
  static params = {
    shape: {
      choice: ["cuboid", "ball", "capsule", "cylinder", "cone", "convexHull", "trimesh"],
      value: "cuboid",
    },
    hx: 0.5,
    hy: 0.5,
    hz: 0.5,
    radius: 0.5,
    halfHeight: 0.5,
    group: "default",
    ox: 0,
    oy: 0,
    oz: 0,
  };

  #shape: RAPIER.Shape | undefined;
  #key = "";
  #outline: Mesh | undefined;

  /** A wireframe of the shape for the editor; play hides it. */
  build() {
    const geometry = this.#outlineGeometry();
    if (geometry === undefined) {
      return;
    }
    const { ox, oy, oz } = this.params;
    this.#outline = new Mesh(
      geometry,
      new MeshBasicMaterial({ color: "#00ff00", wireframe: true }),
    );
    this.#outline.position.set(ox, oy, oz);
    this.node.add(this.#outline);
  }

  ready() {
    if (this.#outline) {
      this.#outline.visible = false;
    }
  }

  /** The script of `cls` on this node or the nearest ancestor that has one, e.g. the `Ball` this collider belongs to. */
  owner<T extends Script>(cls: abstract new () => T): T | undefined {
    for (let node: Object3D | null = this.node; node !== null; node = node.parent) {
      for (const script of scriptsOn(node)) {
        // Finding the owner by class is a subclass test; scripts may extend abstract bases.
        // oxlint-disable-next-line @nkzw/no-instanceof
        if (script instanceof cls) {
          return script;
        }
      }
    }
    return undefined;
  }

  /** How to push this collider out of `other`, or `undefined` if they don't touch. Needs `initPhysics()` done and `matrixWorld` current. */
  contact(other: Collider): Contact | undefined {
    const mine = this.#pose();
    const theirs = other.#pose();
    const found = mine.shape.contactShape(
      mine.position,
      mine.rotation,
      theirs.shape,
      theirs.position,
      theirs.rotation,
      TOUCH,
    );
    if (found === null || found.distance > TOUCH) {
      return undefined;
    }
    // Rapier's `normal1` points out of the first shape, towards the second.
    const normal = new Vector3(-found.normal1.x, -found.normal1.y, -found.normal1.z);
    return { a: this, b: other, normal, depth: Math.max(0, -found.distance) };
  }

  #pose(): Pose {
    this.node.matrixWorld.decompose(position, rotation, scale);
    const { ox, oy, oz } = this.params;
    const centre = new Vector3(ox * scale.x, oy * scale.y, oz * scale.z)
      .applyQuaternion(rotation)
      .add(position);
    return { shape: this.#shapeAt(scale), position: centre, rotation: rotation.clone() };
  }

  #shapeAt(worldScale: Vector3): RAPIER.Shape {
    const { shape, hx, hy, hz, radius, halfHeight } = this.params;
    const sx = Math.abs(worldScale.x);
    const sy = Math.abs(worldScale.y);
    const sz = Math.abs(worldScale.z);
    const key = JSON.stringify([shape, hx, hy, hz, radius, halfHeight, sx, sy, sz]);
    if (this.#shape !== undefined && key === this.#key) {
      return this.#shape;
    }
    const round = Math.max(sx, sz); // capsule, cylinder and cone: radius across x/z, height along y
    switch (shape) {
      case "cuboid":
        this.#shape = new RAPIER.Cuboid(hx * sx, hy * sy, hz * sz);
        break;
      case "ball":
        this.#shape = new RAPIER.Ball(radius * Math.max(sx, sy, sz));
        break;
      case "capsule":
        this.#shape = new RAPIER.Capsule(halfHeight * sy, radius * round);
        break;
      case "cylinder":
        this.#shape = new RAPIER.Cylinder(halfHeight * sy, radius * round);
        break;
      case "cone":
        this.#shape = new RAPIER.Cone(halfHeight * sy, radius * round);
        break;
      case "convexHull":
        this.#shape = new RAPIER.ConvexPolyhedron(this.#vertices(worldScale), null);
        break;
      case "trimesh":
        this.#shape = new RAPIER.TriMesh(this.#vertices(worldScale), this.#indices());
        break;
    }
    this.#key = key;
    return this.#shape;
  }

  /** The node's own geometry, if it is a mesh. */
  #meshGeometry(): BufferGeometry | undefined {
    if (!("isMesh" in this.node) || this.node.isMesh !== true) {
      return undefined;
    }
    // `isMesh` says the node is a mesh.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return (this.node as Mesh).geometry;
  }

  #geometry(): BufferGeometry {
    const geometry = this.#meshGeometry();
    if (geometry === undefined) {
      throw new Error(`collider "${this.node.name}" needs a mesh for shape "${this.params.shape}"`);
    }
    return geometry;
  }

  #vertices(worldScale: Vector3): Float32Array {
    const positions = this.#geometry().getAttribute("position");
    const out = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      out[i * 3] = positions.getX(i) * Math.abs(worldScale.x);
      out[i * 3 + 1] = positions.getY(i) * Math.abs(worldScale.y);
      out[i * 3 + 2] = positions.getZ(i) * Math.abs(worldScale.z);
    }
    return out;
  }

  #indices(): Uint32Array {
    const geometry = this.#geometry();
    const index = geometry.getIndex();
    if (index !== null) {
      return Uint32Array.from(index.array);
    }
    return Uint32Array.from({ length: geometry.getAttribute("position").count }, (_, i) => i);
  }

  #outlineGeometry(): BufferGeometry | undefined {
    const { shape, hx, hy, hz, radius, halfHeight } = this.params;
    switch (shape) {
      case "cuboid":
        return new BoxGeometry(hx * 2, hy * 2, hz * 2);
      case "ball":
        return new SphereGeometry(radius, 16, 12);
      case "capsule":
        return new CapsuleGeometry(radius, halfHeight * 2, 4, 12);
      case "cylinder":
        return new CylinderGeometry(radius, radius, halfHeight * 2, 16);
      case "cone":
        return new ConeGeometry(radius, halfHeight * 2, 16);
      case "trimesh":
        return this.#meshGeometry();
      case "convexHull": {
        const positions = this.#meshGeometry()?.getAttribute("position");
        if (positions === undefined) {
          return undefined;
        }
        const points = Array.from({ length: positions.count }, (_, i) =>
          new Vector3().fromBufferAttribute(positions, i),
        );
        return new ConvexGeometry(points);
      }
    }
  }
}
