import { Color, Float32BufferAttribute, Mesh, PlaneGeometry } from "three";
import type { Setting } from "./conditions.ts";
import type { WorldMesh } from "./mesh.ts";
import type { Surfaces } from "./surface.ts";
import { heightAt } from "./terrain.ts";
import { GORGE, TRACK, TRACK_BOUNDS, inGap, locate } from "./track.ts";

const HALF = TRACK.width / 2;
const DIRT = 3; // m from the road edge tinted as dirt
export const GROUND_MARGIN = 80; // m around the track
const GROUND_CELL = 2; // m

/** Ground and verge colours of each setting. */
export const GROUND: Record<Setting, { ground: [string, string]; verge: string }> = {
  meadow: { ground: ["#6fa832", "#3f7f26"], verge: "#8a6a3e" },
  desert: { ground: ["#e6b672", "#cf9656"], verge: "#b98550" },
  snow: { ground: ["#eaf2fb", "#c6d8ee"], verge: "#aebccb" },
  city: { ground: ["#7ba04a", "#55833a"], verge: "#a6a49c" },
};

/** True inside the gorge under a jump. */
function inPit(along: number, lateral: number): boolean {
  return Math.abs(lateral) < GORGE.half && inGap(along) !== null;
}

/** Colours the ground at (x, y), `lateral` m from the centre line, into `out`. */
export type Paint = (x: number, y: number, lateral: number, out: Color) => Color;

export function groundPaint(setting: Setting): Paint {
  const { ground, verge } = GROUND[setting];
  const [light, dark, edge] = [new Color(ground[0]), new Color(ground[1]), new Color(verge)];
  return (x, y, lateral, out) => groundColor(x, y, lateral, light, dark, edge, out);
}

function groundColor(
  x: number,
  y: number,
  lateral: number,
  light: Color,
  dark: Color,
  verge: Color,
  out: Color,
): Color {
  const n = 0.5 + 0.5 * Math.sin(x * 0.07 + Math.cos(y * 0.05) * 2) * Math.cos(y * 0.09 - x * 0.02);
  out.copy(light).lerp(dark, n);
  const edge = Math.abs(lateral) - HALF;
  if (edge < DIRT) {
    out.lerp(verge, 0.7 * (1 - Math.max(0, edge) / DIRT));
  }
  return out;
}

/** The terrain mesh and each vertex's offset from the centre line, for colouring. */
export interface Grid {
  geometry: PlaneGeometry;
  laterals: Array<number>;
  /** Corners inside a pit, where there is no ground. */
  cut: Array<boolean>;
}

let grid: Grid | null = null;

/** The terrain, worked out once for all races. */
export function landGrid(): Grid {
  grid ??= groundGrid();
  return grid;
}

/** Terrain grid; triangles touching a pit are left out so the hole shows. Copied per race. */
export function buildGround(paint: Paint, surfaces: Surfaces): WorldMesh {
  const { geometry: land, laterals } = landGrid();
  const geometry = land.clone();
  const pos = geometry.getAttribute("position");
  const c = new Color();
  const colors = laterals.flatMap((lateral, i) => {
    paint(pos.getX(i), pos.getZ(i), lateral, c);
    return [c.r, c.g, c.b];
  });
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  // Unsigned, so it stays continuous halfway between two stretches of road.
  const lanes = laterals.flatMap((lateral) => [Math.abs(lateral), 0]);
  geometry.setAttribute("lane", new Float32BufferAttribute(lanes, 2));
  const ground = new Mesh(geometry, surfaces.ground({ flatShading: true }));
  ground.receiveShadow = true;
  // After everything standing on it, so ground hidden behind something is never shaded.
  ground.renderOrder = 1;
  return ground;
}

function groundGrid(): Grid {
  const b = TRACK_BOUNDS;
  const w = b.maxX - b.minX + 2 * GROUND_MARGIN;
  const h = b.maxY - b.minY + 2 * GROUND_MARGIN;
  const geo = new PlaneGeometry(w, h, Math.ceil(w / GROUND_CELL), Math.ceil(h / GROUND_CELL));
  geo.rotateX(-Math.PI / 2); // plane (x, y) → Three (x, 0, -y)
  geo.translate((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
  const pos = geo.getAttribute("position");
  const laterals: Array<number> = [];
  const cut: Array<boolean> = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getZ(i);
    const { along, lateral } = locate({ x, y });
    pos.setY(i, heightAt(x, y, along, lateral));
    laterals.push(lateral);
    cut.push(inPit(along, lateral));
  }
  const index = geo.getIndex()!;
  const kept: Array<number> = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, bb, cc] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!cut[a] && !cut[bb] && !cut[cc]) {
      kept.push(a, bb, cc);
    }
  }
  geo.setIndex(kept);
  geo.computeVertexNormals();
  return { geometry: geo, laterals, cut };
}
