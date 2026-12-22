import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  Color,
  DirectionalLight,
  FogExp2,
  GridHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
} from "three";
import type { BufferGeometry, Scene } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MODELS } from "./models.ts";
import type { Side } from "./rules.ts";
import { FIELD } from "./rules.ts";

// Field units (800 × 450) map to world units at this scale; the court lies on the XZ plane,
// field x → world x, field y → world z (top of the field is the far end).
export const S = 0.01;
export const COURT = { width: FIELD.width * S, depth: FIELD.height * S };
export const BACKGROUND = "#05050C";
export const WALL_COLOR = "#8B5CF6";

export const toWorldX = (x: number) => (x - FIELD.width / 2) * S;
export const toWorldZ = (y: number) => (y - FIELD.height / 2) * S;

// A colour pushed above 1 so the bloom pass makes it glow.
export function glow(color: string, intensity: number): Color {
  return new Color(color).multiplyScalar(intensity);
}

export interface Arena {
  // Top (far) and bottom (near) walls; their glow is pulsed when the ball bounces off them.
  walls: { top: MeshBasicMaterial; bottom: MeshBasicMaterial };
  // Goal-line strips in each player's colour.
  goals: Record<Side, MeshBasicMaterial>;
}

/** How much brighter than the rail its posts glow. */
const POST_GLOW = 1.6;

/** A wall `length` long along x, made of as many of the 1 m wall models as come closest. */
function wallModel(length: number): BufferGeometry {
  const segments = Math.round(length);
  const parts = [...MODELS.get("wall")].flatMap(([name, { geometry }]) => {
    const light = name === "post" ? POST_GLOW : 1;
    return Array.from({ length: segments }, (_, i) => {
      const part = geometry.clone().translate(i - (segments - 1) / 2, 0, 0);
      const count = part.getAttribute("position").count;
      return part.setAttribute(
        "color",
        new BufferAttribute(new Float32Array(count * 3).fill(light), 3),
      );
    });
  });
  return mergeGeometries(parts).scale(length / segments, 1, 1);
}

// The static court: dark floor, a grid fading into the fog, glowing walls, centre line and goal lines.
export function buildArena(scene: Scene, colors: Record<Side, string>): Arena {
  scene.background = new Color(BACKGROUND);
  scene.fog = new FogExp2(BACKGROUND, 0.035);
  scene.add(new AmbientLight("#5B5BFF", 0.25));
  const key = new DirectionalLight("#FFFFFF", 0.4);
  key.position.set(0, 10, 6);
  scene.add(key);

  const court = new Group();
  scene.add(court);

  const floor = new Mesh(
    new PlaneGeometry(COURT.width, COURT.depth),
    new MeshStandardMaterial({ color: "#0B0B1A", roughness: 0.35, metalness: 0.7 }),
  );
  floor.rotation.x = -Math.PI / 2;
  court.add(floor);

  // Endless synthwave grid around the court.
  const grid = new GridHelper(80, 80, "#2A1E5C", "#16123A");
  grid.position.y = -0.02;
  scene.add(grid);

  // Fine grid on the court itself.
  const courtGrid = new GridHelper(COURT.width, 20, "#1C1C3A", "#1C1C3A");
  courtGrid.scale.z = COURT.depth / COURT.width;
  courtGrid.position.y = 0.002;
  court.add(courtGrid);

  // Centre line, dashed, and the centre circle.
  const lineMaterial = new MeshBasicMaterial({ color: glow("#FFFFFF", 0.6) });
  const dash = new BoxGeometry(0.04, 0.01, 0.16);
  for (let z = -COURT.depth / 2 + 0.12; z < COURT.depth / 2; z += 0.3) {
    const piece = new Mesh(dash, lineMaterial);
    piece.position.set(0, 0.005, z + 0.08);
    court.add(piece);
  }
  const circle = new Mesh(new RingGeometry(0.72, 0.76, 64), lineMaterial);
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.005;
  court.add(circle);

  // Glowing walls along the top and bottom edges, slightly outside the field so the ball touches them.
  const wallGeometry = wallModel(COURT.width + 0.24);
  const wallMaterial = () =>
    new MeshBasicMaterial({ color: glow(WALL_COLOR, 1.4), vertexColors: true });
  const walls = { top: wallMaterial(), bottom: wallMaterial() };
  const top = new Mesh(wallGeometry, walls.top);
  top.position.set(0, 0, -COURT.depth / 2 - 0.03);
  const bottom = new Mesh(wallGeometry, walls.bottom);
  bottom.position.set(0, 0, COURT.depth / 2 + 0.03);
  court.add(top, bottom);

  // Goal lines in each player's colour.
  const goalGeometry = new BoxGeometry(0.03, 0.01, COURT.depth);
  const goals = {
    left: new MeshBasicMaterial({ color: glow(colors.left, 0.6) }),
    right: new MeshBasicMaterial({ color: glow(colors.right, 0.6) }),
  };
  for (const side of ["left", "right"] as const) {
    const goal = new Mesh(goalGeometry, goals[side]);
    goal.position.set(((side === "left" ? -1 : 1) * COURT.width) / 2, 0.005, 0);
    court.add(goal);
  }

  return { walls, goals };
}
