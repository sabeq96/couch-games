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

/** Ground and verge colours of each setting: calm, so the karts stand out. */
const GROUND: Record<Setting, { ground: string; verge: string }> = {
  meadow: { ground: "#86b154", verge: "#d2a66b" },
  desert: { ground: "#e9c088", verge: "#cf9660" },
  snow: { ground: "#dde9f6", verge: "#aec6e0" },
  city: { ground: "#8cb060", verge: "#d8c8b0" },
};

/** True inside the gorge under a jump. */
function inPit(along: number, lateral: number): boolean {
  return Math.abs(lateral) < GORGE.half && inGap(along) !== null;
}

/** Colours the ground at (x, y), `lateral` m from the centre line, into `out`. */
export type Paint = (x: number, y: number, lateral: number, out: Color) => Color;

export function groundPaint(setting: Setting): Paint {
  const ground = new Color(GROUND[setting].ground);
  const verge = new Color(GROUND[setting].verge);
  return (_x, _y, lateral, out) => {
    // A clear band beside the road.
    const beyond = Math.abs(lateral) - HALF - DIRT;
    return out.copy(ground).lerp(verge, Math.max(0, Math.min(1, -beyond)));
  };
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
  const ground = new Mesh(geometry, surfaces.ground({}));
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
