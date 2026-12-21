import { Color } from "three";
import type { Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D } from "three";
import type { World } from "@couch/engine";
import { NO_COLOR } from "../colors.ts";
import { couch } from "../couch/index.ts";
import type { PowerUpKind } from "./powerups.ts";
import type { Side } from "./rules.ts";
import { BALL, FIELD, S } from "./rules.ts";

// Shared by Pong's visual scripts.

export const WHITE = "#FFFFFF";
export const COURT = { width: FIELD.width * S, depth: FIELD.height * S }; // world units
export const BALL_R = (BALL.size / 2) * S;
export const PADDLE_TALL = 0.22; // world units; paddles stand up off the floor

// Power-ups are white with a symbol, so they never read as a player colour.
export const KIND_STYLE: Record<PowerUpKind, { symbol: string; label: string }> = {
  speed: { symbol: "»", label: "SPEED" },
  big: { symbol: "▲", label: "BIG PADDLE" },
  small: { symbol: "▼", label: "SMALL PADDLE" },
  multiball: { symbol: "●●", label: "MULTIBALL" },
  shield: { symbol: "▮", label: "SHIELD" },
};

// A colour pushed above 1 so the bloom pass makes it glow.
export function glow(color: string, intensity: number): Color {
  return new Color(color).multiplyScalar(intensity);
}

/** The colour of the player on `side` (first player left, second right). */
export function sideColor(world: World, side: Side): string {
  return couch(world).players[side === "left" ? 0 : 1]?.color ?? NO_COLOR;
}

const isBasic = (m: Material | Array<Material>): m is MeshBasicMaterial =>
  !Array.isArray(m) && "isMeshBasicMaterial" in m;
const isStandard = (m: Material | Array<Material>): m is MeshStandardMaterial =>
  !Array.isArray(m) && "isMeshStandardMaterial" in m;

/** The mesh the scene places under `node` as `name`. */
export function meshNamed(node: Object3D, name: string): Mesh {
  const found = node.getObjectByName(name);
  if (found === undefined || !("isMesh" in found)) {
    throw new Error(`Node "${node.name}" has no mesh "${name}"`);
  }
  // Three.js marks every mesh with `isMesh`.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return found as Mesh;
}

/** The mesh's material, which the scene makes basic. */
export function basicMaterial(mesh: Mesh): MeshBasicMaterial {
  if (!isBasic(mesh.material)) {
    throw new Error(`Mesh "${mesh.name}" has no MeshBasicMaterial`);
  }
  return mesh.material;
}

/** The mesh's material, which the scene makes standard. */
export function standardMaterial(mesh: Mesh): MeshStandardMaterial {
  if (!isStandard(mesh.material)) {
    throw new Error(`Mesh "${mesh.name}" has no MeshStandardMaterial`);
  }
  return mesh.material;
}
