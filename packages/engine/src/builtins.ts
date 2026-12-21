import {
  AmbientLight,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
} from "three";
import { Collider } from "./collider.ts";
import { Script } from "./script.ts";
import type { ScriptRegistry } from "./script.ts";

type ShapeParams = {
  shape: "box" | "sphere" | "cylinder" | "plane";
  width: number;
  height: number;
  depth: number;
  color: string;
};

/** A plain mesh. Sphere and cylinder use `width` as diameter; a plane lies flat, `width` × `depth`. */
export class Shape extends Script<ShapeParams> {
  static params = {
    shape: { choice: ["box", "sphere", "cylinder", "plane"], value: "box" },
    width: 1,
    height: 1,
    depth: 1,
    color: "#cccccc",
  };

  build() {
    const { shape, width, height, depth, color } = this.params;
    const geometry =
      shape === "sphere"
        ? new SphereGeometry(width / 2)
        : shape === "cylinder"
          ? new CylinderGeometry(width / 2, width / 2, height)
          : shape === "plane"
            ? new PlaneGeometry(width, depth)
            : new BoxGeometry(width, height, depth);
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color }));
    if (shape === "plane") {
      mesh.rotation.x = -Math.PI / 2;
    }
    this.node.add(mesh);
  }
}

type LightParams = { kind: "ambient" | "directional" | "point"; color: string; intensity: number };

/** A light at the node's position. A directional light shines from there toward the world origin. */
export class Light extends Script<LightParams> {
  static params = {
    kind: { choice: ["ambient", "directional", "point"], value: "ambient" },
    color: "#ffffff",
    intensity: 1,
  };

  build() {
    const { kind, color, intensity } = this.params;
    const Kind =
      kind === "point" ? PointLight : kind === "directional" ? DirectionalLight : AmbientLight;
    const light = new Kind(color, intensity);
    light.position.set(0, 0, 0); // a directional light starts one unit up; the node places it
    this.node.add(light);
  }
}

type CameraParams = { fov: number };

/** The camera the game renders from. It looks down the node's -Z axis. */
export class Camera extends Script<CameraParams> {
  static params = { fov: 50 };
  readonly camera = new PerspectiveCamera();

  build() {
    this.camera.fov = this.params.fov;
    this.camera.updateProjectionMatrix();
    this.node.add(this.camera);
  }
}

export const builtinScripts: ScriptRegistry = { Shape, Light, Camera, Collider };

/** The game's scripts plus the built-ins. A game script named like a built-in throws. */
export function withBuiltins(scripts: ScriptRegistry): ScriptRegistry {
  for (const name of Object.keys(scripts)) {
    if (Object.hasOwn(builtinScripts, name)) {
      throw new Error(`script "${name}" clashes with the built-in script of that name`);
    }
  }
  return { ...builtinScripts, ...scripts };
}
