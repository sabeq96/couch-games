import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  Path,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  TorusGeometry,
} from "three";
import type { BufferGeometry, MeshStandardMaterial, Scene, Texture } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE } from "@couch/theme";
import { createLights, toyMaterial } from "../look.ts";
import { MODELS } from "./models.ts";
import type { Side } from "./rules.ts";
import { FIELD } from "./rules.ts";

// Field units (800 × 450) map to world units at this scale; the court lies on the XZ plane,
// field x → world x, field y → world z (top of the field is the far end).
export const S = 0.01;
export const COURT = { width: FIELD.width * S, depth: FIELD.height * S };

export const toWorldX = (x: number) => (x - FIELD.width / 2) * S;
export const toWorldZ = (y: number) => (y - FIELD.height / 2) * S;

// The playset: a board with a rounded rim, on a wooden table, in a room.
const RIM = { width: 0.22, height: 0.1, bevel: 0.05, depth: 0.3 };
const BOARD = { width: COURT.width + 0.5, depth: COURT.depth + 0.36 }; // inside the rim
export const STAGE = { width: BOARD.width + 2 * RIM.width, depth: BOARD.depth + 2 * RIM.width };
const TABLE = { width: 13, depth: 8.4, thickness: 0.4, corner: 0.8 };
const FLOOR_Y = -4;

const COLORS = {
  board: "#62b291", // a soft sage: quieter than everything on it
  stripe: "#58a886",
  line: PALETTE.linen,
  room: "#8fb9b4",
  plank: "#86b0ac",
};

/** A wall along one side, in the colours of the loaded model. */
export interface Wall {
  group: Group;
  /** One per part, with the colour it rests at. */
  paints: Array<{ material: MeshStandardMaterial; base: Color }>;
}

export interface Arena {
  /** Top (far) and bottom (near) walls; they hop and light up when the ball bounces off them. */
  walls: { top: Wall; bottom: Wall };
  dispose(): void;
}

/** A wall `length` long along x, made of as many of the 1 m wall models as come closest. */
function wallPart(geometry: BufferGeometry, length: number): BufferGeometry {
  const segments = Math.round(length);
  const parts = Array.from({ length: segments }, (_, i) =>
    geometry.clone().translate(i - (segments - 1) / 2, 0, 0),
  );
  return mergeGeometries(parts).scale(length / segments, 1, 1);
}

function roundedRect<T extends Path>(path: T, width: number, depth: number, corner: number): T {
  const [x, y] = [width / 2, depth / 2];
  path.moveTo(-x + corner, -y);
  path.lineTo(x - corner, -y).quadraticCurveTo(x, -y, x, -y + corner);
  path.lineTo(x, y - corner).quadraticCurveTo(x, y, x - corner, y);
  path.lineTo(-x + corner, y).quadraticCurveTo(-x, y, -x, y - corner);
  path.lineTo(-x, -y + corner).quadraticCurveTo(-x, -y, -x + corner, -y);
  return path;
}

/** `shape` lying flat, from y = 0 up to `height`, with soft edges. */
function slab(shape: Shape, height: number, bevel: number): BufferGeometry {
  return new ExtrudeGeometry(shape, {
    depth: height - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, bevel, 0);
}

function drawing(
  width: number,
  height: number,
  draw: (paper: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The playing surface: broad soft stripes, the centre line and the centre circle. */
function boardDrawing(): CanvasTexture {
  const px = 120; // per world unit
  const [w, h] = [BOARD.width * px, BOARD.depth * px];
  return drawing(w, h, (paper) => {
    paper.fillStyle = COLORS.board;
    paper.fillRect(0, 0, w, h);
    paper.fillStyle = COLORS.stripe;
    const stripes = 10;
    for (let i = 0; i < stripes; i += 2) {
      paper.fillRect((i * w) / stripes, 0, w / stripes, h);
    }
    paper.strokeStyle = COLORS.line;
    paper.lineCap = "round";
    paper.lineWidth = 0.08 * px;
    paper.setLineDash([0.16 * px, 0.22 * px]);
    paper.beginPath();
    paper.moveTo(w / 2, 0.2 * px);
    paper.lineTo(w / 2, h - 0.2 * px);
    paper.stroke();
    paper.setLineDash([]);
    paper.beginPath();
    paper.arc(w / 2, h / 2, 0.74 * px, 0, Math.PI * 2);
    paper.stroke();
  });
}

/** Planks, tiled `repeat` times over the surface's own coordinates. */
function plankDrawing(color: string, seam: string, repeat: number): CanvasTexture {
  const texture = drawing(256, 256, (paper) => {
    paper.fillStyle = color;
    paper.fillRect(0, 0, 256, 256);
    paper.fillStyle = seam;
    for (let i = 0; i < 4; i++) {
      paper.fillRect(0, i * 64, 256, 4);
      paper.fillRect((i * 97 + 30) % 256, i * 64, 4, 64);
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}

// Toys left lying about: [x, z, size, turn, colour] of a block on the table.
const BLOCKS: Array<[number, number, number, number, string]> = [
  [5.4, -2.6, 0.55, 0.4, PALETTE.brick],
  [5.55, -1.95, 0.4, -0.3, PALETTE.gold],
  [-5.5, 2.5, 0.55, -0.5, PALETTE.blue],
  [-2.2, -3.5, 0.5, 0.7, PALETTE.amber],
  [-1.55, -3.6, 0.38, 0.1, PALETTE.blush],
  [2.6, 3.55, 0.45, -0.6, PALETTE.leaf],
];
const MUG = { x: 1.8, z: -3.45 };

/** The playset with its light, the table it stands on and the room around. */
export function buildArena(scene: Scene, colors: Record<Side, string>): Arena {
  scene.background = new Color(COLORS.room);
  const textures: Array<Texture> = [];
  const stage = new Group();
  scene.add(stage);
  const mesh = (geometry: BufferGeometry, material: MeshStandardMaterial) => {
    const m = new Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    stage.add(m);
    return m;
  };
  const textured = (texture: Texture, color = "#ffffff") => {
    textures.push(texture);
    return toyMaterial({ color, map: texture });
  };

  const { sun, sky } = createLights();
  sun.position.set(-4, 10, 5);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, far: 30 });
  scene.add(sun, sky);

  // The board and its rim.
  const surface = mesh(
    new PlaneGeometry(BOARD.width, BOARD.depth).rotateX(-Math.PI / 2),
    textured(boardDrawing()),
  );
  surface.castShadow = false;
  const outline = roundedRect(new Shape(), STAGE.width, STAGE.depth, 0.3);
  outline.holes.push(roundedRect(new Path(), BOARD.width, BOARD.depth, 0.08));
  const rim = mesh(
    slab(outline, RIM.depth + RIM.height, RIM.bevel),
    toyMaterial({ color: PALETTE.rim }),
  );
  rim.position.y = -RIM.depth;

  // Goal lines in each player's colour.
  const goalGeometry = new RoundedBoxGeometry(0.09, 0.03, COURT.depth, 2, 0.014);
  for (const side of ["left", "right"] as const) {
    const goal = mesh(goalGeometry, toyMaterial({ color: colors[side] }));
    goal.position.x = ((side === "left" ? -1 : 1) * COURT.width) / 2;
  }

  // Walls along the top and bottom edges, slightly outside the field so the ball touches them.
  const length = COURT.width + 0.24;
  const makeWall = (z: number): Wall => {
    const group = new Group();
    group.position.z = z;
    stage.add(group);
    const paints = [...MODELS.get("wall").values()].map(({ geometry, color }) => {
      const material = toyMaterial({ color, emissive: PALETTE.cream, emissiveIntensity: 0 });
      const m = new Mesh(wallPart(geometry, length), material);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      return { material, base: new Color(color) };
    });
    return { group, paints };
  };
  const walls = {
    top: makeWall(-COURT.depth / 2 - 0.09),
    bottom: makeWall(COURT.depth / 2 + 0.09),
  };

  // The table under the board.
  const top = mesh(
    slab(roundedRect(new Shape(), TABLE.width, TABLE.depth, TABLE.corner), TABLE.thickness, 0.08),
    textured(plankDrawing(PALETTE.timber, "#c4955a", 0.3)),
  );
  top.position.y = -RIM.depth - TABLE.thickness;
  const wood = toyMaterial({ color: PALETTE.bark });
  const legHeight = -FLOOR_Y - RIM.depth - TABLE.thickness;
  const legGeometry = new CylinderGeometry(0.4, 0.3, legHeight, 24);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg = mesh(legGeometry, wood);
      leg.position.set(
        x * (TABLE.width / 2 - 0.9),
        FLOOR_Y + legHeight / 2,
        z * (TABLE.depth / 2 - 0.9),
      );
    }
  }

  // The room: a plank floor, a round rug and cushions on it.
  const floor = mesh(
    new PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
    textured(plankDrawing(COLORS.room, COLORS.plank, 40)),
  );
  floor.position.y = FLOOR_Y;
  const rug = mesh(new CylinderGeometry(9, 9, 0.08, 64), toyMaterial({ color: PALETTE.linen }));
  rug.position.y = FLOOR_Y + 0.04;
  const cushion = new RoundedBoxGeometry(2.4, 0.9, 2.4, 5, 0.44);
  const cushions: Array<[number, number, string]> = [
    [10, -3.5, PALETTE.blush],
    [-9.5, 4, PALETTE.sage],
    [-8, -6.5, PALETTE.honey],
    [8.5, 6, PALETTE.blush],
  ];
  for (const [x, z, color] of cushions) {
    const m = mesh(cushion, toyMaterial({ color }));
    m.position.set(x, FLOOR_Y + 0.5, z);
    m.rotation.y = x + z;
  }

  // Toys on the table.
  for (const [x, z, size, turn, color] of BLOCKS) {
    const block = mesh(
      new RoundedBoxGeometry(size, size, size, 4, size * 0.18),
      toyMaterial({ color }),
    );
    block.position.set(x, -RIM.depth + size / 2, z);
    block.rotation.y = turn;
  }
  const china = toyMaterial({ color: PALETTE.rim, roughness: 0.3 });
  const mug = mesh(new CylinderGeometry(0.36, 0.32, 0.65, 32), china);
  mug.position.set(MUG.x, -RIM.depth + 0.325, MUG.z);
  const cocoa = mesh(
    new CylinderGeometry(0.29, 0.29, 0.02, 32),
    toyMaterial({ color: PALETTE.bark }),
  );
  cocoa.position.set(MUG.x, -RIM.depth + 0.655, MUG.z);
  const handle = mesh(new TorusGeometry(0.19, 0.06, 12, 24), china);
  handle.position.set(MUG.x + 0.4, -RIM.depth + 0.34, MUG.z);

  return {
    walls,
    // Geometries and materials go with the scene; these are not part of it.
    dispose() {
      textures.forEach((t) => t.dispose());
      sun.dispose();
    },
  };
}
